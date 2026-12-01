// mrmind/admin/overlay.js
//
// Peggy's 2026 edits, applied on top of bot.json at load time. The compiled
// 2001 bot (plus scripts-2026) is never changed: the live page and the admin
// both fetch bot.json, then apply this overlay to a copy of it.
//
// Overlay shape (stored in Supabase, schema mrmind, table overlay):
// {
//   topics: { "<file>::<name>": { off: true,
//                                 replies: { "<n>": ["line", ...] },
//                                 triggers: ["sentence", ...] } },
//   lists:  { "GRINNIES": ["word", ...] },
//   added:  { "<id>": { name, triggers: [...], replies: [...], off } }
// }
// <n> counts the Say / SayOneOf commands of a topic in reading order.

export const SUPABASE_URL = "https://smytgqkgomsfyurskpcl.supabase.co";
export const SUPABASE_KEY = "sb_publishable_m509hZmnUb8NZRG94irXqA_AViI-8qf";

export async function rpc(fn, args = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw new Error((data && data.message) || `${fn} ${r.status}`);
  return data;
}

export const topicKey = (cat) => `${cat.file}::${cat.name}`;

const isSay = (item) => item && (item.c === "say" || item.c === "sayoneof");

/** Every Say / SayOneOf in a topic, in reading order, with where it sits. */
export function replyCommands(cat) {
  const out = [];
  const walkBlock = (b) => {
    while (b) {
      const body = b.body || [];
      for (let i = 0; i < body.length; i++) {
        const item = body[i];
        if (item && item.condition !== undefined) walkBlock(item);
        else if (isSay(item)) out.push({ cmd: item, body, index: i });
      }
      b = b.otherwise;
    }
  };
  for (const b of cat.blocks || []) walkBlock(b);
  return out;
}

/** The plain strings of a Say / SayOneOf, or null if it builds text from memory. */
export function replyLines(cmd) {
  const a = cmd.args;
  if (!a) return null;
  if (a.t === "string") return [a.v];
  if (a.t === "list" && a.args.every((x) => x.t === "string"))
    return a.args.map((x) => x.v);
  return null;
}

/** Example sentences written in the topic itself. */
export function exampleLines(cat) {
  const out = [];
  const walk = (b) => {
    while (b) {
      for (const item of b.body || []) {
        if (item && item.condition !== undefined) walk(item);
        else if (
          item &&
          /example/.test(item.c) &&
          item.args &&
          item.args.t === "string"
        )
          out.push(item.args.v);
      }
      b = b.otherwise;
    }
  };
  for (const b of cat.blocks || []) walk(b);
  return out;
}

/** Plain word lists (PatternList X is "a","b",...) that can be edited as words. */
export function listWords(def) {
  const v = def && def.value;
  if (!v) return null;
  if (v.t === "string") return [v.v];
  if (v.t === "list" && v.op === "or" && v.args.every((x) => x.t === "string"))
    return v.args.map((x) => x.v);
  return null;
}

const str = (v) => ({ t: "string", v: String(v) });
const sayCmd = (lines, line) =>
  lines.length === 1
    ? { c: "say", args: str(lines[0]), line }
    : { c: "sayoneof", args: { t: "list", op: "or", args: lines.map(str) }, line };
const heard = (phrases) => ({
  op: "match",
  lhs: { t: "mem", name: "WhatUserMeant", user: null },
  test: "contains",
  negated: false,
  rhs: { t: "list", op: "or", args: phrases.map(str) },
});
const clean = (xs) =>
  (xs || []).map((s) => String(s).trim()).filter((s) => s.length);

export const SYNTH = " (2026 sentences)";
export const ADDED_FILE = "2026/added-by-Peggy";

/**
 * applyOverlay(program, overlay) -> a new program; `program` is not touched.
 * Unknown keys (a topic renamed in a later build) are skipped, not fatal.
 */
export function applyOverlay(program, overlay) {
  const p = structuredClone(program);
  const ov = overlay || {};
  const byKey = new Map(p.categories.map((c) => [topicKey(c), c]));
  const extra = [];

  for (const [key, edit] of Object.entries(ov.topics || {})) {
    const cat = byKey.get(key);
    if (!cat || !edit) continue;
    const cmds = replyCommands(cat);
    const removals = [];
    for (const [n, lines] of Object.entries(edit.replies || {})) {
      const at = cmds[Number(n)];
      if (!at || !Array.isArray(lines)) continue;
      const kept = clean(lines);
      if (kept.length) at.body[at.index] = sayCmd(kept, at.cmd.line);
      else removals.push(at);
    }
    for (const at of removals) at.body[at.index] = null;
    if (removals.length) {
      const strip = (b) => {
        while (b) {
          b.body = (b.body || []).filter((x) => x !== null);
          for (const x of b.body) if (x && x.condition !== undefined) strip(x);
          b = b.otherwise;
        }
      };
      for (const b of cat.blocks || []) strip(b);
    }
    const triggers = clean(edit.triggers);
    if (triggers.length && !edit.off) {
      const first = replyCommands(cat)[0];
      if (first) {
        extra.push({
          kind: "topic",
          type: "standard",
          name: cat.name + SYNTH,
          suppressed: false,
          subjects: cat.subjects || [],
          memoryLocks: [],
          blocks: [
            {
              condition: heard(triggers),
              body: [
                { c: "example", index: null, args: str(triggers[0]), line: 0 },
                structuredClone(first.cmd),
              ],
              end: "done",
              otherwise: null,
              line: 0,
            },
          ],
          file: cat.file,
          line: cat.line,
          overlayOf: key,
        });
      }
    }
    if (edit.off) cat.blocks = [];
  }

  for (const [name, words] of Object.entries(ov.lists || {})) {
    const def = p.definitions.find(
      (d) => String(d.name).toUpperCase() === name.toUpperCase(),
    );
    const kept = clean(words);
    if (def && kept.length)
      def.value = { t: "list", op: "or", args: kept.map(str) };
  }

  for (const [id, t] of Object.entries(ov.added || {})) {
    if (!t || t.off) continue;
    const triggers = clean(t.triggers);
    const replies = clean(t.replies);
    if (!triggers.length || !replies.length) continue;
    extra.push({
      kind: "topic",
      type: "standard",
      name: clean([t.name])[0] || "New topic " + id,
      suppressed: false,
      subjects: ["PEGGY2026"],
      memoryLocks: [],
      blocks: [
        {
          condition: heard(triggers),
          body: [
            { c: "example", index: null, args: str(triggers[0]), line: 0 },
            sayCmd(replies, 0),
          ],
          end: "done",
          otherwise: null,
          line: 0,
        },
      ],
      file: ADDED_FILE,
      line: 0,
      overlayOf: "added::" + id,
    });
  }

  p.categories.push(...extra);
  return p;
}

/** The live overlay, or null if Supabase is slow or down: the bot still runs. */
export async function fetchLiveOverlay(timeoutMs = 2500) {
  try {
    return await Promise.race([
      rpc("mrmind_live"),
      new Promise((res) => setTimeout(() => res(null), timeoutMs)),
    ]);
  } catch (e) {
    console.warn("MrMind overlay not loaded", e);
    return null;
  }
}
