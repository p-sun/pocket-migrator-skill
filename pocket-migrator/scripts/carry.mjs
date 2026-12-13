#!/usr/bin/env node
// Carry a TypeScript file into a Pocket gizmo exactly.
//
// Pocket's code writer retypes pasted code with small errors, but an edit leaves the rest of the
// gizmo's file exactly as it was. So the code goes in as text inside a checker (the carrier). The
// carrier checks itself when the gizmo starts and shows a report with one Copy button, which the
// user always pastes back into Pocket: PASS, or the sections to copy again from the file it was
// given. After PASS, deleting the carrier's own lines (its check included) turns the text back into
// ordinary code.
//
// Inside String.raw`...`, only a backtick or "${" would change the text, so the carried text holds
// them as @@BACKTICK@@ and @@DOLLAR_BRACE@@, and the unwrap text has Pocket replace them back.
//
//   node carry.mjs <app.ts> <outDir> [--embed]
//
// Writes:
//   carry.ts         the carrier. On its own it is a new gizmo whose screen is the check. With
//                    --embed it goes inside an existing gizmo's file and shows the check as a popup
//                    when the gizmo starts.
//   carry-unwrap.md  the exact lines to delete after PASS, for the prompt's second phase.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";

const args = process.argv.slice(2);
const EMBED = args.includes("--embed");
const [file, out] = args.filter((a) => !a.startsWith("--"));
if (!file || !out) {
  console.error("usage: node carry.mjs <app.ts> <outDir> [--embed]");
  process.exit(2);
}
const BLOCK = 100; // lines per checked block

// FNV-1a over UTF-16 code units: the same function runs in the carrier.
function fnv(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return ("0000000" + h.toString(16)).slice(-8);
}

const BT = "@@BACKTICK@@", DB = "@@DOLLAR_BRACE@@";
let source = readFileSync(file, "utf8").replace(/\r\n?/g, "\n");
if (!source.endsWith("\n")) source += "\n";
if (source.includes(BT) || source.includes(DB)) {
  console.error(`${file} already contains ${BT} or ${DB}, which the carrier uses for backticks and "\${".`);
  process.exit(1);
}
const nDB = source.split("${").length - 1;
const text = source.split("${").join(DB);           // first, so "${" can't be split by the next step
const nBT = text.split("`").length - 1;
const carried = text.split("`").join(BT);
const lines = carried.slice(0, -1).split("\n");

// Each block: a hash of its first three lines (to find where it starts in an imperfect copy) and
// a hash of the whole block.
const blocks = [];
for (let i = 0; i < lines.length; i += BLOCK) {
  blocks.push(fnv(lines.slice(i, i + 3).join("\n")) + ":" + fnv(lines.slice(i, i + BLOCK).join("\n")));
}
const rows = [];
for (let i = 0; i < blocks.length; i += 5) rows.push("  " + blocks.slice(i, i + 5).map((b) => JSON.stringify(b)).join(", ") + ",");

const name = basename(file);
const OPENER = "const CARRIED = String.raw`";
const FIRST = `// CARRIER for ${name} (${lines.length} lines). Keep every line from here to the end of the carried text`;

const checker = `${FIRST}
// exactly as it is. It holds the code as text so the copy can be checked: ${EMBED ? "a popup when the gizmo starts" : "the screen"}
// shows PASS, or which sections to copy again.
${EMBED ? "" : 'import { createElement as h, useState } from "react";\n'}
const CARRY_NAME = ${JSON.stringify(name)};
const CARRY_LINES = ${lines.length};
const CARRY_TOTAL = ${JSON.stringify(fnv(carried))};
const CARRY_BLOCK = ${BLOCK};
// Per block of CARRY_BLOCK lines: "<hash of its first 3 lines>:<hash of the block>"
const CARRY_BLOCKS: string[] = [
${rows.join("\n")}
];

function carryHash(s: string): string {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
  return ("0000000" + x.toString(16)).slice(-8);
}

// A line to point Pocket at, by its text: a short line gets the next one too, so it can be found.
function carryQuote(lines: string[], i: number): string {
  let q = "\\u201c" + lines[i].trim() + "\\u201d";
  if (lines[i].trim().length < 12 && i + 1 < lines.length) q += " (followed by \\u201c" + lines[i + 1].trim() + "\\u201d)";
  return q;
}

function carryReport(): string[] {
  const text = CARRIED.charAt(0) === "\\n" ? CARRIED.slice(1) : CARRIED;
  const total = carryHash(text);
  if (total === CARRY_TOTAL) return ["Carry check PASS: all " + CARRY_LINES + " lines of " + CARRY_NAME + " arrived exactly."];
  const lines = (text.charAt(text.length - 1) === "\\n" ? text.slice(0, -1) : text).split("\\n");
  // Find where each block starts, near where it should be, by its first three lines.
  const n = CARRY_BLOCKS.length, starts: number[] = [0], sure: boolean[] = [true];
  for (let c = 1; c < n; c++) {
    const want = CARRY_BLOCKS[c].split(":")[0], exp = starts[c - 1] + CARRY_BLOCK;
    let found = -1;
    for (let d = 0; d <= 60 && found < 0; d++) {
      for (const s of d ? [exp + d, exp - d] : [exp]) {
        if (s > starts[c - 1] && s < lines.length && carryHash(lines.slice(s, s + 3).join("\\n")) === want) { found = s; break; }
      }
    }
    starts.push(found >= 0 ? found : Math.min(exp, lines.length));
    sure.push(found >= 0);
  }
  starts.push(lines.length);
  // Sections to copy again: differing blocks, joined with neighbours whose start wasn't found.
  const sections: string[] = [];
  let c = 0;
  while (c < n) {
    let e = c + 1;
    while (e < n && !sure[e]) e++;
    let same = true;
    for (let b = c; b < e && same; b++) {
      same = carryHash(lines.slice(starts[b], starts[b + 1]).join("\\n")) === CARRY_BLOCKS[b].split(":")[1];
    }
    if (!same) {
      sections.push((sections.length + 1) + ". everything from the line " + carryQuote(lines, starts[c]) +
        (e < n ? " up to, but not including, the line " + carryQuote(lines, starts[e]) : " to the end of the carried text"));
    }
    c = e;
  }
  if (!sections.length) sections.push("1. the whole carried text: only its line breaks at the start or end differ");
  return ["Carry check FAIL: the carried " + CARRY_NAME + " differs from the file pasted earlier in " + sections.length +
    " place(s). Please copy each of these again from that file, exactly as it is there, and change nothing else:"]
    .concat(sections, ["(Check: " + lines.length + " lines, expected " + CARRY_LINES + "; total " + total + ", expected " + CARRY_TOTAL + ".)"]);
}
`;

const ui = EMBED
  ? `
// The check, as a popup when the gizmo starts, outside the gizmo's own UI. Unwrapping removes it.
if (typeof document !== "undefined") {
  const carryShow = () => {
    const text = carryReport().join("\\n"), ok = text.indexOf("Carry check PASS") === 0;
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#fff;color:#111;padding:20px;font:15px/1.45 system-ui,sans-serif";
    const title = document.createElement("h1");
    title.style.cssText = "font-size:20px;margin:0 0 12px;color:" + (ok ? "#14702c" : "#a3120b");
    title.textContent = ok ? "Code carried exactly" : "Carry check";
    const pre = document.createElement("pre");
    pre.style.cssText = "white-space:pre-wrap;word-break:break-word;font:13px/1.45 ui-monospace,monospace;margin:0 0 16px";
    pre.textContent = text;
    const copy = document.createElement("button");
    copy.textContent = "Copy report";
    copy.style.cssText = "min-height:44px;padding:0 16px;font-size:16px";
    copy.onclick = () => { navigator.clipboard.writeText(text).then(() => { copy.textContent = "Copied: paste it into Pocket"; }, () => { copy.textContent = "Copy failed"; }); };
    box.append(title, pre, copy);
    document.body.appendChild(box);
  };
  // After this file has finished loading: the carried text is defined below this code.
  setTimeout(() => { if (document.body) carryShow(); else addEventListener("DOMContentLoaded", carryShow); }, 0);
}
`
  : `
export default function Component() {
  const [copied, setCopied] = useState(false);
  const report = carryReport();
  const text = report.join("\\n");
  const ok = report[0].indexOf("Carry check PASS") === 0;
  return h("div", { style: { position: "fixed", inset: 0, overflowY: "auto", background: "#fff", color: "#111",
      font: "15px/1.45 system-ui, sans-serif", padding: "20px" } },
    h("h1", { style: { fontSize: "20px", margin: "0 0 12px", color: ok ? "#14702c" : "#a3120b" } }, ok ? "Code carried exactly" : "Carry check"),
    report.map((l, i) => h("p", { key: i, style: { margin: "0 0 10px", fontFamily: "ui-monospace, monospace", fontSize: "13px", wordBreak: "break-word" } }, l)),
    h("button", { style: { minHeight: "44px", padding: "0 16px", fontSize: "16px" },
      onClick: () => { navigator.clipboard.writeText(text).then(() => setCopied(true), () => setCopied(false)); } },
      copied ? "Copied: paste it into Pocket" : "Copy report"));
}
`;

const carrier = checker + ui + "\n" + OPENER + "\n" + carried + "`;\n";

const restore = nBT + nDB === 0 ? "" : `

Then, in that code only, replace every ${BT} with a backtick (\`)${nBT ? ` (${nBT} of them)` : ""} and every ${DB} with \${${nDB ? ` (${nDB} of them)` : ""}. None should be left.`;
const unwrap = EMBED
  ? `First, turn the carried ${name} back into code. Delete every line from this one:
~~~~
${FIRST}
~~~~
down to and including this one:
~~~~
${OPENER}
~~~~
and the line right after the carried text:
~~~~
\`;
~~~~
That also removes the check popup.${restore}
Change nothing else in those lines: what's left there is ${name}, exactly as it should be.
`
  : `First, turn the carrier back into code. Delete every line from the top of the file down to and including this one:
~~~~
${OPENER}
~~~~
and the last line of the file:
~~~~
\`;
~~~~
That also removes the check screen.${restore}
Change nothing else. What's left is ${name}, exactly as it should be.
`;

mkdirSync(out, { recursive: true });
writeFileSync(join(out, "carry.ts"), carrier);
writeFileSync(join(out, "carry-unwrap.md"), unwrap);
console.log(`${name}: ${lines.length} lines -> ${join(out, "carry.ts")} (${carrier.length} chars) and ${join(out, "carry-unwrap.md")}`);
