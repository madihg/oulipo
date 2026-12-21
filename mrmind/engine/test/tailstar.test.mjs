// engine/test/tailstar.test.mjs — DEVIATIONS "Unbound *1 after a pattern list"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Bot } from "../src/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const text = readFileSync(join(here, "..", "..", "bot.json"), "utf8");
const cases = [
  ["are you happy", /Do I seem happy to you\?/],
  ["are you curious", /Do I seem curious to you\?/],
  ["are you sad", /I'm never sad/],
  ["are you angry", /I'm never angry/],
  ["I have difficulties", /Do all humans have <BR>difficulties\?/],
];
let failed = 0;
for (const [said, want] of cases) {
  const bot = new Bot(JSON.parse(text), { random: () => 0 });
  bot.start();
  bot.input("Peggy");
  const got = [].concat(bot.input(said)).join(" ");
  try {
    assert.match(got, want);
    console.log(`  ok   ${said} -> ${got}`);
  } catch {
    failed++;
    console.log(`  FAIL ${said} -> ${got}`);
  }
}
console.log(`${cases.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
