"""Read-only rate schedule comparison, mapped at leaf/condition/store grain."""
import datetime as dt
import server

RATE = server.SCHEMA + '.us_pricing_rate_card_flags_v002'
# Fee tier behavior comes from the canonical source rate card.
FILTER_DIMENSIONS = ('store_flag', 'b2c_c2c', 'sp_flag', 'managed_seller_flag')

def validate(s):
    if not isinstance(s, dict) or s.get('site', 'US') != 'US':
        raise ValueError('The rate comparison currently supports US revenue only.')
    dates = [dt.date.fromisoformat(s.get(k, '')) for k in ('pre_start','pre_end','post_start','post_end')]
    if not dates[0] <= dates[1] < dates[2] <= dates[3] or (dates[3]-dates[0]).days > 3660:
        raise ValueError('Choose non-overlapping pre/post windows within ten years.')
    if 'store' in s:
        raise ValueError('Refresh the dashboard and use the Store status dimension filter.')
    if s.get('condition') not in ('New','Non New','Others','All'):
        raise ValueError('Choose a valid condition.')
    server.rule_sql(s.get('filters', {}), FILTER_DIMENSIONS)
    if any(v not in ('0','1') for v in s.get('filters', {}).get('store_flag', [])):
        raise ValueError('Choose Store, No Store or All.')
    if s.get('changed') not in ('1','all') or s.get('period') not in ('pre','post'):
        raise ValueError('Invalid cohort or actual period.')
    if s.get('grain') not in ('category','leaf','week'):
        raise ValueError('Invalid drilldown.')
    if s['grain'] != 'category' and (not isinstance(s.get('category'), str) or len(s['category']) > 500):
        raise ValueError('Select a pricing category.')
    if s['grain'] == 'week' and (not str(s.get('leaf','')).isdigit() or len(str(s['leaf'])) > 12):
        raise ValueError('Select a leaf ID.')
    return dates

def literal(value):
    return "decode(unhex('" + value.encode().hex() + "'),'UTF-8')"

def query(s):
    dates = validate(s)
    start,end = dates[:2] if s['period']=='pre' else dates[2:]
    filters = ["mapping_status='MAPPED'"]
    store_values = s.get('filters', {}).get('store_flag', [])
    if store_values:
        filters.append(server.rule_sql({'store_flag': store_values}, FILTER_DIMENSIONS))
    if s['condition'] != 'All': filters.append('item_condition='+literal(s['condition']))
    if s['changed']=='1': filters.append('price_change_yn=1')
    if s['grain']!='category': filters.append('pricing_category_ag='+literal(s['category']))
    if s['grain']=='week': filters.append('leaf_categ_id='+str(int(s['leaf'])))
    grain = s['grain']
    key = {'category':'m.pricing_category_ag','leaf':'CAST(m.leaf_categ_id AS STRING)','week':"CAST(DATE_TRUNC('WEEK',m.cal_dt) AS DATE)"}[grain]
    date_group = ',cal_dt'  # Roll up fees only AFTER applying each transaction's schedule.
    base = 'item_site_id,leaf_categ_id,lstg_cndtn,store_flag'
    fee = server.SCHEMA+'.us_price_change_tracker_rvnu_daily_v002'
    sales = server.SCHEMA+'.us_price_change_tracker_trxn_daily_v004'
    detail = server.SCHEMA+'.us_price_change_tracker_trxn_detail_v004'
    whole_base = "r.cumulative_yn='N'"
    population = server.rule_sql(s.get('filters', {}), FILTER_DIMENSIONS)
    mapped_population = ('EXISTS (SELECT 1 FROM r WHERE f.item_site_id=r.site_id '
                         'AND f.leaf_categ_id=r.leaf_categ_id '
                         'AND f.lstg_cndtn=r.item_condition AND f.store_flag=r.store_flag)')
    model_expressions, daily_model_totals, model_projection, model_totals = [], [], [], []
    # Source third-tier terms apply to current rates. For proposed Watches,
    # retain the third tier, as in the supplied US Oct22 SQL. Other proposed
    # third tiers are not specified: above-tier transactions stay unmodeled.
    # Keep actual daily facts unchanged. Reject model groups when detail does not
    # reconcile to that daily population, or the existing sales quality checks fail.
    good = "a.sales_bad_rows=0 AND a.si_bad_rows=0 AND b.transaction_rows>0 AND ABS(b.detail_gmv-a.gmv)<=0.01 AND b.detail_si=a.si"
    for schedule in ('old', 'new'):
        r1,t1,r2 = [f'r.{schedule}_{field}' for field in ('r1','t1','r2')]
        valid = f"f.gmv>0 AND f.si>0 AND {r1}>=0 AND {t1}>=0 AND r.cumulative_yn IN ('Y','N')"
        upper = f"f.gmv*1.0/f.si>{t1} OR (r.pricing_category_ag='Athletic Shoes' AND r.cumulative_yn='N' AND f.gmv*1.0/f.si={t1})"
        tier = f"CASE WHEN NOT ({upper}) THEN f.gmv*{r1} WHEN {r2}>=0 THEN CASE WHEN {whole_base} THEN f.gmv*{r2} ELSE f.si*{t1}*{r1}+(f.gmv-f.si*{t1})*{r2} END END"
        third_supported = "1=1" if schedule=='old' else "r.pricing_category_ag='Watches, Parts & Accessories'"
        tier = f"CASE WHEN r.cumulative_yn='Y' AND r.old_r3 IS NOT NULL AND (r.old_t2 IS NULL OR r.old_t2<{t1} OR r.old_r3<0) THEN NULL WHEN r.cumulative_yn='Y' AND r.old_r3 IS NOT NULL AND f.gmv>r.old_t2*f.si THEN CASE WHEN {third_supported} THEN ({tier})+(f.gmv-r.old_t2*f.si)*(r.old_r3-{r2}) END ELSE ({tier}) END"
        field = schedule+'_variable_fee'
        model_expressions.append(f'CASE WHEN {valid} THEN {tier} END AS {field}')
        daily_model_totals.extend([
            f'SUM({field}) AS {field}',
            f'SUM(CASE WHEN {field} IS NOT NULL THEN gmv END) AS {schedule}_modeled_gmv',
            f'SUM(CASE WHEN {field} IS NOT NULL THEN si END) AS {schedule}_modeled_si',
            f'SUM(CASE WHEN {field} IS NULL THEN 1 ELSE 0 END) AS {schedule}_excluded_transactions',
        ])
        for name in [field, schedule+'_modeled_gmv', schedule+'_modeled_si']:
            model_projection.append(f'CASE WHEN {good} THEN b.{name} END AS {name}')
            model_totals.append(f'SUM(m.{name}) AS {name}')
        name = schedule+'_excluded_transactions'
        model_projection.append(f'CASE WHEN {good} THEN b.{name} ELSE COALESCE(b.transaction_rows,0) END AS {name}')
        model_totals.append(f'SUM(m.{name}) AS {name}')
    # UNION the independently aggregated streams, avoiding multiplication of facts.
    return f"""WITH r AS (SELECT * FROM {RATE} WHERE {' AND '.join(filters)}),
    streams AS (
      SELECT item_site_id,leaf_categ_id,lstg_cndtn,store_flag,cal_dt,gmv,si,
        CAST(NULL AS DOUBLE) AS fee,
        CASE WHEN gmv IS NULL OR missing_gmv_count IS NULL OR missing_gmv_count>0 OR gmv_suppressed_transaction_count IS NULL OR gmv_suppressed_transaction_count>0 THEN 1 ELSE 0 END AS bad,
        1 AS sales_rows,0 AS fee_rows,CAST(NULL AS TIMESTAMP) AS run,
        CASE WHEN si IS NULL OR missing_si_count IS NULL OR missing_si_count>0 OR si_suppressed_transaction_count IS NULL OR si_suppressed_transaction_count>0 THEN 1 ELSE 0 END AS si_bad_rows
      FROM {sales} f WHERE cal_dt BETWEEN DATE '{start}' AND DATE '{end}' AND ({population}) AND {mapped_population}
      UNION ALL
      SELECT item_site_id,leaf_categ_id,lstg_cndtn,store_flag,cal_dt,CAST(NULL AS DOUBLE),CAST(NULL AS DOUBLE),COALESCE(fvf_var_g,0),
        CASE WHEN null_converted_amount_rows IS NULL OR null_converted_amount_rows>0 OR condition_conflict_rows IS NULL OR condition_conflict_rows>0 OR missing_condition_rows IS NULL OR missing_condition_rows>0 OR hierarchy_conflict_rows IS NULL OR hierarchy_conflict_rows>0 THEN 1 ELSE 0 END,
        0,1,revenue_refreshed_at,0
      FROM {fee} f WHERE cal_dt BETWEEN DATE '{start}' AND DATE '{end}' AND ({population}) AND {mapped_population}
    ), a AS (
      SELECT {base}{date_group},SUM(gmv) AS gmv,SUM(si) AS si,SUM(si_bad_rows) AS si_bad_rows,SUM(fee) AS fee,SUM(bad) AS bad,
        SUM(bad*sales_rows) AS sales_bad_rows,SUM(bad*fee_rows) AS fee_bad_rows,
        SUM(sales_rows) AS sales_rows,SUM(fee_rows) AS fee_rows,MIN(run) AS run_min,MAX(run) AS run_max
      FROM streams GROUP BY {base}{date_group}
    )
    , transaction_model AS (
      SELECT f.item_site_id,f.leaf_categ_id,f.lstg_cndtn,f.store_flag,f.cal_dt,f.gmv,f.si,
        {', '.join(model_expressions)}
      FROM (SELECT * FROM {detail} f WHERE cal_dt BETWEEN DATE '{start}' AND DATE '{end}' AND ({population})) f
      JOIN r ON f.item_site_id=r.site_id AND f.leaf_categ_id=r.leaf_categ_id
        AND f.lstg_cndtn=r.item_condition AND f.store_flag=r.store_flag
    ), b AS (
      SELECT {base}{date_group},COUNT(*) AS transaction_rows,SUM(gmv) AS detail_gmv,SUM(si) AS detail_si,
        SUM(CASE WHEN gmv>0 THEN gmv ELSE 0 END) AS available_gmv,
        {', '.join(daily_model_totals)}
      FROM transaction_model GROUP BY {base}{date_group}
    ), modeled AS (
      SELECT r.*,a.cal_dt,a.gmv,a.si,a.fee,a.bad,a.sales_rows,a.fee_rows,
        a.sales_bad_rows,a.fee_bad_rows,a.si_bad_rows,a.run_min,a.run_max,
        COALESCE(b.available_gmv,CASE WHEN a.gmv>0 THEN a.gmv ELSE 0 END) AS model_available_gmv,
        CASE WHEN a.sales_rows>0 AND (b.transaction_rows IS NULL OR ABS(b.detail_gmv-a.gmv)>0.01 OR b.detail_si<>a.si) THEN 1 ELSE 0 END AS model_unreconciled_groups,
        {', '.join(model_projection)}
      FROM r LEFT JOIN a ON a.item_site_id=r.site_id AND a.leaf_categ_id=r.leaf_categ_id
        AND a.lstg_cndtn=r.item_condition AND a.store_flag=r.store_flag
      LEFT JOIN b ON b.item_site_id=a.item_site_id AND b.leaf_categ_id=a.leaf_categ_id
        AND b.lstg_cndtn=a.lstg_cndtn AND b.store_flag=a.store_flag AND b.cal_dt=a.cal_dt
    )
    SELECT {key} AS label,MIN(m.leaf_categ_name) AS leaf_name,
      COUNT(DISTINCT m.leaf_categ_id) AS leaves,
      {', '.join('MIN(m.'+c+') AS '+c+'_min,MAX(m.'+c+') AS '+c+'_max,SUM(CASE WHEN m.'+c+' IS NULL THEN 1 ELSE 0 END) AS '+c+'_missing' for c in ['old_r1','new_r1','old_t1','new_t1','old_r2','new_r2'])},
      SUM(m.gmv) AS gmv,SUM(m.si) AS si,SUM(m.fee) AS fee,SUM(m.bad) AS bad,
      SUM(m.sales_bad_rows) AS sales_bad_rows,SUM(m.fee_bad_rows) AS fee_bad_rows,
      SUM(m.sales_rows) AS sales_rows,SUM(m.fee_rows) AS fee_rows,
      SUM(m.model_available_gmv) AS model_available_gmv,SUM(m.model_unreconciled_groups) AS model_unreconciled_groups,
      {', '.join(model_totals)},
      MIN(m.run_min) AS run_min,MAX(m.run_max) AS run_max
    FROM modeled m
    {'WHERE m.cal_dt IS NOT NULL' if grain=='week' else ''}
    GROUP BY {key} ORDER BY label"""

def fetch(s):
    sql=query(s)
    if not server.LOCK.acquire(blocking=False): raise server.QueryBusy('Another query is running.')
    conn=None
    try:
        conn=server.connect(); conn.timeout=180
        cur=conn.cursor()
        try:
            cur.execute(f'SELECT COUNT(*) FROM (SELECT site_id,leaf_categ_id,item_condition,store_flag FROM {RATE} GROUP BY site_id,leaf_categ_id,item_condition,store_flag HAVING COUNT(*)<>1) d')
            if cur.fetchone()[0]: raise ValueError('Duplicate rate-card mapping keys. Comparison stopped.')
            stamp=server.revenue_status(conn)
            dates=validate(s)
            start,end=dates[:2] if s['period']=='pre' else dates[2:]
            for table in ['us_price_change_tracker_trxn_daily_v004','us_price_change_tracker_trxn_detail_v004','us_price_change_tracker_rvnu_daily_v002']:
                cur.execute(f"SELECT COUNT(DISTINCT cal_dt) FROM {server.SCHEMA}.{table} WHERE cal_dt BETWEEN DATE '{start}' AND DATE '{end}'")
                if cur.fetchone()[0] != (end-start).days+1:
                    raise ValueError('Selected actual period has incomplete source date coverage. Choose a fully loaded period.')
            cur.execute(sql)
            columns=[c[0].lower().split('.')[-1] for c in cur.description]
            rows=cur.fetchmany(50001)
            if len(rows)>50000: raise ValueError('Too many rows. Narrow the rate-card selection.')
            result=[dict(zip(columns,r)) for r in rows]
            for row in result:
                lo,hi=row.pop('run_min'),row.pop('run_max')
                if lo is not None and (str(lo)!=stamp or str(hi)!=stamp):
                    raise ValueError('Revenue changed during comparison. Retry after refresh.')
            if server.revenue_status(conn)!=stamp: raise ValueError('Revenue refreshed. Reload comparison.')
            return {'site':'US','rows':result,'settings':s,'loaded_at':dt.datetime.now(dt.timezone.utc).isoformat()}
        finally: cur.close()
    finally:
        try:
            if conn is not None: conn.close()
        finally: server.LOCK.release()
