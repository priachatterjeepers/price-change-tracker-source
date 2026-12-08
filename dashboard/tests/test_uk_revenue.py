import datetime as dt
import re
import sqlite3
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import uk_revenue
from test_server import CollectSet


def baseline():
    return [dict(zip(uk_revenue.FIELDS, [
        dt.date(2025, 1, day), 3, dt.datetime(2025, 1, 4 if day==1 else 5),
        dt.date(2025, 1, 1 if day==1 else 2), dt.date(2025, 1, 2 if day==1 else 3),
        'COMPLETE', 0, 0, 0, 0, 0, 0, 0, 0, 0, 100])) for day in (1, 2, 3)]


class UKRevenue(unittest.TestCase):
    def test_missing_baseline_has_explicit_unverified_fallback_only(self):
        class Cursor:
            def execute(self,q):raise RuntimeError(self.error)
            def close(self):pass
        class Conn:
            def cursor(self):return cursor
        cursor=Cursor()
        with patch.object(uk_revenue,'reporting_status',return_value={'warnings':['unverified']}) as fallback:
            cursor.error='DELTA_TABLE_NOT_FOUND'
            self.assertEqual(uk_revenue.publication_status(Conn()),{'warnings':['unverified']})
            self.assertEqual(fallback.call_count,1)
            for error in ('timeout','permission denied'):
                cursor.error=error
                with self.assertRaises(RuntimeError):uk_revenue.publication_status(Conn())
            self.assertEqual(fallback.call_count,1)

    def test_reporting_fallback_checks_quality_and_fingerprints_amounts(self):
        row=[dt.date(2026,11,1),dt.datetime(2026,12,2),dt.datetime(2026,12,2),2,2,2,0,3,3,2,100,10]
        class Conn:
            def cursor(self):return self
            def execute(self,q):self.sql=q
            def fetchmany(self,n):return self.rows
            def close(self):pass
        c=Conn();c.rows=[row]
        result=uk_revenue.reporting_status(c)
        self.assertIn('unverified',result['warnings'][0]);self.assertIn('GROUP BY cal_dt',c.sql)
        c.rows=[row[:-1]+[11]]
        self.assertNotEqual(result,uk_revenue.reporting_status(c))
        for key,value in [(2,dt.datetime(2026,12,1)),(4,1),(5,1),(6,1),(8,0)]:
            bad=row.copy();bad[key]=value;c.rows=[bad]
            with self.subTest(key=key),self.assertRaises(ValueError):uk_revenue.reporting_status(c)

    def test_rolling_publication_keeps_valid_historical_timestamps(self):
        result = uk_revenue.validate(baseline())
        self.assertNotEqual(result['runs']['2025-01-01'], result['runs']['2025-01-02'])
        self.assertEqual(result['warnings'], [])

    def test_rejects_missing_duplicate_unfinished_dates_and_bad_fx(self):
        for mutation in ('gap', 'duplicate', 'building', 'stamp', 'site', 'range', 'fx', 'nullmoney'):
            rows = baseline()
            if mutation=='gap': rows.pop(1)
            if mutation=='duplicate': rows.append(rows[0])
            if mutation=='building': rows[1]['build_status']='BUILDING'
            if mutation=='stamp': rows[1]['run_ts']=None
            if mutation=='site': rows[1]['item_site_id']=0
            if mutation=='range': rows[1]['refresh_start_dt']=dt.date(2025,1,3)
            if mutation=='fx': rows[1]['duplicate_fx_keys']=1
            if mutation=='nullmoney': rows[1]['null_source_amount_rows']=None
            with self.subTest(mutation=mutation), self.assertRaises(ValueError): uk_revenue.validate(rows)

    def test_mapping_diagnostics_warn_without_dropping_known_amounts(self):
        rows=baseline();rows[0]['missing_condition_rows']=2
        result=uk_revenue.validate(rows)
        self.assertEqual(len(result['runs']),3)
        self.assertIn('missing_condition_rows',result['warnings'][0])

    def test_uk_fee_query_sums_independently_and_keeps_unknown_amounts(self):
        db=sqlite3.connect(':memory:');db.execute("ATTACH DATABASE ':memory:' AS P_UK_PriceChange_T")
        db.create_aggregate('collect_set',1,CollectSet);db.create_function('to_json',1,lambda x:x)
        db.create_function('unhex',1,bytes.fromhex);db.create_function('decode',2,lambda x,e:x.decode(e))
        cols=server.DIMENSIONS+['asp_buckets_usd','cal_dt',*server.FEE_FIELDS,'null_converted_amount_rows','revenue_refreshed_at']
        table='P_UK_PriceChange_T.uk_price_change_tracker_rvnu_daily_v001'
        db.execute('CREATE TABLE '+table+' ('+','.join(c+' '+('REAL' if c in server.FEE_FIELDS or c=='null_converted_amount_rows' else 'TEXT') for c in cols)+')')
        for date,sp,gross,credit,bad in [('2026-11-01','1',10,2,0),('2026-11-01','0',20,-1,0),('2026-11-01','0',30,None,0),('2026-11-02','0',90,1,1)]:
            row={d:'x' for d in server.DIMENSIONS};row.update(cal_dt=date,sp_flag=sp,asp_buckets_usd='02:10$-100$',fvf_var_g=gross,fvf_var_c=credit,null_converted_amount_rows=bad,revenue_refreshed_at='run')
            db.execute('INSERT INTO '+table+' VALUES ('+','.join('?' for _ in cols)+')',[row.get(k) for k in cols])
        q=server.queries('2026-11-01','2026-11-02',['sp_flag','asp_buckets'],control={'sp_flag':['1']},include_revenue=True,site='UK')[2]
        q=re.sub(r"DATE ('[^']*')",r'\1',q).replace('AS STRING','AS TEXT')
        c=db.execute(q);rows=[dict(zip([x[0] for x in c.description],r)) for r in c]
        comparison=next(r for r in rows if r['cal_dt']=='2026-11-01' and r['__cohort']=='comparison')
        self.assertEqual(comparison['fvf_var_g'],50);self.assertEqual(comparison['fvf_var_c'],-1)
        self.assertIsNone(next(r for r in rows if r['cal_dt']=='2026-11-02')['fvf_var_g'])
        self.assertNotIn('JOIN',q);self.assertIn('gmv_suppressed_transaction_count',server.queries('2026-11-01','2026-11-02',include_revenue=True,site='UK')[0])
        db.close()

    def test_date_specific_daily_run_must_match_baseline_and_fail_only_revenue(self):
        stamp=dt.datetime(2025,1,5)
        class Cursor:
            def execute(self,q):
                self.revenue='rvnu_daily' in q
                self.description=[(c,) for c in ['cal_dt','__run_min','__run_max','fvf_var_g','fvf_var_c','null_converted_amount_rows']]
            def fetchmany(self,n):return [(dt.date(2025,1,2),stamp,stamp,10,1,0)] if self.revenue else []
            def close(self):pass
        class Conn:
            def cursor(self):return Cursor()
            def close(self):pass
        with patch.object(server,'connect',return_value=Conn()),patch.object(server,'uk_publication_status',return_value='metrics'):
            for valid in (True,False):
                status=uk_revenue.validate(baseline())
                if not valid:status['runs']['2025-01-02']='wrong'
                with patch.object(server,'revenue_status',return_value=status):
                    result=server.fetch_data('2025-01-02','2025-01-02',site='UK')
                self.assertEqual(len(result['revenue']),1 if valid else 0)
                self.assertEqual(bool(result['warnings']),not valid)

if __name__=='__main__':unittest.main()
