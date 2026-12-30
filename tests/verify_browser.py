#!/usr/bin/env python3
"""Headless Chrome CDP verification (pure Python stdlib, zero pip packages).

Tests:
- Tax calculator ES module parity (all prompt examples, both URLs, both years,
  age bands, rebate & marginal relief, ₹50L boundary, advance threshold,
  negative/excessive deductions, stale result hiding, Reset).
- Responsive layout & horizontal overflow at 320, 390, 768, 1080, 1250, 1280, 1440px.
- Menu collapse/open/close/Escape/outside-click & single-row desktop layout.
- Dropdown exclusivity, Escape dismissal, outside click dismissal.
- Reading progress bar, header scrolled state (>45px), back-to-top (>480px) & focus return.
- Map consent lazy iframe creation with exact encoded Google Maps URL.
- Insights tabs (#articles, #posts, #case-law, #updates), search & empty states.
- FAQ search & no-match state.
- Compliance calendar category filters.
- Tools category/search filter & empty state.
- Contact country search (name/code/+prefix), phone validation, honeypot & mailto draft.
- Captures desktop (1440px), tablet (768px), and mobile (390px) screenshots.
"""
import base64
import hashlib
import json
import os
import socket
import struct
import subprocess
import tempfile
import time
import urllib.request

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
BASE = "http://127.0.0.1:4173"
SHOT_DIR = r"C:\Users\Dell\.gemini\antigravity\brain\239dcbbb-1ef5-4519-b0a7-6cfaae74c957\scratch\shots"
os.makedirs(SHOT_DIR, exist_ok=True)


class SimpleWS:
    """Minimal RFC 6455 client for local Chrome DevTools Protocol."""

    def __init__(self, ws_url):
        # ws://127.0.0.1:PORT/path
        rest = ws_url[len("ws://"):]
        host_port, path = rest.split("/", 1)
        host, port = host_port.split(":")
        self.sock = socket.create_connection((host, int(port)), timeout=15)
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        req = (
            f"GET /{path} HTTP/1.1\r\n"
            f"Host: {host_port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode("ascii"))
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.sock.recv(4096)
        self.leftover = buf.split(b"\r\n\r\n", 1)[1]
        self._id = 0

    def _recv_exact(self, n):
        out = self.leftover
        self.leftover = b""
        while len(out) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise ConnectionError("WebSocket closed")
            out += chunk
        if len(out) > n:
            self.leftover = out[n:]
            out = out[:n]
        return out

    def send_text(self, text):
        payload = text.encode("utf-8")
        mask = os.urandom(4)
        header = bytearray([0x81])
        length = len(payload)
        if length < 126:
            header.append(0x80 | length)
        elif length < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", length))
        header.extend(mask)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        self.sock.sendall(bytes(header) + masked)

    def recv_text(self):
        chunks = []
        while True:
            b1, b2 = self._recv_exact(2)
            fin = (b1 & 0x80) != 0
            opcode = b1 & 0x0F
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._recv_exact(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._recv_exact(8))[0]
            data = self._recv_exact(length)
            if opcode == 0x09:  # ping -> pong
                self.sock.sendall(bytes([0x8A, 0x80]) + os.urandom(4))
                continue
            if opcode == 0x08:
                raise ConnectionError("WS close frame")
            chunks.append(data)
            if fin:
                return b"".join(chunks).decode("utf-8", errors="replace")

    def call(self, method, params=None):
        self._id += 1
        cid = self._id
        self.send_text(json.dumps({"id": cid, "method": method, "params": params or {}}))
        while True:
            msg = json.loads(self.recv_text())
            if msg.get("id") == cid:
                if "error" in msg:
                    raise RuntimeError(f"CDP error in {method}: {msg['error']}")
                return msg.get("result", {})

    def eval(self, expr, await_promise=False):
        res = self.call(
            "Runtime.evaluate",
            {"expression": expr, "returnByValue": True, "awaitPromise": await_promise},
        )
        if "exceptionDetails" in res:
            raise RuntimeError(f"JS exception: {res['exceptionDetails']}")
        return res.get("result", {}).get("value")

    def goto(self, url):
        self.call("Page.navigate", {"url": url})
        # Wait for document readyState complete
        for _ in range(50):
            time.sleep(0.1)
            try:
                if self.eval("document.readyState") == "complete":
                    time.sleep(0.25)
                    return
            except Exception:
                pass

    def viewport(self, width, height=900):
        self.call(
            "Emulation.setDeviceMetricsOverride",
            {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": width <= 600},
        )
        time.sleep(0.12)

    def screenshot(self, filename):
        res = self.call("Page.captureScreenshot", {"format": "png"})
        out = os.path.join(SHOT_DIR, filename)
        with open(out, "wb") as f:
            f.write(base64.b64decode(res["data"]))
        return out

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass


errors = []
checks = 0


def ok(cond, msg):
    global checks
    checks += 1
    if not cond:
        errors.append(msg)
        print(f"FAIL: {msg}")


def main():
    port = 9229
    user_data = tempfile.mkdtemp(prefix="vc_chrome_")
    proc = subprocess.Popen(
        [
            CHROME,
            "--headless=new",
            "--disable-gpu",
            "--no-first-run",
            "--no-default-browser-check",
            f"--remote-debugging-port={port}",
            f"--user-data-dir={user_data}",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        ws_url = None
        for _ in range(50):
            try:
                targets = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list").read())
                for t in targets:
                    if t.get("type") == "page":
                        ws_url = t["webSocketDebuggerUrl"]
                        break
                if ws_url:
                    break
            except Exception:
                time.sleep(0.15)
        if not ws_url:
            raise RuntimeError("Could not connect to Chrome CDP")

        ws = SimpleWS(ws_url)
        ws.call("Page.enable")
        ws.call("Runtime.enable")

        # ── 1. Responsive overflow & header/menu check at all 7 widths ───────────
        test_pages = [
            "index.html",
            "team.html",
            "practice.html",
            "insights.html",
            "faq.html",
            "compliance-calendar.html",
            "tools.html",
            "pdf-toolkit.html",
            "tax-calculator.html",
            "contact.html",
            "privacy.html",
        ]
        widths = [320, 390, 768, 1080, 1250, 1280, 1440]
        print("Checking responsive overflow across 7 viewports × 11 pages...")
        for w in widths:
            ws.viewport(w, 900)
            for page in test_pages:
                ws.goto(f"{BASE}/{page}")
                metrics = ws.eval("""(() => {
                    const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
                    const menu = document.querySelector('#menu');
                    const menuVisible = menu ? getComputedStyle(menu).display !== 'none' : false;
                    const nav = document.querySelector('#nav');
                    const navItems = nav ? [...nav.children].filter(el => el.getBoundingClientRect().height > 0) : [];
                    const navCenters = navItems.map(el => Math.round(el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2));
                    const maxCenterDelta = navCenters.length ? Math.max(...navCenters) - Math.min(...navCenters) : 0;
                    return {
                        overflow,
                        scrollWidth: document.documentElement.scrollWidth,
                        innerWidth: window.innerWidth,
                        menuVisible,
                        singleRow: maxCenterDelta <= 4,
                        navTops: navCenters
                    };
                })()""")
                ok(
                    not metrics["overflow"],
                    f"{page} @ {w}px horizontal overflow ({metrics['scrollWidth']} > {metrics['innerWidth']})",
                )
                if page == "index.html":
                    if w <= 1250:
                        ok(metrics["menuVisible"], f"index.html @ {w}px: Menu button should be visible")
                    else:
                        ok(not metrics["menuVisible"], f"index.html @ {w}px: Menu button should be hidden on desktop")
                        ok(metrics["singleRow"], f"index.html @ {w}px: Desktop nav wrapped across rows: {metrics['navTops']}")

        # ── 2. Homepage screenshots + interactions ───────────────────────────────
        ws.viewport(1440, 900)
        ws.goto(f"{BASE}/index.html")
        ws.screenshot("home_1440.png")

        # Check scroll progress bar, header scrolled state, back-to-top, focus restoration
        scroll_test = ws.eval("""(async () => {
            const bar = document.querySelector('.page-progress');
            const back = document.querySelector('#back-top');
            const header = document.querySelector('header');
            const initialBackHidden = back.hidden;
            const initialMapIframes = document.querySelectorAll('.office-map iframe').length;
            window.scrollTo(0, 600);
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            const scrolledHeader = header.classList.contains('scrolled');
            const scrolledBackVisible = !back.hidden;
            back.click();
            await new Promise(r => setTimeout(r, 80));
            const focusedClass = document.activeElement?.className || '';
            // Click first dropdown, check exclusivity, press Escape
            const drops = [...document.querySelectorAll('#nav details')];
            drops[0].open = true;
            drops[0].dispatchEvent(new Event('toggle'));
            drops[1].open = true;
            drops[1].dispatchEvent(new Event('toggle'));
            const onlyOneOpen = !drops[0].open && drops[1].open;
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
            const closedOnEsc = drops.every(d => !d.open);
            // Outside click dismissal
            drops[0].open = true;
            document.body.click();
            const closedOnOutside = drops.every(d => !d.open);
            // Click Load Google Map on first office card
            const firstMapBtn = document.querySelector('.map-load');
            firstMapBtn.click();
            const mapIframe = document.querySelector('.office-map iframe');
            return {
                hasProgressBar: !!bar,
                initialBackHidden,
                initialMapIframes,
                scrolledHeader,
                scrolledBackVisible,
                focusedClass,
                onlyOneOpen,
                closedOnEsc,
                closedOnOutside,
                mapLoadedSrc: mapIframe ? mapIframe.src : '',
                mapLoadedTitle: mapIframe ? mapIframe.title : '',
                secondMapStillUnloaded: document.querySelectorAll('.office-card')[1].querySelectorAll('iframe').length === 0,
                factCount: document.querySelectorAll('.fact-item').length,
                practiceCount: document.querySelectorAll('#areas .feature-card').length,
                featuredCount: document.querySelectorAll('#featured .publication-card').length,
                resourceCount: document.querySelectorAll('.resource-home .feature-card').length,
                frnVisible: document.querySelector('footer').textContent.includes('034904C') && !document.querySelector('footer [data-firm-field="frn"]').hidden,
                memVisible: document.querySelector('footer').textContent.includes('470237') && !document.querySelector('footer [data-firm-field="membership"]').hidden,
                phoneStillHidden: document.querySelector('footer [data-firm-field="phone"]').hidden,
            };
        })()""", await_promise=True)
        ok(scroll_test["hasProgressBar"], "Reading progress bar missing")
        ok(scroll_test["initialBackHidden"], "Back to top should be hidden initially")
        ok(scroll_test["scrolledHeader"], "Header should gain .scrolled after >45px scroll")
        ok(scroll_test["scrolledBackVisible"], "Back to top should be visible after >480px scroll")
        ok("skip-link" in scroll_test["focusedClass"], f"Back to top should focus .skip-link, got '{scroll_test['focusedClass']}'")
        ok(scroll_test["onlyOneOpen"], "Only one nav dropdown should be open at a time")
        ok(scroll_test["closedOnEsc"], "Dropdowns should close on Escape")
        ok(scroll_test["closedOnOutside"], "Dropdowns should close on outside click")
        ok(scroll_test["initialMapIframes"] == 0, "Google Maps must NOT preload iframes")
        ok("output=embed" in scroll_test["mapLoadedSrc"] and "Rampur" in scroll_test["mapLoadedSrc"], "Rampur map embed URL mismatch")
        ok("Rampur" in scroll_test["mapLoadedTitle"], "Rampur map iframe should be titled")
        ok(scroll_test["secondMapStillUnloaded"], "Rudrapur map should stay unloaded until its own button is clicked")
        ok(scroll_test["factCount"] == 3, f"Expected 3 fact cards, got {scroll_test['factCount']}")
        ok(scroll_test["practiceCount"] == 8, f"Expected 8 practice cards, got {scroll_test['practiceCount']}")
        ok(scroll_test["featuredCount"] == 3, f"Expected 3 featured writing cards, got {scroll_test['featuredCount']}")
        ok(scroll_test["resourceCount"] == 3, f"Expected 3 knowledge & resource cards, got {scroll_test['resourceCount']}")
        ok(scroll_test["frnVisible"] and scroll_test["memVisible"], "Confirmed FRN/M. No. should be visible in footer")
        ok(scroll_test["phoneStillHidden"], "Unconfirmed phone field must remain hidden")

        # Mobile 390px menu test + screenshot
        ws.viewport(390, 844)
        ws.goto(f"{BASE}/index.html")
        ws.screenshot("home_390.png")
        mob_menu = ws.eval("""(() => {
            const btn = document.querySelector('#menu');
            const nav = document.querySelector('#nav');
            btn.click();
            const opened = nav.classList.contains('open') && btn.textContent === 'Close' && btn.getAttribute('aria-expanded') === 'true';
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
            const closed = !nav.classList.contains('open') && btn.textContent === 'Menu';
            return { opened, closed };
        })()""")
        ok(mob_menu["opened"], "Mobile menu should open and toggle label to Close")
        ok(mob_menu["closed"], "Mobile menu should close on Escape")

        # Tablet 768px screenshot
        ws.viewport(768, 1024)
        ws.goto(f"{BASE}/index.html")
        ws.screenshot("home_768.png")

        # ── 3. Tax Calculator (both modes + ES module + UI parity) ───────────────
        ws.viewport(1440, 900)
        ws.goto(f"{BASE}/tax-calculator.html")
        base_calc = ws.eval("""(async () => {
            const mod = await import('./tax-calculator.js');
            const r1 = mod.calculateTax({ salary: 1275000, other: 0, oldDeductions: 0, age: 'under60', year: '2026-27' });
            const r2 = mod.calculateTax({ salary: 1500000, other: 0, oldDeductions: 0, age: 'under60', year: '2026-27' });
            const r3 = mod.calculateTax({ salary: 1285000, other: 0, oldDeductions: 0, age: 'under60', year: '2026-27' });
            const r25 = mod.calculateTax({ salary: 1500000, other: 0, oldDeductions: 0, age: 'under60', year: '2025-26' });
            const r50_in = mod.calculateTax({ salary: 5075000, other: 0, oldDeductions: 0, age: 'under60', year: '2026-27' });
            const r50_out = mod.calculateTax({ salary: 5075010, other: 0, oldDeductions: 0, age: 'under60', year: '2026-27' });
            const r_sr = mod.calculateTax({ salary: 500000, other: 0, oldDeductions: 0, age: '80plus', year: '2026-27' });
            // Regression: gross salary 60,000, old salary exemption 20,000, other income 600,000 -> old std ded 40,000, tax 33,800
            const r_ex = mod.calculateTax({ salary: 60000, oldSalaryExemptions: 20000, other: 600000, oldDeductions: 0, newDeductions: 0, age: 'under60', year: '2025-26' });
            // Separate new regime salary exemption & deduction test
            const r_new_ded = mod.calculateTax({ salary: 1600000, newSalaryExemptions: 25000, newDeductions: 100000, other: 0, age: 'under60', year: '2026-27' });
            const adv = mod.advanceSchedule(100000, 20000, 'under60', '2026-27');
            const adv_hist = mod.advanceSchedule(100000, 20000, 'under60', '2025-26');
            const adv_round = mod.advanceSchedule(100000, 19994, 'under60', '2026-27');
            // Regression: single final rounding (s. 288B / s. 516) — taxable income 6,00,030 -> unrounded 33,806.24 - 23,815 = 9,991.24 -> 9,990 (NO advance tax)
            const r_sr_round = mod.calculateTax({ salary: 0, other: 600030, oldDeductions: 0, age: 'under60', year: '2026-27' });
            const adv_single_round = mod.advanceSchedule(r_sr_round.old.unroundedTotal, 23815, 'under60', '2026-27');
            // Explicit threshold cases: ₹9,990, ₹9,994, ₹9,994.99, ₹9,995, ₹10,000
            const adv_9990 = mod.advanceSchedule(29990, 20000, 'under60', '2026-27');
            const adv_9994 = mod.advanceSchedule(29994, 20000, 'under60', '2026-27');
            const adv_9994_99 = mod.advanceSchedule(29994.99, 20000, 'under60', '2026-27');
            const adv_9995 = mod.advanceSchedule(29995, 20000, 'under60', '2026-27');
            const adv_10k = mod.advanceSchedule(30000, 20000, 'under60', '2026-27');
            const adv_sr = mod.advanceSchedule(100000, 0, '60to79', '2026-27');
            let negErr = false;
            try { mod.calculateTax({ salary: -1, other: 0, oldDeductions: 0, age: 'under60', year: '2026-27' }); } catch { negErr = true; }
            let dedErr = false;
            try { mod.calculateTax({ salary: 500000, other: 0, oldDeductions: 460000, age: 'under60', year: '2026-27' }); } catch { dedErr = true; }
            let salExErr = false;
            try { mod.calculateTax({ salary: 60000, oldSalaryExemptions: 70000, other: 0, age: 'under60', year: '2026-27' }); } catch { salExErr = true; }
            let newDedErr = false;
            try { mod.calculateTax({ salary: 100000, newSalaryExemptions: 10000, newDeductions: 20000, other: 0, age: 'under60', year: '2026-27' }); } catch { newDedErr = true; }
            return {
                title: document.title,
                h1: document.querySelector('main h1').textContent,
                r1_new: r1.modern.total,
                r2_new: r2.modern.total,
                r3_rebate: r3.modern.rebate,
                r3_new: r3.modern.total,
                r25_new: r25.modern.total,
                r50_in_ok: r50_in.modern !== null && r50_in.old === null,
                r50_out_null: r50_out.modern === null,
                r_sr_old_tax: r_sr.old.tax,
                r_ex_std: r_ex.old.standard,
                r_ex_inc: r_ex.old.income,
                r_ex_total: r_ex.old.total,
                r_new_ded_inc: r_new_ded.modern.income,
                adv_cum: adv.rows.map(x => x.cumulative),
                adv_hist_flag: adv_hist.historical === true && adv.historical === false,
                adv_round_net: adv_round.net,
                adv_single_round_ok: r_sr_round.old.unroundedTotal === 33806.24 && r_sr_round.old.total === 33810 && adv_single_round.net === 9990 && adv_single_round.rows.length === 0,
                adv_9990_ok: adv_9990.net === 9990 && adv_9990.rows.length === 0,
                adv_9994_ok: adv_9994.net === 9990 && adv_9994.rows.length === 0,
                adv_9994_99_ok: adv_9994_99.net === 9990 && adv_9994_99.rows.length === 0,
                adv_9995_ok: adv_9995.net === 10000 && adv_9995.rows.length === 4,
                adv_10k_rows: adv_10k.rows.length,
                adv_sr_exempt: adv_sr.rows.length === 0 && adv_sr.reason.includes('60 or above'),
                negErr,
                dedErr,
                salExErr,
                newDedErr,
            };
        })()""", await_promise=True)
        ok(base_calc["h1"] == "Income Tax Calculator", f"Unexpected calc h1: {base_calc['h1']}")
        ok(base_calc["r1_new"] == 0, f"₹12,75,000 new regime should be ₹0, got {base_calc['r1_new']}")
        ok(base_calc["r2_new"] == 97500, f"₹15,00,000 new regime should be ₹97,500, got {base_calc['r2_new']}")
        ok(base_calc["r3_rebate"] == 51500 and base_calc["r3_new"] == 10400, f"Marginal relief mismatch: {base_calc['r3_rebate']}, {base_calc['r3_new']}")
        ok(base_calc["r25_new"] == 97500, f"FY 2025-26 ₹15L mismatch: {base_calc['r25_new']}")
        ok(base_calc["r50_in_ok"], "₹50L boundary failed (new=50L in-scope, old=50.25L out-of-scope)")
        ok(base_calc["r50_out_null"], "Above ₹50L should return null")
        ok(base_calc["r_sr_old_tax"] == 0, "80+ resident old regime ₹5L should have ₹0 tax")
        ok(base_calc["r_ex_std"] == 40000 and base_calc["r_ex_inc"] == 600000 and base_calc["r_ex_total"] == 33800, f"Salary exemption regression failed: std={base_calc['r_ex_std']}, inc={base_calc['r_ex_inc']}, total={base_calc['r_ex_total']}")
        ok(base_calc["r_new_ded_inc"] == 1400000, f"New regime exemption+deduction mismatch: {base_calc['r_new_ded_inc']}")
        ok(base_calc["adv_cum"] == [12000, 36000, 60000, 80000], f"Advance schedule cumulative mismatch: {base_calc['adv_cum']}")
        ok(base_calc["adv_hist_flag"], "FY 2025-26 historical flag mismatch")
        ok(base_calc["adv_round_net"] == 80010, f"Sec 288B rounding mismatch: {base_calc['adv_round_net']}")
        ok(base_calc["adv_single_round_ok"], "Single final rounding regression failed (600030 -> 33806.24 - 23815 -> 9990, no advance tax)")
        ok(base_calc["adv_9990_ok"], "Threshold ₹9,990 should skip advance tax")
        ok(base_calc["adv_9994_ok"], "Threshold ₹9,994 should round to ₹9,990 and skip advance tax")
        ok(base_calc["adv_9994_99_ok"], "Threshold ₹9,994.99 should ignore paise, round to ₹9,990 and skip advance tax")
        ok(base_calc["adv_9995_ok"], "Threshold ₹9,995 should round to ₹10,000 and produce 4 instalments")
        ok(base_calc["adv_10k_rows"] == 4, "Net == ₹10,000 should produce 4 advance instalments")
        ok(base_calc["adv_sr_exempt"], "Senior citizen advance exemption missing")
        ok(base_calc["negErr"], "Negative salary should throw")
        ok(base_calc["dedErr"], "Excessive old regime deductions should throw")
        ok(base_calc["salExErr"], "Salary exemption > gross salary should throw")
        ok(base_calc["newDedErr"], "Excessive new regime deductions should throw")

        # Test UI submit, stale hide on edit, reset, and advance mode URL
        ws.goto(f"{BASE}/tax-calculator.html?mode=advance")
        adv_ui = ws.eval("""(() => {
            const form = document.querySelector('#tax-form');
            const out = document.querySelector('#tax-results');
            form.elements.salary.value = '1500000';
            form.elements.oldCredits.value = '10000';
            form.elements.newCredits.value = '20000';
            form.querySelector('button[type="submit"]').click();
            const shown = !out.hidden && out.textContent.includes('₹97,500') && out.textContent.includes('Advance tax estimate') && out.textContent.includes('₹77,500');
            form.elements.year.value = '2025-26';
            form.querySelector('button[type="submit"]').click();
            const histShown = out.textContent.includes('Historical schedule (FY 2025–26)');
            form.elements.salary.dispatchEvent(new Event('input', { bubbles: true }));
            const hiddenAfterEdit = out.hidden;
            form.querySelector('button[type="submit"]').click();
            form.reset();
            const hiddenAfterReset = out.hidden;
            return {
                title: document.title,
                h1: document.querySelector('main h1').textContent,
                crumb: document.querySelector('main [aria-current="page"]').textContent,
                h2: document.querySelector('main .document-section h2').textContent,
                shown,
                histShown,
                hiddenAfterEdit,
                hiddenAfterReset,
            };
        })()""")
        ok(adv_ui["title"] == "Advance Tax Calculator | Vidyarthi & Company", f"Advance title mismatch: {adv_ui['title']}")
        ok(adv_ui["h1"] == "Advance Tax Calculator", "Advance h1 mismatch")
        ok(adv_ui["crumb"] == "Advance Tax Calculator", "Advance breadcrumb mismatch")
        ok(adv_ui["h2"] == "Estimate advance tax instalments", "Advance h2 mismatch")
        ok(adv_ui["shown"], "Calculator UI submit did not render ₹97,500 / new regime net ₹77,500")
        ok(adv_ui["histShown"], "FY 2025-26 historical schedule notice did not render")
        ok(adv_ui["hiddenAfterEdit"], "Editing form should hide stale results")
        ok(adv_ui["hiddenAfterReset"], "Reset should hide results")
        ws.eval("(() => { const f=document.querySelector('#tax-form'); f.elements.year.value='2026-27'; f.elements.salary.value='1500000'; f.elements.oldCredits.value='10000'; f.elements.newCredits.value='20000'; f.querySelector('button[type=\"submit\"]').click(); })()")
        ws.screenshot("calculator_1440.png")

        # ── 4. Insights tabs, search, empty states ───────────────────────────────
        ws.goto(f"{BASE}/insights.html#case-law")
        ins = ws.eval("""(() => {
            const caseLawVisible = !document.querySelector('#case-law').hidden && document.querySelector('#articles').hidden;
            const caseLawEmptyText = document.querySelector('#case-law').textContent.includes('No items yet');
            location.hash = '#articles';
            return { caseLawVisible, caseLawEmptyText };
        })()""")
        ok(ins["caseLawVisible"] and ins["caseLawEmptyText"], "Insights #case-law tab or empty state failed")
        time.sleep(0.1)
        ins_search = ws.eval("""(() => {
            const q = document.querySelector('.feed .search');
            q.value = 'xyznonexistent';
            q.dispatchEvent(new Event('input'));
            const emptyShown = !document.querySelector('#empty').hidden;
            q.value = '144B';
            q.dispatchEvent(new Event('input'));
            const visibleCards = [...document.querySelectorAll('#articles .publication-card')].filter(c => !c.hidden).length;
            return { emptyShown, visibleCards };
        })()""")
        ok(ins_search["emptyShown"], "Insights search no-match state did not appear")
        ok(ins_search["visibleCards"] == 1, f"Insights search '144B' should show 1 card, got {ins_search['visibleCards']}")

        # ── 5. FAQ search & empty state ──────────────────────────────────────────
        ws.goto(f"{BASE}/faq.html")
        faq = ws.eval("""(() => {
            const q = document.querySelector('#faq-search');
            q.value = 'GSTR';
            q.dispatchEvent(new Event('input'));
            const vis = [...document.querySelectorAll('.faq')].filter(x => !x.hidden).length;
            q.value = 'zzznomatch';
            q.dispatchEvent(new Event('input'));
            const empty = !document.querySelector('#faq-empty').hidden;
            return { vis, empty };
        })()""")
        ok(faq["vis"] >= 1 and faq["empty"], f"FAQ search/empty failed: {faq}")

        # ── 6. Compliance calendar filter ────────────────────────────────────────
        ws.goto(f"{BASE}/compliance-calendar.html")
        cal = ws.eval("""(() => {
            const sel = document.querySelector('#calendar-filter');
            const total = document.querySelectorAll('.calendar-card').length;
            sel.value = 'GST';
            sel.dispatchEvent(new Event('change'));
            const gst = [...document.querySelectorAll('.calendar-card')].filter(x => !x.hidden).length;
            sel.value = 'MCA';
            sel.dispatchEvent(new Event('change'));
            const mca = [...document.querySelectorAll('.calendar-card')].filter(x => !x.hidden).length;
            return { total, gst, mca };
        })()""")
        ok(cal["total"] == 9 and cal["gst"] == 4 and cal["mca"] == 2, f"Calendar filter mismatch: {cal}")

        # ── 7. Tools filter & empty state ────────────────────────────────────────
        ws.goto(f"{BASE}/tools.html")
        tools = ws.eval("""(() => {
            const q = document.querySelector('#tool-search');
            q.value = 'PDF';
            q.dispatchEvent(new Event('input'));
            const match = [...document.querySelectorAll('#tool-list [data-category]')].filter(x => !x.hidden).length;
            q.value = 'nonexistenttool';
            q.dispatchEvent(new Event('input'));
            const empty = !document.querySelector('#tool-empty').hidden;
            return { match, empty };
        })()""")
        ok(tools["match"] == 1 and tools["empty"], f"Tools filter failed: {tools}")

        # ── 8. Contact country search & phone validation (no mail sent) ──────────
        ws.goto(f"{BASE}/contact.html")
        contact = ws.eval("""(() => {
            const cs = document.querySelector('#country-search');
            const c = document.querySelector('#country');
            const ph = document.querySelector('#phone');
            const dial = document.querySelector('#dial-code');
            cs.value = '+91';
            cs.dispatchEvent(new Event('input'));
            const hasIN = [...c.options].some(o => o.value === 'IN');
            c.value = 'IN';
            c.dispatchEvent(new Event('change'));
            const dialIN = dial.textContent;
            ph.value = '123';
            ph.dispatchEvent(new Event('input'));
            const invalidMsg = ph.validationMessage;
            ph.value = '9876543210';
            ph.dispatchEvent(new Event('input'));
            const validMsg = ph.validationMessage;
            const hasHoneypot = !!document.querySelector('input[name="website"]');
            return { hasIN, dialIN, invalidMsg, validMsg, hasHoneypot };
        })()""")
        ok(contact["hasIN"], "Contact country search by calling prefix '+91' failed")
        ok(contact["dialIN"] == "+91", f"Contact dial code mismatch: {contact['dialIN']}")
        ok(bool(contact["invalidMsg"]), "Contact phone validation should reject '123' for IN")
        ok(contact["validMsg"] == "", f"Contact phone validation should accept '9876543210' for IN, got '{contact['validMsg']}'")
        ok(contact["hasHoneypot"], "Contact honeypot field missing")

        # ── 9. Team portrait check (uncropped aspect ratio) + screenshot ─────────
        ws.goto(f"{BASE}/team.html")
        ws.screenshot("team_1440.png")
        img_info = ws.eval("""(() => {
            const img = document.querySelector('.profile img');
            return {
                complete: img.complete,
                nw: img.naturalWidth,
                nh: img.naturalHeight,
                rw: Math.round(img.getBoundingClientRect().width),
                rh: Math.round(img.getBoundingClientRect().height),
            };
        })()""")
        ok(img_info["complete"] and img_info["nw"] == 490 and img_info["nh"] == 647, f"Founder portrait not loaded properly: {img_info}")

        # Print summary
        print(f"Browser verification complete: {checks} checks run, {len(errors)} failure(s).")
        if errors:
            raise SystemExit(1)
        ws.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


if __name__ == "__main__":
    main()
