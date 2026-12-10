"""Shared fixtures: a static server for the whole proto/ folder and strict browser pages.

Every page opened through `session` fails its test on any console error/warning or pageerror.
"""
import functools
import http.server
import threading
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

PROTO_DIR = Path(__file__).resolve().parent.parent


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class _Server(http.server.ThreadingHTTPServer):
    # A deep accept queue: a page loads ~15 ES modules at once and the default
    # backlog of 5 resets connections under parallel browser contexts.
    request_queue_size = 128
    daemon_threads = True


@pytest.fixture(scope="session")
def server():
    """Serve proto/ over HTTP from a background thread and yield its base URL."""
    handler = functools.partial(_QuietHandler, directory=str(PROTO_DIR))
    httpd = _Server(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{httpd.server_address[1]}"
    httpd.shutdown()
    httpd.server_close()


@pytest.fixture(scope="session")
def chromium_browser():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        yield browser
        browser.close()


class Session:
    """Opens pages in fresh contexts and records console problems."""

    def __init__(self, browser):
        self.browser = browser
        self.contexts = []
        self.problems = []

    def new_context(self, **options):
        ctx = self.browser.new_context(**options)
        self.contexts.append(ctx)
        return ctx

    def new_page(self, context=None, **options):
        ctx = context or self.new_context(**options)
        page = ctx.new_page()
        page.on("console", lambda m: m.type in ("error", "warning") and self.problems.append(f"console.{m.type}: {m.text}"))
        page.on("pageerror", lambda e: self.problems.append(f"pageerror: {e}"))
        return page

    def close(self):
        for ctx in self.contexts:
            ctx.close()


@pytest.fixture
def session(chromium_browser):
    s = Session(chromium_browser)
    yield s
    s.close()
    assert not s.problems, "console problems:\n" + "\n".join(s.problems)


@pytest.fixture
def page(session):
    return session.new_page()
