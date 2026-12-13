# Example migrator prompt

A migrator prompt that worked, for a three.js game in one 262 K-character TypeScript file. Write each new prompt in this shape and at this length, with the app's own details. It predates carrying: it is now the prompt's PASS phase, after the text of `carry-unwrap.md`, and "the TypeScript file pasted after this prompt" becomes "the unwrapped code".

---

Please make this into a gizmo: **Bonsai**, a three.js voxel bonsai game. You grow a tree, then select branches and cut, wire and bend them. The whole app is the TypeScript file pasted after this prompt, and the 8 style pictures are attached. It should behave exactly like the original.

The file is already prepared for gizmos:
- It exports `mount(container)`, which adds the page (its CSS and markup are `PAGE_CSS` and `PAGE_HTML` at the top), starts the app in `container`, and returns a cleanup that removes everything again.
- It works with `three@0.186.0`.
- Every picture it loads goes through the `IMAGES` map near the top of the app's main code.
- Anything that fails at run time is added to the exported `warnings` array.

What it needs:
- the default-export Component: a `<div>` with a ref, and `useEffect(() => mount(ref.current!), [])`
- in `IMAGES`, each picture's `asset://image/<id>` in place of its local path
- a small button in the bottom-right corner, shown only while `warnings` isn't empty (check it every second), that opens a scrollable report of the warnings with a Copy button

Please keep the app's own code as it is wherever you can, including lines that look odd: they're intentional. If you have to change something, tell me what and why.

**How to tell it matches the original:** open the ☰ panel (top left). With seed 42, species generic and 2 years (the defaults), the stats at the bottom say `nodes 252` and `voxels 5910`. After one tap on **+12 mo** (the bottom button on the right), they say `month 36`, `nodes 440`, `voxels 8074`. Tilting with **← 10°** once from the defaults gives `width 43.21`.
