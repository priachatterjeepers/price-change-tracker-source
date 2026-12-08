"""Verify deck completeness and the local asset boundary without querying HDM."""
import json
from pathlib import Path
import struct
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import server


class ImpactDeck(unittest.TestCase):
    def test_all_slides_have_unique_targets_and_valid_images(self):
        source = (ROOT / 'impact-deck-data.js').read_text()
        deck = json.loads(source.split('window.IMPACT_DECK=', 1)[1].strip().removesuffix(';'))
        self.assertEqual(deck['site'], 'US')
        self.assertEqual(len(deck['slides']), 29)
        self.assertEqual(len({s['id'] for s in deck['slides']}), 29)
        self.assertEqual(deck['slides'][0]['id'], 'h3487babbafd3ea06_0_0')
        self.assertEqual(deck['slides'][-1]['id'], 'h3487babbafd3ea06_0_3332')
        sections = {}
        for slide in deck['slides']:
            sections[slide['section']] = sections.get(slide['section'], 0) + 1
            self.assertTrue(slide['title'])
            self.assertTrue(slide['text'])
            self.assertEqual(server.ASSETS['/' + slide['image']], (slide['image'], 'image/png'))
            image = (ROOT / slide['image']).read_bytes()
            self.assertEqual(image[:8], b'\x89PNG\r\n\x1a\n')
            self.assertEqual(struct.unpack('>II', image[16:24]), (1600, 900))
        self.assertEqual(sections, {'Opportunity': 4, 'Launch validation': 4,
                                   'Monthly performance': 10, 'Elasticity': 8, 'Appendix': 3})

    def test_only_display_assets_are_served(self):
        for path in ['/impact-deck-source/raw-template.json',
                     '/impact-deck-source/renders/presentation.pdf',
                     '/impact-slides/slide-30.png', '/impact-slides/../server.py']:
            self.assertNotIn(path, server.ASSETS)
        for name in ['impact-deck-data', 'impact-deck']:
            self.assertEqual(server.ASSETS[f'/{name}.js'][1], 'text/javascript')
