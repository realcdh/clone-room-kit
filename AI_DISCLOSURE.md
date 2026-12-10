# AI tool disclosure

Tools: Claude (Anthropic) coding assistants, used through Claude Code.

| Part | What the assistant did | What the builder did |
|---|---|---|
| `rehearsal-board/` | Drafted the modules and the Playwright tests from a written behaviour spec. | Wrote the spec (data model, shortcuts, states, breakpoints), reviewed the code, ran the tests. |
| `rehearsal-todo/` | Drafted HTML/CSS/JS; parts of the CSS are recall of the MIT todomvc-app-css (see below). | Chose the measurement method and the fixes between passes. |
| `blind-issues/` | Drafted the rebuild from screenshot measurements. A separate assistant session wrote the held-out target; the builder's session never opened its source. | Ran the blind protocol and chose each fix from the heatmaps. |
| `parity/` | Drafted `shoot.py` and `diff.py`. | Chose the metrics and the controls (unstyled build, re-shot reference). |
| Docs | Drafted README and runbook text. | Edited and checked every number against `docs/parity/report.json` and the test run. |

Note on the TodoMVC rehearsal: we did not open the reference stylesheet, but the drafted CSS contains values no
screenshot shows (an invisible alpha, the checkbox SVG path, hover colours), so the model reproduced parts of the
MIT-licensed todomvc-app-css from training. The file credits it. That run calibrates the meter only; the blind
test is the evidence of skill, and the finale target will not have this history.
