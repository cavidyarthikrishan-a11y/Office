#!/usr/bin/env node
// Optional Node.js 22+ server outside public_html (zero npm dependencies).
// Serves public static assets from ../self-host/public_html/ and, when
// OWNER_EMAIL and OWNER_PASSWORD_HASH (scrypt salt:hash) are configured,
// exposes privately authenticated owner endpoints (/editor.html, /projects.html,
// /checks.html, /read.html, /manage, /projects).
// NEVER trusts client-supplied identity headers; fails closed when unauthenticated.

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.dirname(SERVER_DIR);
const PUBLIC_DIR = path.resolve(process.env.PUBLIC_DIR || path.join(PROJECT_ROOT, 'self-host', 'public_html'));
const WEB_DIR = path.resolve(process.env.WEB_DIR || path.join(PROJECT_ROOT, 'web'));
const PRIVATE_DATA_DIR = path.resolve(process.env.PRIVATE_DATA_DIR || path.join(PROJECT_ROOT, 'private-data'));

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const OWNER_EMAIL = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
const OWNER_PASSWORD_HASH = (process.env.OWNER_PASSWORD_HASH || '').trim(); // format: "<hexSalt>:<hexScryptKey>"
const MAX_ZIP_BYTES = 52428800; // 50 MB

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.zip': 'application/zip',
};

const OWNER_PAGES = new Set(['/editor.html', '/projects.html', '/checks.html', '/read.html', '/projects.js']);
const sessions = new Map(); // token -> { email, expiresAt }

function ensurePrivateStore() {
  fs.mkdirSync(path.join(PRIVATE_DATA_DIR, 'uploads'), { recursive: true });
  for (const [fn, initial] of [['writing.json', '[]\n'], ['tools.json', '[]\n']]) {
    const p = path.join(PRIVATE_DATA_DIR, fn);
    if (!fs.existsSync(p)) fs.writeFileSync(p, initial, 'utf8');
  }
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [saltHex, keyHex] = stored.split(':');
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function getAuthenticatedOwner(req) {
  if (!OWNER_EMAIL || !OWNER_PASSWORD_HASH) return null;
  const token = parseCookies(req).vc_session;
  if (!token) return null;
  const sess = sessions.get(token);
  if (!sess || sess.expiresAt < Date.now()) {
    if (token) sessions.delete(token);
    return null;
  }
  return sess.email;
}

function readJson(filePath) {
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

function sendJson(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

function sendHtml(res, status, html, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(html);
}

async function readBody(req, limit = 2_500_000) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) throw new Error('Payload too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function promoteScheduled() {
  const writingPath = path.join(PRIVATE_DATA_DIR, 'writing.json');
  const rows = readJson(writingPath);
  let changed = false;
  const now = Date.now();
  for (const row of rows) {
    if (row.scheduled && Date.parse(row.scheduled.date) <= now) {
      row.live = { ...row.scheduled };
      delete row.scheduled;
      changed = true;
    }
  }
  if (changed) fs.writeFileSync(writingPath, JSON.stringify(rows, null, 2), 'utf8');
  return rows;
}

function safeFileUnder(root, rel) {
  const resolved = path.resolve(root, rel.replace(/^\/+/, ''));
  return (resolved === root || resolved.startsWith(root + path.sep)) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()
    ? resolved
    : null;
}

function loginPage(message = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Owner Sign In | Vidyarthi and Company</title><link rel="stylesheet" href="site.css"></head><body><main id="main" style="max-width:440px;margin:80px auto;padding:32px;background:#fff;border:1px solid #dce5e2;border-radius:18px"><h1>Owner sign in</h1>${message ? `<p role="alert">${message}</p>` : ''}<form method="post" action="/__owner/login" style="display:grid;gap:14px"><label>Email<input name="email" type="email" required autocomplete="username"></label><label>Password<input name="password" type="password" required autocomplete="current-password"></label><button class="btn" type="submit">Sign in</button></form></main></body></html>`;
}

ensurePrivateStore();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = decodeURIComponent(url.pathname);

  // Dynamic public publications feed (promotes due IST scheduled snapshots)
  if (pathname === '/publications' && req.method === 'GET') {
    const rows = promoteScheduled();
    const live = rows
      .filter(r => r.live)
      .map(r => ({ id: r.id, title: r.live.title, body: r.live.body, category: r.live.category, law: r.live.law || '', date: r.live.date }));
    return sendJson(res, 200, live);
  }

  // Owner login endpoint
  if (pathname === '/__owner/login' && req.method === 'POST') {
    if (!OWNER_EMAIL || !OWNER_PASSWORD_HASH) {
      return sendJson(res, 503, { error: 'Owner authentication is not configured on this server.' });
    }
    const raw = (await readBody(req, 16384)).toString('utf8');
    const params = new URLSearchParams(raw);
    const email = (params.get('email') || '').trim().toLowerCase();
    const password = params.get('password') || '';
    if (email !== OWNER_EMAIL || !verifyPassword(password, OWNER_PASSWORD_HASH)) {
      return sendHtml(res, 403, loginPage('Invalid credentials.'));
    }
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { email, expiresAt: Date.now() + 8 * 3600 * 1000 });
    res.writeHead(303, {
      Location: '/editor.html',
      'Set-Cookie': `vc_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`,
    });
    return res.end();
  }

  if (pathname === '/__owner/logout' && req.method === 'POST') {
    const token = parseCookies(req).vc_session;
    if (token) sessions.delete(token);
    res.writeHead(303, { Location: '/', 'Set-Cookie': 'vc_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
    return res.end();
  }

  // Privately authenticated writing API
  if (pathname === '/manage') {
    if (!getAuthenticatedOwner(req)) return sendJson(res, 403, { error: 'Sign in with the site owner account.' });
    const writingPath = path.join(PRIVATE_DATA_DIR, 'writing.json');
    if (req.method === 'GET') return sendJson(res, 200, promoteScheduled());
    if (req.method === 'POST') {
      try {
        const body = JSON.parse((await readBody(req, 2_500_000)).toString('utf8'));
        const rows = promoteScheduled();
        if (body.action === 'restore') {
          if (!Array.isArray(body.records)) return sendJson(res, 400, { error: 'Invalid backup payload.' });
          let count = 0;
          for (const rec of body.records) {
            if (!rec?.title) continue;
            rows.unshift({
              id: crypto.randomUUID(),
              revision: 1,
              title: String(rec.title).slice(0, 180),
              category: ['articles', 'posts', 'case-law', 'updates'].includes(rec.category) ? rec.category : 'articles',
              law: String(rec.law || '').slice(0, 180),
              body: String(rec.body || '').slice(0, 60000),
              updatedAt: new Date().toISOString(),
            });
            count++;
          }
          fs.writeFileSync(writingPath, JSON.stringify(rows, null, 2), 'utf8');
          return sendJson(res, 200, { count });
        }
        const id = body.id || crypto.randomUUID();
        let entry = rows.find(r => r.id === id);
        if (!entry) {
          entry = { id, revision: 0 };
          rows.unshift(entry);
        } else if (body.revision && body.revision !== entry.revision) {
          return sendJson(res, 409, { error: 'This entry was modified in another session. Reload first.' });
        }
        entry.revision = (entry.revision || 0) + 1;
        entry.title = String(body.title || '').trim().slice(0, 180);
        entry.category = ['articles', 'posts', 'case-law', 'updates'].includes(body.category) ? body.category : 'articles';
        entry.law = String(body.law || '').trim().slice(0, 180);
        entry.body = String(body.body || '').slice(0, 60000);
        entry.updatedAt = new Date().toISOString();

        if (body.action === 'publish') {
          if (!entry.body.trim()) return sendJson(res, 400, { error: 'Enter the article text before publishing.' });
          entry.live = { title: entry.title, category: entry.category, law: entry.law, body: entry.body, date: new Date().toISOString() };
          delete entry.scheduled;
        } else if (body.action === 'schedule') {
          const ts = Date.parse(body.scheduledAt || '');
          if (!entry.body.trim() || !Number.isFinite(ts) || ts <= Date.now()) {
            return sendJson(res, 400, { error: 'Choose a valid future date and time (India time).' });
          }
          // Keep scheduled snapshot separate from subsequent draft edits
          entry.scheduled = { title: entry.title, category: entry.category, law: entry.law, body: entry.body, date: new Date(ts).toISOString() };
        } else if (body.action === 'withdraw') {
          delete entry.live;
          delete entry.scheduled;
        }
        fs.writeFileSync(writingPath, JSON.stringify(rows, null, 2), 'utf8');
        return sendJson(res, 200, entry);
      } catch (err) {
        return sendJson(res, 400, { error: err.message || 'Invalid request.' });
      }
    }
  }

  // Privately authenticated tool management API (enforces 50 MB limit)
  if (pathname === '/projects') {
    if (!getAuthenticatedOwner(req)) return sendJson(res, 403, { error: 'Sign in with the site owner account.' });
    const toolsPath = path.join(PRIVATE_DATA_DIR, 'tools.json');
    if (req.method === 'GET') return sendJson(res, 200, readJson(toolsPath));
    if (req.method === 'POST') {
      const contentLength = Number(req.headers['content-length'] || 0);
      if (contentLength > MAX_ZIP_BYTES + 1024 * 1024) {
        return sendJson(res, 413, { error: 'Maximum file size is 50 MB.' });
      }
      return sendJson(res, 501, { error: 'Connect multipart upload parsing or upload ZIP packages via CLI in production.' });
    }
  }

  // Guard owner-only HTML/JS pages
  if (OWNER_PAGES.has(pathname)) {
    if (!getAuthenticatedOwner(req)) {
      if (pathname.endsWith('.js')) return sendJson(res, 403, { error: 'Owner authentication required.' });
      if (!OWNER_EMAIL || !OWNER_PASSWORD_HASH) {
        return sendHtml(res, 403, loginPage('Owner credentials are not configured (set OWNER_EMAIL and OWNER_PASSWORD_HASH).'));
      }
      return sendHtml(res, 401, loginPage());
    }
    const target = safeFileUnder(WEB_DIR, pathname);
    if (target) {
      const ext = path.extname(target).toLowerCase();
      const buf = fs.readFileSync(target);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': buf.length, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
      return res.end(buf);
    }
  }

  // Public static serving from self-host/public_html/
  const target = safeFileUnder(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  if (!target) {
    const p404 = path.join(PUBLIC_DIR, '404.html');
    const body = fs.existsSync(p404) ? fs.readFileSync(p404) : Buffer.from('Page not found');
    res.writeHead(404, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': body.length,
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
    });
    return req.method === 'HEAD' ? res.end() : res.end(body);
  }
  const ext = path.extname(target).toLowerCase();
  const data = fs.readFileSync(target);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': data.length,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...(process.env.PREVIEW_MODE !== '0' ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}),
  });
  return req.method === 'HEAD' ? res.end() : res.end(data);
});

server.listen(PORT, HOST, () => {
  console.log(`Server listening at http://${HOST}:${PORT}/ (public root: ${PUBLIC_DIR})`);
});
