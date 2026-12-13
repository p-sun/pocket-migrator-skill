---
name: pocket-migrator
description: Migrate a local web app (HTML/JS/TS page, canvas or three.js/WebGL game, interactive tool) into a Meta Pocket gizmo with identical behaviour, or add or replace code (a module, an engine) in an existing gizmo, by preparing the code locally, carrying it in exactly, and writing the prompts a Pocket agent builds from. Use this whenever the user mentions Pocket, gizmos, or porting, moving or getting an app running in Pocket, or asks what Pocket supports or how to prompt a Pocket agent, even if they never say "migrate".
---

# Migrating a local app to a Pocket gizmo

**The goal:** the app runs as a Pocket gizmo and behaves exactly like the original, or new code (a module, an engine) works inside an existing gizmo exactly as it did when you tested it (see "Adding code to an existing gizmo"). A Pocket agent builds it, from code you prepared and tested locally.

**Exact code, carried in as text.** Pasted code gets retyped with small errors, but an edit leaves the rest of the gizmo's file exactly as it was (`pocket-platform.md` §5). So the code goes in as text inside a checker, the *carrier*, which shows on screen which sections differ. Pocket copies those again from the file it was given until the check passes, then deletes the carrier's own lines, leaving ordinary TypeScript that the gizmo owns and can refactor. Never hide code in base64 or images.

## Working with the user and Pocket

- **You** can't reach Pocket. Write every prompt as a ready-to-paste, self-contained file, and keep a migration's files together in one folder.
- **The Pocket agent** knows its runtime, so don't explain it, and don't prescribe how it works (how it hands work between its agents, what goes in its briefs). Tell it the goal, what the code already provides, and how to check the result.
- **Ask Pocket only for checks it can run.** Its agents can't hash, count lines, diff, or run or see the gizmo (`pocket-platform.md` §5). An impossible check doesn't fail: it gets a confident fake PASS. Have Pocket say NOT CHECKED for anything it can't check.
- **The user** carries your prompts and files into Pocket and the reports back. Beyond that, they make only the decisions that are theirs, read the few check values off the screen, and confirm the finished migration. Never ask them to test anything a gizmo could check on its own.

When the user has to act, say what you did in a few sentences, then end with this box. Keep the words simple enough for a seven-year-old, include nothing else in it, and leave out steps that don't apply, such as the pictures when there are none:

> **Your turn**
> 1. Make a new Gizmo in Pocket.
> 2. Paste in: `<prompt file>`, then `<code file>`, in the same message
> 3. Add these pictures: `<files>`
> 4. When it's done, copy the report and paste it here.

For a message to a gizmo that already exists, step 1 is "Open the gizmo in Pocket". The migrator prompt goes without a code file. After a carry message, step 4 is "Look at the check. If it says FAIL, copy its report into Pocket and check again. When it says PASS, tell me". Never add files for the user to paste: each message is at most one prompt file and one code file.

**Pocket facts.** Read `references/pocket-platform.md` first. It's the only version-pinned part of this skill. When Pocket tells you something that contradicts it or adds to it, correct it there.

## Lifecycle

```mermaid
sequenceDiagram
  participant Claude
  participant Pocket
  Note over Claude: Step S1. Get the app running, in one TS file
  Claude->>Pocket: Step S2. Can you do A, B and C?
  Pocket-->>Claude: Step S3. A and B, yes. C, no, but D works.
  loop until it works
    Note over Claude: Migrate to Pocket!
    Claude->>Pocket: Step S4. Here's the code, as checked text.
    Pocket-->>Claude: PASS, or these line blocks differ
    Claude->>Pocket: Unwrap it and build this. Here are the images.
    Pocket-->>Claude: Step S5. Done. Here's what I changed.
  end
  Note over Claude,Pocket: The user says it works
```

## Step S1. A local app, in a single TypeScript file

Get the app running locally, then put it into one readable TypeScript file (`pocket-platform.md` §1), not a minified bundle: the gizmo will own and refactor it.

**Pick integrity checks the user can read on screen:** values that only come out right if the app behaves like the original, such as a seeded simulation's exact counts at the start and after one fixed action (a tap that grows, tilts or scores). Cover the core logic and the main interactions. Carrying makes the copy exact, but Pocket still makes its own changes and may not list them (§5), and a change that alters behaviour without breaking anything shows up nowhere else.

## Step S2. Ask Pocket what it supports, only when something is new

**Usually, skip S2 and S3 and go straight to S4.** Compare what the code uses (packages and subpaths, browser APIs, assets, kinds of input) with `pocket-platform.md`. Test only what `pocket-platform.md` doesn't cover at all: a package Pocket hasn't had before, or a browser API or kind of input that isn't listed. A package version different from the one recorded is no reason to test: Pocket fixes version issues during the migration, and its report says what it changed.

When something is new, write a prompt asking Pocket for a test gizmo that:
- tests only what's new, and lists what's already known instead of testing it
- gives the person a step only for something no automatic check can cover and that isn't on `pocket-platform.md`'s "Confirmed by a person" list. Person steps cost the user the most, so a test with none is best.
- reports the versions it actually has, and a recommended replacement for anything it doesn't support

**The test gizmo checks itself,** and verifies the person's steps on its own (the camera moved). The test screen:
- is one scrollable view of cards, each holding both a test (with any control the person uses) and its result (a PASS / FAIL / TODO badge and the measured value)
- puts the person's cards first, with clear to-do and done colours and a **Skip** button on each, so the report always completes
- has one "Any feedback?" box, which Pocket sums up in its own section of the report
- ends with a report (PASS, FAIL or SKIPPED per item, with exact errors) and a **Copy Report** button that stays disabled until every check has finished

## Step S3. Pocket's report → decisions

- Ask the user only about the choices that are theirs: dropping a feature, which settings become tweaks.
- Before acting on a FAIL, make sure it isn't the test's own bug: reproduce it locally at Pocket's versions.
- Update `pocket-platform.md`, adding everything a person confirmed to its "Confirmed by a person" list.

## Step S4. Prepare the code, carry it in, then write the migrator prompt

Make here every change that still runs locally, so you can test it. Leave to the prompt only what works inside Pocket alone: the Component, the asset ids, and `gizmoRuntime`.

**The code:**
- **Pocket's versions.** Pin to the versions Pocket has, and fix what they removed.
- **`mount(container: HTMLElement): () => void`** mounts the whole page and returns a cleanup that removes all of it:
  - the page's `<style>` and markup are string constants in the file (`PAGE_CSS`, `PAGE_HTML`), not text in the prompt, so Pocket never rewrites them as JSX
  - the `<style>` goes into `<head>` before the app adds its own styles, as on the original page, because rules of equal specificity are decided by order
  - a fixed full-screen background and the full-screen CSS
  - a second mount after a cleanup behaves exactly like the first: reset all module-level state at the start, because a module is evaluated once but mounted many times
- **Images.** Every image load goes through one map from file name to local path, which Pocket swaps for literal `asset://image/<id>`s. An empty entry shows a magenta pixel and records a warning. Put the image files, with exactly those names, in the migration folder.
- **Warnings.** Anything that fails or falls back at run time goes into one exported list.
- **Tweaks (optional):** only for values a user would genuinely want to change, with defaults equal to the original.
- **Nothing else changes.** The logic stays as it is unless Pocket forces a change, and the file holds the app and its adapter only: no test harness, report UI or markers.
- **No backticks and no `${`:** the carrier holds the code in ``String.raw`…` ``. Rewrite template literals with `+`.
- **Verify the file you'll hand over,** at Pocket's versions and viewport (440×629): the integrity values, a clean console, an empty warnings list, mount → unmount → mount, and every fixed control's position against the original page.

**Carry it in.** `node scripts/carry.mjs <app.ts> <migration folder>/carry` writes the carrier, `carry.ts`, however big the file, and `carry-unwrap.md`. Write the carry prompt in two sentences: make the gizmo's code exactly the file pasted after it; it's a checker that carries the app as text, and its screen shows whether every line arrived. Don't tell Pocket how to copy. On FAIL, the user pastes the screen's report into Pocket as it is: it names each section to copy again from the file, by its first and last lines.

**The migrator prompt** comes after PASS, in the same gizmo, with the images attached. It's one file that starts with the text of `carry-unwrap.md`, which `pack` also writes: it tells Pocket exactly which carrier lines to delete. The rest is short and plain, like a person asking for a migration: the goal, what the file already provides, what the Component still needs (the `mount` call, the asset ids, a failure button for the warnings list, any tweaks or `gizmoRuntime` replacements), "keep the code as it is, including odd-looking lines, and report every change", and where on screen to read the integrity values. Write it in the shape and at the length of `references/example-migrator-prompt.md`: longer, more prescriptive prompts failed.

## Step S5. Triage

- **Point Pocket at what you see.** Pocket fixes well when told exactly what's wrong: the screen, the console error, which integrity value differs and what it should be. It can't find silent differences on its own.
- **Fix problems in your prepared code locally,** re-verify, and send Pocket the exact replacement (the changed function or lines, with the lines around them), not a description of the fix. Edits are exact, so only the replacement is retyped.

## Adding code to an existing gizmo

The same steps, for one TypeScript module going into a gizmo that keeps the rest of its code:
- **S1.** Ask Pocket, through the user, how the gizmo uses the code being replaced or extended: what it calls, passes in and expects back. That interface is the contract; everything behind it is yours to change. Test the module locally against a stand-in for the gizmo's side, and give it an exported `selfTest()` that returns the integrity values.
- **S4.** Run `carry.mjs` with `--embed`. The carry prompt says what the code is, to add it exactly as it is at the top level of the file where it belongs (such as right after the current sound engine code), and that it adds its own "Carry check" button and nothing uses it yet, so the gizmo keeps working. After PASS, message 2 is one file: the text of `carry-unwrap.md`, then a short prompt: what the module replaces, what to remove, how to wire it in, "keep the unwrapped code exactly as it is", and a self-test button with its expected values.

## Handover

When the user confirms it works, the code is the Pocket agent's. Record what you learned about Pocket in `pocket-platform.md`, as facts and what to do about them, not how you found out. Fix this skill where a step was wrong.
