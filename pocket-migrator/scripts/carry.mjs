#!/usr/bin/env node
// Carry an app's TypeScript file into a Pocket gizmo exactly.
//
// Pocket's code writer retypes pasted code, so a large file arrives with small errors. Edits,
// though, leave the rest of the file exactly as it was. So the code is carried in as text inside
// a checker gizmo (the "carrier"), checked line block by line block on screen, repaired where the
// check names a block, and only then turned back into code by deleting the carrier's own lines.
//
//   node carry.mjs pack   <app.ts> <outDir> [--part-chars=<n>] [--chunk-lines=100] [--embed=<id>]
//                         [--about="the new piano sound engine"] [--place="right after the current piano engine code"]
//   node carry.mjs repair <app.ts> <chunk> [<chunk> ...]   (same --part-chars / --chunk-lines / --embed)
//
// Without --embed, the carrier is a new gizmo's whole file (its Component shows the check).
// With --embed=<id>, the carrier is appended to an existing gizmo's file instead: the gizmo keeps
// working, its names get the id (CARRIED_<ID>, carryReport_<id>()), and Pocket adds a debug
// button that shows carryReport_<id>().
//
// pack writes:
//   carry.ts, carry-prompt.md   the carrier and its short prompt: one message, however big the file
//   carry-unwrap.md             the opening text of the next prompt, sent after PASS
// Only if Pocket stubs or cuts off a huge carrier, --part-chars=<n> splits it into messages of at
// most n characters: carry-<k>.ts with carry-prompt-<k>.md, each part added after the previous one.
//   carry.json            expected hashes and line ranges
// repair prints a ready-to-paste fix for each chunk the carrier reports as different.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const a = args.find((x) => x.startsWith("--" + name + "="));
  return a ? Number(a.split("=")[1]) : def;
};
const pos = args.filter((x) => !x.startsWith("--"));
const [cmd, file] = pos;
const PART_CHARS = opt("part-chars", Infinity); // per message; by default one file, however big
const CHUNK_LINES = opt("chunk-lines", 100);
const EMBED = (args.find((x) => x.startsWith("--embed=")) || "").slice(8);
if (EMBED && !/^[a-z][a-z0-9]*$/.test(EMBED)) { console.error("--embed needs a lowercase id like piano"); process.exit(2); }
const CARRIED = EMBED ? "CARRIED_" + EMBED.toUpperCase() : "CARRIED";
const REPORT_FN = EMBED ? "carryReport_" + EMBED : "carryReport";
const strOpt = (n) => (args.find((x) => x.startsWith("--" + n + "=")) || "").slice(n.length + 3);
const ABOUT = strOpt("about");           // what the code is, in the prompts
const PLACE = strOpt("place") || "at the very end of the gizmo's code, after its last line"; // embed: where part 1 goes

if (!["pack", "repair"].includes(cmd) || !file) {
  console.error("usage: node carry.mjs pack <app.ts> <outDir> | repair <app.ts> <chunk>...");
  process.exit(2);
}

// FNV-1a over UTF-16 code units: the same function runs in the carrier.
function fnv(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return ("0000000" + h.toString(16)).slice(-8);
}

let text = readFileSync(file, "utf8").replace(/\r\n?/g, "\n");
if (!text.endsWith("\n")) text += "\n";
const lines = text.slice(0, -1).split("\n");

// Inside String.raw`...`, only a backtick or "${" changes the text. Reject them.
const bad = [];
lines.forEach((l, i) => { if (l.includes("`") || l.includes("${")) bad.push(i + 1); });
if (bad.length) {
  console.error(`${file}: a backtick or "\${" on line(s) ${bad.slice(0, 20).join(", ")}${bad.length > 20 ? " …" : ""}.`);
  console.error("Rewrite those template literals with string concatenation, then pack again.");
  process.exit(1);
}

// Chunks of CHUNK_LINES lines, hashed as their lines joined with "\n".
// Each chunk also records a hash of its first three lines, so the checker can find where it
// starts even after a line was dropped or added above it.
const chunks = [];
for (let i = 0; i < lines.length; i += CHUNK_LINES) {
  const ls = lines.slice(i, i + CHUNK_LINES);
  chunks.push({ from: i + 1, to: i + ls.length, start: fnv(lines.slice(i, i + 3).join("\n")), hash: fnv(ls.join("\n")) });
}


const name = basename(file);
const total = fnv(text);

// One part by default. With --part-chars, parts made of whole chunks (so a repair never crosses a
// part's own lines), each message, the header included in message 1, within PART_CHARS characters.
const parts = [];
const headerBudget = carrierHeader().length + 100; // the part count's digits, opener and closer
{
  let cur = [], size = 0;
  for (const c of chunks) {
    const ls = lines.slice(c.from - 1, c.to), n = ls.join("\n").length + 1;
    const budget = PART_CHARS - (parts.length === 0 ? headerBudget : 60);
    if (cur.length && size + n > budget) { parts.push(cur); cur = []; size = 0; }
    cur.push(...ls); size += n;
  }
  if (cur.length) parts.push(cur);
}

// Carrier layout (file line numbers are needed for repairs).
function carrierHeader() {
  const chunkRows = [];
  for (let i = 0; i < chunks.length; i += 5) chunkRows.push("  " + chunks.slice(i, i + 5).map((c) => JSON.stringify(c.start + ":" + c.hash)).join(", ") + ",");
  const top = EMBED
    ? `// CARRIER START: ${name}, ${lines.length} lines in ${parts.length} part(s). Keep every line from here to the
// end of the carried text exactly as it is. It holds ${name} as text so the copy can be checked:
// ${REPORT_FN}() returns PASS, or names the line blocks that differ.
`
    : `// CARRIER for ${name}: ${lines.length} lines in ${parts.length} part(s).
// It holds the app's code as text, so this gizmo can check the copy exactly: the screen says
// PASS, or names the line blocks that differ. Keep every line of this file exactly as it is.
// Later parts are added at the very end of the file.
import { createElement as h, useState } from "react";
`;
  let body = `
const CARRY_NAME = ${JSON.stringify(name)};
const CARRY_PARTS = ${parts.length};
const CARRY_LINES = ${lines.length};
const CARRY_TOTAL = ${JSON.stringify(total)};
const CARRY_CHUNK_LINES = ${CHUNK_LINES};
// Per block of CARRY_CHUNK_LINES lines: "<hash of its first 3 lines>:<hash of the block>"
const CARRY_CHUNKS: string[] = [
${chunkRows.join("\n")}
];

const CARRIED: Record<number, string> = {};

function carryHash(s: string): string {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
  return ("0000000" + x.toString(16)).slice(-8);
}

function carryReport(): string[] {
  const out: string[] = [];
  const missing: number[] = [];
  let code = "";
  for (let k = 1; k <= CARRY_PARTS; k++) {
    const p = CARRIED[k];
    if (p === undefined) { missing.push(k); continue; }
    if (p.charAt(0) !== "\\n" || p.charAt(p.length - 1) !== "\\n") out.push("Part " + k + " doesn't start and end on its own line.");
    code += p.slice(1);
  }
  if (missing.length) out.push("Waiting for part(s) " + missing.join(", ") + " of " + CARRY_PARTS + ".");
  const lines = code.slice(0, -1).split("\\n");
  if (!missing.length && lines.length !== CARRY_LINES) out.push("Line count: " + lines.length + " (expected " + CARRY_LINES + ").");
  // Find where each block starts: near where it should be, by its first three lines.
  const n = CARRY_CHUNKS.length, starts: number[] = [0];
  for (let c = 1; c < n; c++) {
    const want = CARRY_CHUNKS[c].split(":")[0], exp = starts[c - 1] + CARRY_CHUNK_LINES;
    let found = -1;
    for (let d = 0; d <= 60 && found < 0; d++) {
      for (const s of d ? [exp + d, exp - d] : [exp]) {
        if (s > starts[c - 1] && s < lines.length && carryHash(lines.slice(s, s + 3).join("\\n")) === want) { found = s; break; }
      }
    }
    starts.push(found >= 0 ? found : exp);
  }
  starts.push(lines.length);
  const badChunks: string[] = [];
  for (let c = 0; c < n; c++) {
    const from = starts[c], to = starts[c + 1];
    if (missing.length && (c === n - 1 || to >= lines.length)) break; // not fully here yet
    const got = carryHash(lines.slice(from, to).join("\\n"));
    if (got !== CARRY_CHUNKS[c].split(":")[1]) {
      const e1 = c * CARRY_CHUNK_LINES + 1, e2 = Math.min((c + 1) * CARRY_CHUNK_LINES, CARRY_LINES);
      badChunks.push("chunk " + (c + 1) + " (should be lines " + e1 + "-" + e2 + "; here " + (from + 1) + "-" + to + ", " + (to - from) + " lines, got " + got + ")");
    }
  }
  if (badChunks.length) out.push("Different: " + badChunks.join("; ") + ".");
  const totalGot = carryHash(code);
  if (!missing.length && totalGot === CARRY_TOTAL && !out.length) {
    return ["PASS: all " + CARRY_LINES + " lines of " + CARRY_NAME + " match (total " + totalGot + ")."];
  }
  out.unshift((missing.length ? "NOT DONE" : "FAIL") + ": " + CARRY_NAME + ", total " + totalGot + " (expected " + CARRY_TOTAL + ").");
  return out;
}

export default function Component() {
  const [copied, setCopied] = useState(false);
  const report = carryReport();
  const text = report.join("\\n");
  const ok = report[0].indexOf("PASS") === 0;
  return h("div", { style: { position: "fixed", inset: 0, overflowY: "auto", background: "#fff", color: "#111",
      font: "15px/1.45 system-ui, sans-serif", padding: "20px" } },
    h("h1", { style: { fontSize: "20px", margin: "0 0 12px", color: ok ? "#14702c" : "#a3120b" } }, ok ? "Code carried exactly" : "Carry check"),
    report.map((l, i) => h("p", { key: i, style: { margin: "0 0 10px", fontFamily: "ui-monospace, monospace", fontSize: "13px", wordBreak: "break-word" } }, l)),
    h("button", { style: { minHeight: "44px", padding: "0 16px", fontSize: "16px" },
      onClick: () => { navigator.clipboard.writeText(text).then(() => setCopied(true), () => setCopied(false)); } },
      copied ? "Copied" : "Copy report"));
}
`;
  if (EMBED) {
    // No Component, and names that can't clash with the host file's. Instead, a small button the
    // carrier adds to the page itself, so Pocket builds no UI for it, and unwrapping removes it.
    body = body.slice(0, body.indexOf("export default function Component")) + `// A temporary "Carry check" button, outside the gizmo's own UI.
if (typeof document !== "undefined") {
  const carryShow = () => {
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#fff;color:#111;padding:20px;font:15px/1.45 system-ui,sans-serif";
    const text = carryReport().join("\\n");
    const pre = document.createElement("pre");
    pre.style.cssText = "white-space:pre-wrap;word-break:break-word;font:13px/1.45 ui-monospace,monospace;margin:0 0 16px";
    pre.textContent = text;
    const copy = document.createElement("button"), close = document.createElement("button");
    copy.textContent = "Copy report";
    close.textContent = "Close";
    for (const b of [copy, close]) b.style.cssText = "min-height:44px;padding:0 16px;margin-right:8px;font-size:16px";
    copy.onclick = () => { navigator.clipboard.writeText(text).then(() => { copy.textContent = "Copied"; }, () => { copy.textContent = "Copy failed"; }); };
    close.onclick = () => box.remove();
    box.append(pre, copy, close);
    document.body.appendChild(box);
  };
  const carryAdd = () => {
    const b = document.createElement("button");
    b.textContent = "Carry check";
    b.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:2147483646;min-height:44px;padding:0 14px;font:15px system-ui,sans-serif;border:1px solid #888;border-radius:10px;background:#fff;color:#111";
    b.onclick = carryShow;
    document.body.appendChild(b);
  };
  if (document.body) carryAdd(); else addEventListener("DOMContentLoaded", carryAdd);
}

`;
    body = body.replace(/\bCARRY_/g, "CARRY_" + EMBED.toUpperCase() + "_").replace(/\bCARRIED\b/g, CARRIED)
      .replace(/\bcarryHash\b/g, "carryHash_" + EMBED).replace(/\bcarryReport\b/g, REPORT_FN);
  }
  return top + body;
}

const header = carrierHeader();
const headerLines = header.split("\n").length - 1; // header ends with "\n"
// File line where part k's first code line sits, for an exact copy.
const partStart = [];
let fileLine = headerLines + 1; // the "CARRIED[1] = String.raw`" line
let codeLine = 1;
parts.forEach((p, k) => {
  partStart.push({ codeLine, fileLine: fileLine + 1 });
  fileLine += 1 + p.length + 1; // opener, code lines, closer
  codeLine += p.length;
});
const fileLineOf = (n) => {
  let k = partStart.length - 1;
  while (k > 0 && partStart[k].codeLine > n) k--;
  return partStart[k].fileLine + (n - partStart[k].codeLine);
};
const partBlock = (k) => CARRIED + "[" + k + "] = String.raw`\n" + parts[k - 1].join("\n") + "\n`;\n";

if (cmd === "pack") {
  const out = pos[2];
  if (!out) { console.error("pack needs an output folder"); process.exit(2); }
  mkdirSync(out, { recursive: true });
  const one = parts.length === 1;
  const codeFile = (k) => (one ? "carry.ts" : "carry-" + k + ".ts"), promptFile = (k) => (one ? "carry-prompt.md" : "carry-prompt-" + k + ".md");
  writeFileSync(join(out, codeFile(1)), header + partBlock(1));
  const partNote = parts.length > 1 ? ", in " + parts.length + " parts; this is part 1" : "";
  writeFileSync(join(out, promptFile(1)), EMBED
    ? `Please add the text pasted after this message to the gizmo's code, ${PLACE}, at the top level of the file (not inside a function or component), exactly as it is. It's ${ABOUT ? ABOUT + ", " : ""}${name} (${lines.length} lines${partNote}), carried as text so the copy can be checked before the code is used. Its odd-looking parts are on purpose, and nothing uses it yet.

It adds its own temporary "Carry check" button in the bottom-left corner. Change nothing else: the gizmo should work exactly as before.
`
    : `Please make the gizmo's code exactly the file pasted after this message, with nothing added or changed. It's a checker: it carries the code of ${ABOUT ? ABOUT + ", " : ""}${name}, as text (${lines.length} lines${partNote}) and shows on screen whether every line arrived exactly. Its odd-looking parts are on purpose.
`);
  for (let k = 2; k <= parts.length; k++) {
    writeFileSync(join(out, codeFile(k)), partBlock(k));
    writeFileSync(join(out, promptFile(k)),
`Please add the text pasted after this message right after the line that closes part ${k - 1} of the carried ${name} (the line with just a backtick and a semicolon after ${CARRIED}[${k - 1}]), exactly as it is. Change nothing else. It's part ${k} of ${parts.length}${ABOUT ? " of " + ABOUT : ""}.
`);
  }
  const between = [];
  for (let k = 2; k <= parts.length; k++) between.push("`;", CARRIED + "[" + k + "] = String.raw`");
  const betweenText = parts.length > 1 ? "- these pairs of lines between the parts:\n~~~~\n" + between.join("\n") + "\n~~~~\n" : "";
  writeFileSync(join(out, "carry-unwrap.md"), EMBED
    ? `${ABOUT ? ABOUT.charAt(0).toUpperCase() + ABOUT.slice(1) + ", " + name + "," : "The code of " + name} is now carried as checked text in the gizmo's code. First, turn it back into code. Delete:
- every line from this line:
~~~~
// CARRIER START: ${name}, ${lines.length} lines in ${parts.length} part(s). Keep every line from here to the
~~~~
  down to and including this line:
~~~~
${CARRIED}[1] = String.raw\`
~~~~
${betweenText}- the line that closes the last part:
~~~~
\`;
~~~~

Change nothing else in those lines: what's left there is ${name}, exactly as it should be.
`
    : `The gizmo's code is now a carrier that holds the whole app, ${name}, as checked text. First, turn it back into code. Delete:
- every line from the top of the file down to and including this line:
~~~~
CARRIED[1] = String.raw\`
~~~~
${betweenText}- the last line of the file:
~~~~
\`;
~~~~
Change nothing else. What's left is the app's TypeScript file, exactly as it should be.
`);
  writeFileSync(join(out, "carry.json"), JSON.stringify({ name, lines: lines.length, total, chunkLines: CHUNK_LINES, partChars: PART_CHARS,
    parts: parts.map((p, i) => ({ part: i + 1, lines: p.length, chars: p.join("\n").length + 1, firstFileLine: partStart[i].fileLine })), chunks }, null, 1));
  console.log(`${name}: ${lines.length} lines, ${text.length} chars -> ${parts.length} part(s), ${chunks.length} chunks, total ${total}`);
  parts.forEach((p, i) => console.log(`  message ${i + 1}: ${promptFile(i + 1)} + ${codeFile(i + 1)} (${(i === 0 ? header.length : 0) + partBlock(i + 1).length} chars)`));
  console.log("  after PASS: the next prompt starts with the text of carry-unwrap.md");
}

if (cmd === "repair") {
  const nums = pos.slice(2).map(Number);
  if (!nums.length) { console.error("repair needs chunk numbers"); process.exit(2); }
  // Anchors are the carrier file's own neighbouring lines (part openers and closers included).
  const fileLines = (header + parts.map((p, i) => partBlock(i + 1)).join("")).split("\n");
  const blocks = nums.map((n) => {
    const c = chunks[n - 1];
    if (!c) { console.error("no chunk " + n); process.exit(2); }
    const a = fileLineOf(c.from), b = fileLineOf(c.to);
    return `Chunk ${n}: lines ${c.from}-${c.to} of the carried code${EMBED ? "" : ` (file lines ${a}-${b} if nothing above them moved)`}, ` +
      `just after the line “${fileLines[a - 2].trim()}” and just before the line “${fileLines[b].trim()}”. ` +
      `Replace everything between those two lines with exactly these ${c.to - c.from + 1} lines:\n\n~~~~\n${lines.slice(c.from - 1, c.to).join("\n")}\n~~~~`;
  });
  console.log(`The carrier says some line blocks differ. Please replace each block below exactly as given, and change nothing else.\n\n${blocks.join("\n\n")}\n`);
}
