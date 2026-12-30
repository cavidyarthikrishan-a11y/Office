#!/usr/bin/env python3
"""Static, HTTP, MIME, integrity, SEO, and internal link verifier."""
import hashlib
import html.parser
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
import zipfile

BASE = "http://127.0.0.1:4173"
OUT_DIR = r"c:\Users\Dell\Downloads\Web\self-host\public_html"
REF_DIR = r"C:\Users\Dell\.gemini\antigravity\brain\239dcbbb-1ef5-4519-b0a7-6cfaae74c957\scratch\ref\reference"

errors = []
checks = 0


def ok(cond, msg):
    global checks
    checks += 1
    if not cond:
        errors.append(msg)
        print(f"FAIL: {msg}")


class LinkParser(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.h1_count = 0
        self.robots = None
        self.canonical = None
        self.title = ""
        self._in_title = False
        self.has_viewport = False
        self.has_desc = False
        self.lang = None

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if tag == "html":
            self.lang = d.get("lang")
        elif tag == "title":
            self._in_title = True
        elif tag == "h1":
            self.h1_count += 1
        elif tag == "meta":
            name = (d.get("name") or "").lower()
            if name == "robots":
                self.robots = d.get("content")
            elif name == "viewport":
                self.has_viewport = True
            elif name == "description" and d.get("content"):
                self.has_desc = True
        elif tag == "link":
            if d.get("rel") == "canonical":
                self.canonical = d.get("href")
            if d.get("href"):
                self.links.append(d["href"])
        elif tag in ("a",):
            if d.get("href"):
                self.links.append(d["href"])
        elif tag in ("script", "img"):
            if d.get("src"):
                self.links.append(d["src"])

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False

    def handle_data(self, data):
        if self._in_title:
            self.title += data


# 1. Exact SHA-256 preservation of unchanged reference binary/JS/metadata assets
for fn in [
    "accounting-desk.webp",
    "krishan-kant-vidyarthi.webp",
    "pdf-offline.zip",
    "libphonenumber-license.txt",
    "phone-metadata.js",
]:
    h_ref = hashlib.sha256(open(os.path.join(REF_DIR, fn), "rb").read()).hexdigest()
    h_out = hashlib.sha256(open(os.path.join(OUT_DIR, fn), "rb").read()).hexdigest()
    ok(h_ref == h_out, f"Asset hash mismatch for {fn}")

# Ensure built site.css/site.js/tax-calculator.js match web/ source and contain zero owner/CMS code
WEB_DIR = r"c:\Users\Dell\Downloads\Web\web"
for fn in ["site.css", "site.js", "tax-calculator.js"]:
    ok(
        open(os.path.join(WEB_DIR, fn), "rb").read() == open(os.path.join(OUT_DIR, fn), "rb").read(),
        f"Built {fn} does not match web/{fn}",
    )
site_js_txt = open(os.path.join(OUT_DIR, "site.js"), encoding="utf-8").read()
for banned_js in ["/manage", "/__owner", "/projects", "/publications", "if(write)", "#run-checks", "#saved", "vc_session"]:
    ok(banned_js not in site_js_txt, f"site.js contains forbidden CMS/auth string '{banned_js}'")
site_css_txt = open(os.path.join(OUT_DIR, "site.css"), encoding="utf-8").read()
for banned_css in [".editlink", "#saved", ".restore-label"]:
    ok(banned_css not in site_css_txt, f"site.css contains obsolete CMS selector '{banned_css}'")

# 2. pdf-offline.zip internal integrity
with zipfile.ZipFile(os.path.join(OUT_DIR, "pdf-offline.zip")) as zf:
    bad = zf.testzip()
    ok(bad is None, f"pdf-offline.zip CRC failed on {bad}")
    names = set(zf.namelist())
    for expected in ["PDF_TOOL.html", "pdf-lib-LICENSE.txt", "PDF.js-LICENSE.txt", "README.txt"]:
        ok(expected in names, f"Missing {expected} inside pdf-offline.zip")

# 3. Removed owner/CMS files must NOT exist anywhere in web/ or public_html/ or return 200
for priv in ["editor.html", "projects.html", "checks.html", "read.html", "projects.js"]:
    ok(not os.path.exists(os.path.join(WEB_DIR, priv)), f"Removed owner file still in web/: {priv}")
for priv in ["editor.html", "projects.html", "checks.html", "read.html", "projects.js", "tools.json"]:
    ok(not os.path.exists(os.path.join(OUT_DIR, priv)), f"Private file present in public_html: {priv}")
    try:
        urllib.request.urlopen(f"{BASE}/{priv}")
        ok(False, f"Private route {priv} returned 200 instead of 404")
    except urllib.error.HTTPError as e:
        ok(e.code == 404, f"Private route {priv} returned {e.code} instead of 404")

# 4. HTTP 200 + MIME types + headers
mime_checks = [
    ("/", "text/html"),
    ("/index.html", "text/html"),
    ("/site.css", "text/css"),
    ("/site.js", "text/javascript"),
    ("/tax-calculator.js", "text/javascript"),
    ("/phone-metadata.js", "text/javascript"),
    ("/accounting-desk.webp", "image/webp"),
    ("/krishan-kant-vidyarthi.webp", "image/webp"),
    ("/pdf-offline.zip", "application/zip"),
    ("/sitemap.xml", "application/xml"),
    ("/publications.json", "application/json"),
    ("/robots.txt", "text/plain"),
    ("/favicon.svg", "image/svg+xml"),
    ("/favicon.ico", "image/x-icon"),
    ("/libphonenumber-license.txt", "text/plain"),
]
for path, want_mime in mime_checks:
    with urllib.request.urlopen(f"{BASE}{path}") as r:
        ct = r.headers.get("Content-Type", "")
        xr = r.headers.get("X-Robots-Tag", "")
        ok(r.status == 200, f"{path} returned {r.status}")
        ok(want_mime in ct, f"{path} MIME '{ct}' missing '{want_mime}'")

# 5. Custom 404 returns real HTTP 404
try:
    urllib.request.urlopen(f"{BASE}/this-page-does-not-exist.html")
    ok(False, "Missing page returned 200")
except urllib.error.HTTPError as e:
    body = e.read().decode("utf-8", errors="ignore")
    ok(e.code == 404, f"Missing page returned {e.code}")
    ok("Page not found" in body, "404 response body missing 'Page not found'")

# 6. publications.json is an initially empty array
pubs = json.loads(open(os.path.join(OUT_DIR, "publications.json"), encoding="utf-8").read())
ok(pubs == [], "publications.json should initially be []")

# 7. Check robots.txt mode (public launch allows crawling; preview blocks indexing)
robots_txt = open(os.path.join(OUT_DIR, "robots.txt"), encoding="utf-8").read()
is_public = "Allow: /" in robots_txt and "Disallow: /" not in robots_txt
if is_public:
    ok("Sitemap: https://www.vidyarthiandcompany.com/sitemap.xml" in robots_txt, "Public robots.txt missing WWW Sitemap directive")
else:
    ok("Disallow: /" in robots_txt, "Preview robots.txt missing Disallow: /")

# 8. sitemap.xml excludes owner, error, and duplicate URLs
sitemap = open(os.path.join(OUT_DIR, "sitemap.xml"), encoding="utf-8").read()
locs = re.findall(r"<loc>(.*?)</loc>", sitemap)
ok(len(locs) == len(set(locs)), "Duplicate URLs in sitemap.xml")
ok(len(locs) == 23, f"Expected 23 sitemap URLs, got {len(locs)}")
for bad_frag in ["404.html", "editor.html", "projects.html", "checks.html", "read.html", "mode=advance"]:
    ok(all(bad_frag not in u for u in locs), f"Forbidden entry '{bad_frag}' in sitemap.xml")

# 9. Validate every HTML page (SEO, single h1, internal links, prohibited terms)
html_pages = sorted(f for f in os.listdir(OUT_DIR) if f.endswith(".html"))
ok(len(html_pages) == 24, f"Expected 24 public HTML pages, got {len(html_pages)}")
seen_titles = {}
for page in html_pages:
    txt = open(os.path.join(OUT_DIR, page), encoding="utf-8").read()
    parser = LinkParser()
    parser.feed(txt)
    ok(parser.lang == "en", f"{page}: missing lang='en'")
    ok(parser.has_viewport, f"{page}: missing viewport meta")
    ok(parser.has_desc, f"{page}: missing meta description")
    ok(parser.h1_count == 1, f"{page}: expected 1 h1, got {parser.h1_count}")
    if page == "404.html":
        ok(parser.robots == "noindex", f"{page}: 404.html robots meta must remain 'noindex', got '{parser.robots}'")
    elif is_public:
        ok(parser.robots == "index,follow", f"{page}: public robots meta must be 'index,follow', got '{parser.robots}'")
    else:
        ok(parser.robots and "noindex" in parser.robots, f"{page}: preview robots meta should include noindex")
    ok(parser.title.strip() != "", f"{page}: empty title")
    if page != "404.html":
        expected_canon = "https://www.vidyarthiandcompany.com/" if page == "index.html" else f"https://www.vidyarthiandcompany.com/{page}"
        ok(parser.canonical == expected_canon, f"{page}: canonical '{parser.canonical}' != '{expected_canon}'")
    else:
        ok(parser.canonical is None, "404.html should not have a canonical link")
    if page == "tax-calculator.html":
        for og in ("og:title", "og:description", "og:image", "og:url"):
            ok(og in txt, f"{page}: missing {og}")
    if page == "team.html":
        ok('width="490" height="647"' in txt, "team.html: expected portrait dimensions 490x647")

    # Prohibited text checks
    for bad_term in ["Bengaluru", "Bangalore", "Bank Audit", "ChatGPT", "<!--SEO-CANONICAL-->", "<!--TOOLS-->", "<!--OWNER-LINK-->"]:
        ok(bad_term.lower() not in txt.lower(), f"{page}: contains prohibited term '{bad_term}'")

    # Internal link integrity
    for href in parser.links:
        if href.startswith(("http://", "https://", "mailto:", "tel:", "data:", "#")):
            continue
        parsed = urllib.parse.urlsplit(href)
        rel = parsed.path.lstrip("/")
        if not rel:
            continue
        target = os.path.join(OUT_DIR, rel)
        ok(os.path.isfile(target), f"{page}: broken local link '{href}'")

# 10. Verify Organization JSON-LD on index.html
idx = open(os.path.join(OUT_DIR, "index.html"), encoding="utf-8").read()
m = re.search(r'<script type="application/ld\+json">(.*?)</script>', idx)
ok(m is not None, "index.html missing Organization JSON-LD")
if m:
    ld = json.loads(m.group(1))
    ok(ld.get("@type") == "Organization", "JSON-LD @type is not Organization")
    ok(ld.get("foundingDate") == "2023-07", "JSON-LD foundingDate mismatch")
    ok(len(ld.get("address", [])) == 2, "JSON-LD should list both office addresses")

print(f"\nStatic verification complete: {checks} checks run, {len(errors)} failure(s).")
if errors:
    raise SystemExit(1)
