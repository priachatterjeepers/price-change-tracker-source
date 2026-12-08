import copy
import hashlib
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import weekly_modeled_api as api


def fixture():
    row = dict(week_start='2026-10-05', pricing_category_id=10, pricing_category_ag='Example',
               fc_status='FC', store_flag=1, item_condition='New', asp_bucket_id=2,
               sold_items=2, source_si=2, modeled_gmv_usd=100, priced_gmv_usd=80,
               old_variable_fvf_usd=8, proposed_variable_fvf_usd=12,
               unchanged_variable_schedule_gmv_usd=0)
    meta = dict(dimensions=[['10'], ['Example'], ['1'], ['1'], ['1'], ['2']],
                week_calendar=[['2026-10-05', '2026-10-05', '2026-10-11'],
                               ['2026-10-12', '2026-10-12', '2026-10-18']])
    raw = json.dumps(meta)
    m = dict(reference_metadata_json=raw, reference_metadata_sha256=hashlib.sha256(raw.encode()).hexdigest(),
             report_row_count=1, benchmark_row_count=1, week_count=2,
             validated_totals_json=json.dumps({k: row[k] for k in api.FIELDS}),
             publication_status='READY', html_snapshot_sha256='a'*64, source_sql_sha256='b'*64,
             published_at='2026-12-02', weekly_data_basis='VALIDATED', benchmark_data_basis='FIXED_REFERENCE')
    b = dict(row, workbook_row_id=1, reference_modeled_gmv_usd=200, reference_proposed_variable_fvf_usd=26)
    return m, [row], [b]


class WeeklyModel(unittest.TestCase):
    def test_preserves_sparse_calendar_common_base_and_reference(self):
        data = api.pack(*fixture())
        r = data['weeks'][0][3][0]
        self.assertEqual(r[6:], [2, 2, 100, 80, 8, 12, 0])
        self.assertEqual(r[10]/r[9], .10)
        self.assertEqual(r[11]/r[9], .15)
        self.assertEqual(data['weeks'][1][3], [])
        self.assertEqual(data['workbookGrains'][0][-2:], [200, 26])

    def test_rejects_corrupt_incomplete_or_duplicate_publication(self):
        for variant in ('hash', 'amount', 'count', 'duplicate', 'week', 'dimension', 'nonfinite'):
            m, rows, b = fixture()
            if variant == 'hash': m['reference_metadata_sha256'] = 'x'
            if variant == 'amount': rows[0]['old_variable_fvf_usd'] = 9
            if variant == 'count': m['report_row_count'] = 2
            if variant == 'duplicate': rows.append(copy.deepcopy(rows[0])); m['report_row_count'] = 2
            if variant == 'week': rows[0]['week_start'] = '2027-01-04'
            if variant == 'dimension': rows[0]['pricing_category_id'] = 99
            if variant == 'nonfinite': rows[0]['modeled_gmv_usd'] = float('inf')
            with self.subTest(variant=variant), self.assertRaises(api.PublicationUnavailable):
                api.pack(m, rows, b)

    def test_no_candidate_fallback_and_lock_released(self):
        class Cursor:
            def close(self): pass
        class Conn:
            def cursor(self): return Cursor()
            def close(self): pass
        with patch.object(api.server, 'connect', return_value=Conn()), patch.object(api, 'manifest', side_effect=api.PublicationUnavailable(api.NOT_READY)), patch.object(api, 'read') as read:
            with self.assertRaises(api.PublicationUnavailable): api.fetch()
            read.assert_not_called()
            self.assertFalse(api.server.LOCK.locked())

    def test_refresh_during_fetch_rejected(self):
        m, rows, b = fixture()
        class Cursor:
            def close(self): pass
        class Conn:
            def cursor(self): return Cursor()
            def close(self): pass
        with patch.object(api.server, 'connect', return_value=Conn()), patch.object(api, 'manifest', side_effect=[m, dict(m, published_at='changed')]), patch.object(api, 'read', side_effect=[rows, b]):
            with self.assertRaisesRegex(api.PublicationUnavailable, 'changed while loading'): api.fetch()
            self.assertFalse(api.server.LOCK.locked())


if __name__ == '__main__':
    unittest.main()
