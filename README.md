# pocket-migrator

A Claude skill for moving a local web app (an HTML/JS/TS page, a canvas or three.js game, an interactive tool) into a Meta Pocket gizmo that behaves exactly like the original. It can also add or replace code, such as a module or an engine, in an existing gizmo.

Code gets into the gizmo exactly: it is carried in as text that the gizmo checks on screen, block by block, then turned back into ordinary TypeScript the gizmo owns.

Claude prepares and tests the code locally, and writes the prompts a Pocket agent builds the gizmo from. You carry each prompt into Pocket, and each report back.

## Install

Clone this repo, then link the skill into your Claude Code skills folder:

```bash
ln -s "$(pwd)/pocket-migrator" ~/.claude/skills/pocket-migrator
```

Then ask Claude to migrate an app to Pocket.

## What's inside

- `pocket-migrator/SKILL.md`: the process, in five steps (S1–S5)
- `pocket-migrator/references/pocket-platform.md`: what Pocket supports and blocks
- `pocket-migrator/references/example-migrator-prompt.md`: a migrator prompt that worked
- `pocket-migrator/scripts/carry.mjs`: carries the code into a gizmo exactly, as text it checks on screen, then turns it back into code (Claude runs it locally with Node)
