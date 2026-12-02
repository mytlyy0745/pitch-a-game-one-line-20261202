// Pitch a Game in One Line — u-shino-pitch-a-game-in-one-line-a0014c57
// Reads entry.txt (one line, 1-140 characters), enforces the competition
// gate, and writes it byte-identical to $MAKEFUN_OUTPUT_DIR/entry.txt
// (default /output/entry.txt). Node 22, stdlib only, deterministic.
//
// Gate (from the kit's competition.yaml / RULES.txt):
//   /output/entry.txt must be UTF-8 text of 1 to 140 characters,
//   not only white space. Anything else is never judged.
// This program validates BEFORE writing anything, then reads the output
// back and refuses to exit cleanly unless the bytes match exactly.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_CHARS = 140;

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const entryPath = join(scriptDir, "entry.txt");

let raw;
try {
  raw = readFileSync(entryPath);
} catch {
  fail(`cannot read ${entryPath}: file is missing`);
}

// Reject a leading byte-order mark: check the raw bytes, because
// TextDecoder strips a BOM on decode and the check below would never
// see it. A BOM is not part of the pitch line.
if (raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) {
  fail("entry.txt starts with a byte-order mark (BOM)");
}

// Strict UTF-8 decode: TextDecoder with fatal:true rejects bad bytes
// instead of silently substituting U+FFFD.
let text;
try {
  text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
} catch {
  fail("entry.txt is not valid UTF-8");
}

// Reject control characters (other than a single trailing newline,
// which is stripped below): the entry is one printable line.
const body = text.endsWith("\n") ? text.slice(0, -1) : text;
for (const ch of body) {
  const code = ch.codePointAt(0);
  if (code < 0x20 || code === 0x7f) {
    fail(`entry.txt contains a control character U+${code.toString(16).padStart(4, "0")}`);
  }
}

// The gate counts characters as Unicode code points, so astral
// characters (emoji, etc.) count once, not twice as UTF-16 units.
const chars = [...body];
if (chars.length < 1) {
  fail("entry.txt is empty (gate needs 1-140 characters)");
}
if (chars.length > MAX_CHARS) {
  fail(`entry.txt is ${chars.length} characters, over the 140-character limit`);
}
if (body.trim().length === 0) {
  fail("entry.txt is only white space");
}
if (body.includes("\n") || body.includes("\r")) {
  fail("entry.txt must be a single line");
}

// Write the canonical pitch line (the validated single line, without any
// trailing newline the source file may carry) so the output is exactly
// the gated text and nothing else.
const outBytes = new TextEncoder().encode(body);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const outPath = join(outDir, "entry.txt");

mkdirSync(outDir, { recursive: true });
writeFileSync(outPath, outBytes);

// Read the output back and refuse a clean exit unless it is
// byte-identical to the validated pitch line.
const written = readFileSync(outPath);
if (!written.equals(outBytes)) {
  fail(`${outPath} does not match entry.txt byte for byte`);
}
// Defense in depth: re-decode what was actually written and confirm
// it still passes the same gate (same characters, same single line).
const roundTrip = new TextDecoder("utf-8", { fatal: true }).decode(written);
if (roundTrip !== body || [...roundTrip].length !== chars.length) {
  fail(`${outPath} failed the round-trip gate check`);
}

console.log(`wrote ${outPath} (${chars.length} characters, ${outBytes.length} bytes)`);
