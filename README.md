# Vidyarthi and Company — Website Source & Static Export

Faithful, editable reproduction of **Vidyarthi and Company, Chartered Accountants** (Rampur and Rudrapur), built strictly from the supplied master prompt and `Vidyarthi-Design-References.zip`.

## Project structure

- `web/` — Single editable source directory containing all 27 HTML templates (23 public + 4 private owner/reader templates), `tools.json`, `site.css`, `site.js` (dynamic edition), `tax-calculator.js`, `phone-metadata.js`, `projects.js`, `libphonenumber-license.txt`, `accounting-desk.webp`, `krishan-kant-vidyarthi.webp`, and the unchanged `pdf-offline.zip`.
- `self-host/public_html/` — Generated portable static public export (24 public HTML pages including `pdf-toolkit.html`, `publications.json` initialized to `[]`, `robots.txt`, `sitemap.xml`, static `site.js`, and all public local assets). Excludes `editor.html`, `projects.html`, `checks.html`, `read.html`, and `projects.js`.
- `build.mjs` — Node.js 22+ build script (built-in modules only, zero npm dependencies).
- `build.py` — Python 3 stdlib mirror of `build.mjs`.
- `server/preview-server.py` — Local HTTP preview server serving `self-host/public_html/` with exact MIME types, HTTP 404 handling, and `X-Robots-Tag: noindex, nofollow`.
- `server/server.mjs` — Optional Node.js 22+ server outside `public_html/` providing public static serving plus fail-closed, session-authenticated owner endpoints (`/editor.html`, `/projects.html`, `/checks.html`, `/read.html`, `/manage`, `/projects`) with private data stored outside `public_html/`.
- `server/worker.js` — Cloudflare Worker-compatible `fetch` handler for `self-host/public_html/` with MIME overrides, security headers, HTTP 404 fallback, and blocked owner paths.
- `tests/verify_site.py` — Static, HTTP, MIME, SHA-256 asset hash, `pdf-offline.zip` integrity, SEO, canonical, JSON-LD, prohibited-term, and internal link checks.
- `tests/verify_browser.py` — Headless Chrome CDP verification across `320`, `390`, `768`, `1080`, `1250`, `1280`, and `1440px`, plus tax calculator parity, dropdown/menu behavior, scroll progress, back-to-top focus return, map consent, Insights/FAQ/Calendar/Tools filters, and Contact country/phone validation.

## Build & preview commands

### Preview build (default — keeps `noindex,nofollow` and `Disallow: /`)

```powershell
# Using Node.js 22+
node build.mjs --mode=preview

# Or using Python 3 stdlib
python build.py --mode=preview
```

### Start private local preview server

```powershell
python server/preview-server.py --host 127.0.0.1 --port 4173
# Open http://127.0.0.1:4173/
```

### Approved public export (run only after final review & approval)

```powershell
node build.mjs --mode=public
# or: python build.py --mode=public
```

This switches indexable public pages to `index,follow`, keeps `404.html` as `noindex`, writes `Allow: /` + `Sitemap:` to `robots.txt`, and preserves any existing `self-host/public_html/publications.json`.

### Optional Node.js authenticated owner server

Set server-side environment variables outside the public root (never commit secrets):

- `OWNER_EMAIL` — Owner sign-in email.
- `OWNER_PASSWORD_HASH` — scrypt password hash formatted as `<hexSalt>:<hexKey>`.
- `PRIVATE_DATA_DIR` — Directory outside `self-host/public_html/` for drafts, scheduled snapshots, and uploads.
- `PREVIEW_MODE` — Set `0` only after public launch approval.

```powershell
node server/server.mjs
```

## Notes before public launch

- Independently verify all tax calculation logic in `tax-calculator.js` and statutory dates in `compliance-calendar.html` against current official notifications before public release.
- Supply verified values for empty hidden fields (`firmDetails` in `site.js`: FRN, membership number, phone, member since, articleship dates, education years, calendar review date) only once confirmed.
- Note that `krishan-kant-vidyarthi.webp` in the supplied reference archive has natural dimensions `490 × 647`, while the reference `team.html` template carries `width="1097" height="1600"` attributes (CSS `height: auto` renders it uncropped at `370 × 493`).
- `server/server.mjs` multipart ZIP upload parsing for `/projects` returns `501` in this standalone build; configure multipart handling before using browser-based ZIP uploads in production.
