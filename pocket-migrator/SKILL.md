---
name: pocket-migrator
description: Migrate a local web app (HTML/JS/TS page, canvas or three.js/WebGL game, interactive tool) into a Meta Pocket gizmo with identical behaviour, by preparing the code locally and writing the prompts a Pocket agent builds it from. Use this whenever the user mentions Pocket, gizmos, or porting, moving or getting an app running in Pocket, or asks what Pocket supports or how to prompt a Pocket agent, even if they never say "migrate".
---

# Migrating a local app to a Pocket gizmo

**The goal:** the app runs as a Pocket gizmo and behaves exactly like the original. A Pocket agent builds it, from code you prepared and tested locally.

**Identical behaviour, not identical bytes.** Pocket's code writer retypes every file it's given, so a large file never arrives byte for byte, and demanding a byte-exact copy makes it give up instead of migrating. Prepare the code so it already handles Pocket's gotchas, ask Pocket to adapt it with as few changes as it can, and judge the result by behaviour checks the user reads on screen.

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
    Claude->>Pocket: Step S4. Please build this. Here's the code and images.
    Pocket-->>Claude: Step S5. Done. Here's what I changed.
  end
  Note over Claude,Pocket: The user says it works
```

## Step S1. A local app, in a single TypeScript file

Get the app running locally. Then put it into one TypeScript file, because Pocket builds from exactly one, pasted into chat. Keep it readable source, not a minified bundle.

**Pick integrity checks the user can read on screen:** values that only come out right if the app behaves like the original, such as a seeded simulation's exact counts at the start and after one fixed action (a tap that grows, tilts or scores). Cover the core logic and the main interactions. Pocket's copy of a large file will differ in places (`pocket-platform.md` §5), and a difference that changes behaviour without breaking anything shows up nowhere else.

## Step S2. Ask Pocket what it supports, only when something is new

List what the code actually uses: packages and subpaths, browser APIs, assets, and kinds of input. Compare that with `pocket-platform.md`.

**Usually, skip S2 and S3 and go straight to S4.** Test only what `pocket-platform.md` doesn't cover at all: a package Pocket hasn't had before, or a browser API or kind of input that isn't listed. A package version different from the one recorded is no reason to test: Pocket fixes version issues during the migration, and its report says what it changed.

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

## Step S4. Prepare the code, then write the migrator prompt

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
- **Verify the file you'll hand over,** at Pocket's versions and viewport (440×629): the integrity values, a clean console, an empty warnings list, mount → unmount → mount, and every fixed control's position against the original page.

**The migrator prompt** is short and plain, like a person asking for a migration: the goal, what the file already provides, what the Component still needs (the `mount` call, the asset ids, a failure button for the warnings list, any tweaks or `gizmoRuntime` replacements), "keep the code as it is, including odd-looking lines, and report every change", and where on screen to read the integrity values. Write it in the shape and at the length of `references/example-migrator-prompt.md`: longer, more prescriptive prompts failed.

Hand over the prompt and the code as separate files. The user pastes both into one message, prompt first, with the images attached; split messages lose parts.

## Step S5. Triage

- **Point Pocket at what you see.** Pocket fixes well when told exactly what's wrong: the screen, the console error, which integrity value differs and what it should be. It can't find silent differences on its own.
- **Fix problems in your prepared code locally,** re-verify, and send the new file, rather than having Pocket patch its own copy.

## Handover

When the user confirms it works, the code is the Pocket agent's. Record what you learned about Pocket in `pocket-platform.md`, as facts and what to do about them, not how you found out. Fix this skill where a step was wrong.
