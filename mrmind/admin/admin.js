// mrmind/admin/admin.js — Peggy's editor for MR MIND.
// Plain forms over an overlay (see overlay.js). The 2001 bot is never edited.

import { Bot } from "/mrmind/engine/src/index.js";
import {
  rpc,
  applyOverlay,
  topicKey,
  replyCommands,
  replyLines,
  exampleLines,
  listWords,
  SYNTH,
  ADDED_FILE,
} from "/mrmind/admin/overlay.js";

const $ = (id) => document.getElementById(id);
const TOKEN_KEY = "mrmind-admin-token";
let token = null;
try { token = localStorage.getItem(TOKEN_KEY); } catch {}

let base = null; // bot.json, untouched
let state = { me: null, draft: {}, live: {}, changes: [] };
let draftProgram = null;
let chatBot = null;
let selectedTopic = null;
let selectedList = null;

// ---------- helpers ----------
function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}
const toEdit = (s) => String(s).replace(/\s*<br\s*\/?>\s*/gi, "\n");
const fromEdit = (s) => String(s).trim().replace(/\s*\n\s*/g, " <BR>");
const show = (s) => esc(toEdit(s)).replace(/\n/g, "<br>").replace(/&lt;(\/?)(b|i)&gt;/gi, "<$1$2>");
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const get = (obj, path) => path.reduce((o, k) => (o == null ? undefined : o[k]), obj);
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 2600);
}
function when(ts) {
  const d = new Date(ts);
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// ---------- data ----------
async function save(path, value, summary) {
  try {
    state.draft = (await rpc("mrmind_save", { p_token: token, p_path: path, p_value: value ?? null, p_summary: summary })) || {};
    await refresh(false);
    rebuild();
    toast("Saved to the draft. Try it in the test chat.");
  } catch (e) {
    handleErr(e);
  }
}
async function refresh(rerender = true) {
  const r = await rpc("mrmind_get", { p_token: token });
  state = { me: r.me, draft: r.draft || {}, live: r.live || {}, changes: r.changes || [] };
  $("me-name").textContent = state.me.name;
  const dirty = JSON.stringify(state.draft) !== JSON.stringify(state.live);
  $("pub-state").textContent = dirty ? "Draft has changes visitors can't see yet" : "Live page is up to date";
  $("pub-state").className = dirty ? "dirty" : "";
  $("publish").disabled = !dirty;
  renderLog();
  if (rerender) rebuild();
}
function handleErr(e) {
  console.error(e);
  if (/not signed in/i.test(e.message)) return signOut();
  toast("Something went wrong: " + e.message);
}
function rebuild() {
  draftProgram = applyOverlay(base, state.draft);
  renderTopicList();
  if (selectedTopic) renderTopic(selectedTopic);
  renderListList();
  if (selectedList) renderList(selectedList);
  renderNew();
  resetChat(true);
}

// ---------- topics ----------
const baseTopics = () => base.categories;
function topicEdit(key) { return (state.draft.topics || {})[key] || {}; }
function groupOf(cat) {
  const f = cat.file || "";
  const parts = f.split("/");
  return parts.length > 1 ? parts.slice(0, -1).join("/") : f.replace(/\.n$/, "");
}
function haystack(cat) {
  const key = topicKey(cat);
  const ed = topicEdit(key);
  const lines = [];
  replyCommands(cat).forEach((r, i) => lines.push(...((ed.replies && ed.replies[i]) || replyLines(r.cmd) || [])));
  return [cat.name, cat.file, ...exampleLines(cat), ...(ed.triggers || []), ...lines].join(" \u0001 ").toLowerCase();
}
let hayCache = null;
function renderTopicList() {
  const q = $("q").value.trim().toLowerCase();
  hayCache = new Map(baseTopics().map((c) => [c, haystack(c)]));
  const list = $("topic-list");
  const added = Object.entries(state.draft.added || {});
  let html = "";
  let n = 0;
  if (added.length) {
    const hits = added.filter(([, t]) => !q || JSON.stringify(t).toLowerCase().includes(q));
    if (hits.length) {
      html += `<li class="group">New topics (2026)</li>`;
      for (const [id, t] of hits) {
        n++;
        html += `<li><button data-added="${esc(id)}" class="${selectedTopic === "added::" + id ? "sel" : ""} ${t.off ? "off" : ""}">${esc(t.name || "Untitled")}<span class="tag">new</span></button></li>`;
      }
    }
  }
  let group = null;
  for (const cat of baseTopics()) {
    if (q && !hayCache.get(cat).includes(q)) continue;
    const g = groupOf(cat);
    if (g !== group) { html += `<li class="group">${esc(g)}</li>`; group = g; }
    const key = topicKey(cat);
    const ed = (state.draft.topics || {})[key];
    n++;
    html += `<li><button data-key="${esc(key)}" class="${selectedTopic === key ? "sel" : ""} ${ed && ed.off ? "off" : ""}">${esc(cat.name)}${ed ? '<span class="tag">edited</span>' : ""}</button></li>`;
  }
  list.innerHTML = html || `<li class="empty" style="padding:10px">Nothing matches.</li>`;
  $("q-count").textContent = q ? `${n} topic${n === 1 ? "" : "s"} match` : `${baseTopics().length} topics from the 2001 scripts`;
}
$("q").addEventListener("input", () => renderTopicList());
$("topic-list").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.added) openTopic("added::" + b.dataset.added);
  else openTopic(b.dataset.key);
});

function openTopic(key) {
  selectTab("topics");
  selectedTopic = key;
  renderTopicList();
  renderTopic(key);
  const sel = document.querySelector("#topic-list button.sel");
  if (sel) sel.scrollIntoView({ block: "nearest" });
}

function renderTopic(key) {
  const box = $("topic-editor");
  if (key.startsWith("added::")) return renderAdded(key.slice(7), box);
  const cat = baseTopics().find((c) => topicKey(c) === key);
  if (!cat) { box.innerHTML = `<p class="empty">That topic is not in this build.</p>`; return; }
  const ed = topicEdit(key);
  const examples = exampleLines(cat);
  const cmds = replyCommands(cat);
  let h = `<h2>${esc(cat.name)}</h2>
    <p class="meta">${esc(cat.type)} topic · ${esc(cat.file)}, line ${cat.line}</p>
    <label class="switch"><input type="checkbox" id="t-on" ${ed.off ? "" : "checked"}> This topic is on</label>
    <h3>Sentences it was written for</h3>
    ${examples.length ? `<ul class="chips">${examples.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="hint">No example sentences in the script.</p>`}
    <h3>Also answer these sentences <small class="hint">(2026)</small></h3>
    <p class="hint">If a visitor's sentence contains one of these, he answers with this topic's first reply.</p>
    <ul class="chips" id="t-trig">${(ed.triggers || []).map((x, i) => `<li>${esc(x)}<button data-i="${i}" title="Remove">×</button></li>`).join("")}</ul>
    <form class="row" id="t-trig-add"><input type="text" placeholder="e.g. is it a holiday"><button>Add</button></form>
    <h3>What he says</h3>`;
  if (!cmds.length) h += `<p class="hint">This topic says nothing itself: it hands over to other topics.</p>`;
  cmds.forEach((r, i) => {
    const orig = replyLines(r.cmd);
    const edited = ed.replies && ed.replies[i];
    if (!orig) {
      h += `<div class="card"><p class="hint">Reply ${i + 1} is built from what the visitor typed, so it can't be edited here yet:</p><p class="readonly">${esc(JSON.stringify(r.cmd.args))}</p></div>`;
      return;
    }
    const cur = edited || orig;
    h += `<div class="card ${edited ? "edited" : ""}" data-reply="${i}">
      <p class="hint">Reply ${i + 1}${cur.length > 1 ? `: he picks one of these ${cur.length} at random` : ""}</p>
      ${cur.map((line, j) => `<div class="row"><textarea rows="2">${esc(toEdit(line))}</textarea>
        <span><button type="button" data-act="up" data-j="${j}" title="Move up" ${j ? "" : "disabled"}>↑</button>
        <button type="button" data-act="del" data-j="${j}" class="danger" title="Delete this version">Delete</button></span></div>`).join("")}
      <div class="bar">
        <button type="button" data-act="add">Add another version</button>
        <button type="button" data-act="save" class="primary">Save</button>
        ${edited ? `<button type="button" data-act="revert">Back to the original</button>` : ""}
      </div>
      ${edited ? `<div class="orig"><b>Original:</b><br>${orig.map(show).join("<br>— ")}</div>` : ""}
    </div>`;
  });
  box.innerHTML = h;

  $("t-on").onchange = (e) =>
    save(["topics", key, "off"], e.target.checked ? null : true, `${e.target.checked ? "Turned on" : "Turned off"} "${cat.name}"`);
  $("t-trig").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const t = clone(ed.triggers || []);
    const [gone] = t.splice(Number(b.dataset.i), 1);
    save(["topics", key, "triggers"], t.length ? t : null, `"${cat.name}": removed the sentence "${gone}"`);
  };
  $("t-trig-add").onsubmit = (e) => {
    e.preventDefault();
    const v = e.target.querySelector("input").value.trim();
    if (!v) return;
    save(["topics", key, "triggers"], [...(ed.triggers || []), v], `"${cat.name}": now also answers "${v}"`);
  };
  box.querySelectorAll(".card[data-reply]").forEach((card) => {
    const i = Number(card.dataset.reply);
    const orig = replyLines(cmds[i].cmd);
    const read = () => [...card.querySelectorAll("textarea")].map((t) => fromEdit(t.value)).filter(Boolean);
    card.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const act = b.dataset.act;
      const lines = read();
      const j = Number(b.dataset.j);
      const commit = (next, what) => {
        const same = JSON.stringify(next) === JSON.stringify(orig);
        save(["topics", key, "replies", String(i)], same ? null : next, `"${cat.name}", reply ${i + 1}: ${what}`);
      };
      if (act === "add") {
        const row = document.createElement("div");
        row.className = "row";
        row.innerHTML = `<textarea rows="2" placeholder="A new version of this reply"></textarea>`;
        card.querySelector(".bar").before(row);
        row.querySelector("textarea").focus();
      } else if (act === "del") {
        if (lines.length <= 1 && !confirm("Delete the only version? He will then say nothing here.")) return;
        lines.splice(j, 1);
        commit(lines, "deleted a version");
      } else if (act === "up") {
        [lines[j - 1], lines[j]] = [lines[j], lines[j - 1]];
        commit(lines, "reordered");
      } else if (act === "save") commit(lines, "rewrote");
      else if (act === "revert") save(["topics", key, "replies", String(i)], null, `"${cat.name}", reply ${i + 1}: back to the original`);
    };
  });
}

// ---------- new topics ----------
function renderNew() {
  const box = $("new-editor");
  if (box.dataset.ready) return;
  box.dataset.ready = 1;
  box.innerHTML = `<h2>New topic</h2>
    <p class="hint">A new topic listens for sentences and answers with one of your replies. One per line.</p>
    <form id="nt">
      <h3>Name</h3><input type="text" name="name" placeholder="e.g. April Fools" required>
      <h3>When a visitor says something containing…</h3><textarea name="trig" rows="3" placeholder="april fools&#10;is it a holiday" required></textarea>
      <h3>…he answers with one of these</h3><textarea name="rep" rows="4" placeholder="One reply per line" required></textarea>
      <p><button class="primary">Create topic</button></p>
    </form>`;
  $("nt").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const lines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);
    const id = Date.now().toString(36);
    const t = { name: f.name.value.trim(), triggers: lines(f.trig.value), replies: lines(f.rep.value) };
    if (!t.triggers.length || !t.replies.length) return toast("Add at least one sentence and one reply.");
    save(["added", id], t, `New topic "${t.name}"`).then(() => { f.reset(); openTopic("added::" + id); });
  };
}
function renderAdded(id, box) {
  const t = (state.draft.added || {})[id];
  if (!t) { box.innerHTML = `<p class="empty">This topic was removed.</p>`; return; }
  box.innerHTML = `<h2>${esc(t.name)}</h2><p class="meta">New topic, 2026</p>
    <form id="ae">
      <label class="switch"><input type="checkbox" name="on" ${t.off ? "" : "checked"}> This topic is on</label>
      <h3>Name</h3><input type="text" name="name" value="${esc(t.name)}">
      <h3>When a visitor says something containing… <small class="hint">(one per line)</small></h3>
      <textarea name="trig" rows="3">${esc(t.triggers.join("\n"))}</textarea>
      <h3>…he answers with one of these <small class="hint">(one per line)</small></h3>
      <textarea name="rep" rows="4">${esc(t.replies.map(toEdit).join("\n"))}</textarea>
      <div class="bar" style="display:flex;gap:8px;margin-top:10px"><button class="primary">Save</button>
      <button type="button" class="danger" id="ae-del">Delete topic</button></div>
    </form>`;
  const lines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);
  $("ae").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    save(["added", id], { name: f.name.value.trim(), triggers: lines(f.trig.value), replies: lines(f.rep.value), ...(f.on.checked ? {} : { off: true }) }, `Edited new topic "${f.name.value.trim()}"`);
  };
  $("ae-del").onclick = () => { if (confirm("Delete this topic? You can undo it from the change log.")) save(["added", id], null, `Deleted new topic "${t.name}"`); };
}

// ---------- word lists ----------
function renderListList() {
  const q = $("lq").value.trim().toLowerCase();
  const defs = base.definitions.filter((d) => d.kind === "patternlist" && listWords(d));
  const hits = defs.filter((d) => !q || d.name.toLowerCase().includes(q) || listWords(d).join(" ").toLowerCase().includes(q) || ((state.draft.lists || {})[d.name] || []).join(" ").toLowerCase().includes(q));
  $("list-list").innerHTML = hits.map((d) => `<li><button data-name="${esc(d.name)}" class="${selectedList === d.name ? "sel" : ""}">${esc(d.name)}${(state.draft.lists || {})[d.name] ? '<span class="tag">edited</span>' : ""}</button></li>`).join("") || `<li class="empty" style="padding:10px">Nothing matches.</li>`;
}
$("lq").addEventListener("input", renderListList);
$("list-list").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  selectedList = b.dataset.name;
  renderListList();
  renderList(selectedList);
};
function renderList(name) {
  const def = base.definitions.find((d) => d.name === name);
  const orig = listWords(def);
  const cur = (state.draft.lists || {})[name] || orig;
  const users = base.categories.filter((c) => JSON.stringify(c.blocks).includes(`"name":"${name}"`));
  $("list-editor").innerHTML = `<h2>${esc(name)}</h2>
    <p class="meta">${esc(def.file)}, line ${def.line} · used by ${users.length} topic${users.length === 1 ? "" : "s"}${users.length ? ": " + users.slice(0, 8).map((c) => `<button class="link" data-open="${esc(topicKey(c))}">${esc(c.name)}</button>`).join(", ") + (users.length > 8 ? "…" : "") : ""}</p>
    <p class="hint"># matches any ending (annoy# = annoyed, annoying). * matches any words in between.</p>
    <ul class="chips" id="lw">${cur.map((w, i) => `<li>${esc(w)}<button data-i="${i}" title="Remove">×</button></li>`).join("")}</ul>
    <form class="row" id="lw-add"><input type="text" placeholder="Add a word or phrase"><button>Add</button></form>
    ${(state.draft.lists || {})[name] ? `<p><button id="lw-rev">Back to the original list</button></p><div class="orig"><b>Original:</b> ${orig.map(esc).join(", ")}</div>` : ""}`;
  const commit = (next, what) => save(["lists", name], JSON.stringify(next) === JSON.stringify(orig) ? null : next, `Word list ${name}: ${what}`);
  $("lw").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const n = cur.slice(); const [g] = n.splice(Number(b.dataset.i), 1); commit(n, `removed "${g}"`); };
  $("lw-add").onsubmit = (e) => { e.preventDefault(); const v = e.target.querySelector("input").value.trim(); if (v) commit([...cur, v], `added "${v}"`); };
  if ($("lw-rev")) $("lw-rev").onclick = () => save(["lists", name], null, `Word list ${name}: back to the original`);
  $("list-editor").querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => openTopic(b.dataset.open)));
}

// ---------- change log ----------
function describe(v) {
  if (v == null) return "(original)";
  if (Array.isArray(v)) return v.map(toEdit).join("\n— ");
  if (typeof v === "object") return v.name ? `${v.name}: ${(v.replies || []).join(" / ")}` : JSON.stringify(v);
  return String(v);
}
function renderLog() {
  $("log").innerHTML = state.changes.map((c) => `<li>
    <div class="when">${esc(when(c.at))} · ${esc(c.name || c.email)}</div>
    <div><b>${esc(c.summary || "")}</b></div>
    ${c.kind === "edit" ? `<div class="diff"><del>${esc(describe(c.before))}</del>\n<ins>${esc(describe(c.after))}</ins></div>
      <button data-undo="${c.id}">Undo</button>` : ""}
  </li>`).join("") || `<li class="empty">No changes yet.</li>`;
}
$("log").onclick = async (e) => {
  const b = e.target.closest("[data-undo]");
  if (!b) return;
  try {
    state.draft = await rpc("mrmind_undo", { p_token: token, p_change: Number(b.dataset.undo) });
    await refresh();
    toast("Undone. The draft is back to how it was.");
  } catch (err) { handleErr(err); }
};

$("publish").onclick = async () => {
  if (!confirm("Publish the draft? Visitors to oulipo.xyz/mrmind will meet this version from their next visit.")) return;
  try {
    await rpc("mrmind_publish", { p_token: token });
    await refresh(false);
    toast("Published. The live page now has your changes.");
  } catch (e) { handleErr(e); }
};

// ---------- test chat ----------
function labelFor(entry) {
  const name = entry.topic.endsWith(SYNTH) ? entry.topic.slice(0, -SYNTH.length) : entry.topic;
  let key = `${entry.file}::${name}`;
  if (entry.file === ADDED_FILE) {
    const hit = Object.entries(state.draft.added || {}).find(([, t]) => t.name === entry.topic);
    key = hit ? "added::" + hit[0] : null;
  }
  return { name, key };
}
function botReply(bot, text) {
  const before = bot.trace ? bot.trace.length : 0;
  const lines = bot.input(text) || [];
  const tr = (bot.trace || []).slice(before);
  return lines.map((line) => {
    const t = tr.find((x) => x.text === line);
    return { line, label: t ? labelFor(t) : null };
  });
}
function renderBot(out, where) {
  for (const { line, label } of out) {
    const p = document.createElement("p");
    p.className = "b";
    p.innerHTML = show(line) + (label ? `<span class="t">from <button class="link" ${label.key ? `data-open="${esc(label.key)}"` : ""}>${esc(label.name)}</button></span>` : "");
    where.appendChild(p);
  }
}
function resetChat(quiet) {
  const log = $("chat-log");
  log.innerHTML = "";
  chatBot = new Bot(draftProgram, {});
  const open = chatBot.start() || [];
  renderBot(open.map((line) => ({ line, label: null })), log);
  if (!quiet) $("chat-in").focus();
}
$("chat-reset").onclick = () => resetChat(false);
$("chat-form").onsubmit = (e) => {
  e.preventDefault();
  const text = $("chat-in").value.trim();
  if (!text) return;
  $("chat-in").value = "";
  const log = $("chat-log");
  const u = document.createElement("p");
  u.className = "u";
  u.innerHTML = `<b>you said</b> ${esc(text)}`;
  log.appendChild(u);
  try { renderBot(botReply(chatBot, text), log); } catch (err) { console.error(err); toast("MR MIND crashed on that one."); }
  log.scrollTop = log.scrollHeight;
};
$("why-form").onsubmit = (e) => {
  e.preventDefault();
  const text = $("why-in").value.trim();
  if (!text) return;
  const bot = new Bot(draftProgram, {});
  bot.start();
  bot.input("Peggy");
  const out = $("why-out");
  out.innerHTML = `<p class="hint">As the first thing said after giving a name:</p>`;
  try { renderBot(botReply(bot, text), out); } catch (err) { out.innerHTML += `<p class="error">He crashed on that one.</p>`; }
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-open]");
  if (b && b.closest(".chat")) openTopic(b.dataset.open);
});

// ---------- saved lists and transcripts (read only) ----------
const fileOf = (path) => String(path).replace(/^.*TextFiles[\\/?]/i, "").replace(/^.*:[\\/]/, "").replace(/\\/g, "/");
/** { "Original.txt": ["something original", ...topic names] } from the scripts. */
function scriptFiles() {
  const out = {};
  const text = (v) => (!v ? "" : v.t === "string" ? v.v : (v.args || []).map(text).join(""));
  const walk = (items, cat) => {
    for (const it of items || []) {
      if (!it) continue;
      if (it.c === "saytofile") {
        const f = fileOf(text(it.file));
        if (f) (out[f] ||= new Set()).add(cat.name);
      }
      if (it.body) walk(it.body, cat);
      if (it.otherwise) walk([it.otherwise], cat);
    }
  };
  for (const c of base.categories) walk(c.blocks, c);
  return out;
}
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
let savedFiles = [];
let selectedFile = null;
async function renderSaved() {
  const known = scriptFiles();
  let counts = [];
  try { counts = (await rpc("mrmind_files", { p_token: token })) || []; } catch (e) { return handleErr(e); }
  const byFile = Object.fromEntries(counts.map((c) => [c.file, c]));
  const names = [...new Set([...Object.keys(known), ...counts.map((c) => c.file)])].sort((a, b) => a.localeCompare(b));
  savedFiles = names.map((f) => ({ file: f, lines: byFile[f]?.lines || 0, last: byFile[f]?.last, topics: [...(known[f] || [])] }));
  $("saved-list").innerHTML = savedFiles.map((f) => `<li><button data-file="${esc(f.file)}" class="${selectedFile === f.file ? "sel" : ""}${f.lines ? "" : " none"}">${esc(f.file)}<span class="tag">${f.lines}</span></button></li>`).join("");
}
$("saved-list").onclick = async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  selectedFile = b.dataset.file;
  const f = savedFiles.find((x) => x.file === selectedFile);
  document.querySelectorAll("#saved-list button").forEach((x) => x.classList.toggle("sel", x === b));
  let lines = [];
  try { lines = (await rpc("mrmind_file_lines", { p_token: token, p_file: selectedFile })) || []; } catch (err) { return handleErr(err); }
  $("saved-view").innerHTML = `<h2>${esc(selectedFile)}</h2>
    <p class="meta">${lines.length} line${lines.length === 1 ? "" : "s"}${f && f.topics.length ? " · written by: " + f.topics.map((t) => `<button class="link" data-topic="${esc(t)}">${esc(t)}</button>`).join(", ") : ""}</p>
    ${lines.length ? `<p><button id="saved-dl">Download ${esc(selectedFile)}</button></p><pre class="file">${lines.map((l) => esc(l.line)).join("\n")}</pre>` : `<p class="empty">Nothing saved yet. A line is added each time a visitor on the live page answers this topic (and has not ticked Ghost). The test chat here does not save.</p>`}`;
  if ($("saved-dl")) $("saved-dl").onclick = () => download(selectedFile.replace(/\//g, "-"), lines.map((l) => l.line).join("\r\n") + "\r\n");
  $("saved-view").querySelectorAll("[data-topic]").forEach((x) => (x.onclick = () => { const c = base.categories.find((k) => k.name === x.dataset.topic); if (c) openTopic(topicKey(c)); }));
};

// Peggy's format: the speaker, a colon, spaces, the words.
const TR_LABEL = { mrmind: "MrMind:     ", user: "User Said:   " };
function transcriptText(lines) {
  let out = "";
  let conv = null;
  for (const l of lines) {
    if (l.c !== conv) {
      conv = l.c;
      out += (out ? "\r\n" : "") + "=== " + new Date(l.at).toLocaleString() + " ===\r\n";
    }
    out += TR_LABEL[l.s] + l.t + "\r\n";
  }
  return out;
}
async function renderTranscripts() {
  let r;
  try { r = await rpc("mrmind_transcripts", { p_token: token, p_limit: 500, p_offset: 0 }); } catch (e) { return handleErr(e); }
  const items = ((r && r.items) || []).filter((t) => t.user_lines > 0);
  $("tr-list").innerHTML = items.map((t) => `<li><button data-conv="${esc(t.conversation)}">${esc(when(t.started))}<span class="tag">${t.user_lines} repl${t.user_lines === 1 ? "y" : "ies"}</span></button></li>`).join("") || `<li class="empty" style="padding:10px">No conversations saved yet.</li>`;
  if (r && r.total > 500) $("tr-list").insertAdjacentHTML("beforeend", `<li class="empty" style="padding:10px">Showing the newest ${items.length} of ${r.total}. The downloads hold all of them.</li>`);
}
$("tr-list").onclick = async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  document.querySelectorAll("#tr-list button").forEach((x) => x.classList.toggle("sel", x === b));
  let lines = [];
  try { lines = (await rpc("mrmind_transcript", { p_token: token, p_conversation: b.dataset.conv })) || []; } catch (err) { return handleErr(err); }
  const text = transcriptText(lines);
  $("tr-view").innerHTML = `<h2>${esc(lines.length ? when(lines[0].at) : "")}</h2>
    <p><button id="tr-one">Download this conversation</button> <button id="tr-all">Download all transcripts (.txt)</button> <button id="tr-month">Download the last 30 days (.txt)</button></p>
    <pre class="file">${esc(text)}</pre>`;
  $("tr-one").onclick = () => download(`mrmind-transcript-${new Date(lines[0].at).toISOString().slice(0, 16).replace(/[:T]/g, "-")}.txt`, text);
};
$("tr-view").addEventListener("click", async (e) => {
  const id = e.target.id;
  if (id !== "tr-all" && id !== "tr-month") return;
  const since = id === "tr-month" ? new Date(Date.now() - 30 * 864e5).toISOString() : null;
  try {
    const lines = (await rpc("mrmind_transcript", { p_token: token, p_conversation: null, p_since: since })) || [];
    if (!lines.length) return toast("No conversations saved yet.");
    download(`mrmind-transcripts-${new Date().toISOString().slice(0, 10)}.txt`, transcriptText(lines));
  } catch (err) { handleErr(err); }
});

// ---------- tabs, auth ----------
function selectTab(name) {
  document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === name));
  document.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== name));
  if (name === "saved") renderSaved();
  if (name === "transcripts") renderTranscripts();
}
document.querySelector(".tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) selectTab(b.dataset.tab); };

async function signOut() {
  try { if (token) await rpc("mrmind_logout", { p_token: token }); } catch {}
  token = null;
  try { localStorage.removeItem(TOKEN_KEY); } catch {}
  $("app").hidden = true;
  $("signin").hidden = false;
}
$("signout").onclick = signOut;
$("signin-form").onsubmit = async (e) => {
  e.preventDefault();
  $("si-error").textContent = "";
  try {
    const r = await rpc("mrmind_login", { p_email: $("si-email").value, p_password: $("si-pass").value });
    token = r.token;
    try { localStorage.setItem(TOKEN_KEY, token); } catch {}
    await start();
  } catch (err) {
    $("si-error").textContent = /wrong/i.test(err.message) ? "That email and password don't match." : "Could not sign in: " + err.message;
  }
};
$("pw-btn").onclick = () => { $("pw-error").textContent = ""; $("pw-new").value = ""; $("pw-dialog").showModal(); };
$("pw-form").onsubmit = async (e) => {
  if (e.submitter && e.submitter.value === "cancel") return;
  e.preventDefault();
  try {
    await rpc("mrmind_set_password", { p_token: token, p_new: $("pw-new").value });
    $("pw-dialog").close();
    toast("Password changed.");
  } catch (err) { $("pw-error").textContent = err.message; }
};

async function start() {
  if (!base) base = await (await fetch("/mrmind/bot.json")).json();
  await refresh(false);
  $("signin").hidden = true;
  $("app").hidden = false;
  rebuild();
}
if (token) start().catch(() => signOut());
else $("signin").hidden = false;
