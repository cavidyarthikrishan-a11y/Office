# Vidyarthi and Company — Website Source & Static Export

Static, editable website for **Vidyarthi and Company, Chartered Accountants** (Rampur and Rudrapur), deployed to GitHub Pages from `self-host/public_html/`.

## Project structure

- `web/` — Single editable source directory containing all 23 public HTML templates, `tools.json`, `site.css`, `site.js`, `tax-calculator.js`, `phone-metadata.js`, `libphonenumber-license.txt`, `about-firm.webp`, `accounting-desk.webp`, `krishan-kant-vidyarthi.webp`, and the unchanged `pdf-offline.zip`.
- `self-host/public_html/` — Generated portable static export (24 public HTML pages including `pdf-toolkit.html`, `publications.json` initialized to `[]`, `robots.txt`, `sitemap.xml`, `site.js`, `site.css`, and public assets).
- `build.mjs` — Node.js 22+ build script (built-in modules only, zero npm dependencies).
- `build.py` — Python 3 stdlib mirror of `build.mjs`.
- `server/preview-server.py` — Local HTTP preview server serving `self-host/public_html/` with correct MIME types, HTTP 404 handling, and `X-Robots-Tag: noindex, nofollow`.
- `tests/verify_site.py` — Static, HTTP, MIME, SHA-256 asset hash, `pdf-offline.zip` integrity, CMS-removal regression, SEO, canonical, JSON-LD, prohibited-term, and internal link checks.
- `tests/verify_browser.py` — Headless Chrome CDP verification across `320`, `390`, `768`, `1080`, `1250`, `1280`, and `1440px`, plus tax calculator parity, dropdown/menu behavior, scroll progress, back-to-top focus return, map consent, Insights/FAQ/Calendar/Tools filters, and Contact country/phone validation.

## Build & preview commands

```powershell
# Build preview export (keeps current noindex/robots settings)
node build.mjs --mode=preview
# or with Python 3 stdlib:
python build.py --mode=preview

# Start local preview server
python server/preview-server.py --host 127.0.0.1 --port 4173
# Open http://127.0.0.1:4173/
```

## Static article publishing

Add approved publication entries to `self-host/public_html/publications.json` and rebuild. Both `build.mjs` and `build.py` preserve `publications.json`, generate standalone `article-<id>-<slug>.html` pages, and update `sitemap.xml`.

## Notes before public launch

- Independently verify all tax calculation logic in `tax-calculator.js` and statutory dates in `compliance-calendar.html` against current official notifications before switching from preview mode (`--mode=preview`) to public indexing (`--mode=public`).
- Supply verified values for empty hidden fields (`firmDetails` in `site.js`: FRN, membership number, phone, member since, articleship dates, education years, calendar review date) only once confirmed.
- `krishan-kant-vidyarthi.webp` has natural dimensions `490 × 647` (rendered uncropped at `370 × 493`), while `team.html` retains the reference `width="1097" height="1600"` attributes.
