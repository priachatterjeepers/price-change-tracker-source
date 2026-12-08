import sys
from pathlib import Path
import unittest
import sqlite3
import json
import re
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server

class CollectSet:
 def __init__(self): self.values=set()
 def step(self,value): self.values.add(value)
 def finalize(self): return json.dumps(sorted(self.values))

class Queries(unittest.TestCase):
 def test_reads_only_two_existing_facts_without_result_limit(self):
  qs=server.queries('2026-10-01','2026-10-30',server.DIMENSIONS)
  self.assertEqual(len(qs),2)
  for q in qs:
   self.assertTrue(q.startswith('SELECT'))
   self.assertIn('P_US_UK_PriceChange_T.',q)
   self.assertIn("DATE '2025-10-01'",q)
   self.assertNotIn('LIMIT',q)
   self.assertNotIn('GROUP BY ALL',q)
   self.assertIn("GROUP BY cal_dt, 'comparison'",q)
 def test_invalid_and_overlong_dates(self):
  for start,end in [("2026-01-01'; DROP TABLE x",'2026-01-02'),('2026-02-30','2026-03-01'),('2026-01-03','2026-01-02'),('2010-01-01','2026-01-01')]:
   with self.assertRaises(ValueError):server.queries(start,end)
 def test_dimensions_and_rules_are_allowlisted(self):
  for dims in [[],['gmv; DROP TABLE x'],['sp_flag','sp_flag']]:
   with self.assertRaises(ValueError):server.queries('2026-01-01','2026-01-02',dims)
  for rules in [{'bad_column':['x']},{'sp_flag':'1'},{'sp_flag':[1]}]:
   with self.assertRaises(ValueError):server.rule_sql(rules,['sp_flag'])
  self.assertNotIn("x'); DROP",server.rule_sql({'sp_flag':["x'); DROP \\ '你好"]},['sp_flag']))
 def test_multi_year_range_allowed_without_duplicate_windows(self):
  q=server.queries('2025-01-01','2026-11-19')[0]
  self.assertIn("DATE '2025-01-01'",q)
  self.assertIn("DATE '2024-01-01'",q)
  self.assertNotIn('UNION ALL',q)
  self.assertLess(server.MAX_RESULT_ROWS,100000)
 def test_leap_day(self):
  self.assertIn("DATE '2023-02-28'",server.queries('2024-02-29','2024-03-01')[0])
 def test_revenue_query_aliases_usd_and_preserves_absence_vs_unknown(self):
  db=sqlite3.connect(':memory:');db.execute("ATTACH DATABASE ':memory:' AS P_US_UK_PriceChange_T")
  db.create_aggregate('collect_set',1,CollectSet);db.create_function('to_json',1,lambda x:x)
  db.create_function('unhex',1,lambda x:bytes.fromhex(x));db.create_function('decode',2,lambda x,e:x.decode(e))
  cols=server.DIMENSIONS+['asp_buckets_usd','cal_dt']+server.FEE_FIELDS+['null_converted_amount_rows','revenue_refreshed_at']
  db.execute('CREATE TABLE P_US_UK_PriceChange_T.us_price_change_tracker_rvnu_daily_v002 ('+','.join(c+' '+('REAL' if c in server.FEE_FIELDS or c=='null_converted_amount_rows' else 'TEXT') for c in cols)+')')
  for date,g,c,unknown in [('2026-01-01',10,None,0),('2026-01-01',20,2,0),('2026-01-02',100,1,1)]:
   row={d:'x' for d in server.DIMENSIONS};row.update(cal_dt=date,asp_buckets='LOCAL',asp_buckets_usd='USD',fvf_var_g=g,fvf_var_c=c,pl_g=g*2,pl_c=c,insertion_g=g*3,insertion_c=c,feature_g=g*4,feature_c=c,null_converted_amount_rows=unknown,revenue_refreshed_at='same')
   db.execute('INSERT INTO P_US_UK_PriceChange_T.us_price_change_tracker_rvnu_daily_v002 VALUES ('+','.join('?' for _ in cols)+')',[row.get(k) for k in cols])
  q=server.queries('2026-01-01','2026-01-02',['asp_buckets'],{'asp_buckets':['USD']},include_revenue=True)[2]
  q=re.sub(r"DATE ('[^']*')",r'\1',q).replace('AS STRING','AS TEXT')
  cur=db.execute(q);rows=[dict(zip([c[0] for c in cur.description],r)) for r in cur]
  self.assertEqual(len(rows),2);self.assertEqual(rows[0]['fvf_var_g'],30);self.assertEqual(rows[0]['fvf_var_c'],2)
  self.assertIsNone(rows[1]['fvf_var_g']);self.assertEqual(server.FEE_FIELDS,['fvf_var_g','fvf_var_c']);self.assertNotIn('fvf_g',rows[0]);db.close()
 def test_revenue_publication_check_rejects_mixed_runs_and_bad_money(self):
  import datetime as dt
  good=[dt.datetime(2026,11,23),dt.datetime(2026,11,23),'COMPLETE','COMPLETE',dt.date(2025,1,1),dt.date(2025,1,2),4,4,0]
  class Conn:
   def cursor(self):return self
   def execute(self,sql):self.sql=sql
   def fetchone(self):return self.row
   def close(self):pass
  c=Conn();c.row=good;self.assertEqual(server.revenue_status(c),str(good[0]))
  self.assertIn('bucket_conflict_rows',c.sql);self.assertIn('revenue_qc_baseline_v002',c.sql)
  for index,value in [(1,dt.datetime(2026,11,22)),(2,'BUILDING'),(6,3),(8,1)]:
   c.row=good.copy();c.row[index]=value
   with self.assertRaises(ValueError):server.revenue_status(c)
  c.row=good.copy();c.row[2]=c.row[3]='BUILDING'
  with self.assertRaisesRegex(ValueError,'BUILDING.*unfinished'):
   server.revenue_status(c)
 def test_unfinished_us_revenue_keeps_sales_and_reports_unavailability(self):
  class Cursor:
   description=[('cal_dt',),('gmv',)]
   def execute(self,q):self.sql=q
   def fetchmany(self,n):return [('2026-11-01',100)]
   def close(self):pass
  class Conn:
   def cursor(self):return Cursor()
   def close(self):pass
  with patch.object(server,'connect',return_value=Conn()),patch.object(server,'revenue_status',side_effect=ValueError('US revenue publication is not complete (BUILDING).')):
   result=server.fetch_data('2026-11-01','2026-11-30',site='US')
  self.assertEqual(len(result['sales']),1)
  self.assertEqual(len(result['listings']),1)
  self.assertEqual(result['revenue'],[])
  self.assertFalse(result['revenue_available'])
  self.assertIn('BUILDING',result['warnings'][0])
 def test_query_semantics_and_control_conservation(self):
  db=sqlite3.connect(':memory:')
  db.execute("ATTACH DATABASE ':memory:' AS P_US_UK_PriceChange_T")
  db.create_aggregate('collect_set',1,CollectSet)
  db.create_function('to_json',1,lambda x:x)
  db.create_function('unhex',1,lambda x:bytes.fromhex(x))
  db.create_function('decode',2,lambda x,encoding:x.decode(encoding))
  db.execute('CREATE TABLE P_US_UK_PriceChange_T.us_price_change_tracker_trxn_daily_v004 (cal_dt TEXT,category_group TEXT,sp_flag TEXT,gmv REAL,si REAL)')
  db.executemany('INSERT INTO P_US_UK_PriceChange_T.us_price_change_tracker_trxn_daily_v004 VALUES (?,?,?,?,?)',[
   ('2026-01-01','A','1',10,1),('2026-01-01','A','0',20,2),('2026-01-01','B','1',30,3),('2026-01-02',None,'1',None,1)])
  def run(filters=None,control=None):
   sql=server.queries('2026-01-01','2026-01-02',['category_group','sp_flag'],filters,control)[0]
   sql=re.sub(r"DATE ('[^']*')",r'\1',sql).replace('AS STRING','AS TEXT')
   cursor=db.execute(sql)
   return [dict(zip([c[0] for c in cursor.description],r)) for r in cursor]
  all_rows=run();self.assertEqual(len(all_rows),2);self.assertEqual(all_rows[0]['gmv'],60)
  self.assertIsNone(all_rows[1]['gmv'])
  grouped=run(control={'category_group':['A'],'sp_flag':['1']})
  first={r['__cohort']:r['gmv'] for r in grouped if r['cal_dt']=='2026-01-01'}
  self.assertEqual(first,{'control':10,'comparison':50})
  self.assertEqual(run({'category_group':['A','B'],'sp_flag':['1']})[0]['gmv'],40)
  self.assertEqual(len(run({'category_group':['(Unknown)']})),1)
  db.close()
 def test_error_classification_does_not_expose_secrets(self):
  self.assertIn('result limit',server.query_error(Exception('Limit cannot exceed threshold 100000')))
  self.assertIn('timed out',server.query_error(Exception('query timeout')))
  self.assertNotIn('private-token',server.query_error(Exception('token=private-token')))
 def test_cross_site_navigation_allows_shell_but_never_data(self):
  class Request:
   def send(self,status,*args):self.status=status
  for host,path,expected in [('localhost:8090','/',200),('localhost:8090','/api/metrics',403),('localhost:8090','/healthz',403),('evil.example','/',403)]:
   request=Request();request.headers={'Host':host,'Sec-Fetch-Site':'cross-site'};request.path=path
   server.Handler.do_GET(request);self.assertEqual(request.status,expected)
if __name__=='__main__':unittest.main()
