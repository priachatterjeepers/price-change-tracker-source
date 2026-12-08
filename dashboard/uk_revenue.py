"""Read-only publication checks for the UK rolling revenue build.

Each date retains its own build timestamp. COMPLETE marks publication, not a
companion-QC pass; classification/source-join diagnostics remain visible.
"""
import datetime as dt

TABLE = 'P_UK_PriceChange_T.uk_price_change_tracker_revenue_qc_baseline_v001'
DAILY = 'P_UK_PriceChange_T.uk_price_change_tracker_rvnu_daily_v001'
START = dt.date(2025, 1, 1)
FIELDS = ('cal_dt', 'item_site_id', 'run_ts', 'refresh_start_dt', 'data_through_dt',
          'build_status', 'null_source_amount_rows', 'null_fx_groups',
          'duplicate_fx_keys', 'lost_source_groups', 'multiplied_source_groups',
          'mapping_conflict_keys', 'condition_conflict_rows', 'missing_condition_rows',
          'unmapped_source_rows', 'sp_month_rows')


def validate(rows):
    if not rows:
        raise ValueError('UK revenue baseline is empty. Finish the revenue build first.')
    runs, dates, diagnostics = {}, [], set()
    cutoffs = []
    for r in rows:
        day, stamp, start, end = r['cal_dt'], r['run_ts'], r['refresh_start_dt'], r['data_through_dt']
        if r['item_site_id'] != 3 or day is None or str(day) in runs:
            raise ValueError('UK revenue baseline has duplicate dates or an unexpected site.')
        if r['build_status'] != 'COMPLETE' or stamp is None:
            raise ValueError('UK revenue publication is incomplete. Retry after the build finishes.')
        if start is None or end is None or not START <= start <= day <= end:
            raise ValueError('UK revenue baseline has inconsistent date coverage.')
        for key in ('null_source_amount_rows', 'null_fx_groups', 'duplicate_fx_keys'):
            if r[key] is None or r[key] != 0:
                raise ValueError('UK revenue source amount or FX checks failed; review the companion QC.')
        for key in ('lost_source_groups', 'multiplied_source_groups', 'mapping_conflict_keys',
                    'condition_conflict_rows', 'missing_condition_rows', 'unmapped_source_rows'):
            if r[key] is None or r[key] != 0:
                diagnostics.add(key)
        if r['sp_month_rows'] is None or r['sp_month_rows'] <= 0:
            diagnostics.add('missing_sp_month')
        runs[str(day)] = str(stamp)
        dates.append(day)
        cutoffs.append(end)
    end = max(cutoffs)
    if min(dates) != START or max(dates) != end or len(dates) != (end - START).days + 1:
        raise ValueError('UK revenue baseline date coverage is incomplete.')
    warnings = []
    if diagnostics:
        warnings.append('UK revenue source/mapping diagnostics need review (' + ', '.join(sorted(diagnostics)) + '). '
                        'Available fee amounts are shown; COMPLETE is not a QC pass.')
    return {'runs': runs, 'warnings': warnings}


def publication_status(conn):
    cur = conn.cursor()
    try:
        try:
            cur.execute('SELECT ' + ','.join(FIELDS) + ' FROM ' + TABLE + ' ORDER BY cal_dt')
        except Exception as exc:
            # A catalog entry can exist without its Delta data. Only that
            # specific absence permits the explicitly unverified daily mode.
            # Authentication, timeouts and a BUILDING baseline never fall back.
            if not any(code in str(exc).upper() for code in ('DELTA_TABLE_NOT_FOUND', 'TABLE_OR_VIEW_NOT_FOUND')):
                raise
            return reporting_status(conn)
        rows = cur.fetchmany(3662)
        if len(rows) > 3661:
            raise ValueError('UK revenue baseline exceeds supported history.')
        return validate([dict(zip(FIELDS, row)) for row in rows])
    finally:
        cur.close()


def reporting_status(conn):
    """Stable reporting-table read when the companion baseline is absent.

Does not assert COMPLETE or dashboard parity. The caller repeats this signature
after its filtered read; each returned day must match the observed timestamp.
"""
    cur = conn.cursor()
    try:
        cur.execute(f'''SELECT cal_dt,MIN(revenue_refreshed_at),MAX(revenue_refreshed_at),
            COUNT(*),COUNT(revenue_refreshed_at),COUNT(null_converted_amount_rows),
            SUM(null_converted_amount_rows),MIN(item_site_id),MAX(item_site_id),COUNT(item_site_id),
            SUM(fvf_var_g),SUM(fvf_var_c)
            FROM {DAILY} GROUP BY cal_dt ORDER BY cal_dt''')
        rows = cur.fetchmany(3662)
        if not rows or len(rows)>3661:
            raise ValueError('UK revenue reporting data is empty or exceeds supported history.')
        runs, signature = {}, []
        for day, low, high, count, stamps, quality_count, bad, site_min, site_max, sites, gross, credit in rows:
            if day is None or day<START or low is None or low!=high or stamps!=count or sites!=count or site_min!=3 or site_max!=3:
                raise ValueError('UK revenue reporting dates, sites or build timestamps are inconsistent.')
            if quality_count!=count or bad is None or bad!=0:
                raise ValueError('UK revenue amount-quality checks failed; review the companion QC.')
            runs[str(day)]=str(low)
            signature.append(tuple(str(v) for v in (day,low,count,gross,credit)))
        return {'runs':runs,'signature':signature,'warnings':[
            'UK revenue QC baseline is unavailable. Charts use daily reporting data with date, build-timestamp '
            'and amount-quality checks only; publication completeness and source reconciliation are unverified.'
        ]}
    finally:
        cur.close()
