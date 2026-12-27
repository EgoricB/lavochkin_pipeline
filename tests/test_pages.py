import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import unittest

import build_pages_atlas as atlas

DOCS = Path(__file__).resolve().parents[1] / "docs"


class Links(HTMLParser):
    def __init__(self, filename):
        super().__init__()
        self.urls = []
        self.feed((DOCS / filename).read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.urls.append(dict(attrs).get("href"))


class PagesTests(unittest.TestCase):
    def test_navigation(self):
        self.assertIn("atlas/", Links("index.html").urls)
        self.assertIn("../atlas/", Links("catalog/index.html").urls)
        self.assertIn("../atlas/", Links("landing/index.html").urls)
        self.assertIn("../catalog/", Links("atlas/index.html").urls)
        self.assertNotEqual(atlas.TARGET, DOCS / "index.html")

    def test_published_atlas_matches_catalog(self):
        source, seeds, _ = atlas.catalog_data()
        page = (DOCS / "atlas/index.html").read_bytes()
        manifest = json.loads((DOCS / "atlas-build-manifest.json").read_bytes())
        self.assertEqual(hashlib.sha256(page).hexdigest(), manifest["html_sha256"])
        data = json.loads(page.decode().split('id="data">', 1)[1].split("</script>", 1)[0])
        self.assertEqual(data["documents"], source)
        self.assertEqual(seeds, {data["seed"]})
        self.assertEqual(len(data["topics"]), 10)
        self.assertEqual(sum(t["count"] for t in data["topics"]), manifest["modeled"])
