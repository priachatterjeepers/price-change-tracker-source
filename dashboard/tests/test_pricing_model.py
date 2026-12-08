import copy
import sys
import unittest
from pathlib import Path
from unittest.mock import patch, Mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import pricing_model_api as api
import hosted_api

def fixture():
    return dict(week_start='2026-10-05',first_sale_date='2026-10-05',last_sale_date='2026-10-11',pricing_category_id=1,
                pricing_category_ag='A',fc_status='FC',store_flag=1,item_condition='New',asp_bucket_id=2,
                sold_items=2,source_si=2,modeled_gmv_usd=100,priced_gmv_usd=80,old_variable_fvf_usd=8,
                proposed_variable_fvf_usd=12,unchanged_variable_schedule_gmv_usd=0,
                html_snapshot_sha256='a'*64,source_sql_sha256='b'*64,built_at='2026-12-02',
                refresh_start_date='2026-10-01',refresh_end_date_exclusive='2026-10-19',
                refresh_data_through_date='2026-10-18',refresh_logic_version='US_WEEKLY_MODELED_FVF_BUILD_v001')

class PricingModel(unittest.TestCase):
    def test_build_output_metadata_sparse_calendar_and_compact_values(self):
        d=api.package([fixture()])
        self.assertEqual(d['source']['status'],'CANDIDATE')
        self.assertEqual(len(d['weeks']),3)
        self.assertEqual(d['weeks'][0][1],'2026-10-01')
        self.assertEqual(d['weeks'][1][3][0][6:],[2,2,100,80,8,12,0])
        self.assertEqual(len(d['source']['missingWeeks']),2)
        self.assertNotIn('workbookGrains',d)

    def test_sunday_calendar_and_partial_first_week(self):
        for site in ['US', 'UK']:
            row = fixture() if site == 'US' else self.uk_fixture()
            row.update(week_start='2026-10-04', first_sale_date='2026-10-04', last_sale_date='2026-10-10',
                       refresh_end_date_exclusive='2026-10-18', refresh_data_through_date='2026-10-17')
            data = api.package([row], site)
            self.assertEqual(data['source']['weekBasis'], 'Sunday–Saturday')
            self.assertEqual(data['weeks'][0][:3], ['2026-09-27','2026-10-01','2026-10-03'])
            self.assertEqual(data['weeks'][1][:3], ['2026-10-04','2026-10-04','2026-10-10'])
            self.assertEqual(data['weeks'][1][3][0][6:], [2,2,100,80,8,12,0])

    def test_legacy_and_mixed_calendars(self):
        self.assertIn('legacy',api.package([fixture()])['source']['weekBasis'])
        row={**fixture(), 'week_start':'2026-10-04', 'pricing_category_id':2}
        with self.assertRaisesRegex(ValueError,'Mixed or unsupported'):
            api.package([fixture(), row])

    def test_old_candidate_metadata_is_explicit_not_fabricated(self):
        r=fixture()
        for k in api.OPTIONAL:r.pop(k)
        result=api.package([r])
        self.assertEqual(result['source']['start'],'2026-10-05')
        self.assertIn('Observed coverage',result['source']['windowBasis'])

    def test_rejects_duplicate_mixed_versions_and_invalid_money(self):
        for case in ['duplicate','hash','window','date','nan','timestamp']:
            r=fixture();s=copy.deepcopy(r);s['pricing_category_id']=2
            if case=='duplicate':s['pricing_category_id']=1
            if case=='hash':s['source_sql_sha256']='c'*64
            if case=='window':s['refresh_start_date']='2026-10-02'
            if case=='date':s['week_start']='2026-11-02'
            if case=='nan':s['old_variable_fvf_usd']=float('nan')
            if case=='timestamp':s['built_at']='different'
            with self.subTest(case=case),self.assertRaises(ValueError):api.package([r,s])

    def test_nulls_tracked_separately_from_available_amounts(self):
        r=fixture();r['old_variable_fvf_usd']=None;r['priced_gmv_usd']=0
        d=api.package([r]);self.assertEqual(d['source']['nullCounts']['old_variable_fvf_usd'],1)
        self.assertEqual(d['weeks'][1][3][0][10],0)

    def test_hosted_contract_rejects_any_external_query_settings(self):
        self.assertEqual(hosted_api.request_arguments('/api/pricing-model',''),{'site':'US'})
        self.assertEqual(hosted_api.request_arguments('/api/pricing-model','site=UK'),{'site':'UK'})
        for query in ['site=DE','site=','site=UK&site=US','table=foo','sql=SELECT+1','start=2026-01-01']:
            with self.assertRaises(ValueError):hosted_api.request_arguments('/api/pricing-model',query)

    def test_failed_connection_releases_shared_lock(self):
        with patch.object(api.server,'connect',side_effect=RuntimeError('failure')):
            with self.assertRaises(RuntimeError):api.fetch()
        self.assertFalse(api.server.LOCK.locked())


    def uk_fixture(self):
        return {**fixture(), 'html_snapshot_sha256':None,
                'reference_us_sql_sha256':'c'*64, 'threshold_source_sha256':'d'*64,
                'rate_card_source':'P_UK_PriceChange_T.uk_pricing_rate_card_leaf_v001',
                'validation_status':'UNVALIDATED', 'refresh_logic_version':'UK_WEEKLY_MODELED_FVF_BUILD_v001',
                'unpriced_fee_grain_count':2, 'conflicting_card_grain_count':1}

    def test_uk_has_own_provenance_and_common_priced_amounts(self):
        d=api.package([self.uk_fixture()], 'UK')
        self.assertEqual(d['site'],'UK')
        self.assertEqual(d['source']['table'],'P_UK_PriceChange_T.uk_weekly_modeled_fvf_candidate_v001')
        self.assertEqual(d['source']['validationStatus'],'UNVALIDATED')
        self.assertEqual(d['weeks'][1][3][0][6:],[2,2,100,80,8,12,0])
        self.assertEqual(d['source']['diagnostics']['unpriced_fee_grain_count'],2)
        self.assertNotIn('Exact agreement with the corrected reference HTML',d['source']['warning'])

    def test_uk_rejects_mixed_or_missing_metadata_and_unpaired_fees(self):
        for field,value in [('threshold_source_sha256',None),('source_sql_sha256',None),
                ('reference_us_sql_sha256','bad'),('rate_card_source',api.TABLE),
                ('html_snapshot_sha256','a'*64),('refresh_logic_version','US_WEEKLY_MODELED_FVF_BUILD_v001'),
                ('validation_status','READY'),('built_at',None),('refresh_start_date',None),
                ('first_sale_date','2026-09-30'),('last_sale_date','2026-10-12'),
                ('old_variable_fvf_usd',None),('proposed_variable_fvf_usd',None),
                ('unpriced_fee_grain_count',-1)]:
            row={**self.uk_fixture(),field:value}
            with self.subTest(field=field),self.assertRaises(ValueError):api.package([row],'UK')
        row=self.uk_fixture();other={**row,'pricing_category_id':2,'threshold_source_sha256':'e'*64}
        with self.assertRaises(ValueError):api.package([row,other],'UK')

    def test_uk_unpriced_is_not_zero_rate_and_explicit_zero_is_preserved(self):
        row=self.uk_fixture();row.update(priced_gmv_usd=0,old_variable_fvf_usd=None,proposed_variable_fvf_usd=None)
        data=api.package([row],'UK')
        self.assertEqual(data['source']['nullCounts']['proposed_variable_fvf_usd'],1)
        self.assertEqual(data['weeks'][1][3][0][9:12],[0,0,0])
        row.update(priced_gmv_usd=80,old_variable_fvf_usd=8,proposed_variable_fvf_usd=0)
        self.assertEqual(api.package([row],'UK')['source']['nullCounts']['proposed_variable_fvf_usd'],0)

    def test_fetch_uses_only_selected_candidate_and_releases_connection(self):
        for site in ['US','UK']:
            row=fixture() if site=='US' else self.uk_fixture()
            cur=Mock();cur.description=[(key,) for key in row]
            conn=Mock();conn.cursor.return_value=cur
            with patch.object(api.server,'connect',return_value=conn),patch.object(api,'read',return_value=[row]) as read:
                self.assertEqual(api.fetch(site)['site'],site)
                self.assertIn('FROM '+api.table_for(site),read.call_args.args[1])
                self.assertNotIn('rate_schedule_audit',read.call_args.args[1])
            cur.close.assert_called_once();conn.close.assert_called_once()
            self.assertFalse(api.server.LOCK.locked())
        with patch.object(api.server,'connect') as connect:
            with self.assertRaises(ValueError):api.fetch('UK;DROP TABLE x')
            connect.assert_not_called()

if __name__=='__main__':unittest.main()
