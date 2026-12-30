# Vidyarthi & Company — Website Source & Static Export

Static, editable website for **Vidyarthi & Company, Chartered Accountants** (Rampur and Rudrapur), deployed to GitHub Pages at `https://www.vidyarthiandcompany.com/` from `self-host/public_html/`.

## Project structure

- `web/` — Single editable source directory containing all 23 public HTML templates, `tools.json`, `site.css`, `site.js`, `tax-calculator.js`, `phone-metadata.js`, `libphonenumber-license.txt`, `favicon.svg`, `favicon.ico`, `about-firm.webp`, `accounting-desk.webp`, `krishan-kant-vidyarthi.webp`, and the unchanged `pdf-offline.zip`.
- `self-host/public_html/` — Generated production static export (24 HTML pages including `pdf-toolkit.html`, `publications.json`, `robots.txt`, `sitemap.xml`, `site.js`, `site.css`, favicons, and public assets).
- `build.mjs` — Node.js 22+ build script (built-in modules only, zero npm dependencies).
- `build.py` — Python 3 stdlib mirror of `build.mjs`.
- `server/preview-server.py` — Local HTTP preview server serving `self-host/public_html/` with correct MIME types and HTTP 404 handling.
- `tests/verify_site.py` — Static, HTTP, MIME, SHA-256 asset hash, `pdf-offline.zip` integrity, CMS-removal regression, SEO, canonical, JSON-LD, robots/indexing, prohibited-term, and internal link checks.
- `tests/verify_browser.py` — Headless Chrome CDP verification across `320`, `390`, `768`, `1080`, `1250`, `1280`, and `1440px`, plus tax calculator statutory regressions, dropdown/menu behavior, scroll progress, back-to-top focus return, map consent, Insights/FAQ/Calendar/Tools filters, and Contact country/phone validation.

## Production build procedure (IMPORTANT)

> **Always build production releases with `--mode=public`.** Running either build script without `--mode=public` defaults to `--mode=preview`, which writes `Disallow: /` to `robots.txt` and `noindex,nofollow` to all public pages.

```powershell
# Production build (recommended — enables index,follow and Allow: / + Sitemap)
node build.mjs --mode=public
# or with Python 3 stdlib:
python build.py --mode=public

# Verify generated indexing settings before committing a PR:
#   self-host/public_html/robots.txt -> Allow: / + Sitemap: https://www.vidyarthiandcompany.com/sitemap.xml
#   public HTML pages                -> <meta name="robots" content="index,follow">
#   404.html                         -> <meta name="robots" content="noindex">

# Local HTTP test (server adds X-Robots-Tag only on localhost preview server, never on GitHub Pages)
python server/preview-server.py --host 127.0.0.1 --port 4173
# Open http://127.0.0.1:4173/
```

For isolated private review branches only, use `--mode=preview` (never merge `--mode=preview` output into `main`).

## Static article publishing

Add approved publication entries to `self-host/public_html/publications.json` and rebuild with `--mode=public`. Both `build.mjs` and `build.py` preserve `publications.json`, generate standalone `article-<id>-<slug>.html` pages, and update `sitemap.xml`.

## Deployment & workflow

- Never push directly to `main`; use a separate development branch and pull request.
- GitHub Actions (`.github/workflows/static.yml`) deploys `./self-host/public_html` to GitHub Pages (`https://www.vidyarthiandcompany.com/`).
- After any rebuild, run `tests/verify_site.py` and `tests/verify_browser.py` before opening a PR.
- Check `web/compliance-calendar.html` periodically against official portals (FY 2025–26 AOC-4 relief timeline is temporarily omitted pending direct official authentication of subsequent MCA circulars).
