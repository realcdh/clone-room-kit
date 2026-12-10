# 72-hour finale runbook (3 Jan 17:17 IST to 6 Jan 17:17 IST = 20:47 to 20:47 KST)

## Hour 0 to 3: read the target, do not code
1. Read the sealed brief and parity checklist twice. List every screen, state and shortcut in `parity-checklist.md`.
2. Use the target by hand. Capture reference screenshots with `parity/shoot.py` (PNG only) at 1440x900 and 390x844 for each listed state.
3. Write the token sheet from measurements: page/surface colours, text colours, type sizes and weights, row heights, radii, shadows.
4. Write the data model and the action list (create, edit, delete, move, filter, search, undo) before any UI.

## Hour 3 to 24: skeleton that already persists
- Static shell with routes and the layout grid at both widths. First parity run at hour 6.
- Reducer + undo/redo + storage adapter (versioned doc, migration hook, corrupt-data recovery) before styling details.
- Commit every working slice. The public history is part of the score.

## Hour 24 to 54: workflows and states
- One workflow at a time, each with its empty, loading, error and confirmation state, and an e2e test.
- Shortcuts table from the checklist; focus rings; reduced-motion path.
- Parity run every 6 hours; fix the largest edge-mismatch region first.

## Hour 54 to 66: fidelity pass
- Typography and spacing from heatmaps; mobile collapse; hover and focus states.
- Zero console warnings across the full test run.

## Hour 66 to 72: ship
- Deploy (static host), README with run steps, AI disclosure, Clone Hackathon label on every page.
- Record the 60-second walkthrough from a scripted Playwright run (real screen, no edits beyond trimming).
- Submit with 2 hours of margin.

## Stop rules
- If a feature is not working by hour 60, cut it and polish what works.
- Never import a target asset, stylesheet or script. When in doubt, rebuild it by hand or leave it out.
