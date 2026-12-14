# MR MIND

Peggy Weil's chatbot MR MIND, online at mrmind.com from 12 March 1998 until
2014, running again from its original source.

Live: https://www.oulipo.xyz/mrmind

MR MIND was written in NeuroScript, a scripting language sold by NativeMinds of
San Francisco, and ran on their NeuroServer under Windows. NativeMinds was
bought by Verity in 2004 and folded into HP; the product is gone and the
operating system MR MIND needed died with it. What is here is a
re-implementation of NeuroServer's matching engine in JavaScript, reading
Peggy's original scripts. Since December 2026 it runs her last build, the
scripts as she left them on 5 September 2014.

**No language model is used anywhere in this project at runtime.** MR MIND can
only say sentences that were typed into a `.n` file (or, since 2026, into the
admin by Peggy). If a reply
looks generated, it is a bug, and it is worth reporting.

---

## How it works

```
archive/                  Peggy's Drive folder, mirrored (not in git: her copyright)
  1_NeuroServer_.../
    NeuroScript/          the 2001 build (Mrmind3) and the shared Library
  7_Neuroscript_090514/   the 2014 build (MRMIND4): the one that ships
    Program/Help/         NativeMinds' own NeuroScript 2.2 manual
spec/                     the language, written down: how NeuroScript works
engine/
  src/lexer.js            NeuroScript -> tokens
  src/parser.js           tokens -> AST
  src/pattern.js          the pattern matcher (* # % ^ ' , . and the star buffer)
  src/specificity.js      best-fit scoring
  src/runtime.js          the run loop, focus of attention, sequence topics
  build/compile.mjs       the 49 source files + scripts-2026/edits.mjs -> bot.json
  test/                   unit tests, plus conformance against the 2001 logs
scripts-2026/edits.mjs    every 2026 change to the scripts, as find-and-replace data
admin/                    Peggy's editor, saved lists and transcripts (Supabase)
bot.json                  the compiled bot, loaded by the browser
index.html                the page
assets/                   the 2001 site images, recovered from the Internet Archive
```

The shipped bot is defined by `NeuroScript_090514/MRMIND4.vsr`, whose `[FILES]`
section lists 49 source files in build order (the same 49 names as the 2001
build). With the 2026 edits they hold 701 categories and 233 pattern lists.
Build order matters: it fixes the order Priority and Default topics run in, and
the initial focus of attention.

What changed from the 2001 build (Mrmind3) to the 2014 one, before any 2026
edit: 691 to 700 categories; 13 topics added (social media, texting, "I need
love", "Tell me a secret", "I can vote", "I'm not competitive" and others), 4
gone, 57 changed across 19 files; one new pattern list (SOCIALMEDIA) and 11
changed.

## What is saved

The page saves two things to Supabase (project `smytgqkgomsfyurskpcl`, schema
`mrmind`), unless the visitor ticks Ghost:

- **Transcripts** (`transcript_lines`): each line said, under a random
  conversation id made in the browser.
- **The text files** (`text_files`): every `SayToFile` line, under the file
  name the script gives ("Original.txt"). `?IPaddress` is never set, so a line
  reads "Peggy says: ..." where the 1998 files read "Peggy198.7.243.101 says: ...".

No address, account, cookie or fingerprint is stored; the only name is the one
the visitor typed to MR MIND. The tables have row level security on and no
policies: the browser can only call `mrmind_log_turn` and `mrmind_save_line`
(append only, length and rate capped), and reading needs an admin session
(`mrmind_files`, `mrmind_file_lines`, `mrmind_transcripts`, `mrmind_transcript`).
Peggy reads and downloads both in `/mrmind/admin` under "Saved lists" and
"Transcripts". A transcript downloads as

```
MrMind:     Hi Peggy! Can you convince me that you are human?
User Said:   I can jump over puddles
```

## Running it

Needs Node 20 or newer. No dependencies, no build step, no bundler.

```bash
node engine/test/all.mjs           # unit tests, a few seconds
cd .. && python3 -m http.server 8899   # then open http://localhost:8899/mrmind/
```

Those two work from a plain clone. The other two commands need inputs that are
not in git, because they are Peggy's copyright or hold real visitor
conversations:

```bash
node engine/build/compile.mjs      # needs archive/ ; rebuilds bot.json
node engine/test/conformance.mjs   # needs archive/ and corpus/ ; ~4 min
```

Without `archive/`, `all.mjs` still exits 0: the suites that rebuild from
source say `skipped` and explain why, and the rest run against the committed
`bot.json`.

The page uses root-absolute `/mrmind/...` paths so it behaves identically
locally and in production, which is why the server runs from the repo root
rather than from this folder.

`bot.json` is committed, so the page runs without the archive present. You only
need `compile.mjs` if you change a script, and for that you need the archive.

## Changing what MR MIND says

Peggy edits replies, word lists and new topics in `/mrmind/admin`; nothing
below is needed for that. To change a script itself, add an entry to
`scripts-2026/edits.mjs` (the archive is never edited), re-run `compile.mjs`,
reload. The scripts are the bot; the
JavaScript is only the interpreter. For example, `AboutMrMind/WhatIsMM.n`:

```
Topic "Are you alive" is
SUBJECTS "ME";
	If Heard YOU and ?FactQuestion Contains EXISTENCESYNONYMS,"living","live","dead"
	Then
		Example "Are you alive";
		Say "That's a matter of opinion.";
	Done
EndTopic
```

The language reference NativeMinds shipped with NeuroServer 2.2 is in
`spec/neuroserver-help/`. `MANUAL__Operators.txt` covers pattern matching and
`MANUAL__BestFit.txt` covers how MR MIND picks which topic answers you.

## How faithful is it

The numbers in this section were measured on the 2001 build, before the
December 2026 change to follow-up scoring (`engine/DEVIATIONS.md`, "C1
revised"), and have not been re-run since: the conversation database was not
at hand. The 2014 build has no conversation database, only two console logs,
which are used in "C1 revised".

`engine/test/conformance.mjs` replays MR MIND's own conversation database, 57
sessions and 7,304 turns recorded between December 2000 and 2004, and compares
what this engine says against what the original said. Current numbers are in
`engine/test/REPORT.md`.

At the time of writing it answers whenever the original answered (99.63%),
falls back to a Default topic at 25.05% against the recording's own 25.12% on
the same turns, picks the same topic 39.39% of the time and says the identical
sentence 9.51% of the time.

It will never reach 100 per cent, for reasons listed in full in
`engine/DEVIATIONS.md`. The three that matter:

1. **A different Standard topic wins best-fit**, 1,438 turns or 35.14% of the
   disagreements. This is the largest single cause by a wide margin. The reply
   is still a line Peggy wrote, just not the one MR MIND chose that day.
2. **`SayOneOf` is random.** Where a topic offers several replies, matching the
   original exactly is a coin toss by design, which caps the exact-sentence
   number well under 100% no matter how good the matching gets.
3. **The logs are from a later build** than the `.vsr` in the archive, so a few
   topics in the database do not exist in these source files (302 turns).

`Compute SpellCheck` is the identity function here, because the Sentry engine
was proprietary and its dictionary survives only as a compiled binary. That was
once assumed to be the largest fixable gap and it is not: only 10.02% of the
words people typed are unknown to the recoverable lexicons, 83% of those have no
neighbour one edit away, and the best corrector the archive supports moves the
correct-topic rate by at most 0.09 points. It ships disabled. See
`engine/DEVIATIONS.md`, "Branch A", and reproduce with
`node engine/test/spell-reach.mjs`.

## Credits

MR MIND was created and produced by **Peggy Weil**. Creative producer (1998)
David Steuer. Bot scripting by Bear, J.B. Zimmerman and Peggy Weil. Visual
engineering and design by Todd Ingalls. A project of WebLAB, with funding from
WebLAB's Development Fund (1998): Marc Weiss, executive producer; Barry Joseph,
supervising producer. Credits as supplied by Peggy Weil, October 2026.

Written in NeuroScript on NeuroServer, by NativeMinds, Inc., San Francisco.

2026 revival by **Halim Madi**, with Peggy Weil.

## Rights

The MR MIND scripts, all of MR MIND's dialogue, and the site images are
© Peggy Weil, 1998, and are used here with her permission. They are not covered
by any licence on this repository, and nothing here grants a right to reuse
them.

The engine in `engine/` is a clean-room re-implementation written from
NativeMinds' published documentation and from the expired Neuromedia and
NativeMinds patents.

The conversation database contains real exchanges with visitors from 2000 and
2001, including names people typed. It is used only to test this engine and is
never committed or published.
