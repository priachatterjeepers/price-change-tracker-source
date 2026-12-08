import datetime as dt
import json
import re
import sqlite3
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
from test_server import CollectSet

class Sites(unittest.TestCase):
 def test_source_routing_and_revenue_capability(self):
  uk=server.queries('2026-10-01','2026-10-31',server.DIMENSIONS,include_revenue=True,site='UK')
  self.assertEqual(len(uk),3)
  for q in uk:
   self.assertIn('P_UK_PriceChange_T.uk_price_change_tracker_',q)
   self.assertNotIn('P_US_UK',q)
   for d in server.DIMENSIONS:self.assertIn('__options_'+d,q)
  self.assertIn('trxn_daily_v001',uk[0]);self.assertIn('listing_date_base_v001',uk[1]);self.assertIn('rvnu_daily_v001',uk[2]);self.assertIn('asp_buckets_usd AS asp_buckets',uk[2])
  us=server.queries('2026-10-01','2026-10-31',include_revenue=True,site='US')
  self.assertEqual(len(us),3);self.assertIn('trxn_daily_v004',us[0]);self.assertIn('rvnu_daily_v002',us[2])
  for value in ['DE','uk',None,"UK'; DROP TABLE x"]:
   with patch.object(server,'connect',side_effect=AssertionError('must reject before connection')):
    with self.assertRaises(ValueError):server.fetch_data('2026-10-01','2026-10-31',site=value)
 def test_uk_fact_aggregation_and_control_use_only_uk_tables(self):
  db=sqlite3.connect(':memory:');db.execute("ATTACH DATABASE ':memory:' AS P_UK_PriceChange_T")
  db.create_aggregate('collect_set',1,CollectSet);db.create_function('to_json',1,lambda x:x)
  db.create_function('unhex',1,lambda x:bytes.fromhex(x));db.create_function('decode',2,lambda x,e:x.decode(e))
  db.execute('CREATE TABLE P_UK_PriceChange_T.uk_price_change_tracker_trxn_daily_v001 (cal_dt TEXT,category_group TEXT,gmv REAL,si REAL)')
  db.execute('CREATE TABLE P_UK_PriceChange_T.uk_price_change_tracker_listing_date_base_v001 (cal_dt TEXT,category_group TEXT,item_count REAL,new_item_count REAL,ended_item_count REAL,item_price_sum REAL,priced_item_count REAL)')
  db.executemany('INSERT INTO P_UK_PriceChange_T.uk_price_change_tracker_trxn_daily_v001 VALUES (?,?,?,?)', [('2026-10-01','A',100,2),('2026-10-01','B',300,3),('2025-10-01','A',80,2)])
  db.executemany('INSERT INTO P_UK_PriceChange_T.uk_price_change_tracker_listing_date_base_v001 VALUES (?,?,?,?,?,?,?)', [('2026-10-01','A',10,2,1,500,10),('2026-10-01','B',20,4,3,1600,20)])
  sqls=server.queries('2026-10-01','2026-10-01',['category_group'],control={'category_group':['A']},site='UK')
  results=[]
  for q in sqls:
   q=re.sub(r"DATE ('[^']*')",r'\1',q).replace('AS STRING','AS TEXT')
   c=db.execute(q);results.append([dict(zip([x[0] for x in c.description],r)) for r in c])
  sales={r['__cohort']:r for r in results[0] if r['cal_dt']=='2026-10-01'}
  self.assertEqual(sales['control']['gmv'],100);self.assertEqual(sales['comparison']['gmv'],300)
  listings={r['__cohort']:r for r in results[1]}
  self.assertEqual(listings['control']['item_count'],10);self.assertEqual(listings['comparison']['new_item_count'],4)
  db.close()
 def test_uk_publication_guard(self):
  class Conn:
   def cursor(self):return self
   def execute(self,q):self.sql=q
   def fetchmany(self,n):return self.rows[:n]
   def close(self):pass
  c=Conn();stamp=dt.datetime(2026,11,27)
  c.rows=[(stamp,'BUILD_COMPLETE_UNVERIFIED')];self.assertEqual(server.uk_publication_status(c),str(stamp))
  for rows in [[],[(stamp,'BUILDING')],[(stamp,'INCOMPLETE_BATCH_HORIZON')],[(None,'BUILD_COMPLETE_UNVERIFIED')],[(stamp,'BUILD_COMPLETE_UNVERIFIED')]*2]:
   c.rows=rows
   with self.assertRaises(ValueError):server.uk_publication_status(c)
 def test_uk_fetch_reads_uk_revenue_and_has_site_metadata(self):
  class Cursor:
   description=[('cal_dt',),('gmv',)]
   def execute(self,q):self.sql=q
   def fetchmany(self,n):return []
   def close(self):pass
  class Conn:
   def cursor(self):return Cursor()
   def close(self):pass
  with patch.object(server,'connect',return_value=Conn()),patch.object(server,'uk_publication_status',return_value='run'),patch.object(server,'revenue_status',return_value={'runs':{},'warnings':[]}) as revenue_status:
   data=server.fetch_data('2026-10-01','2026-10-31',site='UK')
   self.assertEqual(data['site'],'UK');self.assertEqual(data['source'],'P_UK_PriceChange_T');self.assertTrue(data['revenue_available']);self.assertEqual(data['revenue'],[]);self.assertEqual(revenue_status.call_count,2);self.assertEqual(revenue_status.call_args.args[1],'UK')
  with patch.object(server,'connect',return_value=Conn()),patch.object(server,'uk_publication_status',side_effect=['old','new']):
   with self.assertRaisesRegex(ValueError,'refreshed during'):server.fetch_data('2026-10-01','2026-10-31',site='UK')
