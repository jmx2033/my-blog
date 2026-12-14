"""Validate a clean Hugo build with Python 3.11+, without third-party services."""
from collections import Counter
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
import re
import sys
import xml.etree.ElementTree as ET


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = []
        self.refs = []
        self.tags = []
        self.h1 = 0
        self.text = path.read_text(encoding="utf8")
        self.feed(self.text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs))
        if attrs.get("id"):
            self.ids.append(attrs["id"])
        self.h1 += tag == "h1"
        for key in ("href", "src", "data-src", "poster"):
            if attrs.get(key):
                self.refs.append(attrs[key])


def check(root):
    pages = {p: Page(p) for p in root.rglob("*.html")}
    assert pages, "No HTML pages"
    sitemap = ET.parse(root / "sitemap.xml")
    urls = [node.text for node in sitemap.findall(".//{*}loc")]
    assert len(urls) == len(set(urls)), "Duplicate sitemap URLs"
    origin = urlsplit(urls[0]).netloc
    refs = 0
    for path, page in pages.items():
        name = str(path.relative_to(root))
        assert page.h1 == 1, (name, "h1", page.h1)
        assert not [key for key, n in Counter(page.ids).items() if n > 1], (name, "duplicate ids")
        relative = "/" + path.relative_to(root).as_posix()
        for value in page.refs:
            url = urlsplit(urljoin("https://" + origin + relative, value))
            if url.scheme not in ("http", "https") or url.netloc != origin:
                continue
            target = root / unquote(url.path).lstrip("/")
            if target.is_dir():
                target /= "index.html"
            assert target.is_file(), (name, "missing", value)
            if url.fragment and target.suffix == ".html":
                assert unquote(url.fragment) in pages[target].ids, (name, "missing anchor", value)
            refs += 1
        if "postArticle" in page.ids:
            assert "预计阅读" in page.text and "readingProgress" in page.ids, (name, "reading tools")
            assert page.text.index('<main') < page.text.index('<aside'), (name, "reading order")
            headings = sum(tag in ("h2", "h3") and bool(a.get("id")) for tag, a in page.tags)
            if headings >= 3:
                assert "articleTOC" in page.ids, (name, "missing TOC")
    assets = list((root / "css").glob("*.css")) + list((root / "js").glob("*.js"))
    assert assets, "No bundled assets"
    for asset in assets:
        digest = sha256(asset.read_bytes()).hexdigest()
        assert digest in asset.name, (asset.name, "fingerprint mismatch")
    rss = ET.parse(root / "index.xml")
    links = [el.text for el in rss.findall("channel/item/link")]
    assert len(links) == len(set(links)) and links, "RSS empty or duplicate"
    for url in links + urls:
        target = root / unquote(urlsplit(url).path).lstrip("/")
        if target.is_dir():
            target /= "index.html"
        assert target.is_file(), ("feed/sitemap", url)
    home = pages[root / "index.html"]
    for url in links:
        assert urlsplit(url).path in home.text, ("article missing from home", url)
    search = next(a for _, a in home.tags if a.get("id") == "searchPanel")
    import json
    index_path = root / search["data-index"].lstrip("/")
    index = json.loads(index_path.read_text("utf8"))
    assert sha256(index_path.read_bytes()).hexdigest() in index_path.name, "Search fingerprint"
    assert {p["url"] for p in index} == {urlsplit(url).path for url in links}, "Search index coverage"
    assert all(p["content"] and p["title"] for p in index), "Search content missing"
    assert not (root / "images/bg6.png").exists(), "Unreferenced source image published"
    preloads = [a for t, a in home.tags if t == "link" and a.get("rel") == "preload" and a.get("as") == "image"]
    cover = next(a for _, a in home.tags if a.get("class") == "site-cover-bg")
    assert len(preloads) == 2 and all(a["href"] in cover["style"] for a in preloads), "Cover mapping mismatch"
    print(f"PASS {len(pages)} HTML pages, {refs} local references, {len(assets)} fingerprints, {len(links)} RSS articles, {len(urls)} sitemap URLs")


if __name__ == "__main__":
    check(Path(sys.argv[1]).resolve())
