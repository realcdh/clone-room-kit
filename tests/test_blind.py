"""The blind parity rebuild loads cleanly and opens the detail panel like the target."""
from playwright.sync_api import expect


def test_blind_rebuild_opens_detail(page, server):
    page.goto(f"{server}/blind-issues/")
    expect(page.locator(".issue")).to_have_count(7)
    page.locator(".issue").nth(2).click()
    expect(page.locator(".detail")).to_be_visible()
    expect(page.locator(".d-key")).to_have_text("NW-108")
    page.click(".detail-close")
    expect(page.locator(".detail")).to_be_hidden()
