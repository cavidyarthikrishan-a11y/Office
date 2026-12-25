// Cloudflare Worker-compatible fetch handler for Vidyarthi and Company.
// Expects an ASSETS binding pointing to ./self-host/public_html/.
// Owner routes (/editor.html, /projects.html, /checks.html, /manage, /projects)
// are blocked unless handled behind verified server-side authentication.

const MIME_BY_EXT = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.zip': 'application/zip',
};

const BLOCKED_PREFIXES = ['/editor.html', '/projects.html', '/checks.html', '/read.html', '/projects.js', '/manage', '/projects'];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = decodeURIComponent(url.pathname);

    if (BLOCKED_PREFIXES.some(p => pathname === p || pathname.startsWith(p + '/'))) {
      return new Response(JSON.stringify({ error: 'Authentication required.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }

    const assetRes = await env.ASSETS.fetch(request);
    if (assetRes.status === 404) {
      const notFoundUrl = new URL('/404.html', url.origin);
      const fallback = await env.ASSETS.fetch(new Request(notFoundUrl.toString(), { method: 'GET' }));
      return new Response(fallback.body, {
        status: 404,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Robots-Tag': 'noindex, nofollow',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const headers = new Headers(assetRes.headers);
    const match = pathname.match(/(\.[a-z0-9]+)$/i);
    if (match && MIME_BY_EXT[match[1].toLowerCase()]) {
      headers.set('Content-Type', MIME_BY_EXT[match[1].toLowerCase()]);
    }
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (env.PREVIEW_MODE === '1') {
      headers.set('X-Robots-Tag', 'noindex, nofollow');
    }

    return new Response(assetRes.body, { status: assetRes.status, headers });
  },
};
