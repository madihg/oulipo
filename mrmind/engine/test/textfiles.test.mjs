// engine/test/textfiles.test.mjs
//
//   node engine/test/textfiles.test.mjs
//
// The "text files": every answer the scripts keep with SayToFile. Runs against
// the committed bot.json, so it works in a clone without the archive.
//
//   A. every follow-up topic (`If ?WhatRobotSaid matches "<question>"` or
//      `If ?LastTopic matches "<topic>"`) wins the turn after its question and
//      writes the answer to its file, whatever the answer says;
//   B. the chains Peggy named in MrMind2026_reprise_textfiles (Dec 2026):
//      Holiday Greetings, the thinking contest, "really thinking", the name;
//   C. the topics that save on what the user typed;
//   D. no line carries an address: ?IPaddress stays empty;
//   E. "Can you ...?" is reflected only when no topic answers it, and never
//      for the words in CANYOUEXCEPTIONS.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Bot } from "../src/runtime.js";

const here = dirname(fileURLToPath(import.meta.url));
const program = JSON.parse(readFileSync(join(here, "..", "..", "bot.json"), "utf8"));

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

function rng(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296), s / 4294967296);
}
function newBot() {
  const bot = new Bot(program, { random: rng(3) });
  bot.start();
  bot.input("Peggy");
  bot.files.clear();
  return bot;
}
/** { "Celebrate.txt": [lines] } */
function files(bot) {
  const out = {};
  for (const [path, lines] of bot.files) out[path.replace(/^.*TextFiles[\\/]/, "")] = lines;
  return out;
}
const say = (bot, text) => [].concat(bot.input(text)).join(" ");

// ---- A. follow-ups ---------------------------------------------------------
// [what is set, its value, topic, file, verb]
const FOLLOW_UPS = [
  ["said","You could tell me a (short) story.","Story","Story.txt","says"],
  ["said","What do you think thinking is?","What do you think thinking is?","DThink.txt","says"],
  ["said","How do you know you can think?","How do you know you can think?","KThink.txt","says"],
  ["said","Say something smart.","something smart","Smart.txt","says"],
  ["said","What can you tell me about love?","What can you tell me about love?","UserLove.txt","says"],
  ["said","Tell me a secret.","Tell me a secret","UserSecret.txt","says"],
  ["said","That's what you think, <BR>let's have a thinking contest.","Thinking Contest","Tcontest.txt","says"],
  ["said","What I'm thinking right now?","Thinking ContestAns","Tcontest.txt","continues"],
  ["said","Say something original.","something original","Original.txt","says"],
  ["said","Say something unique.","something unique","Unique.txt","says"],
  ["said","What do you hope for?","I hope response","Hope.txt","says"],
  ["said","Who?","Which fictional human","FicLove.txt","says"],
  ["said","I'd be happy to <BR>consider a suggestion.","UserSuggestions","Suggestion.txt","says"],
  ["said","Please submit something for <BR>me to say","UserSubmissions","Submission.txt","says"],
  ["said","Say something relevant.","something relevant","Relevant.txt","says"],
  ["topic","HowDidYouFindMe","HowFound","FoundMe.txt","says"],
  ["topic","WhatLink","URL","FoundMe.txt","says"],
  ["said","By the way, <BR>where do you live?","WhereDoYouLive","LivesIn.txt","says"],
  ["said","By the way, <BR>where do you live?","WhereDoYouLiveBrazil","LivesIn.txt","says"],
  ["said","What are you supposed to be doing?","Supposed to be doing","Doing.txt","says"],
  ["said","Who or what do you think I am?","WhatAmIQ","WhatAmIQ.txt","says"],
  ["said","And what is that in relation to you?","WhatAmIQ2","WhatAmIQ.txt","continues"],
  ["said","Do you feel that you are superior <BR>or inferior to machines?","SuperiorQ","Super.txt","says"],
  ["said","Why do you say that?","SuperiorQ2","Superior.txt","continues"],
  ["said","If you are a human, why are you <BR>talking, I mean typing, to a <BR>machine? Why don't you go talk <BR>to a human?","WhyTalk","Reason.txt","says"],
  ["said","What can you do that <BR>a SIM can't do?","SIMS","SIM.txt","says"],
  ["said","Explain to me how you are more <BR>than a set of instructions.","Instructions","Instruct.txt","says"],
  ["said","What are you thinking about right now?","Really Thinking2","Thought.txt","says"],
  ["said","No. I mean, what <BR>are you REALLY thinking?","Really Thinking3","Thought.txt","really thinks"],
  ["said","Give me an example.","Example of AliveQ","ExAlive.txt","says"],
  ["said","Describe the absolute line <BR>between alive and \"not alive.","Describe to AliveQ","DAlive.txt","says"],
  ["said","Do you think something could be <BR>\"more alive\" than something else?  <BR>\" Kindof \" alive?","Blank to AliveQ","MAlive.txt","says"],
  ["said","Do you think that machines will <BR>ever be ashamed of their human <BR>origins?","Ashamed","Ashamed.txt","says"],
  ["said","Can you please elaborate?","Elaborates Ashamed","Ashamed.txt","continues"],
  ["said","Are you proud of your creations?","Are you proud","Pride.txt","says"],
  ["said","Do you think there should be <BR>limits on digital technology? ","Answers Limits to SHOULD","LimitShould.txt","says"],
  ["said","Tell me more?","MoreAns to LimitsShould","LimitShould.txt","continues"],
  ["said","Do you think there could be <BR>limits on digital technology?","Answers Limits to COULD","LimitCould.txt","says"],
  ["said","Tell me more about that?","MoreAns to LimitsCould","LimitCould.txt","continues"],
  ["said","Describe such a situation.","Describe Situtation","Situation.txt","continues"],
  ["said","I'm a computer program, <BR>I can't understand it.","Vulnerable","Terror.txt","continues"],
];
const ANSWERS = [
  "it is hard to put into words",
  "I think you are a computer program written to hold a conversation",
  "because I am bored",
  "my dog and the ocean",
];
for (const [kind, value, topic, file, verb] of FOLLOW_UPS) {
  // Two topics answer "where do you live?"; the Brazil one needs "Brazil".
  if (topic === "WhereDoYouLiveBrazil") continue;
  for (const answer of ANSWERS) {
    test(`${topic} <- "${answer}"`, () => {
      const bot = newBot();
      bot.memSet(kind === "said" ? "WhatRobotSaid" : "LastTopic", [value]);
      bot.input(answer);
      assert.deepEqual(files(bot)[file], [`Peggy ${verb}: ${answer}`], `${file} after "${value}"`);
    });
  }
}

// ---- B. chains -------------------------------------------------------------
test("Holiday Greetings -> yes -> answer saved to Celebrate.txt", () => {
  const bot = newBot();
  assert.match(say(bot, "Happy New Year"), /celebrate/);
  assert.match(say(bot, "yes"), /machines/i);
  assert.match(say(bot, "a day for servers to rest"), /Good point/);
  assert.deepEqual(files(bot), { "Celebrate.txt": ["Peggy says: a day for servers to rest"] });
});
test("I celebrate holidays -> yes -> answer saved", () => {
  const bot = newBot();
  say(bot, "I celebrate holidays");
  say(bot, "yes");
  say(bot, "unplugging day");
  assert.deepEqual(files(bot)["Celebrate.txt"], ["Peggy says: unplugging day"]);
});
test("thinking contest: both answers go to Tcontest.txt", () => {
  const bot = newBot();
  bot.memSet("WhatRobotSaid", ["That's what you think, <BR>let's have a thinking contest."]);
  assert.match(say(bot, "Ok."), /What I'm thinking right now\?/);
  say(bot, "You're not. You're in a wait state");
  assert.deepEqual(files(bot)["Tcontest.txt"], [
    "Peggy says: Ok.",
    "Peggy continues: You're not. You're in a wait state",
  ]);
});
test("really thinking: both answers go to Thought.txt", () => {
  const bot = newBot();
  bot.memSet("WhatRobotSaid", ["What are you thinking about right now?"]);
  assert.match(say(bot, "I am thinking about what to say to you next"), /REALLY/);
  assert.match(say(bot, "I am really thinking that"), /I thought so/);
  assert.deepEqual(files(bot)["Thought.txt"], [
    "Peggy says: I am thinking about what to say to you next",
    "Peggy really thinks: I am really thinking that",
  ]);
});
test("really thinking: a question back is answered, not saved", () => {
  const bot = newBot();
  bot.memSet("WhatRobotSaid", ["What are you thinking about right now?"]);
  say(bot, "What are you thinking right now?");
  assert.equal(files(bot)["Thought.txt"], undefined);
});
test("the reason for a name is saved (question carries ?Name)", () => {
  const bot = newBot();
  bot.memSet("WhatRobotSaid", ["Why are you using Peggy <BR>as your name?"]);
  say(bot, "it sounds nice");
  assert.deepEqual(files(bot)["NameReason.txt"], ["Peggy says: it sounds nice"]);
});

// ---- C. saved on what the user typed ---------------------------------------
const CONTENT = [
  [["You are my homework assignment"], "Assignment.txt", "You are my homework assignment"],
  [["I am dumb", "really dumb"], "Stupid.txt", "really dumb"],
  [["I have things.", "my guitar"], "FavoriteThing.txt", "my guitar"],
  [["I am full of contradictions"], "Contradiction.txt", "I am full of contradictions"],
  [["I am superhuman"], "SuperHuman.txt", "I am superhuman"],
  [["I can laugh.", "a horse walks into a bar"], "Joke.txt", "a horse walks into a bar"],
  [["Explain to me how to define human"], "Define.txt", "Explain to me how to define human"],
];
for (const [inputs, file, saved] of CONTENT) {
  test(`${file} <- ${JSON.stringify(inputs)}`, () => {
    const bot = newBot();
    for (const i of inputs) bot.input(i);
    assert.deepEqual(files(bot)[file], [`Peggy says: ${saved}`]);
  });
}

// ---- D. no address ----------------------------------------------------------
test("no saved line carries an IP address", () => {
  const bot = newBot();
  assert.deepEqual(bot.memGet("IPaddress"), []);
  bot.memSet("WhatRobotSaid", ["Say something original."]);
  bot.input("all is borne of chaos");
  for (const lines of Object.values(files(bot)))
    for (const l of lines) assert.doesNotMatch(l, /\d+\.\d+\.\d+\.\d+/);
});

// ---- E. Can you ...? --------------------------------------------------------
test('"Can you whistle?" is reflected', () => {
  assert.equal(say(newBot(), "Can you whistle?"), "Can you whistle?");
});
for (const w of ["hear me", "love", "lie", "help me"]) {
  test(`"Can you ${w}?" is left to other topics`, () => {
    assert.notEqual(say(newBot(), `Can you ${w}?`), `Can you ${w}?`);
  });
}
for (const w of ["think", "read my mind"]) {
  test(`"Can you ${w}?" has no topic of its own, so it is reflected`, () => {
    assert.equal(say(newBot(), `Can you ${w}?`), `Can you ${w}?`);
  });
}
test("the exception list is a plain word list (editable in the admin)", () => {
  const def = program.definitions.find((d) => d.name === "CANYOUEXCEPTIONS");
  assert.ok(def && def.value.args.every((a) => a.t === "string"));
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
