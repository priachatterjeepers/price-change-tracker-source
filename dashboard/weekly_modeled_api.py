"""Read validated weekly model publications; never read staging/candidate data."""
import hashlib
import json
import re
from decimal import Decimal

import server

BASE = server.SCHEMA + '.us_weekly_modeled_fvf_'
MANIFEST = BASE + 'manifest_v001'
REPORT = BASE + 'report_v001'
BENCHMARK = BASE + 'benchmark_v001'
FIELDS = ('sold_items', 'source_si', 'modeled_gmv_usd', 'priced_gmv_usd',
          'old_variable_fvf_usd', 'proposed_variable_fvf_usd',
          'unchanged_variable_schedule_gmv_usd')
NOT_READY = ('Weekly modeled FVF is not published yet. The build creates a candidate; '
             'a validated READY report, benchmark and manifest are required. '
             'The saved reference has not been refreshed.')


class PublicationUnavailable(ValueError):
    pass


def read(cur, sql, limit):
    cur.execute(sql)
    names = [x[0].lower() for x in cur.description]
    result = []
    while True:
        chunk = cur.fetchmany(5000)
        if not chunk:
            return result
        result.extend(dict(zip(names, row)) for row in chunk)
        if len(result) > limit:
            raise PublicationUnavailable('Weekly publication exceeds its declared row count.')


def manifest(cur):
    rows = read(cur, 'SELECT * FROM ' + MANIFEST, 2)
    if len(rows) != 1 or rows[0]['publication_status'] != 'READY':
        raise PublicationUnavailable(NOT_READY)
    row = rows[0]
    for key in ('html_snapshot_sha256', 'source_sql_sha256'):
        if not re.fullmatch('[a-f0-9]{64}', row[key]):
            raise PublicationUnavailable('Invalid weekly publication identifier.')
    return row


def dims(row):
    return [None if row['pricing_category_id'] is None else str(row['pricing_category_id']),
            row['pricing_category_ag'], {'FC': '1', 'NON FC': '0'}.get(row['fc_status'], '-1'),
            str(row['store_flag']), {'New': '1', 'Non New': '2', 'Others': '3'}[row['item_condition']],
            str(row['asp_bucket_id'])]


def pack(m, rows, benchmark):
    raw = m['reference_metadata_json']
    if hashlib.sha256(raw.encode()).hexdigest() != m['reference_metadata_sha256']:
        raise PublicationUnavailable('Weekly reference metadata failed its integrity check.')
    data = json.loads(raw)
    if len(rows) != int(m['report_row_count']) or len(benchmark) != int(m['benchmark_row_count']):
        raise PublicationUnavailable('Weekly publication is incomplete. Retry after publication finishes.')
    if [int(r['workbook_row_id']) for r in benchmark] != list(range(1, len(benchmark) + 1)):
        raise PublicationUnavailable('Weekly benchmark rows are missing or duplicated.')
    calendar = data.pop('week_calendar')
    if len(calendar) != int(m['week_count']) or len({w[0] for w in calendar}) != len(calendar):
        raise PublicationUnavailable('Invalid weekly publication calendar.')
    dimensions = data['dimensions']
    codes = [{v: i for i, v in enumerate(axis)} for axis in dimensions]
    weeks = {str(w[0]): [*w, []] for w in calendar}
    seen = set()
    totals = dict.fromkeys(FIELDS, Decimal(0))
    for row in rows:
        week = str(row['week_start'])
        values = dims(row)
        key = (week, *values)
        if key in seen or week not in weeks:
            raise PublicationUnavailable('Duplicate or unexpected modeled reporting group.')
        seen.add(key)
        numbers = []
        for field in FIELDS:
            number = Decimal(str(row[field] or 0))
            if not number.is_finite():
                raise PublicationUnavailable('Non-finite modeled amount.')
            totals[field] += number
            numbers.append(float(number))
        try:
            weeks[week][3].append([*[codes[i][v] for i, v in enumerate(values)], *numbers])
        except KeyError:
            raise PublicationUnavailable('Weekly dimensions do not match the published reference.') from None
    expected = json.loads(m['validated_totals_json'])
    if any(totals[f] != Decimal(str(expected[f])) for f in FIELDS):
        raise PublicationUnavailable('Weekly amounts do not match the validated publication totals.')
    data['weeks'] = list(weeks.values())
    data['workbookGrains'] = []
    for row in benchmark:
        amounts = [Decimal(str(row[f])) for f in ('reference_modeled_gmv_usd', 'reference_proposed_variable_fvf_usd')]
        if not all(v.is_finite() for v in amounts):
            raise PublicationUnavailable('Invalid workbook benchmark amount.')
        data['workbookGrains'].append(dims(row) + [float(v) for v in amounts])
    data['publication'] = {'status': 'READY', 'publishedAt': str(m['published_at']),
                           'snapshot': m['html_snapshot_sha256'],
                           'weeklyBasis': m['weekly_data_basis'],
                           'benchmarkBasis': m['benchmark_data_basis']}
    return data


def fetch():
    if not server.LOCK.acquire(blocking=False):
        raise server.QueryBusy('Another query is running. Please retry shortly.')
    conn = cur = None
    try:
        conn = server.connect()
        conn.timeout = 180
        cur = conn.cursor()
        m = manifest(cur)
        snapshot, source = m['html_snapshot_sha256'], m['source_sql_sha256']
        n, b = int(m['report_row_count']), int(m['benchmark_row_count'])
        if not 0 < n <= 1000000 or not 0 < b <= 100000:
            raise PublicationUnavailable('Invalid weekly publication size.')
        columns = 'week_start,pricing_category_id,pricing_category_ag,fc_status,store_flag,item_condition,asp_bucket_id,' + ','.join(FIELDS)
        rows = read(cur, f"SELECT {columns} FROM {REPORT} WHERE html_snapshot_sha256='{snapshot}' "
                    f"AND source_sql_sha256='{source}' ORDER BY week_start,pricing_category_id,"
                    'pricing_category_ag,fc_status,store_flag,item_condition,asp_bucket_id', n)
        benchmark = read(cur, f"SELECT * FROM {BENCHMARK} WHERE html_snapshot_sha256='{snapshot}' "
                         'ORDER BY workbook_row_id', b)
        result = pack(m, rows, benchmark)
        # Detect a refresh crossing any of the independent table reads.
        if manifest(cur) != m:
            raise PublicationUnavailable('Weekly publication changed while loading. Please retry.')
        return result
    except PublicationUnavailable:
        raise
    except Exception as exc:
        if any(s in str(exc).lower() for s in ('table_or_view_not_found', 'table not found', 'does not exist')):
            raise PublicationUnavailable(NOT_READY) from None
        raise
    finally:
        try:
            if cur is not None:
                cur.close()
        finally:
            try:
                if conn is not None:
                    conn.close()
            finally:
                server.LOCK.release()
