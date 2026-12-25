#!/usr/bin/env node
// Node.js 22+ build script using built-in modules only (zero npm dependencies).
// Reads editable source from ./web/ and generates ./self-host/public_html/.
// Usage: node build.mjs --mode=preview  (default)
//        node build.mjs --mode=public   (for approved production launch only)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(ROOT, 'web');
const OUT_DIR = path.join(ROOT, 'self-host', 'public_html');
const BASE_URL = 'https://vidyarthiandcompany.com';

const modeArg = process.argv.find(a => a.startsWith('--mode='));
const MODE = modeArg ? modeArg.split('=')[1] : 'preview';
if (!['preview', 'public'].includes(MODE)) {
  console.error('Invalid --mode. Use "preview" or "public".');
  process.exit(1);
}

const PRIVATE_FILES = new Set([
  'editor.html',
  'projects.html',
  'checks.html',
  'read.html',
  'projects.js',
  'tools.json',
]);

const STATIC_ASSETS = [
  'about-firm.webp',
  'accounting-desk.webp',
  'krishan-kant-vidyarthi.webp',
  'pdf-offline.zip',
  'libphonenumber-license.txt',
  'phone-metadata.js',
  'site.css',
  'tax-calculator.js',
];

const CURRENT_MAP = {
  'accounting-reporting.html': 'accounting-financial-advisory.html',
  'business-advisory.html': 'accounting-financial-advisory.html',
  'pdf-toolkit.html': 'tools.html',
  'tax-calculator.html': 'tools.html',
  '404.html': null,
  'privacy.html': null,
};

const ORG_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Vidyarthi and Company',
  url: `${BASE_URL}/index.html`,
  email: 'finance@vidyarthiandcompany.com',
  foundingDate: '2023-07',
  address: [
    {
      '@type': 'PostalAddress',
      streetAddress: 'C-20, The Himmat Estate Colony, Behind Aadharshila Public School, Dibdiba',
      addressLocality: 'Rampur',
      addressRegion: 'Uttar Pradesh',
      postalCode: '244921',
      addressCountry: 'IN',
    },
    {
      '@type': 'PostalAddress',
      streetAddress: '2nd Floor, Next to Piramal Finance Ltd., Viveknand Nagar, near Pal Ford Showroom, Awas Vikas',
      addressLocality: 'Rudrapur',
      addressRegion: 'Uttarakhand',
      postalCode: '263153',
      addressCountry: 'IN',
    },
  ],
};

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function buildHeader(pageName, rootPrefix = '') {
  const activeTarget = Object.hasOwn(CURRENT_MAP, pageName) ? CURRENT_MAP[pageName] : pageName;
  const link = (href, label) => `<a href="${rootPrefix}${href}"${activeTarget === href ? ' aria-current="page"' : ''}>${label}</a>`;
  return (
    `<header><a class="brand" href="${rootPrefix}index.html">` +
    `<span>Vidyarthi and Company<small>Chartered Accountants</small></span></a>` +
    `<button id="menu" aria-expanded="false" aria-controls="nav">Menu</button>` +
    `<nav id="nav" aria-label="Main">` +
    `${link('index.html', 'Home')}` +
    `<details class="drop"><summary>About</summary><div>${link('firm.html', 'Our firm')}${link('team.html', 'Founder’s Profile')}</div></details>` +
    `<details class="drop"><summary>Practice</summary><div>` +
    `${link('practice.html', 'All practice areas')}` +
    `${link('income-tax.html', 'Income Tax')}` +
    `${link('gst-indirect-tax.html', 'GST')}` +
    `${link('company-law-roc.html', 'Company Law and ROC')}` +
    `${link('registrations.html', 'Registrations')}` +
    `${link('internal-audit-controls.html', 'Internal and Management Audit')}` +
    `${link('fixed-asset-verification.html', 'Fixed Asset Verification')}` +
    `${link('accounting-financial-advisory.html', 'Accounting and Financial Advisory')}` +
    `${link('startup-support-due-diligence.html', 'Startup Support and Due Diligence')}` +
    `</div></details>` +
    `<details class="drop"><summary>Knowledge Centre</summary><div>` +
    `${link('insights.html', 'Articles and updates')}${link('faq.html', 'FAQs')}` +
    `${link('compliance-calendar.html', 'Compliance calendar')}${link('resources.html', 'Useful links')}` +
    `</div></details>` +
    `<details class="drop"><summary>Tax Calculators</summary><div>` +
    `${link('tax-calculator.html', 'Income Tax Calculator')}` +
    `<a href="${rootPrefix}tax-calculator.html?mode=advance">Advance Tax Calculator</a>` +
    `</div></details>` +
    `${link('tools.html', 'Free Professional Utilities')}` +
    `${link('contact.html', 'Contact')}` +
    `</nav></header>`
  );
}

function buildFooter(rootPrefix = '') {
  return (
    `<footer><div class="footer-columns">` +
    `<div><h3>Vidyarthi and Company</h3><p>Chartered Accountants</p>` +
    `<p class="firm-registration" data-firm-field="frn" hidden>FRN: <span data-firm-value></span></p>` +
    `<p class="firm-registration">Founder: CA Krishan Kant Vidyarthi<span data-firm-field="membership" hidden>, M. No. <span data-firm-value></span></span></p>` +
    `<p class="firm-registration" data-firm-field="phone" hidden>Phone: <a data-firm-value></a></p>` +
    `<div class="footer-addresses">` +
    `<address><strong>Rampur · Registered office</strong><br>C-20, The Himmat Estate Colony, Behind Aadharshila Public School, Dibdiba, Rampur – 244921, Uttar Pradesh, India</address>` +
    `<address><strong>Rudrapur office</strong><br>2nd Floor, Next to Piramal Finance Ltd., Viveknand Nagar, near Pal Ford Showroom, Awas Vikas, Rudrapur, Uttarakhand – 263153, India</address>` +
    `</div><a href="mailto:finance@vidyarthiandcompany.com">finance@vidyarthiandcompany.com</a></div>` +
    `<div><h3>About</h3>` +
    `<a href="${rootPrefix}firm.html">Our firm</a><a href="${rootPrefix}team.html">Founder’s Profile</a>` +
    `<a href="${rootPrefix}practice.html">Practice areas</a>` +
    `<a class="footer-practice-link" href="${rootPrefix}income-tax.html">Income Tax</a>` +
    `<a class="footer-practice-link" href="${rootPrefix}gst-indirect-tax.html">GST</a>` +
    `<a class="footer-practice-link" href="${rootPrefix}company-law-roc.html">Company Law and ROC</a>` +
    `<a class="footer-practice-link" href="${rootPrefix}registrations.html">Registrations</a>` +
    `<a class="footer-practice-link" href="${rootPrefix}internal-audit-controls.html">Internal and Management Audit</a>` +
    `<a class="footer-practice-link" href="${rootPrefix}fixed-asset-verification.html">Fixed Asset Verification</a>` +
    `<a class="footer-practice-link" href="${rootPrefix}accounting-financial-advisory.html">Accounting and Financial Advisory</a>` +
    `<a class="footer-practice-link" href="${rootPrefix}startup-support-due-diligence.html">Startup Support and Due Diligence</a>` +
    `<a href="${rootPrefix}contact.html">Contact</a></div>` +
    `<div><h3>Resources</h3>` +
    `<a href="${rootPrefix}insights.html">Knowledge Centre</a><a href="${rootPrefix}faq.html">FAQs</a>` +
    `<a href="${rootPrefix}compliance-calendar.html">Compliance calendar</a>` +
    `<a href="${rootPrefix}tools.html">Free Professional Utilities</a>` +
    `<a href="${rootPrefix}resources.html">Useful links</a></div>` +
    `<div><h3>Information</h3><a href="${rootPrefix}privacy.html">Privacy &amp; DPDP</a></div>` +
    `</div><div class="footer-base"><small>vidyarthiandcompany.com</small>` +
    `<p class="footer-disclaimer">This website is for general information only. It is not professional advice, advertisement or solicitation.</p>` +
    `</div></footer>`
  );
}

const articlePath = p => `article-${p.id}-${(p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'publication')}.html`;
const readingTime = body => `${Math.max(1, Math.ceil(body.trim().split(/\s+/).filter(Boolean).length / 220))} min read`;
const fmtDate = d => new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Kolkata' });

function buildStaticSiteJs(sourceJs) {
  return sourceJs
    .replace("const $=s=>document.querySelector(s),write=$('#write')", 'const $=s=>document.querySelector(s)')
    .replace(/\nif\(write\)\{[\s\S]*?\n\}\nif\(search/, '\nif(search')
    .replace("request('/publications')", "request('publications.json')")
    .replace(/\n\$\('#run-checks'\)\?\.addEventListener\(.*?\);\n/, '\n');
}

function seoBlock(pageName) {
  if (pageName === '404.html') return '';
  const url = pageName === 'index.html' ? `${BASE_URL}/` : `${BASE_URL}/${pageName}`;
  let block = `<link rel="canonical" href="${url}"><meta property="og:url" content="${url}">`;
  if (pageName === 'index.html') {
    block += `<script type="application/ld+json">${JSON.stringify(ORG_JSON_LD)}</script>`;
  }
  return block;
}

function applyCommon(html, pageName) {
  const rootPrefix = pageName === '404.html' ? '/' : '';
  const robots = pageName === '404.html' ? 'noindex' : (MODE === 'public' ? 'index,follow' : 'noindex,nofollow');
  return html
    .replace(/<meta name="robots" content="[^"]*">/, `<meta name="robots" content="${robots}">`)
    .replace('<!--SEO-CANONICAL-->', seoBlock(pageName))
    .replace('<!--OWNER-LINK-->', '')
    .replace(/<header>[\s\S]*?<\/header>/, buildHeader(pageName, rootPrefix))
    .replace(/<footer>[\s\S]*?<\/footer>/, buildFooter(rootPrefix));
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const pubsPath = path.join(OUT_DIR, 'publications.json');
let existingPubs = [];
if (fs.existsSync(pubsPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(pubsPath, 'utf8'));
    if (Array.isArray(parsed)) existingPubs = parsed;
  } catch { /* preserve empty array on malformed file */ }
}

for (const fn of fs.readdirSync(OUT_DIR)) {
  if (fn === 'publications.json') continue;
  fs.rmSync(path.join(OUT_DIR, fn), { recursive: true, force: true });
}

for (const fn of STATIC_ASSETS) {
  fs.copyFileSync(path.join(WEB_DIR, fn), path.join(OUT_DIR, fn));
}

const srcSiteJs = fs.readFileSync(path.join(WEB_DIR, 'site.js'), 'utf8');
fs.writeFileSync(path.join(OUT_DIR, 'site.js'), buildStaticSiteJs(srcSiteJs), 'utf8');

const tools = JSON.parse(fs.readFileSync(path.join(WEB_DIR, 'tools.json'), 'utf8'));
const toolsTpl = fs.readFileSync(path.join(WEB_DIR, 'tools.html'), 'utf8');
const toolListHtml = tools.map(t =>
  `<a class="tool" data-category="${esc(t.category)}" href="${esc(t.slug)}.html">` +
  `<div><small>${esc(t.category)} · ${esc(t.platform)} · Version ${esc(t.version)}</small>` +
  `<h2>${esc(t.name)}</h2><p>${esc(t.description)}</p></div>` +
  `<span class="under">View tool · ${esc(t.sizeMB)} MB</span></a>`
).join('');

const sitemapUrls = [];
for (const fn of fs.readdirSync(WEB_DIR).sort()) {
  if (!fn.endsWith('.html') || PRIVATE_FILES.has(fn)) continue;
  let content = fs.readFileSync(path.join(WEB_DIR, fn), 'utf8');
  if (fn === 'tools.html') content = content.replace('<!--TOOLS-->', toolListHtml);
  fs.writeFileSync(path.join(OUT_DIR, fn), applyCommon(content, fn), 'utf8');
  if (fn !== '404.html') sitemapUrls.push(fn === 'index.html' ? `${BASE_URL}/` : `${BASE_URL}/${fn}`);
}

for (const t of tools) {
  const detail =
    `<a class="under" href="tools.html">All tools</a><article class="tool">` +
    `<small>${esc(t.category)} · ${esc(t.platform)} · Version ${esc(t.version)}</small>` +
    `<h2>${esc(t.name)}</h2><p>${esc(t.description)}</p>` +
    `<h3>How to use</h3><div class="prose">${esc(t.instructions)}</div>` +
    `<p>Free · Offline use · ZIP archive · Updated ${esc(t.updated)}</p>` +
    `<a class="btn" href="${esc(t.file)}" download>Download ZIP (${esc(t.sizeMB)} MB)</a></article>`;
  const out = toolsTpl
    .replace('<!--TOOLS-->', detail)
    .replace(/<title>.*?<\/title>/, `<title>${esc(t.name)} | Vidyarthi and Company</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(t.description)}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(t.name)} | Vidyarthi and Company">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(t.description)}">`);
  const pageName = `${t.slug}.html`;
  fs.writeFileSync(path.join(OUT_DIR, pageName), applyCommon(out, pageName), 'utf8');
  sitemapUrls.push(`${BASE_URL}/${pageName}`);
}

if (!fs.existsSync(pubsPath)) {
  fs.writeFileSync(pubsPath, '[]\n', 'utf8');
}

const sortedPubs = [...existingPubs].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
for (const pub of sortedPubs) {
  if (!pub?.id || !pub?.title || !pub?.body || !pub?.date) continue;
  const fname = articlePath(pub);
  const url = `${BASE_URL}/${fname}`;
  const robots = MODE === 'public' ? 'index,follow' : 'noindex,nofollow';
  const related = sortedPubs.filter(x => x.id !== pub.id && x.category === pub.category).slice(0, 3);
  const lawClean = typeof pub.law === 'string' && !pub.law.includes('[') ? pub.law.trim() : '';
  const lawHtml = lawClean ? `<span class="law-tag">${esc(lawClean)}</span><p class="law-note">Read with the law as applicable on the date of publication.</p>` : '';
  const doc =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="description" content="${esc(pub.body.trim().slice(0, 160))}"><meta name="robots" content="${robots}">` +
    `<title>${esc(pub.title)} | Vidyarthi and Company</title><link rel="stylesheet" href="site.css"><script defer src="site.js"></script>` +
    `<meta property="og:type" content="article"><meta property="og:title" content="${esc(pub.title)} | Vidyarthi and Company">` +
    `<meta property="og:description" content="${esc(pub.body.trim().slice(0, 160))}">` +
    `<meta property="og:image" content="${BASE_URL}/accounting-desk.webp"><meta property="og:site_name" content="Vidyarthi and Company">` +
    `<meta name="twitter:card" content="summary"><link rel="canonical" href="${url}"><meta property="og:url" content="${url}"></head>` +
    `<body><a class="skip-link" href="#main">Skip to main content</a>${buildHeader('insights.html')}` +
    `<main id="main" tabindex="-1"><nav class="breadcrumbs" aria-label="Breadcrumb"><a href="index.html">Home</a>` +
    `<span aria-hidden="true"> / </span><a href="insights.html">Knowledge Centre</a><span aria-hidden="true"> / </span>` +
    `<span aria-current="page">${esc(pub.title)}</span></nav>` +
    `<section class="intro decorated-intro shared-banner"><div class="banner-photo" aria-hidden="true"></div>` +
    `<div class="intro-copy"><div class="label">KNOWLEDGE CENTRE</div><h1>${esc(pub.title)}</h1></div></section>` +
    `<section class="reading"><a class="under" href="insights.html">Knowledge centre</a>` +
    `<article><p id="date">CA Krishan Kant Vidyarthi · ${esc(fmtDate(pub.date))} · ${esc(readingTime(pub.body))}</p>` +
    `${lawHtml}<div class="prose">${esc(pub.body)}</div>` +
    `<div class="article-actions"><button id="print-article" type="button">Print article</button>` +
    `<button id="share-article" type="button">Copy article link</button><output id="share-status" role="status"></output></div></article>` +
    `<section class="related-list"><h2>Related writing</h2><div id="related"${related.length ? '' : ' hidden'}>` +
    `${related.map(x => `<a href="${esc(articlePath(x))}">${esc(x.title)}</a>`).join('')}</div></section></section></main>` +
    `${buildFooter()}<button class="back-top" id="back-top" type="button" hidden>Back to top</button></body></html>`;
  fs.writeFileSync(path.join(OUT_DIR, fname), doc, 'utf8');
  sitemapUrls.push(url);
}

const uniqueUrls = [...new Set(sitemapUrls)];
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${uniqueUrls.map(u => `  <url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`;
fs.writeFileSync(path.join(OUT_DIR, 'sitemap.xml'), sitemapXml, 'utf8');

const robotsTxt = MODE === 'public'
  ? `User-agent: *\nAllow: /\nSitemap: ${BASE_URL}/sitemap.xml\n`
  : `User-agent: *\nDisallow: /\n`;
fs.writeFileSync(path.join(OUT_DIR, 'robots.txt'), robotsTxt, 'utf8');

const htmlCount = fs.readdirSync(OUT_DIR).filter(f => f.endsWith('.html')).length;
console.log(`Built self-host/public_html/ in '${MODE}' mode: ${htmlCount} HTML pages, ${uniqueUrls.length} sitemap URLs.`);
