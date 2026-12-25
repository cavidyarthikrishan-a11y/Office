#!/usr/bin/env python3
"""Build script for Vidyarthi and Company (Python stdlib mirror of build.mjs).

Reads editable sources from ./web/ and outputs a portable static site to
./self-host/public_html/. Private/owner pages (editor.html, projects.html,
checks.html, read.html, projects.js) are strictly excluded from public_html.
"""
import argparse
import html
import json
import os
import re
import shutil
from datetime import datetime, timezone

BASE_URL = "https://vidyarthiandcompany.com"
ROOT = os.path.dirname(os.path.abspath(__file__))
WEB_DIR = os.path.join(ROOT, "web")
OUT_DIR = os.path.join(ROOT, "self-host", "public_html")

PRIVATE_FILES = {
    "editor.html",
    "projects.html",
    "checks.html",
    "read.html",
    "projects.js",
    "tools.json",
}

STATIC_ASSETS = [
    "about-firm.webp",
    "accounting-desk.webp",
    "krishan-kant-vidyarthi.webp",
    "pdf-offline.zip",
    "libphonenumber-license.txt",
    "phone-metadata.js",
    "site.css",
    "tax-calculator.js",
]

ORG_JSON_LD = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "Vidyarthi and Company",
    "url": f"{BASE_URL}/index.html",
    "email": "finance@vidyarthiandcompany.com",
    "foundingDate": "2023-07",
    "address": [
        {
            "@type": "PostalAddress",
            "streetAddress": "C-20, The Himmat Estate Colony, Behind Aadharshila Public School, Dibdiba",
            "addressLocality": "Rampur",
            "addressRegion": "Uttar Pradesh",
            "postalCode": "244921",
            "addressCountry": "IN",
        },
        {
            "@type": "PostalAddress",
            "streetAddress": "2nd Floor, Next to Piramal Finance Ltd., Viveknand Nagar, near Pal Ford Showroom, Awas Vikas",
            "addressLocality": "Rudrapur",
            "addressRegion": "Uttarakhand",
            "postalCode": "263153",
            "addressCountry": "IN",
        },
    ],
}

CURRENT_MAP = {
    "accounting-reporting.html": "accounting-financial-advisory.html",
    "business-advisory.html": "accounting-financial-advisory.html",
    "pdf-toolkit.html": "tools.html",
    "tax-calculator.html": "tools.html",
    "404.html": None,
    "privacy.html": None,
}

CATEGORY_SPECS = {
    "articles": ("Articles", "M6 3h9l4 4v14H6zM15 3v5h4M9 12h7m-7 4h7"),
    "posts": ("Posts", "M4 4h16v13H9l-5 4zM8 9h8m-8 4h5"),
    "case-law": ("Case law", "m10 4 5 5-3 3-5-5zM15 9l6 6m-13 5h13M4 8l5 5"),
    "updates": ("Updates", "M6 16V9a6 6 0 0 1 12 0v7l2 2H4zM10 21h4"),
}


def build_header(page_name: str, root_prefix: str = "") -> str:
    active_target = CURRENT_MAP.get(page_name, page_name)

    def link(href: str, label: str) -> str:
        cur = ' aria-current="page"' if active_target == href else ""
        return f'<a href="{root_prefix}{href}"{cur}>{label}</a>'

    return (
        f'<header><a class="brand" href="{root_prefix}index.html">'
        f'<span>Vidyarthi and Company<small>Chartered Accountants</small></span></a>'
        f'<button id="menu" aria-expanded="false" aria-controls="nav">Menu</button>'
        f'<nav id="nav" aria-label="Main">'
        f'{link("index.html", "Home")}'
        f'<details class="drop"><summary>About</summary><div>'
        f'{link("firm.html", "Our firm")}'
        f'{link("team.html", "Founder’s Profile")}'
        f'</div></details>'
        f'<details class="drop"><summary>Practice</summary><div>'
        f'{link("practice.html", "All practice areas")}'
        f'{link("income-tax.html", "Income Tax")}'
        f'{link("gst-indirect-tax.html", "GST")}'
        f'{link("company-law-roc.html", "Company Law and ROC")}'
        f'{link("registrations.html", "Registrations")}'
        f'{link("internal-audit-controls.html", "Internal and Management Audit")}'
        f'{link("fixed-asset-verification.html", "Fixed Asset Verification")}'
        f'{link("accounting-financial-advisory.html", "Accounting and Financial Advisory")}'
        f'{link("startup-support-due-diligence.html", "Startup Support and Due Diligence")}'
        f'</div></details>'
        f'<details class="drop"><summary>Knowledge Centre</summary><div>'
        f'{link("insights.html", "Articles and updates")}'
        f'{link("faq.html", "FAQs")}'
        f'{link("compliance-calendar.html", "Compliance calendar")}'
        f'{link("resources.html", "Useful links")}'
        f'</div></details>'
        f'<details class="drop"><summary>Tax Calculators</summary><div>'
        f'{link("tax-calculator.html", "Income Tax Calculator")}'
        f'<a href="{root_prefix}tax-calculator.html?mode=advance">Advance Tax Calculator</a>'
        f'</div></details>'
        f'{link("tools.html", "Free Professional Utilities")}'
        f'{link("contact.html", "Contact")}'
        f'</nav></header>'
    )


def build_footer(root_prefix: str = "") -> str:
    return (
        f'<footer><div class="footer-columns">'
        f'<div><h3>Vidyarthi and Company</h3><p>Chartered Accountants</p>'
        f'<p class="firm-registration" data-firm-field="frn" hidden>FRN: <span data-firm-value></span></p>'
        f'<p class="firm-registration">Founder: CA Krishan Kant Vidyarthi'
        f'<span data-firm-field="membership" hidden>, M. No. <span data-firm-value></span></span></p>'
        f'<p class="firm-registration" data-firm-field="phone" hidden>Phone: <a data-firm-value></a></p>'
        f'<div class="footer-addresses">'
        f'<address><strong>Rampur · Registered office</strong><br>'
        f'C-20, The Himmat Estate Colony, Behind Aadharshila Public School, Dibdiba, Rampur – 244921, Uttar Pradesh, India</address>'
        f'<address><strong>Rudrapur office</strong><br>'
        f'2nd Floor, Next to Piramal Finance Ltd., Viveknand Nagar, near Pal Ford Showroom, Awas Vikas, Rudrapur, Uttarakhand – 263153, India</address>'
        f'</div><a href="mailto:finance@vidyarthiandcompany.com">finance@vidyarthiandcompany.com</a></div>'
        f'<div><h3>About</h3>'
        f'<a href="{root_prefix}firm.html">Our firm</a>'
        f'<a href="{root_prefix}team.html">Founder’s Profile</a>'
        f'<a href="{root_prefix}practice.html">Practice areas</a>'
        f'<a class="footer-practice-link" href="{root_prefix}income-tax.html">Income Tax</a>'
        f'<a class="footer-practice-link" href="{root_prefix}gst-indirect-tax.html">GST</a>'
        f'<a class="footer-practice-link" href="{root_prefix}company-law-roc.html">Company Law and ROC</a>'
        f'<a class="footer-practice-link" href="{root_prefix}registrations.html">Registrations</a>'
        f'<a class="footer-practice-link" href="{root_prefix}internal-audit-controls.html">Internal and Management Audit</a>'
        f'<a class="footer-practice-link" href="{root_prefix}fixed-asset-verification.html">Fixed Asset Verification</a>'
        f'<a class="footer-practice-link" href="{root_prefix}accounting-financial-advisory.html">Accounting and Financial Advisory</a>'
        f'<a class="footer-practice-link" href="{root_prefix}startup-support-due-diligence.html">Startup Support and Due Diligence</a>'
        f'<a href="{root_prefix}contact.html">Contact</a></div>'
        f'<div><h3>Resources</h3>'
        f'<a href="{root_prefix}insights.html">Knowledge Centre</a>'
        f'<a href="{root_prefix}faq.html">FAQs</a>'
        f'<a href="{root_prefix}compliance-calendar.html">Compliance calendar</a>'
        f'<a href="{root_prefix}tools.html">Free Professional Utilities</a>'
        f'<a href="{root_prefix}resources.html">Useful links</a></div>'
        f'<div><h3>Information</h3>'
        f'<a href="{root_prefix}privacy.html">Privacy &amp; DPDP</a></div>'
        f'</div><div class="footer-base"><small>vidyarthiandcompany.com</small>'
        f'<p class="footer-disclaimer">This website is for general information only. It is not professional advice, advertisement or solicitation.</p>'
        f'</div></footer>'
    )


def article_path(pub: dict) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", pub["title"].lower()).strip("-")[:60] or "publication"
    return f"article-{pub['id']}-{slug}.html"


def reading_time(body: str) -> str:
    words = len(body.strip().split()) if body.strip() else 0
    return f"{max(1, (words + 219) // 220)} min read"


def format_date_ist(iso_str: str) -> str:
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        # Convert to IST (+05:30)
        from datetime import timedelta
        ist = dt.astimezone(timezone(timedelta(hours=5, minutes=30)))
        return f"{ist.day} {ist.strftime('%B %Y')}"
    except Exception:
        return iso_str


def build_static_site_js(source_js: str) -> str:
    """Derive public static site.js from web/site.js (uses publications.json, removes owner code)."""
    out = re.sub(
        r"const \$=s=>document\.querySelector\(s\),write=\$\('#write'\)",
        "const $=s=>document.querySelector(s)",
        source_js,
    )
    out = re.sub(r"\nif\(write\)\{.*?\n\}\nif\(search", "\nif(search", out, flags=re.DOTALL)
    out = out.replace("request('/publications')", "request('publications.json')")
    out = re.sub(r"\n\$\('#run-checks'\)\?\.addEventListener\(.*?\);\n", "\n", out)
    return out


def seo_block(page_name: str) -> str:
    if page_name == "404.html":
        return ""
    url = f"{BASE_URL}/" if page_name == "index.html" else f"{BASE_URL}/{page_name}"
    block = f'<link rel="canonical" href="{url}"><meta property="og:url" content="{url}">'
    if page_name == "index.html":
        ld = json.dumps(ORG_JSON_LD, ensure_ascii=False, separators=(",", ":"))
        block += f'<script type="application/ld+json">{ld}</script>'
    return block


def apply_common(page_html: str, page_name: str, mode: str) -> str:
    root_prefix = "/" if page_name == "404.html" else ""
    robots_val = "noindex" if page_name == "404.html" else ("index,follow" if mode == "public" else "noindex,nofollow")

    page_html = re.sub(
        r'<meta name="robots" content="[^"]*">',
        f'<meta name="robots" content="{robots_val}">',
        page_html,
        count=1,
    )
    page_html = page_html.replace("<!--SEO-CANONICAL-->", seo_block(page_name))
    page_html = page_html.replace("<!--OWNER-LINK-->", "")
    page_html = re.sub(r"<header>.*?</header>", build_header(page_name, root_prefix), page_html, flags=re.DOTALL)
    page_html = re.sub(r"<footer>.*?</footer>", build_footer(root_prefix), page_html, flags=re.DOTALL)
    return page_html


def render_tool_list(tools: list) -> str:
    parts = []
    for t in tools:
        parts.append(
            f'<a class="tool" data-category="{html.escape(t["category"])}" href="{html.escape(t["slug"])}.html">'
            f'<div><small>{html.escape(t["category"])} · {html.escape(t["platform"])} · Version {html.escape(t["version"])}</small>'
            f'<h2>{html.escape(t["name"])}</h2>'
            f'<p>{html.escape(t["description"])}</p></div>'
            f'<span class="under">View tool · {html.escape(t["sizeMB"])} MB</span></a>'
        )
    return "".join(parts)


def render_tool_detail(tools_template: str, tool: dict, mode: str) -> str:
    detail_html = (
        f'<a class="under" href="tools.html">All tools</a>'
        f'<article class="tool">'
        f'<small>{html.escape(tool["category"])} · {html.escape(tool["platform"])} · Version {html.escape(tool["version"])}</small>'
        f'<h2>{html.escape(tool["name"])}</h2>'
        f'<p>{html.escape(tool["description"])}</p>'
        f'<h3>How to use</h3>'
        f'<div class="prose">{html.escape(tool["instructions"])}</div>'
        f'<p>Free · Offline use · ZIP archive · Updated {html.escape(tool["updated"])}</p>'
        f'<a class="btn" href="{html.escape(tool["file"])}" download>Download ZIP ({html.escape(tool["sizeMB"])} MB)</a>'
        f'</article>'
    )
    out = tools_template.replace("<!--TOOLS-->", detail_html)
    esc_name = html.escape(tool["name"])
    esc_desc = html.escape(tool["description"])
    out = re.sub(r"<title>.*?</title>", f"<title>{esc_name} | Vidyarthi and Company</title>", out, count=1)
    out = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{esc_desc}">', out, count=1)
    out = re.sub(r'<meta property="og:title" content="[^"]*">', f'<meta property="og:title" content="{esc_name} | Vidyarthi and Company">', out, count=1)
    out = re.sub(r'<meta property="og:description" content="[^"]*">', f'<meta property="og:description" content="{esc_desc}">', out, count=1)
    return apply_common(out, f"{tool['slug']}.html", mode)


def render_publication_page(pub: dict, all_pubs: list, mode: str) -> str:
    title = html.escape(pub["title"])
    desc = html.escape(pub["body"].strip()[:160])
    cat_key = pub.get("category", "articles")
    date_label = html.escape(format_date_ist(pub["date"]))
    rt = html.escape(reading_time(pub["body"]))
    body_text = html.escape(pub["body"])
    related = [x for x in all_pubs if x["id"] != pub["id"] and x.get("category") == cat_key][:3]
    related_html = "".join(
        f'<a href="{html.escape(article_path(x))}">{html.escape(x["title"])}</a>' for x in related
    )
    law_raw = pub.get("law", "")
    law_clean = law_raw.strip() if isinstance(law_raw, str) and "[" not in law_raw else ""
    law_html = (
        f'<span class="law-tag">{html.escape(law_clean)}</span>'
        f'<p class="law-note">Read with the law as applicable on the date of publication.</p>'
        if law_clean
        else ""
    )
    fname = article_path(pub)
    url = f"{BASE_URL}/{fname}"
    robots_val = "index,follow" if mode == "public" else "noindex,nofollow"
    doc = (
        f'<!doctype html><html lang="en"><head><meta charset="utf-8">'
        f'<meta name="viewport" content="width=device-width,initial-scale=1">'
        f'<meta name="description" content="{desc}">'
        f'<meta name="robots" content="{robots_val}">'
        f'<title>{title} | Vidyarthi and Company</title>'
        f'<link rel="stylesheet" href="site.css"><script defer src="site.js"></script>'
        f'<meta property="og:type" content="article">'
        f'<meta property="og:title" content="{title} | Vidyarthi and Company">'
        f'<meta property="og:description" content="{desc}">'
        f'<meta property="og:image" content="{BASE_URL}/accounting-desk.webp">'
        f'<meta property="og:image:alt" content="Accounting desk with laptop, calculator and ledger">'
        f'<meta property="og:site_name" content="Vidyarthi and Company">'
        f'<meta name="twitter:card" content="summary">'
        f'<link rel="canonical" href="{url}"><meta property="og:url" content="{url}">'
        f'</head><body><a class="skip-link" href="#main">Skip to main content</a>'
        f'{build_header("insights.html")}'
        f'<main id="main" tabindex="-1">'
        f'<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="index.html">Home</a>'
        f'<span aria-hidden="true"> / </span><a href="insights.html">Knowledge Centre</a>'
        f'<span aria-hidden="true"> / </span><span aria-current="page">{title}</span></nav>'
        f'<section class="intro decorated-intro shared-banner"><div class="banner-photo" aria-hidden="true"></div>'
        f'<div class="intro-copy"><div class="label">KNOWLEDGE CENTRE</div><h1>{title}</h1></div>'
        f'<svg class="banner-icon" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 3h9l4 4v14H6zM15 3v5h4M9 12h7m-7 4h7"/></svg></section>'
        f'<section class="reading"><a class="under" href="insights.html">Knowledge centre</a>'
        f'<article><p id="date">CA Krishan Kant Vidyarthi · {date_label} · {rt}</p>'
        f'{law_html}<div class="prose">{body_text}</div>'
        f'<div class="article-actions"><button id="print-article" type="button">Print article</button>'
        f'<button id="share-article" type="button">Copy article link</button>'
        f'<output id="share-status" role="status"></output></div></article>'
        f'<section class="related-list"><h2>Related writing</h2><div id="related"{" hidden" if not related else ""}>{related_html}</div></section>'
        f'</section></main>{build_footer()}'
        f'<button class="back-top" id="back-top" type="button" hidden>Back to top</button></body></html>'
    )
    return doc


def build(mode: str = "preview") -> None:
    os.makedirs(OUT_DIR, exist_ok=True)

    # Preserve existing user-maintained publications.json if present
    pubs_path = os.path.join(OUT_DIR, "publications.json")
    if os.path.exists(pubs_path):
        try:
            existing_pubs = json.loads(open(pubs_path, encoding="utf-8").read())
            if not isinstance(existing_pubs, list):
                existing_pubs = []
        except Exception:
            existing_pubs = []
    else:
        existing_pubs = []

    # Clean generated files in OUT_DIR EXCEPT publications.json
    for fn in os.listdir(OUT_DIR):
        if fn == "publications.json":
            continue
        p = os.path.join(OUT_DIR, fn)
        if os.path.isdir(p):
            shutil.rmtree(p)
        else:
            os.remove(p)

    # Copy static assets
    for fn in STATIC_ASSETS:
        shutil.copy2(os.path.join(WEB_DIR, fn), os.path.join(OUT_DIR, fn))

    # Generate static site.js (fetching publications.json, no owner code)
    src_site_js = open(os.path.join(WEB_DIR, "site.js"), encoding="utf-8").read()
    with open(os.path.join(OUT_DIR, "site.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write(build_static_site_js(src_site_js))

    # Load tools metadata
    tools = json.loads(open(os.path.join(WEB_DIR, "tools.json"), encoding="utf-8").read())
    tools_template = open(os.path.join(WEB_DIR, "tools.html"), encoding="utf-8").read()

    # Build public HTML pages
    sitemap_pages = []
    for fn in sorted(os.listdir(WEB_DIR)):
        if not fn.endswith(".html") or fn in PRIVATE_FILES:
            continue
        content = open(os.path.join(WEB_DIR, fn), encoding="utf-8").read()
        if fn == "tools.html":
            content = content.replace("<!--TOOLS-->", render_tool_list(tools))
        rendered = apply_common(content, fn, mode)
        with open(os.path.join(OUT_DIR, fn), "w", encoding="utf-8", newline="\n") as f:
            f.write(rendered)
        if fn != "404.html":
            sitemap_pages.append(f"{BASE_URL}/" if fn == "index.html" else f"{BASE_URL}/{fn}")

    # Build individual static tool pages (e.g. pdf-toolkit.html)
    for tool in tools:
        t_page = f"{tool['slug']}.html"
        rendered = render_tool_detail(tools_template, tool, mode)
        with open(os.path.join(OUT_DIR, t_page), "w", encoding="utf-8", newline="\n") as f:
            f.write(rendered)
        sitemap_pages.append(f"{BASE_URL}/{t_page}")

    # Ensure publications.json exists (never overwrite user data)
    if not os.path.exists(pubs_path):
        with open(pubs_path, "w", encoding="utf-8", newline="\n") as f:
            f.write("[]\n")

    # Build static article pages for any approved entries in publications.json
    sorted_pubs = sorted(existing_pubs, key=lambda x: x.get("date", ""), reverse=True)
    for pub in sorted_pubs:
        if not all(k in pub for k in ("id", "title", "body", "date")):
            continue
        fname = article_path(pub)
        with open(os.path.join(OUT_DIR, fname), "w", encoding="utf-8", newline="\n") as f:
            f.write(render_publication_page(pub, sorted_pubs, mode))
        sitemap_pages.append(f"{BASE_URL}/{fname}")

    # Write sitemap.xml (free of owner, error, and duplicate pages)
    seen = set()
    unique_urls = []
    for u in sitemap_pages:
        if u not in seen:
            seen.add(u)
            unique_urls.append(u)
    xml_entries = "".join(f"  <url><loc>{html.escape(u)}</loc></url>\n" for u in unique_urls)
    sitemap_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{xml_entries}"
        "</urlset>\n"
    )
    with open(os.path.join(OUT_DIR, "sitemap.xml"), "w", encoding="utf-8", newline="\n") as f:
        f.write(sitemap_xml)

    # Write robots.txt (preview stays Disallow: /, public enables indexing)
    if mode == "public":
        robots_txt = f"User-agent: *\nAllow: /\nSitemap: {BASE_URL}/sitemap.xml\n"
    else:
        robots_txt = "User-agent: *\nDisallow: /\n"
    with open(os.path.join(OUT_DIR, "robots.txt"), "w", encoding="utf-8", newline="\n") as f:
        f.write(robots_txt)

    html_count = len([f for f in os.listdir(OUT_DIR) if f.endswith(".html")])
    print(f"Built self-host/public_html/ in '{mode}' mode: {html_count} HTML pages, {len(unique_urls)} sitemap URLs.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Build Vidyarthi and Company static site.")
    parser.add_argument("--mode", choices=["preview", "public"], default="preview")
    args = parser.parse_args()
    build(args.mode)
