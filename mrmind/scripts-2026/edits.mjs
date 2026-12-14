// scripts-2026/edits.mjs
//
// Every change made in 2026 to Peggy Weil's 2014 scripts, as data. The scripts
// themselves are her copyright and are not in this repository; the build
// (engine/build/compile.mjs) reads each file from the archive, applies the
// edits below, and compiles the result. See README.md in this folder.
//
// An edit is { file, find, replace, note } (find must occur in the file, and
// only its first occurrence is replaced) or { file, append, note }.
// Lines end "\r\n" in the archive; write "\n" here and the build converts.

const CANYOU_WORDS = [
  "think#", "thought", "hear", "listen", "read", "see", "feel#", "understand",
  "learn", "remember", "love", "lie", "dream", "talk", "speak", "type", "help",
  "tell", "explain", "prove", "pass", "guess", "believe", "imagine", "choose",
  "decide", "die", "laugh", "cry", "joke", "sing", "dance", "count", "add",
  "spell", "write",
];

export const EDITS = [
  {
    file: "Patterns.n",
    note: "PW note 8 (Oct 2026): a typed emoji reaches the grinnies topic",
    find: '":-]", ":)", ": )", ";)", "; )";',
    replace:
      '":-]", ":)", ": )", ";)", "; )", "🙂","😊","😀","😁","😉","😃","😄"; // 2026-10-19 PW note 8: emoji forms',
  },
  {
    file: "Patterns.n",
    note: 'PW (Dec 2026): words that keep "Can you ...?" from being reflected back',
    append:
      '\n// 2026-12-14 PW: words that keep "Can you ...?" from being reflected back\n' +
      '// (Reactions/Questions.n, topic "Can you reflected"). A question holding any\n' +
      "// of these is left to the topic that already answers it. Add or remove words\n" +
      "// here, or in the admin under Word lists.\n" +
      "PatternList CANYOUEXCEPTIONS is " +
      CANYOU_WORDS.map((w) => JSON.stringify(w)).join(", ") +
      ";\n",
  },
  {
    file: "Reactions/Questions.n",
    note: 'PW note 2 (Oct 2026) and her Dec 2026 ask: reflect "Can you ...?", with exceptions',
    append:
      '\n// 2026-10-19 PW note 2: a "Can you ...?" the scripts do not answer is reflected back.\n' +
      "// 2026-12-14 PW: it fired too often, so it now stands aside for any question\n" +
      "// holding a word in CANYOUEXCEPTIONS (Patterns.n).\n" +
      'Topic "Can you reflected" is\n' +
      'Subjects "Questions";\n' +
      '\tIf ?CanQuestion Matches "you *"\n' +
      "\tAND NotHeard CANYOUEXCEPTIONS\n" +
      "\tThen\n" +
      '\t\tExample "Can you whistle?";\n' +
      '\t\tSay "Can you " + *1 + "?";\n' +
      "\tDone\n" +
      "EndTopic\n",
  },
  {
    file: "Humans&Machines/Convincing.n",
    note: "PW note 6 (Oct 2026): the HQ Quiz cannot be found",
    find: 'Say "HQ is \\"HUMAN QUOTIENT\\".<BR> Go ahead, take the HQ Quiz.";',
    replace:
      'Say "HQ is \\"HUMAN QUOTIENT\\".<BR> I am unable to locate the HQ Quiz."; // 2026-10-19 PW note 6',
  },
  {
    file: "Utilities/WebNameGreet.n",
    note: 'name bug (Oct 2026): "do you remember my name" reaches the user\'s-name topic',
    find: 'or (?OtherQuestion Contains "So you know my name*")',
    replace:
      'or (?OtherQuestion Contains "So you know my name*")\n' +
      '\t\tor (?FactQuestion Contains ("remember","know","recall","forget") + "* my name") // 2026-10-19 name bug',
  },
  {
    file: "Issues/TrustTruth.n",
    note: 'PW note 5 (Oct 2026): "are you lying", "is that true", "I never lie" reach Truth',
    find: 'or (?FactStatement contains I and TRUTH)\n\tThen\n\t\tExample "I am telling the truth.";',
    replace:
      "or (?FactStatement contains I and TRUTH)\n" +
      "\tor (?AnyQuestion contains TRUTH) // 2026-10-19 PW note 5\n" +
      "\tor (?OtherStatement contains I and TRUTH) // 2026-10-19 PW note 5\n" +
      '\tThen\n\t\tExample "I am telling the truth.";',
  },
  {
    file: "AboutUser/UserSociety.n",
    note: "PW (Dec 2026): the answer to a holiday greeting is followed up and saved to Celebrate.txt",
    find: 'If ?LastTopic matches "I celebrate holidays" \n',
    replace:
      'If ?LastTopic matches "I celebrate holidays", "Holiday Greetings" // 2026-12-14 PW\n',
  },
  {
    file: "AboutUser/UserGeneral.n",
    note: "Dec 2026: path typo, the secret was written to TextFiles?UserSecret.txt",
    find: "TextFiles?UserSecret.txt",
    replace: "TextFiles\\UserSecret.txt",
  },
  {
    file: "AboutUser/UserGeneral.n",
    note:
      'Dec 2026, NOT asked for by PW, flagged to her: "I never tell a lie." tested "I", TRUTH ' +
      '(the word I OR a truth word), so it answered every sentence holding "I"',
    find:
      'If (?FactStatement contains "I", TRUTH)\n\t\tor (?AnyQuestion contains "I", TRUTH)\n\t\tor  (?IsStatement contains "I", TRUTH)',
    replace:
      "If (?FactStatement contains I and TRUTH) // 2026-12-14\n" +
      "\t\tor (?AnyQuestion contains I and TRUTH) // 2026-12-14\n" +
      "\t\tor  (?IsStatement contains I and TRUTH) // 2026-12-14",
  },
];
