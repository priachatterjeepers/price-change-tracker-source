"""Read the selected site's WEEKLY_MODELED_FVF_BUILD_v001 output without changing it.

The user explicitly selected this build as the tracker source. It is a candidate
calculation, not the separately validated publication or the saved HTML dataset.
"""
import datetime as dt
from decimal import Decimal
import re
from urllib.parse import parse_qs
import server
from weekly_modeled_api import FIELDS, read, dims

TABLE = server.SCHEMA + '.us_weekly_modeled_fvf_candidate_v001'
UK_META = ('source_sql_sha256', 'reference_us_sql_sha256', 'threshold_source_sha256',
           'rate_card_source', 'validation_status')
UK_COUNTS = ('unpriced_fee_grain_count', 'conflicting_card_grain_count')
KEYS = ('week_start', 'pricing_category_id', 'pricing_category_ag', 'fc_status',
        'store_flag', 'item_condition', 'asp_bucket_id')
OPTIONAL = ('refresh_start_date', 'refresh_end_date_exclusive', 'refresh_data_through_date', 'refresh_logic_version')


def table_for(site):
    config = server.site_config(site)
    return config['schema'] + '.' + config['prefix'] + '_weekly_modeled_fvf_candidate_v001'


def request_arguments(query):
    params = parse_qs(query, keep_blank_values=True, strict_parsing=True, max_num_fields=2)
    if set(params) - {'site'} or any(len(v) != 1 for v in params.values()):
        raise ValueError('Only one marketplace selection is supported.')
    site = params.get('site', ['US'])[0]
    server.site_config(site)
    return {'site': site}


def package(rows, site='US'):
    table = table_for(site)
    if not rows:
        raise ValueError(f'The weekly model table is empty. Complete the {site} weekly modeled FVF build, then refresh.')
    if site == 'UK':
        provenance = {tuple(r.get(k) for k in UK_META) for r in rows}
        if len(provenance) != 1:
            raise ValueError('The UK model contains mixed provenance or validation statuses.')
        uk_meta = dict(zip(UK_META, next(iter(provenance))))
        if (any(not re.fullmatch('[a-f0-9]{64}', str(uk_meta[k])) for k in UK_META[:3])
                or uk_meta['rate_card_source'] != 'P_UK_PriceChange_T.uk_pricing_rate_card_leaf_v001'
                or uk_meta['validation_status'] != 'UNVALIDATED'):
            raise ValueError('Unexpected UK model provenance or validation status. Check the UK v001 build.')
        # UK intentionally has no reference HTML hash: never require/fabricate US parity.
        if any(r.get('html_snapshot_sha256') is not None for r in rows):
            raise ValueError('Unexpected reference HTML in the UK candidate.')
    else:
        hashes = {(r['html_snapshot_sha256'], r['source_sql_sha256']) for r in rows}
        if len(hashes) != 1 or any(v is None for v in next(iter(hashes))):
            raise ValueError('The weekly model contains mixed or missing reference versions. Complete a consistent rebuild.')
    refresh = {tuple(str(r.get(k) or '') for k in OPTIONAL) for r in rows}
    if len(refresh) != 1:
        raise ValueError('The weekly model contains inconsistent refresh windows. Complete a consistent rebuild.')
    meta = dict(zip(OPTIONAL, next(iter(refresh))))
    if site == 'UK' and (not all(meta.values()) or meta['refresh_logic_version'] != 'UK_WEEKLY_MODELED_FVF_BUILD_v001'):
        raise ValueError('Missing or unexpected UK refresh metadata.')
    observed_start = min(str(r['first_sale_date']) for r in rows if r['first_sale_date'])
    observed_end = max(str(r['last_sale_date']) for r in rows if r['last_sale_date'])
    start = dt.date.fromisoformat(meta['refresh_start_date'] or observed_start)
    end = dt.date.fromisoformat(meta['refresh_data_through_date'] or observed_end)
    if start > end or (end-start).days > 3660:
        raise ValueError('Invalid weekly model coverage dates.')
    if meta['refresh_end_date_exclusive'] and dt.date.fromisoformat(meta['refresh_end_date_exclusive']) != end + dt.timedelta(days=1):
        raise ValueError('Inconsistent weekly model cutoff.')
    # Keep legacy snapshots honest during the calendar migration; never relabel totals.
    weekdays = {dt.date.fromisoformat(str(r['week_start'])).weekday() for r in rows}
    if len(weekdays) != 1 or not weekdays <= {0, 6}:
        raise ValueError('Mixed or unsupported weekly calendars. Complete a consistent rebuild.')
    week_day = next(iter(weekdays))
    first = start - dt.timedelta(days=(start.weekday() - week_day) % 7)
    weeks = {}
    day = first
    while day <= end:
        weeks[str(day)] = [str(day), str(max(day, start)), str(min(day + dt.timedelta(days=6), end)), []]
        day += dt.timedelta(days=7)
    dimensions = [set() for _ in range(6)]
    converted, seen, built = [], set(), set()
    null_counts = {f: 0 for f in FIELDS}
    for row in rows:
        week = str(row['week_start'])
        if site == 'UK':
            sale_start, sale_end = dt.date.fromisoformat(str(row['first_sale_date'])), dt.date.fromisoformat(str(row['last_sale_date']))
            week_date = dt.date.fromisoformat(week)
            if (week_date.weekday() != week_day or not start <= sale_start <= sale_end <= end
                    or not week_date <= sale_start <= sale_end <= week_date + dt.timedelta(days=6)
                    or not row.get('built_at')):
                raise ValueError('Invalid UK model sale dates or build timestamp.')
            if row['priced_gmv_usd'] is None or (row['priced_gmv_usd'] > 0 and
                    (row['old_variable_fvf_usd'] is None or row['proposed_variable_fvf_usd'] is None)):
                raise ValueError('UK priced GMV is missing paired old/proposed fees.')
        values = dims(row)
        key = (week, *values)
        if week not in weeks or key in seen:
            raise ValueError('Unexpected week or duplicate reporting group in the weekly model.')
        seen.add(key)
        built.add(str(row['built_at']))
        numbers = []
        for field in FIELDS:
            null_counts[field] += row[field] is None
            n = Decimal(str(row[field] or 0))
            if not n.is_finite():
                raise ValueError('Invalid numeric value in the weekly model.')
            numbers.append(float(n))
        for axis, value in zip(dimensions, values):
            axis.add(value)
        converted.append((week, values, numbers))
    if meta['refresh_logic_version'] and len(built) != 1:
        raise ValueError('The full-refresh model has multiple build timestamps. Complete a consistent rebuild.')
    dimensions = [sorted(axis, key=lambda v: (v is None, str(v))) for axis in dimensions]
    codes = [{v: i for i, v in enumerate(axis)} for axis in dimensions]
    for week, values, numbers in converted:
        weeks[week][3].append([*[codes[i][v] for i, v in enumerate(values)], *numbers])
    missing = [w[0] for w in weeks.values() if not w[3]]
    result = dict(site=site, dimensions=dimensions, weeks=list(weeks.values()), source={
        'table': table, 'status': 'CANDIDATE', 'basis': 'Weekly modeled variable FVF',
        'build': meta['refresh_logic_version'] or 'Fixed-window candidate',
        'builtFrom': min(built), 'builtThrough': max(built), 'start': str(start), 'end': str(end),
        'weekBasis': 'Sunday–Saturday' if week_day == 6 else 'Monday–Sunday (legacy; rebuild required)',
        'rowCount': len(rows), 'missingWeeks': missing, 'nullCounts': null_counts,
        'warning': 'Calculated build output. Exact agreement with the corrected reference HTML has not been established.',
        'windowBasis': 'Declared build window' if meta['refresh_start_date'] else 'Observed coverage; refresh metadata unavailable',
    })
    if site == 'UK':
        counts = {}
        for field in UK_COUNTS:
            numbers = [Decimal(str(r.get(field))) for r in rows]
            if any(not n.is_finite() or n < 0 or n != n.to_integral_value() for n in numbers):
                raise ValueError('Invalid UK model diagnostic counts.')
            counts[field] = int(sum(numbers))
        result['source'].update(validationStatus=uk_meta['validation_status'], diagnostics=counts,
            rateCard=uk_meta['rate_card_source'], thresholdSource=uk_meta['threshold_source_sha256'],
            warning='UK candidate build · Unvalidated. Workbook/HTML agreement and upstream ingestion completeness have not been verified.')
    return result


def fetch(site='US'):
    table = table_for(site)
    if not server.LOCK.acquire(blocking=False):
        raise server.QueryBusy('Another data request is running. Refresh the model once it finishes.')
    conn = cur = None
    try:
        conn = server.connect()
        conn.timeout = 180
        cur = conn.cursor()
        cur.execute('SELECT * FROM ' + table + ' WHERE 1=0')
        available = {c[0].lower() for c in cur.description}
        cur.fetchall()
        required = (*KEYS, 'first_sale_date', 'last_sale_date', *FIELDS,
                    'html_snapshot_sha256', 'source_sql_sha256', 'built_at')
        if site == 'UK':
            required = tuple(dict.fromkeys((*required, *UK_META, *UK_COUNTS, *OPTIONAL)))
        if set(required) - available:
            raise ValueError(f'The weekly model schema is incomplete. Check {site}_WEEKLY_MODELED_FVF_BUILD_v001.sql.')
        columns = ','.join(dict.fromkeys((*required, *(c for c in OPTIONAL if c in available))))
        # One Delta SELECT supplies the complete snapshot, including provenance.
        # Avoid the large schedule-audit field and all transaction/source scans.
        rows = read(cur, f'SELECT {columns} FROM {table} ORDER BY '+','.join(KEYS), 1000000)
        return package(rows, site)
    except Exception as exc:
        if any(code in str(exc).upper() for code in ('TABLE_OR_VIEW_NOT_FOUND', 'DELTA_TABLE_NOT_FOUND')):
            raise ValueError(f'{site} weekly model is unavailable. The {site}_WEEKLY_MODELED_FVF_BUILD_v001.sql candidate must exist before it can be displayed.') from None
        raise
    finally:
        try:
            if cur is not None: cur.close()
        finally:
            try:
                if conn is not None: conn.close()
            finally:
                server.LOCK.release()
