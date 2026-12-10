"""Screenshot a page at fixed viewports after a scripted, human-level scenario.

Clean-room by construction: this tool saves PNG pixels only. It never stores
DOM, CSS, JS or network responses of the page it visits.

    python3 parity/shoot.py URL OUT_DIR --scenario parity/scenarios/todo.json --prefix ref
"""
import argparse
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

VIEWPORTS = {"desktop": (1440, 900), "mobile": (390, 844)}


def run_step(page, step):
    kind = step["do"]
    if kind == "type":
        page.locator(step["sel"]).first.fill(step["text"])
        page.locator(step["sel"]).first.press("Enter")
    elif kind == "click":
        page.locator(step["sel"]).nth(step.get("nth", 0)).click()
    elif kind == "goto_hash":
        page.evaluate("h => { location.hash = h }", step["hash"])
    elif kind == "blur":
        page.evaluate("() => document.activeElement && document.activeElement.blur()")
    elif kind == "mouse_park":
        page.mouse.move(0, 0)
    else:
        raise ValueError(f"unknown step {kind}")
    page.wait_for_timeout(step.get("wait", 120))


def anchor_clip(page, sel, pad):
    """Clip box around the app surface so host-page chrome (e.g. a demo
    site's sidebar) does not shift the comparison."""
    box = page.locator(sel).first.bounding_box()
    top, right, bottom, left = pad
    x = max(box["x"] - left, 0)
    y = max(box["y"] - top, 0)
    return {"x": x, "y": y, "width": box["width"] + left + right, "height": box["height"] + top + bottom}


def shoot(url, out_dir, scenario, prefix, anchor=None, pad=(0, 0, 0, 0), no_css=False):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    states = json.loads(Path(scenario).read_text())["states"]
    written = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for vp_name, (w, h) in VIEWPORTS.items():
            ctx = browser.new_context(viewport={"width": w, "height": h},
                                      device_scale_factor=1, reduced_motion="reduce")
            page = ctx.new_page()
            page.goto(url, wait_until="networkidle")
            if no_css:  # control run: same markup and behaviour, author styles off
                page.evaluate("() => document.querySelectorAll('link[rel=stylesheet],style').forEach(n => n.remove())")
            for state in states:
                for step in state["steps"]:
                    run_step(page, step)
                page.mouse.move(0, 0)
                page.evaluate("() => document.activeElement && document.activeElement.blur()")
                page.wait_for_timeout(200)
                f = out / f"{prefix}_{state['name']}_{vp_name}.png"
                clip = anchor_clip(page, anchor, pad) if anchor else None
                page.screenshot(path=str(f), full_page=False, clip=clip)
                written.append(f)
            ctx.close()
        browser.close()
    return written


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("out_dir")
    ap.add_argument("--scenario", required=True)
    ap.add_argument("--prefix", default="shot")
    ap.add_argument("--anchor", help="CSS selector of the app surface to clip around")
    ap.add_argument("--pad", default="0,0,0,0", help="top,right,bottom,left px around the anchor")
    ap.add_argument("--no-css", action="store_true", help="control run with author stylesheets removed")
    a = ap.parse_args()
    pad = tuple(int(v) for v in a.pad.split(","))
    for f in shoot(a.url, a.out_dir, a.scenario, a.prefix, a.anchor, pad, a.no_css):
        print(f)
