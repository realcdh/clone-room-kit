# AI tool disclosure

Tools: Claude (Anthropic) coding assistants, used through Claude Code.

| Part | What the assistant did | What the builder did |
|---|---|---|
| `rehearsal-board/` | Drafted the modules and the Playwright tests from a written behaviour spec. | Wrote the spec (data model, shortcuts, states, breakpoints), reviewed the code, ran the tests. |
| `rehearsal-todo/` | Drafted HTML/CSS/JS from colour and position measurements of reference screenshots. | Chose the measurement method and the fixes between passes. |
| `blind-issues/` | Drafted the rebuild from screenshot measurements. A separate assistant session wrote the held-out target; the builder's session never opened its source. | Ran the blind protocol and chose each fix from the heatmaps. |
| `parity/` | Drafted `shoot.py` and `diff.py`. | Chose the metrics and the controls (unstyled build, re-shot reference). |
| Docs | Drafted README and runbook text. | Edited and checked every number against `docs/parity/report.json` and the test run. |

Note on the TodoMVC rehearsal: the reference stylesheet is MIT-licensed and widely published, so a language
model may have seen it during training. We did not open or copy it; the build was written from screenshot
measurements. The finale target will be a product we have not studied this way.
