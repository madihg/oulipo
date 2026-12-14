#!/usr/bin/env node
// engine/build/compile.mjs
//
// CLI: read MRMIND4.vsr (the 2014 build), load the 49 sources it lists
// (windows-1252, CRLF), apply the 2026 edits (scripts-2026/edits.mjs),
// parse them into one Program, build the Example word-frequency corpus, and
// write bot.json — everything the browser needs and nothing else.
//
//   node engine/build/compile.mjs [--vsr <path>] [--out <path>] [--quiet]
//
// No absolute filesystem path is written into bot.json: every `file` field is
// the manifest-relative path (e.g. "Utilities/WebNameGreet.n",
// "LIBRARY:StdQuestion/combis/QuesResDebug.us.n").

import { writeFileSync, mkdirSync, statSync, readFileSync, rmSync, existsSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

import { loadProject } from "../src/loader.js";
import { compile } from "../src/index.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "..", "..");

// Peggy Weil's 2026 edits are data: scripts-2026/edits.mjs. Her scripts are not
// committed, so the build reads each edited file from the archive, applies the
// edits, and writes the result (UTF-8) to _work/scripts-2026/, which is
// gitignored and is what the loader then reads in place of the archive file.
// Pass overlay: null to build the untouched archive bot.
import { EDITS } from "../../scripts-2026/edits.mjs";
export const DEFAULT_OVERLAY = join(HERE, "..", "..", "_work", "scripts-2026");

/** Apply scripts-2026/edits.mjs to the project at `projectDir`; returns the overlay dir. */
export function materializeOverlay(projectDir, outDir = DEFAULT_OVERLAY) {
  rmSync(outDir, { recursive: true, force: true });
  const texts = new Map();
  for (const e of EDITS) {
    if (!texts.has(e.file))
      texts.set(e.file, readFileSync(join(projectDir, e.file), "latin1"));
    let s = texts.get(e.file);
    const crlf = (t) => t.replace(/\r?\n/g, "\r\n");
    if (e.append !== undefined) {
      s = s.replace(/\s*$/, "\r\n") + crlf(e.append);
    } else {
      const find = crlf(e.find);
      if (!s.includes(find))
        throw new Error(`scripts-2026/edits.mjs: text to replace not found in ${e.file}: ${e.find.slice(0, 60)}`);
      s = s.replace(find, () => crlf(e.replace));
    }
    texts.set(e.file, s);
  }
  for (const [file, s] of texts) {
    const out = join(outDir, file);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, s, "utf8");
  }
  return outDir;
}

// The 2001 build the reprise first shipped with (MRMIND3, NeuroServer 2.2).
export const VSR_2001 = join(
  REPO,
  "archive",
  "1_NeuroServer_fromVaio_MrMind",
  "NeuroScript",
  "Mrmind3",
  "MRMIND3.vsr",
);
// The 2014 build (MRMIND4, NeuroServer 3.5), from Peggy Weil's folder
// 7_Neuroscript_090514/NeuroScript_090514. This is the one that ships now.
export const VSR_2014 = join(
  REPO,
  "archive",
  "7_Neuroscript_090514",
  "NeuroScript_090514",
  "MRMIND4.vsr",
);
// NeuroScript_090514 holds the bot's own scripts but not NeuroServer 3.5's
// shared Library (only its compiled .nso), so LIBRARY: entries are read from
// the NeuroServer 2.2 Library in the 2001 archive. See DEVIATIONS.md.
export const LIBRARY_ROOT = join(
  REPO,
  "archive",
  "1_NeuroServer_fromVaio_MrMind",
  "NeuroScript",
  "Library",
);
export const DEFAULT_VSR = VSR_2014;
export const DEFAULT_OUT = join(REPO, "bot.json");

/**
 * buildBotJson(vsrPath) -> { json, stats, missing, warnings }
 * Exported so the tests can build the real bot without shelling out.
 */
export function buildBotJson(vsrPath = DEFAULT_VSR, overlay = DEFAULT_OVERLAY) {
  const is2014 = /MRMIND4\.vsr$/i.test(vsrPath);
  // The edits are written against the 2014 files.
  if (overlay === DEFAULT_OVERLAY)
    overlay = is2014 ? materializeOverlay(dirname(vsrPath)) : null;
  const project = loadProject(vsrPath, {
    overlay,
    libraryRoot: is2014 ? LIBRARY_ROOT : undefined,
  });
  const files = project.files.map((f) => ({ path: f.path, source: f.source }));
  const { program, stats } = compile(files);

  const json = {
    format: "mrmind-bot/1",
    // The build these sources came from, named without a filesystem path.
    build: is2014 ? "MRMIND4" : "MRMIND3",
    generated: new Date().toISOString().slice(0, 10),
    sources: project.files.map((f) => f.path),
    // Which of those carry a 2026 edit (scripts-2026/edits.mjs).
    overlay: project.files.filter((f) => f.overlay).map((f) => f.path),
    definitions: program.definitions,
    categories: program.categories,
    attributes: program.attributes,
    otherExamples: program.otherExamples,
    subjectInfo: program.subjectInfo,
    parseWarnings: program.parseWarnings,
    stats,
  };
  return { json, stats, missing: project.missing, program };
}

function main(argv) {
  let vsr = DEFAULT_VSR;
  let out = DEFAULT_OUT;
  let quiet = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--vsr") vsr = resolve(argv[++i]);
    else if (argv[i] === "--out") out = resolve(argv[++i]);
    else if (argv[i] === "--quiet") quiet = true;
  }

  const { json, stats, missing } = buildBotJson(vsr);
  mkdirSync(dirname(out), { recursive: true });
  const text = JSON.stringify(json);
  writeFileSync(out, text, "utf8");
  const bytes = statSync(out).size;

  if (!quiet) {
    const kb = (bytes / 1024).toFixed(1);
    console.log(`bot.json written: ${out}`);
    console.log(`  size            ${bytes} bytes (${kb} KiB)`);
    console.log(`  files           ${stats.files}`);
    console.log(
      `  categories      ${stats.categories} ` +
        `(standard ${stats.categoriesByType.standard}, priority ${stats.categoriesByType.priority}, ` +
        `default ${stats.categoriesByType.default}, sequence ${stats.categoriesByType.sequence})`,
    );
    console.log(`  blocks          ${stats.blocks}`);
    console.log(`  definitions     ${stats.definitions}`);
    console.log(`  attributes      ${stats.attributes}`);
    console.log(`  OtherExamples   ${stats.otherExamples}`);
    console.log(
      `  Example corpus  ${stats.exampleStatements} statements, ` +
        `${stats.corpusWords} words, ${stats.distinctWords} distinct`,
    );
    console.log(`  unknown cmds    ${stats.unknownCommands}`);
    console.log(`  parse warnings  ${stats.parseWarnings}`);
    if (missing.length) {
      console.log(`  MISSING SOURCES ${missing.length}`);
      for (const m of missing) console.log(`    ${m.entry}: ${m.reason}`);
    }
  }
  return bytes;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
) {
  main(process.argv.slice(2));
}

export default buildBotJson;
