"""End-to-end tests for Rehearsal Board (served by the shared `server` fixture)."""
import json
import re

from playwright.sync_api import expect

READY = "[data-testid=empty-board], [data-testid=board], [data-testid=list], [data-testid=no-results]"
SAMPLE_COUNT = 8


# ---------- helpers ----------

def open_app(page, server, suffix=""):
    page.goto(f"{server}/rehearsal-board/{suffix}")
    page.wait_for_selector(READY)


def reload_app(page):
    page.reload()
    page.wait_for_selector(READY)


def mod(page):
    return page.evaluate("/Mac|iPhone|iPad/.test(navigator.platform) ? 'Meta' : 'Control'")


def load_sample(page):
    page.get_by_role("button", name="Load sample data").click()
    expect(page.locator(".card")).to_have_count(SAMPLE_COUNT)


def card(page, title):
    return page.locator(".card", has_text=title)


def column_titles(page, status):
    return page.locator(f'.column[data-status="{status}"] .card-title').all_text_contents()


def create_issue(page, title):
    page.get_by_role("button", name=re.compile("New issue")).click()
    dialog = page.get_by_role("dialog")
    dialog.get_by_label("Title").fill(title)
    dialog.get_by_role("button", name="Save").click()
    expect(dialog).to_be_hidden()


def store_get(page, key):
    return page.evaluate("k => localStorage.getItem(k)", key)


def drag(page, source, x, y):
    box = source.bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.down()
    page.mouse.move(x, y, steps=12)
    page.mouse.up()


# ---------- boot, empty states ----------

def test_skeleton_then_board(page, server):
    page.goto(f"{server}/rehearsal-board/?slow=1")
    skeleton = page.locator("[data-testid=skeleton]")
    expect(skeleton).to_be_visible()
    expect(skeleton.locator(".column")).to_have_count(4)
    expect(page.locator("[data-testid=empty-board]")).to_be_visible(timeout=3000)
    expect(skeleton).to_have_count(0)


def test_empty_state_and_sample_data(page, server):
    open_app(page, server)
    expect(page.get_by_role("heading", name="No issues yet")).to_be_visible()
    expect(page.get_by_role("button", name="Create issue (C)")).to_be_visible()
    load_sample(page)
    for status in ("backlog", "todo", "in_progress", "done"):
        expect(page.locator(f'.column[data-status="{status}"] .count')).to_have_text("2")
    expect(page.locator("footer")).to_contain_text("original clean-room practice build for Clone Hackathon (haX.baby)")


# ---------- create / edit / delete ----------

def test_create_validation_then_success(page, server):
    open_app(page, server)
    opener = page.get_by_role("button", name=re.compile("New issue"))
    opener.click()
    dialog = page.get_by_role("dialog")
    expect(dialog).to_have_attribute("aria-modal", "true")
    title = dialog.get_by_label("Title")
    expect(title).to_be_focused()

    dialog.get_by_role("button", name="Save").click()
    expect(dialog.get_by_text("Title is required")).to_be_visible()
    expect(title).to_have_attribute("aria-invalid", "true")

    title.fill("Hello")
    expect(dialog.get_by_text("Title is required")).to_be_hidden()
    expect(dialog.locator(".counter")).to_have_text("5/120")
    dialog.get_by_label("Labels", exact=True).fill("bug, ui")
    expect(dialog.locator(".chip")).to_have_count(2)
    dialog.get_by_label("Status").select_option("in_progress")
    dialog.get_by_label("Priority").select_option("2")
    page.keyboard.press(f"{mod(page)}+Enter")

    expect(dialog).to_be_hidden()
    created = page.locator('.column[data-status="in_progress"] .card', has_text="Hello")
    expect(created).to_have_count(1)
    expect(created).to_contain_text("High")
    expect(created.locator(".tag")).to_have_text(["bug", "ui"])
    expect(opener).to_be_focused()


def test_title_is_limited_to_120_chars(page, server):
    open_app(page, server)
    page.keyboard.press("c")
    title = page.get_by_role("dialog").get_by_label("Title")
    title.fill("x" * 150)
    expect(page.locator(".counter")).to_have_text("120/120")


def test_edit_issue(page, server):
    open_app(page, server)
    load_sample(page)
    card(page, "Write release notes").dblclick()
    dialog = page.get_by_role("dialog")
    expect(dialog.get_by_role("heading", name="Edit RB-2")).to_be_visible()
    dialog.get_by_label("Title").fill("Write launch notes")
    page.keyboard.press(f"{mod(page)}+Enter")
    expect(dialog).to_be_hidden()
    expect(card(page, "Write launch notes")).to_have_count(1)
    expect(card(page, "Write release notes")).to_have_count(0)
    expect(card(page, "Write launch notes")).to_be_focused()


def test_delete_with_undo_toast(page, server):
    open_app(page, server)
    load_sample(page)
    card(page, "Set up CI smoke test").click()
    page.keyboard.press("x")
    toast = page.locator(".toast")
    expect(toast).to_have_text("Deleted RB-8 · Undo")
    expect(page.locator("#toasts")).to_have_attribute("aria-live", "polite")
    expect(page.locator(".card")).to_have_count(SAMPLE_COUNT - 1)
    toast.get_by_role("button", name="Undo").click()
    expect(page.locator('.column[data-status="done"]').get_by_text("Set up CI smoke test")).to_be_visible()
    expect(page.locator(".card")).to_have_count(SAMPLE_COUNT)


def test_delete_toast_expires(page, server):
    open_app(page, server)
    load_sample(page)
    card(page, "Write release notes").click()
    page.keyboard.press("x")
    expect(page.locator(".toast")).to_have_count(1)
    expect(page.locator(".toast")).to_have_count(0, timeout=8000)
    expect(page.locator(".card")).to_have_count(SAMPLE_COUNT - 1)


# ---------- undo / redo ----------

def test_undo_redo_shortcuts(page, server):
    open_app(page, server)
    create_issue(page, "Alpha")
    expect(card(page, "Alpha")).to_have_count(1)
    key = mod(page)
    page.keyboard.press(f"{key}+z")
    expect(card(page, "Alpha")).to_have_count(0)
    page.keyboard.press(f"Shift+{key}+z")
    expect(card(page, "Alpha")).to_have_count(1)
    # a new action clears redo
    page.keyboard.press(f"{key}+z")
    create_issue(page, "Beta")
    page.keyboard.press(f"Shift+{key}+z")
    expect(card(page, "Alpha")).to_have_count(0)
    expect(card(page, "Beta")).to_have_count(1)


def test_history_is_capped_and_redo_cleared(page, server):
    open_app(page, server)
    result = page.evaluate(
        """async () => {
            const { createHistory } = await import('/rehearsal-board/src/history.js');
            const h = createHistory(100);
            for (let i = 0; i < 150; i++) h.push({ i });
            const size = h.size;
            h.undo({ i: 'now' });
            const redoBefore = h.canRedo;
            h.push({ i: 'new' });
            return { size, redoBefore, redoAfter: h.canRedo };
        }"""
    )
    assert result == {"size": 100, "redoBefore": True, "redoAfter": False}


# ---------- search and filters ----------

def test_search_no_results_and_clear(page, server):
    open_app(page, server)
    load_sample(page)
    page.keyboard.press("/")
    search = page.get_by_label("Search issues")
    expect(search).to_be_focused()
    search.fill("zzz")
    expect(page.get_by_text("No issues match “zzz”")).to_be_visible()
    page.get_by_role("button", name="Clear search").click()
    expect(search).to_have_value("")
    expect(page.locator(".card")).to_have_count(SAMPLE_COUNT)


def test_search_matches_title_key_and_labels(page, server):
    open_app(page, server)
    load_sample(page)
    search = page.get_by_label("Search issues")
    search.fill("CRASH")
    expect(page.locator(".card")).to_have_count(1)
    search.fill("RB-3")
    expect(card(page, "Add keyboard shortcut help")).to_have_count(1)
    expect(page.locator(".card")).to_have_count(1)
    search.fill("bug")
    expect(page.locator(".card")).to_have_count(2)


def test_priority_filter_and_hash_restore(page, server):
    open_app(page, server)
    load_sample(page)
    page.get_by_label("Search issues").fill("crash")
    page.get_by_label("Filter by priority").select_option("1")
    expect(page.locator(".card")).to_have_count(1)
    assert "q=crash" in page.url and "p=1" in page.url
    reload_app(page)
    expect(page.get_by_label("Search issues")).to_have_value("crash")
    expect(page.get_by_label("Filter by priority")).to_have_value("1")
    expect(page.locator(".card")).to_have_count(1)


def test_label_chip_filter(page, server):
    open_app(page, server)
    load_sample(page)
    page.get_by_role("button", name="a11y", exact=True).click()
    expect(page.locator(".card")).to_have_count(1)
    expect(page.get_by_role("button", name="a11y", exact=True)).to_have_attribute("aria-pressed", "true")
    assert "l=a11y" in page.url


# ---------- keyboard ----------

def test_keyboard_navigation_and_edits(page, server):
    open_app(page, server)
    load_sample(page)
    selected = page.locator('.card[aria-selected="true"]')
    page.keyboard.press("j")
    expect(selected).to_have_count(1)
    expect(selected).to_contain_text("Add keyboard shortcut help")
    page.keyboard.press("j")
    expect(selected).to_contain_text("Crash when title is empty")
    page.keyboard.press("k")
    expect(selected).to_contain_text("Add keyboard shortcut help")
    page.keyboard.press("l")
    expect(selected).to_contain_text("Fix card flicker while dragging")
    page.keyboard.press("h")
    expect(selected).to_contain_text("Add keyboard shortcut help")

    page.keyboard.press("s")  # todo -> in progress
    expect(page.locator('.column[data-status="in_progress"]')).to_contain_text("Add keyboard shortcut help")
    page.keyboard.press("[")
    expect(page.locator('.column[data-status="todo"]')).to_contain_text("Add keyboard shortcut help")
    page.keyboard.press("]")
    expect(page.locator('.column[data-status="in_progress"]')).to_contain_text("Add keyboard shortcut help")

    page.keyboard.press("2")
    expect(selected).to_contain_text("High")
    page.keyboard.press("0")
    expect(selected).not_to_contain_text("High")
    expect(selected).not_to_contain_text("Medium")
    page.keyboard.press(f"{mod(page)}+z")
    expect(selected).to_contain_text("High")

    page.keyboard.press("e")
    expect(page.get_by_role("dialog").get_by_role("heading", name="Edit RB-3")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_be_hidden()
    page.keyboard.press("Enter")
    expect(page.get_by_role("dialog")).to_be_visible()


def test_shortcuts_ignored_while_typing(page, server):
    open_app(page, server)
    load_sample(page)
    search = page.get_by_label("Search issues")
    search.click()
    page.keyboard.type("cjx")
    expect(search).to_have_value("cjx")
    expect(page.get_by_role("dialog")).to_have_count(0)
    expect(page.locator('.card[aria-selected="true"]')).to_have_count(0)


def test_shortcut_help_dialog(page, server):
    open_app(page, server)
    page.keyboard.press("?")
    dialog = page.get_by_role("dialog", name="Keyboard shortcuts")
    expect(dialog).to_be_visible()
    expect(dialog).to_contain_text("Command palette")
    page.keyboard.press("Escape")
    expect(dialog).to_be_hidden()


def test_focus_ring_and_trap(page, server):
    open_app(page, server)
    page.keyboard.press("Tab")
    outline = page.evaluate("(() => { const s = getComputedStyle(document.activeElement); return [s.outlineStyle, s.outlineWidth]; })()")
    assert outline == ["solid", "2px"]

    page.keyboard.press("c")
    dialog = page.get_by_role("dialog")
    for _ in range(12):
        page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.closest('[role=dialog]') !== null")
    for _ in range(12):
        page.keyboard.press("Shift+Tab")
        assert page.evaluate("document.activeElement.closest('[role=dialog]') !== null")
    expect(dialog).to_be_visible()


# ---------- command palette ----------

def test_command_palette(page, server):
    open_app(page, server)
    key = mod(page)
    page.keyboard.press(f"{key}+k")
    palette = page.get_by_role("combobox", name="Command palette")
    expect(palette).to_be_focused()
    expect(page.get_by_role("listbox", name="Results")).to_be_visible()
    palette.fill("lsd")  # subsequence of "Load sample data"
    expect(page.get_by_role("option", name=re.compile("Load sample data"))).to_have_count(1)
    page.keyboard.press("Enter")
    expect(page.locator(".card")).to_have_count(SAMPLE_COUNT)

    page.keyboard.press(f"{key}+k")
    page.get_by_role("combobox", name="Command palette").fill("crash")
    expect(page.get_by_role("listbox", name="Results").get_by_role("option", name=re.compile("RB-4"))).to_have_count(1)
    page.keyboard.press("Enter")
    expect(page.locator('.card[aria-selected="true"]')).to_contain_text("Crash when title is empty")
    expect(card(page, "Crash when title")).to_be_focused()

    page.keyboard.press(f"{key}+k")
    palette = page.get_by_role("combobox", name="Command palette")
    palette.fill("tgv")
    page.keyboard.press("Enter")
    expect(page.locator("[data-testid=list]")).to_be_visible()


def test_palette_arrows_escape_and_clear_all(page, server):
    open_app(page, server)
    load_sample(page)
    key = mod(page)
    page.keyboard.press(f"{key}+k")
    palette = page.get_by_role("combobox", name="Command palette")
    options = page.get_by_role("listbox", name="Results").get_by_role("option")
    expect(options.first).to_have_attribute("aria-selected", "true")
    palette.press("ArrowDown")
    expect(options.nth(1)).to_have_attribute("aria-selected", "true")
    expect(palette).to_have_attribute("aria-activedescendant", re.compile(r"-1$"))
    page.keyboard.press("Escape")
    expect(palette).to_be_hidden()

    page.keyboard.press(f"{key}+k")
    page.get_by_role("combobox", name="Command palette").fill("clear all")
    page.keyboard.press("Enter")
    confirm = page.get_by_role("alertdialog")
    expect(confirm).to_contain_text("Clear all issues?")
    confirm.get_by_role("button", name="Clear all", exact=True).click()
    expect(page.get_by_role("heading", name="No issues yet")).to_be_visible()
    page.keyboard.press(f"{key}+z")
    expect(page.locator(".card")).to_have_count(SAMPLE_COUNT)


# ---------- persistence ----------

def test_persistence_across_reload(page, server):
    open_app(page, server)
    create_issue(page, "Survives reload")
    reload_app(page)
    expect(card(page, "Survives reload")).to_have_count(1)
    doc = json.loads(store_get(page, "rb:v2"))
    assert doc["version"] == 2 and doc["seq"] == 1 and len(doc["issues"]) == 1
    assert doc["prefs"]["view"] == "board"


def test_v1_migration(page, server):
    open_app(page, server)
    v1 = {"issues": [{"id": 1, "title": "Old open", "done": False}, {"id": 2, "title": "Old done", "done": True}]}
    page.evaluate("v => localStorage.setItem('rb:v1', JSON.stringify(v))", v1)
    reload_app(page)
    expect(page.locator('.column[data-status="todo"]').get_by_text("Old open")).to_be_visible()
    expect(page.locator('.column[data-status="done"]').get_by_text("Old done")).to_be_visible()
    doc = json.loads(store_get(page, "rb:v2"))
    assert doc["version"] == 2 and [i["status"] for i in doc["issues"]] == ["todo", "done"]
    assert store_get(page, "rb:v1") is not None


def test_corrupt_storage_banner_and_backup(page, server):
    open_app(page, server)
    page.evaluate("localStorage.setItem('rb:v2', '{not json')")
    reload_app(page)
    banner = page.get_by_text("Saved data could not be read. A backup was kept and the board started fresh.")
    expect(banner).to_be_visible()
    expect(page.get_by_role("heading", name="No issues yet")).to_be_visible()
    backups = page.evaluate("Object.keys(localStorage).filter(k => k.startsWith('rb:corrupt:'))")
    assert len(backups) == 1 and store_get(page, backups[0]) == "{not json"
    page.get_by_role("button", name="Dismiss").click()
    expect(banner).to_be_hidden()


def test_quota_error_keeps_state_and_shows_toast(page, server):
    open_app(page, server)
    load_sample(page)
    page.evaluate(
        "() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }"
    )
    create_issue(page, "Unsaved but visible")
    expect(page.locator(".toast-error")).to_have_text("Could not save — storage is full")
    expect(card(page, "Unsaved but visible")).to_have_count(1)


def test_cross_tab_sync(session, server):
    ctx = session.new_context()
    first, second = session.new_page(context=ctx), session.new_page(context=ctx)
    open_app(second, server)
    open_app(first, server)
    create_issue(first, "From the other tab")
    expect(card(second, "From the other tab")).to_have_count(1)


# ---------- modal: dirty confirm ----------

def test_dirty_modal_confirms_discard(page, server):
    native = []
    page.on("dialog", lambda d: (native.append(d.message), d.dismiss()))
    open_app(page, server)
    opener = page.get_by_role("button", name=re.compile("New issue"))

    opener.click()  # clean form closes without asking
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_be_hidden()

    opener.click()
    dialog = page.get_by_role("dialog")
    dialog.get_by_label("Title").fill("Half written")
    page.keyboard.press("Escape")
    confirm = page.get_by_role("alertdialog")
    expect(confirm).to_contain_text("Discard changes?")
    confirm.get_by_role("button", name="Keep editing").click()
    expect(confirm).to_be_hidden()
    expect(dialog.get_by_label("Title")).to_have_value("Half written")
    expect(dialog.get_by_label("Title")).to_be_focused()

    page.keyboard.press("Escape")
    expect(confirm).to_be_visible()
    page.keyboard.press("Escape")  # Esc on the confirm means keep editing
    expect(confirm).to_be_hidden()
    expect(dialog).to_be_visible()

    page.keyboard.press("Escape")
    page.get_by_role("alertdialog").get_by_role("button", name="Discard").click()
    expect(dialog).to_be_hidden()
    expect(page.locator(".card")).to_have_count(0)
    expect(opener).to_be_focused()
    assert native == []


# ---------- drag and drop ----------

def test_drag_between_columns_and_reorder(page, server):
    open_app(page, server)
    load_sample(page)
    done = page.locator('.column[data-status="done"]').bounding_box()
    drag(page, card(page, "Crash when title is empty"), done["x"] + done["width"] / 2, done["y"] + done["height"] - 6)
    expect(page.locator('.column[data-status="done"]')).to_contain_text("Crash when title is empty")
    expect(page.locator('.column[data-status="todo"] .card')).to_have_count(1)
    assert column_titles(page, "done")[-1] == "Crash when title is empty"

    first = page.locator('.column[data-status="in_progress"] .card').first.bounding_box()
    drag(page, card(page, "Review colour contrast"), first["x"] + first["width"] / 2, first["y"] + 4)
    assert column_titles(page, "in_progress") == ["Review colour contrast", "Fix card flicker while dragging"]

    page.keyboard.press(f"{mod(page)}+z")
    assert column_titles(page, "in_progress") == ["Fix card flicker while dragging", "Review colour contrast"]
    page.keyboard.press(f"{mod(page)}+z")
    expect(page.locator('.column[data-status="todo"] .card')).to_have_count(2)


# ---------- views and responsive ----------

def test_view_toggle_persists(page, server):
    open_app(page, server)
    load_sample(page)
    page.keyboard.press("v")
    expect(page.locator("[data-testid=list]")).to_be_visible()
    rows = page.locator(".row .row-title")
    assert rows.first.inner_text() == "Crash when title is empty"  # urgent first
    page.get_by_label("Sort list by").select_option("updated")
    assert rows.first.inner_text() == "Set up CI smoke test"  # most recently updated
    reload_app(page)
    expect(page.locator("[data-testid=list]")).to_be_visible()
    page.goto(f"{server}/rehearsal-board/")  # no hash: preference alone restores the view
    page.wait_for_selector(READY)
    expect(page.locator("[data-testid=list]")).to_be_visible()
    page.get_by_role("button", name=re.compile("Board view")).click()
    expect(page.locator("[data-testid=board]")).to_be_visible()
    assert json.loads(store_get(page, "rb:v2"))["prefs"]["view"] == "board"


def test_list_keyboard_navigation(page, server):
    open_app(page, server, "#view=list")
    page.get_by_role("button", name="Load sample data").click()
    expect(page.locator(".row")).to_have_count(SAMPLE_COUNT)
    page.keyboard.press("j")
    expect(page.locator('.row[aria-selected="true"]')).to_contain_text("Crash when title is empty")
    page.keyboard.press("j")
    expect(page.locator('.row[aria-selected="true"]')).not_to_contain_text("Crash when title is empty")


def test_mobile_390_no_overflow_and_tabs(session, server):
    page = session.new_page(viewport={"width": 390, "height": 844})
    open_app(page, server)
    load_sample(page)

    def overflow():
        return page.evaluate("document.documentElement.scrollWidth - innerWidth")

    assert overflow() <= 0
    tabs = page.get_by_role("tablist")
    expect(tabs).to_be_visible()
    expect(page.locator('.column[data-status="done"]')).to_be_hidden()
    page.get_by_role("tab", name=re.compile("Done")).click()
    expect(page.locator('.column[data-status="done"]')).to_be_visible()
    expect(page.locator('.column[data-status="todo"]')).to_be_hidden()
    expect(page.get_by_role("tab", name=re.compile("Done"))).to_have_attribute("aria-selected", "true")
    expect(page.locator("footer")).to_be_in_viewport()

    small = page.evaluate(
        """() => [...document.querySelectorAll('button, select, input, [role=tab], .card')]
            .filter(el => el.getClientRects().length)
            .map(el => { const r = el.getBoundingClientRect(); return [el.tagName + '.' + el.className, r.width, r.height]; })
            .filter(([, w, h]) => w < 40 || h < 40)"""
    )
    assert small == []

    page.get_by_role("button", name=re.compile("List view")).click()
    expect(page.locator("[data-testid=list]")).to_be_visible()
    assert overflow() <= 0
    page.get_by_role("button", name=re.compile("New issue")).click()
    expect(page.get_by_role("dialog")).to_be_visible()
    assert overflow() <= 0


def test_desktop_columns_and_tablet_snap(session, server):
    wide = session.new_page(viewport={"width": 1280, "height": 800})
    open_app(wide, server)
    load_sample(wide)
    boxes = [wide.locator(f'.column[data-status="{s}"]').bounding_box() for s in ("backlog", "todo", "in_progress", "done")]
    assert len({round(b["y"]) for b in boxes}) == 1
    assert [b["x"] for b in boxes] == sorted(b["x"] for b in boxes)
    assert boxes[3]["x"] + boxes[3]["width"] <= 1280

    tablet = session.new_page(viewport={"width": 900, "height": 800})
    open_app(tablet, server)
    load_sample(tablet)
    board = tablet.evaluate(
        "(() => { const b = document.querySelector('.board'); const s = getComputedStyle(b); return { x: s.overflowX, snap: s.scrollSnapType, scrolls: b.scrollWidth > b.clientWidth }; })()"
    )
    assert board["x"] == "auto" and "mandatory" in board["snap"] and board["scrolls"]
    assert tablet.evaluate("document.documentElement.scrollWidth <= innerWidth")


# ---------- motion ----------

def modal_motion(page):
    page.keyboard.press("c")
    return page.evaluate(
        """() => {
            const el = document.querySelector('.dialog');
            const s = getComputedStyle(el);
            const animatesTransform = el.getAnimations().some(a => a.effect.getKeyframes().some(k => 'transform' in k));
            return { name: s.animationName, transition: s.transitionProperty, animatesTransform };
        }"""
    )


def test_reduced_motion_has_no_transform_animation(session, server):
    page = session.new_page(reduced_motion="reduce")
    open_app(page, server)
    motion = modal_motion(page)
    assert motion["name"] == "fade-in"
    assert motion["animatesTransform"] is False
    assert "transform" not in motion["transition"]


def test_default_motion_uses_spring_enter(session, server):
    page = session.new_page(reduced_motion="no-preference")
    open_app(page, server)
    assert modal_motion(page)["name"] == "pop-in"
    timing = page.evaluate(
        "(() => { const s = getComputedStyle(document.querySelector('.dialog')); return [s.animationDuration, s.animationTimingFunction]; })()"
    )
    assert float(timing[0].rstrip("s")) <= 0.22
    assert "cubic-bezier(0.2, 0.9, 0.3, 1.2)" in timing[1]


def test_mod_b_toggles_view(page, server):
    open_app(page, server)
    load_sample(page)
    page.keyboard.press("ControlOrMeta+b")
    expect(page.locator("[data-testid=list]")).to_be_visible()
    page.keyboard.press("ControlOrMeta+b")
    expect(page.locator("[data-testid=board]")).to_be_visible()
