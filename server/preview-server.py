#!/usr/bin/env python3
"""Private localhost HTTP preview server for self-host/public_html/.

Serves correct MIME types (.js, .webp, .zip, .xml, .json, .css, .html, .txt),
returns HTTP 404 with the custom 404.html page for missing routes, and emits
X-Robots-Tag: noindex, nofollow for private review previews.
"""
import argparse
import http.server
import os
import posixpath
import socketserver
import urllib.parse

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".webp": "image/webp",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".zip": "application/zip",
    ".ico": "image/x-icon",
}

ROOT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "self-host", "public_html")


def make_handler(docroot: str):
    docroot_real = os.path.realpath(docroot)

    class PreviewHandler(http.server.BaseHTTPRequestHandler):
        def _send_common_headers(self, content_type: str, length: int):
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(length))
            self.send_header("X-Robots-Tag", "noindex, nofollow")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
            self.send_header("Cache-Control", "no-store")

        def _resolve(self):
            parsed = urllib.parse.urlsplit(self.path)
            raw_path = urllib.parse.unquote(parsed.path)
            if raw_path == "/":
                rel = "index.html"
            else:
                rel = posixpath.normpath(raw_path).lstrip("/")
            if rel.startswith("..") or "/.." in rel:
                return None
            full = os.path.realpath(os.path.join(docroot_real, rel))
            if not (full == docroot_real or full.startswith(docroot_real + os.sep)):
                return None
            if os.path.isdir(full):
                index_file = os.path.join(full, "index.html")
                return index_file if os.path.isfile(index_file) else None
            return full if os.path.isfile(full) else None

        def _serve_404(self, head_only: bool = False):
            page404 = os.path.join(docroot_real, "404.html")
            body = open(page404, "rb").read() if os.path.isfile(page404) else b"Page not found"
            self.send_response(404)
            self._send_common_headers("text/html; charset=utf-8", len(body))
            self.end_headers()
            if not head_only:
                self.wfile.write(body)

        def do_HEAD(self):
            target = self._resolve()
            if not target:
                self._serve_404(head_only=True)
                return
            ext = os.path.splitext(target)[1].lower()
            ctype = MIME_TYPES.get(ext, "application/octet-stream")
            size = os.path.getsize(target)
            self.send_response(200)
            self._send_common_headers(ctype, size)
            self.end_headers()

        def do_GET(self):
            target = self._resolve()
            if not target:
                self._serve_404(head_only=False)
                return
            ext = os.path.splitext(target)[1].lower()
            ctype = MIME_TYPES.get(ext, "application/octet-stream")
            data = open(target, "rb").read()
            self.send_response(200)
            self._send_common_headers(ctype, len(data))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, format, *args):
            pass

    return PreviewHandler


class ReusableTCPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True


def main():
    parser = argparse.ArgumentParser(description="Serve Vidyarthi preview locally.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=4173)
    parser.add_argument("--dir", default=ROOT_DIR)
    args = parser.parse_args()

    handler = make_handler(args.dir)
    with ReusableTCPServer((args.host, args.port), handler) as httpd:
        print(f"Preview server running at http://{args.host}:{args.port}/ (serving {args.dir})", flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
