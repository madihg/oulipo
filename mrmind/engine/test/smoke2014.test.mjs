// engine/test/smoke2014.test.mjs
//
//   node engine/test/smoke2014.test.mjs
//
// The 2014 build (MRMIND4, NeuroScript_090514), which bot.json has been built
// from since December 2026.
//
// Part 1 runs anywhere: the committed bot.json is the 2014 build, parsed
// clean, and opens the way the 2014 scripts say it should.
// Part 2 needs the archive (not committed): rebuilding from source gives the
// committed bot.json back, so the file in git is what the scripts say.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildBotJson, VSR_2014 } from "../build/compile.mjs";
import { Bot } from "../src/index.js";

const here = dirname(fileURLToPath(import.meta.url));
// A Bot annotates the program it is given, so each use parses a fresh copy.
const text = readFileSync(join(here, "..", "..", "bot.json"), "utf8");
const committed = JSON.parse(text);

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    failed++;
    console.log(`  FAIL ${name}\n       ${String(err && err.message).split("\n").join("\n       ")}`);
  }
}
const names = (p) => new Set(p.categories.map((c) => c.name));

test("bot.json is the 2014 build", () => {
  assert.equal(committed.build, "MRMIND4");
  assert.equal(committed.sources.length, 49);
});
test("it parsed clean", () => {
  assert.deepEqual(committed.parseWarnings, []);
  assert.equal(committed.stats.unknownCommands, 0);
});
test("it has the topics Peggy added between 2001 and 2014", () => {
  const n = names(committed);
  for (const t of [
    "Are you on Social Media",
    "Do you text?",
    "I need love",
    "Tell me a secret",
    "I can vote",
    "I'm not competitive",
  ])
    assert.ok(n.has(t), t);
  assert.ok(committed.definitions.some((d) => d.name === "SOCIALMEDIA"));
});
test("it keeps the 2026 edits", () => {
  assert.ok(names(committed).has("Can you reflected"));
  assert.deepEqual(committed.overlay.slice().sort(), [
    "AboutUser/UserGeneral.n",
    "AboutUser/UserSociety.n",
    "Humans&Machines/Convincing.n",
    "Issues/TrustTruth.n",
    "Patterns.n",
    "Reactions/Questions.n",
    "Utilities/WebNameGreet.n",
  ]);
});
test("it opens by asking for a name and greets by it", () => {
  const bot = new Bot(JSON.parse(text), { random: () => 0 });
  const opening = [].concat(bot.start()).join(" ");
  assert.match(opening, /name/i);
  const greeting = [].concat(bot.input("Peggy")).join(" ");
  assert.match(greeting, /Peggy/);
});
test("a 2014 topic answers", () => {
  const bot = new Bot(JSON.parse(text), { random: () => 0 });
  bot.start();
  bot.input("Peggy");
  assert.match([].concat(bot.input("Are you on Facebook?")).join(" "), /\S/);
  assert.ok(bot.trace.some((t) => t.topic === "Are you on Social Media"));
});

if (!existsSync(VSR_2014)) {
  console.log(`${passed} passed, ${failed} failed (rebuild from the archive skipped: not in this clone)`);
  process.exit(failed ? 1 : 0);
}

test("rebuilding from the archive gives the committed bot.json", () => {
  const { json, missing } = buildBotJson(VSR_2014);
  assert.deepEqual(missing, []);
  const a = JSON.parse(JSON.stringify(json));
  const b = JSON.parse(text);
  a.generated = b.generated = "";
  assert.deepEqual(a, b);
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
