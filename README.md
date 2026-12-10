# clone-room-kit

Rehearsal kit for the **Clone Hackathon (haX.baby)** 72-hour finale: three clean-room practice builds,
a screenshot parity meter tested blind on a held-out target, and the runbook used to plan the finale.
Every build here is an educational Clone Hackathon practice build and is not affiliated with any product.

Live: https://realcdh.github.io/clone-room-kit/

| Path | What it is |
|---|---|
| `rehearsal-board/` | Rehearsal Board: an original keyboard-first issue board (board/list views, command palette, undo/redo, drag and drop, persistence with migration and corrupt-data recovery, empty/loading/error states, 390 px layout). |
| `rehearsal-todo/` | A clean-room build of the public [TodoMVC behaviour spec](https://github.com/tastejs/todomvc/blob/master/app-spec.md), styled by a model that, as the CSS shows, recalled parts of the MIT-licensed todomvc-app-css (credited in the file). Used only to calibrate the parity meter. |
| `blind-issues/` | Blind test: an issue-list screen rebuilt from screenshots of a held-out target whose source the builder never opened. |
| `parity/` | `shoot.py` (scripted screenshots, PNG only) and `diff.py` (pixel match + edge match + heatmap). `parity/targets/` holds the held-out target, added after the test (same commit as the rebuild, so git cannot prove the order). |
| `tests/` | 44 Playwright end-to-end tests. Any console error or warning fails a test. |
| `runbook/` | 72-hour finale plan and the parity checklist template. |
| `docs/parity/` | Parity report and heatmaps from the TodoMVC rehearsal. |

## Run

No build step. Python 3.10+ with `playwright` (Chromium installed) for tests and parity.

```bash
python3 -m http.server 8000          # then open http://localhost:8000/
python3 -m pytest -q tests/           # 44 passed
```

Parity loop (reference and build go through the same human-level scenario):

```bash
python3 parity/shoot.py <reference-url> parity/out --scenario parity/scenarios/todo.json --prefix ref   --anchor .todoapp --pad 130,0,140,0
python3 parity/shoot.py http://localhost:8000/rehearsal-todo/ parity/out --scenario parity/scenarios/todo.json --prefix build --anchor .todoapp --pad 130,0,140,0
python3 parity/diff.py parity/out --ref ref --build build --json parity/out/report.json
```

## Parity results (TodoMVC rehearsal, 4 states x 2 viewports)

| Run | Pixel match | Edge match |
|---|---|---|
| Pass 1 (first build) | 96.59 % | 90.32 % |
| Pass 2 (title offset, label weight, filter spacing fixed) | 99.28 % | 99.45 % |
| Control: same markup with author CSS removed | 89.87 % | 29.64 % |
| Control: reference shot twice (noise floor) | 100.00 % | 100.00 % |

Pixel match alone flatters a build: an unstyled page still scores 89.9 % because the background dominates.
Edge match (reference edges found within 1 px in the build) separates the unstyled control (29.6 %) from a
faithful build (99.5 %), so it is the number we steer by. The remaining pixel gap in pass 2 is mostly the info
footer, whose text is intentionally different (it labels this as a Clone Hackathon practice build).

## Blind test on a held-out target

The TodoMVC reference is public and MIT-licensed, so a language model may have seen its stylesheet. To rule that out,
a separate assistant session wrote a small issue-list screen (sidebar, 7-row list, detail panel) and returned only its
path. The builder saw nothing but screenshots from `shoot.py` (2 states x 2 viewports) and rebuilt it in `blind-issues/`.

| Run | Pixel match | Edge match |
|---|---|---|
| Pass 1 (from colour samples, row boundaries, font fitted by ink width) | 96.45 % | 92.00 % |
| Pass 2 (desktop type sizes, nav rhythm) | 97.10 % | 92.82 % |
| Pass 3 (mobile row height and key column) | 98.24 % | 94.43 % |
| Pass 4 (detail panel spacing) | 98.59 % | 99.18 % |
| Control: same markup with author CSS removed | 91.14 % | 28.20 % |

Pass 2 made the mobile list worse (edge 87.10 % to 85.79 %) while fixing desktop; pass 3 fixed it but dropped the mobile detail (89.55 % to 84.24 %), which pass 4 fixed. The font was
identified by rendering 9 candidate families at several sizes and weights and matching ink width and height of two
text runs. The only description text in the rebuild is the one visible in the screenshots.

## Clean-room rules we follow

- No mirrors, no `curl`/`wget` of target pages, no copied CSS/JS bundles, no hotlinked assets.
- The parity tool stores screenshots only; it never saves DOM, CSS, scripts or network responses.
- Styles are written from measured screenshots (colour samples, text extents, row boundaries); the TodoMVC calibration is the exception noted in AI_DISCLOSURE.md.
- Every build carries a visible label saying it is a Clone Hackathon practice build.

## AI tool disclosure

See [AI_DISCLOSURE.md](AI_DISCLOSURE.md).

## Licence

MIT. The TodoMVC behaviour spec and reference app are MIT-licensed by the TodoMVC team.
