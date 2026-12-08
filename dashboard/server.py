"""Local read-only HDM API using the existing Kyuubi/Site-IAM ODBC DSN."""
import datetime as dt
import decimal
import json
import os
from pathlib import Path
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs

ROOT = Path(__file__).resolve().parent
SCHEMA = 'P_US_UK_PriceChange_T'
SITES = {
    'US': {'schema': SCHEMA, 'prefix': 'us', 'version': 'v004', 'revenue': True, 'revenue_version': 'v002'},
    'UK': {'schema': 'P_UK_PriceChange_T', 'prefix': 'uk', 'version': 'v001', 'revenue': True, 'revenue_version': 'v001'},
}

def site_config(site):
    if not isinstance(site,str) or site not in SITES:
        raise ValueError('Choose site US or UK.')
    return SITES[site]

DSN = os.environ.get('HDM_DSN', 'HermesDB')
DIMENSIONS = ['site_name','item_site_id','rev_rollup','bsns_vrtcl_name','fcsd_vrtcl_name','category_group','lstg_cndtn','asp_buckets','active_cbt_flag','sp_flag','managed_seller_flag','top_seller_flag','store_type','b2c_c2c','price_change_yn']
DEFAULT_DIMS = ['site_name','category_group','lstg_cndtn','sp_flag']
FEE_FIELDS = ['fvf_var_g','fvf_var_c']
MAX_RANGE_DAYS = 3660
MAX_RESULT_ROWS = 4 * (MAX_RANGE_DAYS + 2)
LOCK = threading.Lock()


class QueryBusy(ValueError):
    """No warehouse work started because another request is using the DSN."""

ASSETS = {'/': ('index.html','text/html'), '/index.html': ('index.html','text/html'), '/app.js': ('app.js','text/javascript'), '/metrics.js': ('metrics.js','text/javascript'), '/styles.css': ('styles.css','text/css')}
ASSETS.update({f'/{name}.js': (f'{name}.js','text/javascript') for name in ['impact-metrics','impact-view','pricing-view','launch-view']})
ASSETS['/weekly-modeled.html'] = ('weekly-modeled.html', 'text/html')
ASSETS.update({f'/{name}.js': (f'{name}.js', 'text/javascript') for name in ['impact-deck-data', 'impact-deck']})
# Explicit asset names: never expose the raw deck export or arbitrary local files.
ASSETS.update({f'/impact-slides/slide-{n:02}.png': (f'impact-slides/slide-{n:02}.png', 'image/png') for n in range(1, 30)})


def revenue_source(site='US'):
    config = site_config(site)
    projection=[d for d in DIMENSIONS if d!='asp_buckets']+['asp_buckets_usd AS asp_buckets']+FEE_FIELDS+['null_converted_amount_rows','revenue_refreshed_at','cal_dt']
    return f"(SELECT {', '.join(projection)} FROM {config['schema']}.{config['prefix']}_price_change_tracker_rvnu_daily_{config['revenue_version']}) revenue"


def rule_sql(rules, dimensions):
    if not isinstance(rules, dict) or any(k not in dimensions for k in rules):
        raise ValueError('Filter/control dimensions must be selected for retrieval.')
    clauses = []
    for key, values in rules.items():
        if not isinstance(values, list) or len(values) > 500 or any(not isinstance(v,str) or len(v)>1000 for v in values):
            raise ValueError('Invalid filter values')
        if values:
            # Encode labels as UTF-8 hex, never interpolate literal user SQL.
            literals = ["decode(unhex('"+v.encode('utf-8').hex()+"'), 'UTF-8')" for v in values]
            clauses.append(f"COALESCE(CAST({key} AS STRING), '(Unknown)') IN ("+', '.join(literals)+')')
    return ' AND '.join(clauses) or 'TRUE'


def validate_analysis(analysis):
    if not isinstance(analysis,dict):
        raise ValueError('Invalid impact analysis settings.')
    try:
        dates=[dt.date.fromisoformat(analysis[k]) for k in ['pre_start','pre_end','post_start','post_end']]
    except (KeyError,TypeError,ValueError):
        raise ValueError('Choose valid pre and post dates.') from None
    if not dates[0]<=dates[1]<dates[2]<=dates[3] or (dates[3]-dates[0]).days>MAX_RANGE_DAYS:
        raise ValueError('Pre must finish before post starts; the total span must be ten years or less.')
    for group in ['control','impacted']:
        rules=analysis.get(group)
        if not isinstance(rules,dict) or not rules or any(not v for v in rules.values()):
            raise ValueError('Define at least one non-empty rule for each group.')
        rule_sql(rules,DIMENSIONS)
    return dates


def queries(start, end, dimensions=None, filters=None, control=None, include_revenue=False, site='US', analysis=None):
    config = site_config(site)
    # UK revenue is enabled for Trends; the separate Impact view remains GMV-only.
    include_revenue = include_revenue and config['revenue'] and not (site=='UK' and analysis is not None)
    dimensions = DEFAULT_DIMS if dimensions is None else dimensions
    if not dimensions or len(set(dimensions)) != len(dimensions) or any(d not in DIMENSIONS for d in dimensions):
        raise ValueError('Choose valid HDM dimensions')
    start, end = dt.date.fromisoformat(start), dt.date.fromisoformat(end)
    if start > end or (end-start).days > MAX_RANGE_DAYS:
        raise ValueError('Select a range of ten years or less.')
    def previous(d):
        try: return d.replace(year=d.year-1)
        except ValueError: return d.replace(year=d.year-1, day=28)
    population = rule_sql(filters or {}, dimensions)
    cohort = ("CASE WHEN "+rule_sql(control,dimensions)+" THEN 'control' ELSE 'comparison' END") if control else "'comparison'"
    date_clause=f"(cal_dt BETWEEN DATE '{start}' AND DATE '{end}' OR cal_dt BETWEEN DATE '{previous(start)}' AND DATE '{previous(end)}')"
    if analysis is not None:
        pre_start,pre_end,post_start,post_end=validate_analysis(analysis)
        ranges=[(pre_start,pre_end),(post_start,post_end)]
        ranges += [(a-dt.timedelta(days=364),b-dt.timedelta(days=364)) for a,b in ranges]
        date_clause='('+' OR '.join(f"cal_dt BETWEEN DATE '{a}' AND DATE '{b}'" for a,b in ranges)+')'
        c,i=rule_sql(analysis['control'],dimensions),rule_sql(analysis['impacted'],dimensions)
        cohort=f"CASE WHEN ({c}) AND ({i}) THEN 'overlap' WHEN ({c}) THEN 'control' ELSE 'comparison' END"
        population=f'({population}) AND (({c}) OR ({i}))'
    options = [f"to_json(collect_set(COALESCE(CAST({d} AS STRING), '(Unknown)'))) AS __options_{d}" for d in dimensions]
    branches = [('trxn_daily',['gmv','si']),('listing_date_base',['item_count','new_item_count','ended_item_count','item_price_sum','priced_item_count'])]
    result=[]
    if include_revenue:
        branches.append(('rvnu_daily',FEE_FIELDS+['null_converted_amount_rows']))
    for table, fields in branches:
        metrics=[f'CASE WHEN COUNT({f})=COUNT(*) THEN SUM({f}) END AS {f}' for f in fields]
        source=f"{config['schema']}.{config['prefix']}_price_change_tracker_{table}_{config['version']}"
        if include_revenue and table=='trxn_daily':
            metrics += [f'CASE WHEN COUNT({f})=COUNT(*) THEN SUM({f}) END AS {f}' for f in ['missing_gmv_count','gmv_suppressed_transaction_count']]
        if table=='rvnu_daily':
            source=revenue_source(site)
            metrics=[f'CASE WHEN COUNT(null_converted_amount_rows)=COUNT(*) AND SUM(null_converted_amount_rows)=0 THEN COALESCE(SUM({f}),0) END AS {f}' for f in FEE_FIELDS]+metrics[-1:]
            metrics += ['MIN(revenue_refreshed_at) AS __run_min','MAX(revenue_refreshed_at) AS __run_max']
            if site=='UK':
                metrics += ['SUM(CASE WHEN revenue_refreshed_at IS NULL THEN 1 ELSE 0 END) AS __run_missing']
        result.append('SELECT cal_dt, '+cohort+' AS __cohort, '+', '.join(metrics+options)+
            f" FROM {source} WHERE "+
            f"{date_clause} AND ({population}) GROUP BY cal_dt, "+cohort)
    return result


def revenue_status(conn, site='US'):
    """Publication/money coverage checks, not a substitute for the companion QC."""
    site_config(site)
    if site == 'UK':
        from uk_revenue import publication_status
        return publication_status(conn)
    cur=conn.cursor()
    try:
        cur.execute(f'''SELECT MIN(revenue_refreshed_at),MAX(revenue_refreshed_at),
            MIN(build_status),MAX(build_status),MIN(start_dt),MAX(data_through_dt),
            COUNT(*),COUNT(DISTINCT STRUCT(cal_dt,item_site_id)),
            SUM(missing_fx_rows+conflicting_fx_rows+null_source_amount_rows+null_converted_amount_rows+action_conflict_rows+bucket_conflict_rows)
            FROM {SCHEMA}.us_price_change_tracker_revenue_qc_baseline_v002''')
        row=cur.fetchone()
        if not row or row[0] is None:
            raise ValueError('US revenue publication has no completed baseline.')
        if row[2]!='COMPLETE' or row[3]!='COMPLETE':
            raise ValueError('US revenue publication is not complete (BUILDING or unfinished status). '
                             'The refresh may still be running or may have stopped before completion. '
                             'Reload after the revenue build finishes successfully.')
        if row[0]!=row[1]:
            raise ValueError('US revenue publication has mixed build timestamps; reload after the refresh completes.')
        if row[4] is None or row[5] is None or row[6]!=row[7] or row[6]!=2*((row[5]-row[4]).days+1):
            raise ValueError('Revenue baseline date/site coverage is incomplete.')
        if row[8] is None or row[8]!=0:
            raise ValueError('Revenue source amount, FX, action or bucket checks failed; review the companion QC.')
        return str(row[0])
    finally:
        cur.close()


def uk_publication_status(conn):
    """Reject an unfinished UK publication; completion does not certify full QC."""
    cur=conn.cursor()
    try:
        cur.execute('SELECT qc_run_ts,build_status FROM P_UK_PriceChange_T.uk_price_change_tracker_qc_run_status_v001')
        rows=cur.fetchmany(2)
        if len(rows)!=1 or rows[0][0] is None or rows[0][1]!='BUILD_COMPLETE_UNVERIFIED':
            raise ValueError('UK publication is incomplete. Reload after the UK build and QC have finished.')
        return str(rows[0][0])
    finally:
        cur.close()


def query_error(exc):
    message = str(exc).lower()
    if 'limit cannot exceed threshold' in message:
        return 'Kyuubi rejected a result limit. Restart the dashboard backend to load the latest query code.'
    if 'timeout' in message or 'timed out' in message or 'cancelled' in message:
        return 'The HDM query timed out. Retry or narrow the date range.'
    if 'permission' in message or 'not authorized' in message:
        return 'Kyuubi denied access to an HDM reporting table. Check your HDM permissions.'
    if 'table_or_view_not_found' in message or 'unresolved_column' in message:
        return 'The HDM table schema does not match the dashboard. Check the selected site reporting tables: US metrics v005 / revenue v002, or UK metrics / revenue v001.'
    return 'Kyuubi connection/query failed. Check Site-IAM sign-in and VPN, then retry.'


def connect():
    import pyodbc
    if not re.fullmatch(r'[\w -]+', DSN):
        raise ValueError('Invalid server DSN configuration')
    return pyodbc.connect(f'DSN={DSN}', autocommit=True, timeout=60)


def fetch_data(start, end, dimensions=None, filters=None, control=None, site='US', analysis=None, error_formatter=None):
    error_formatter = query_error if error_formatter is None else error_formatter
    config = site_config(site)
    sqls = queries(start, end, dimensions, filters, control, include_revenue=True, site=site, analysis=analysis)
    if not LOCK.acquire(blocking=False):
        raise QueryBusy('An HDM query is already running. Try again after it completes.')
    conn = None
    try:
        conn = connect()
        conn.timeout = 180
        uk_run = uk_publication_status(conn) if site=='UK' else None
        result = {'catalog': {}, 'revenue': [], 'warnings': [], 'site': site, 'revenue_available': len(sqls)==3}
        for branch, sql in zip(['sales','listings','revenue'], sqls):
            if analysis is not None and branch=='listings':
                continue
            cur = conn.cursor()
            try:
                expected_run=revenue_status(conn, site) if branch=='revenue' else None
                cur.execute(sql)
                cols = [x[0].lower().split('.')[-1] for x in cur.description]
                # Daily cohort rows stay bounded even for multi-year selections.
                rows = cur.fetchmany(MAX_RESULT_ROWS + 1)
                if len(rows) > MAX_RESULT_ROWS:
                    raise ValueError('Unexpected daily result size; no partial data was loaded.')
                records=[]
                branch_catalog={}
                for row in rows:
                    record = dict(zip(cols,row))
                    if branch=='revenue':
                        stamp=expected_run['runs'].get(str(record['cal_dt'])) if site=='UK' else expected_run
                        if stamp is None or record.pop('__run_missing',0)!=0 or str(record.pop('__run_min',None))!=stamp or str(record.pop('__run_max',None))!=stamp:
                            raise ValueError('Revenue daily data and baseline build timestamps differ; retry after the refresh.')
                    for key in list(record):
                        if key.startswith('__options_'):
                            dimension = key[len('__options_'):]
                            branch_catalog.setdefault(dimension,set()).update(json.loads(record.pop(key) or '[]'))
                    records.append(record)
                if branch=='revenue' and revenue_status(conn, site)!=expected_run:
                    raise ValueError('Revenue refreshed during the request; retry after the refresh.')
                if branch=='revenue' and site=='UK':
                    result['warnings'].extend(expected_run['warnings'])
                result[branch]=records
                for d,values in branch_catalog.items():result['catalog'].setdefault(d,set()).update(values)
            except Exception as exc:
                if branch!='revenue':raise
                result['revenue_available']=False
                detail=str(exc) if isinstance(exc,ValueError) else error_formatter(exc)
                result['warnings'].append('Revenue views unavailable: '+detail+' Existing sales/listing metrics remain available. Check the '+site+' Revenue '+config['revenue_version']+' build and companion QC.')
            finally:
                cur.close()
        result['catalog'] = {key:sorted(values) for key,values in result['catalog'].items()}
        if site=='UK' and uk_publication_status(conn)!=uk_run:
            raise ValueError('UK tables refreshed during the request. Reload after the build completes.')
        result['source'] = config['schema']
        result['loaded_at'] = dt.datetime.now(dt.timezone.utc).isoformat()
        return result
    finally:
        try:
            if conn is not None:
                conn.close()
        finally:
            LOCK.release()


def encode(value):
    if isinstance(value, (dt.date, dt.datetime)):
        return value.isoformat()
    if isinstance(value, decimal.Decimal):
        return float(value)
    raise TypeError(type(value).__name__)


class Handler(BaseHTTPRequestHandler):
    def send(self, status, data, content_type='application/json'):
        body = json.dumps(data, default=encode, allow_nan=False).encode() if content_type=='application/json' else data
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        # Loopback-only service; reject cross-site requests and DNS rebinding hosts.
        host = self.headers.get('Host','').split(':')[0]
        path = urlsplit(self.path)
        # A link from another page may open the app shell; data endpoints remain
        # same-site only and all responses retain the loopback Host check.
        if host not in ('localhost','127.0.0.1') or (self.headers.get('Sec-Fetch-Site') == 'cross-site' and path.path not in ASSETS):
            return self.send(403, {'error':'Local access only'})
        if path.path in ASSETS:
            name, kind = ASSETS[path.path]
            return self.send(200, (ROOT/name).read_bytes(), kind)
        if path.path == '/healthz':
            return self.send(200, {'status':'ok','source':SCHEMA,'dsn':DSN})
        if path.path == '/api/pricing-model':
            try:
                import pricing_model_api
                return self.send(200, pricing_model_api.fetch(**pricing_model_api.request_arguments(path.query)))
            except ValueError as exc:
                return self.send(409, {'error':str(exc)})
            except Exception as exc:
                return self.send(503, {'error':query_error(exc)})
        if path.path == '/api/weekly-modeled':
            try:
                import weekly_modeled_api
                if path.query:
                    raise ValueError('The weekly model endpoint does not accept query parameters.')
                return self.send(200, weekly_modeled_api.fetch())
            except ValueError as exc:
                return self.send(409, {'error':str(exc)})
            except Exception as exc:
                return self.send(503, {'error':query_error(exc)})
        if path.path == '/api/pricing':
            try:
                import pricing_api
                params = parse_qs(path.query)
                return self.send(200, pricing_api.fetch(json.loads(params.get('settings',['{}'])[0])))
            except ValueError as exc:
                return self.send(400, {'error':str(exc)})
            except Exception as exc:
                return self.send(503, {'error':query_error(exc)})
        if path.path in ('/api/metrics','/api/impact'):
            params = parse_qs(path.query)
            try:
                start, end = params.get('start',[''])[0], params.get('end',[''])[0]
                dims = params.get('dimensions',[','.join(DEFAULT_DIMS)])[0].split(',')
                filters=json.loads(params.get('filters',['{}'])[0])
                control=json.loads(params.get('control',['{}'])[0])
                site=params.get('site',['US'])[0]
                if path.path=='/api/impact':
                    analysis=json.loads(params.get('settings',['{}'])[0])
                    dates=validate_analysis(analysis)
                    data=fetch_data(str(dates[0]),str(dates[3]),DIMENSIONS,site=site,analysis=analysis)
                else:
                    data = fetch_data(start,end,dims,filters,control,site=site)
                return self.send(200,data)
            except ValueError as exc:
                return self.send(400,{'error':str(exc)})
            except Exception as exc:
                # Driver messages can contain credentials; don't expose them to browser/logs.
                print('HDM request failed:',type(exc).__name__,flush=True)
                return self.send(503,{'error':query_error(exc)})
        self.send(404, {'error':'Not found'})


if __name__ == '__main__':
    # Route modules import `server`; share this instance and its query lock when
    # the local launcher runs server.py as __main__.
    import sys
    sys.modules['server'] = sys.modules[__name__]
    port = int(os.environ.get('PORT','8090'))
    print(f'Dashboard: http://localhost:{port} | Kyuubi DSN={DSN} | {SCHEMA}',flush=True)
    ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()
