"""Behaviour checks for the clean-room TodoMVC-spec rehearsal, one per spec section."""
import json

from playwright.sync_api import expect


def open_app(page, server, hash_=""):
    page.goto(f"{server}/rehearsal-todo/{hash_}")
    return page


def add(page, *titles):
    for t in titles:
        page.fill(".new-todo", t)
        page.press(".new-todo", "Enter")


def test_no_todos_hides_main_and_footer(page, server):
    open_app(page, server)
    assert page.locator(".main").is_hidden()
    assert page.locator(".footer").is_hidden()
    expect(page.locator(".new-todo")).to_be_focused()


def test_new_todo_trims_and_ignores_empty(page, server):
    open_app(page, server)
    add(page, "   ", "  Water plants  ")
    expect(page.locator(".todo-list li")).to_have_count(1)
    assert page.locator(".todo-list li label").inner_text() == "Water plants"
    assert page.input_value(".new-todo") == ""


def test_counter_pluralises(page, server):
    open_app(page, server)
    add(page, "a")
    assert page.locator(".todo-count").inner_text() == "1 item left"
    add(page, "b")
    assert page.locator(".todo-count").inner_text() == "2 items left"
    assert page.locator(".todo-count strong").inner_text() == "2"


def test_toggle_all_and_clear_completed(page, server):
    open_app(page, server)
    add(page, "a", "b")
    page.click("label[for='toggle-all']")
    expect(page.locator(".todo-list li.completed")).to_have_count(2)
    assert page.locator(".todo-count").inner_text() == "0 items left"
    page.click(".clear-completed")
    assert page.locator(".main").is_hidden()
    assert not page.is_checked(".toggle-all")


def test_toggle_all_follows_items(page, server):
    open_app(page, server)
    add(page, "a", "b")
    for t in page.locator(".todo-list li .toggle").all():
        t.check(force=True)
    assert page.is_checked(".toggle-all")
    page.locator(".todo-list li .toggle").first.uncheck(force=True)
    assert not page.is_checked(".toggle-all")


def test_edit_save_cancel_and_empty_destroys(page, server):
    open_app(page, server)
    add(page, "draft")
    page.dblclick(".todo-list li label")
    expect(page.locator(".todo-list li.editing")).to_have_count(1)
    page.fill(".todo-list li .edit", "  final  ")
    page.press(".todo-list li .edit", "Enter")
    assert page.locator(".todo-list li label").inner_text() == "final"
    page.dblclick(".todo-list li label")
    page.fill(".todo-list li .edit", "discarded")
    page.press(".todo-list li .edit", "Escape")
    assert page.locator(".todo-list li label").inner_text() == "final"
    page.dblclick(".todo-list li label")
    page.fill(".todo-list li .edit", "blurred")
    page.click("h1")
    assert page.locator(".todo-list li label").inner_text() == "blurred"
    page.dblclick(".todo-list li label")
    page.fill(".todo-list li .edit", "   ")
    page.press(".todo-list li .edit", "Enter")
    expect(page.locator(".todo-list li")).to_have_count(0)


def test_destroy_on_hover(page, server):
    open_app(page, server)
    add(page, "a")
    page.hover(".todo-list li")
    page.click(".todo-list li .destroy")
    expect(page.locator(".todo-list li")).to_have_count(0)


def test_persistence_uses_spec_keys_and_not_editing(page, server):
    open_app(page, server)
    add(page, "keep me")
    page.dblclick(".todo-list li label")
    stored = json.loads(page.evaluate("localStorage.getItem('todos-rehearsal')"))
    assert set(stored[0]) == {"id", "title", "completed"}
    page.reload()
    expect(page.locator(".todo-list li.editing")).to_have_count(0)
    assert page.locator(".todo-list li label").inner_text() == "keep me"


def test_routing_filters_and_survives_reload(page, server):
    open_app(page, server)
    add(page, "a", "b")
    page.locator(".todo-list li .toggle").first.check(force=True)
    page.click(".filters a[href='#/active']")
    expect(page.locator(".todo-list li")).to_have_count(1)
    assert page.locator(".filters a.selected").inner_text() == "Active"
    page.locator(".todo-list li .toggle").first.click(force=True)  # item leaves the Active view
    expect(page.locator(".todo-list li")).to_have_count(0)
    page.reload()
    assert page.locator(".filters a.selected").inner_text() == "Active"
    page.click(".filters a[href='#/completed']")
    expect(page.locator(".todo-list li")).to_have_count(2)


def test_corrupt_storage_starts_empty(page, server):
    open_app(page, server)
    page.evaluate("localStorage.setItem('todos-rehearsal', '{not json')")
    page.reload()
    assert page.locator(".main").is_hidden()
