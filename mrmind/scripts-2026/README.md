# scripts-2026: the 2026 edits to Peggy Weil's scripts

Since December 2026 the bot is built from Peggy's 2014 scripts
(`archive/7_Neuroscript_090514/NeuroScript_090514`, MRMIND4). The archive is
never edited and is not in this repository. Every change made in 2026 is one
entry in `edits.mjs`: the file, the text to find, the text to put in its place,
and a note saying who asked. The build (`engine/build/compile.mjs`) applies the
edits to a copy of each file and compiles that copy.

To build the untouched 2014 bot, pass `overlay: null` to `buildBotJson`.

The note numbers refer to Peggy's `2026_MM_Dialogue+Site_Notes` (October 2026);
"Dec 2026" refers to her `MrMind2026_reprise_textfiles` and website notes.

| file | change | asked in |
| --- | --- | --- |
| `Reactions/Questions.n` | new Default topic "Can you reflected": a "Can you ...?" that no Standard topic answers is reflected back as "Can you ...?", unless it holds a word in `CANYOUEXCEPTIONS` | note 2; Dec 2026 |
| `Patterns.n` | new word list `CANYOUEXCEPTIONS` (help, tell, explain, prove: words never reflected), editable in the admin under Word lists | Dec 2026 |
| `Patterns.n` | `GRINNIES` also lists seven emoji faces | note 8 |
| `Issues/TrustTruth.n` | "Truth" also fires on a question holding a TRUTH word and on "I never lie" | note 5 |
| `Humans&Machines/Convincing.n` | "What is HQ?" answers "I am unable to locate the HQ Quiz." | note 6 |
| `Utilities/WebNameGreet.n` | "do you remember / know / recall / forget my name" reaches the user's-name topic | name bug, Oct 2 |
| `AboutUser/UserSociety.n` | "ANS to Holidays" also follows "Holiday Greetings", so the answer after "Happy New Year" is asked for and saved to Celebrate.txt | Dec 2026 |
| `AboutUser/UserGeneral.n` | path typo: the secret was written to `TextFiles?UserSecret.txt`, now `TextFiles\UserSecret.txt` | found Dec 2026 |
| `AboutUser/UserGeneral.n` | "I never tell a lie." tested `"I", TRUTH` (the word I OR a truth word) and so answered every sentence holding "I"; now `I and TRUTH`. Not asked for by Peggy: flagged to her, remove the entry to undo | found Dec 2026 |

No longer needed: the October edit that retired a Default topic in
`Defaults/OneShots.n` (Peggy had already commented it out by 2014).

Not script changes, fixed in the engine: 20 Questions (Oct 2026); follow-up
topics winning the turn after their question, which is what makes the answers
reach their lists (Dec 2026, `engine/DEVIATIONS.md` "C1 revised").
