/*
  I live here
  Halim Madi, 2026

  A story told down a spiral staircase. Every step carries one line of the
  story on its two faces: English on the front, Arabic on the back. The stair
  turns as you scroll, so each line comes to you twice. First in Arabic, low on
  the left of the page, then half a turn later in English, higher on the right.

  The stair, the dice, the pictures and the fire have no clock. Each of them is
  a position worked out from how far the page is scrolled, so the page is still
  whenever the reader is still.

  The story asks you not to scroll back up. If you do, the text fades, the way
  Eurydice does when Orpheus looks back.

  The text is in story.js, the look is in style.css.
*/
(function () {
  "use strict";

  const segments = window.STORY;

  const TURN = 30; // degrees between one step and the next
  const HALF_TURN = 180 / TURN; // six steps separate the Arabic of a line from its English
  const RAD = Math.PI / 180;
  const FONT = '"Times New Roman", Times, serif';
  const LANGUAGES = ["en", "lb", "ar"];
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const $ = (selector) => document.querySelector(selector);
  const root = document.documentElement;
  const stair = $("#stair");
  const underground = $("#underground");
  const glow = $("#glow");
  const title = $("header");
  const fire = $("#fire");

  /* ------------------------------------------------------------ helpers */

  const clamp = (x, min, max) => (x < min ? min : x > max ? max : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);
  const px = (n) => n.toFixed(1) + "px";
  const grey = (lightness) => "hsl(0 0% " + clamp(lightness, 0, 100).toFixed(1) + "%)";
  const arabicDigits = (n) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);

  // 0 below a, 1 above b, and a soft curve in between.
  function ease(x, a, b) {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // A number between 0 and 1 that looks random but is always the same for the
  // same n, so the page is laid out the same way on every visit.
  function scatter(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  /* ------------------------------------------------------------ the text */

  // A segment with a caption gets a footnote number.
  let noteCount = 0;
  segments.forEach((segment) => {
    if (segment.caption) segment.note = ++noteCount;
  });

  // Everything below is measured in layout(), in pixels.
  let W, H; // the window
  let stepW, stepH, stepD; // a step: width, height, depth
  let axisGap; // from the axis of the stair to the near edge of a step
  let scrollPerStep; // how much scroll turns the stair by one step
  let eyeLine; // where on the screen a step faces the reader in English
  let fontSize;

  let steps = []; // one entry per step, written by cutStory()
  let stepEls = []; // and their elements
  let ground = 0; // the first step below ground
  let fireLines = []; // the steps that carry the refrain
  let throws = []; // the steps where the dice are thrown
  let cutFor = ""; // the line width and font size the story was last cut for

  // Words are measured in the page itself, in a hidden line of text, because
  // a browser may choose another font for Arabic there than it would on a canvas.
  const LANG = { en: "en", lb: "apc", ar: "ar" };
  const ruler = document.createElement("div");
  ruler.setAttribute("aria-hidden", "true");
  ruler.style.cssText =
    "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;white-space:pre";
  let measured = {}; // for each language, the width of every word with the space after it

  function measureWords() {
    measured = {};
    ruler.style.font = fontSize + "px " + FONT;
    document.body.appendChild(ruler);
    LANGUAGES.forEach((language) => {
      const words = new Set([""]); // the empty word is a space on its own
      segments.forEach((segment) => {
        [].concat(segment[language] || []).forEach((text) => {
          text.split(" ").forEach((word) => words.add(word));
        });
      });

      ruler.lang = LANG[language];
      ruler.textContent = "";
      const spans = [...words].map((word) => {
        const span = document.createElement("span");
        span.style.display = "inline-block";
        span.textContent = word + " ";
        ruler.appendChild(span);
        return [word, span];
      });
      measured[language] = new Map(
        spans.map(([word, span]) => [word, span.getBoundingClientRect().width]),
      );
    });
    ruler.remove();
  }

  const wordWidths = (text, language) =>
    text.split(" ").map((word) => measured[language].get(word));

  // Cut a sentence into `count` lines of about the same width. A line would
  // rather end on a comma or a full stop than a little further on.
  function cutIntoLines(text, count, widths) {
    if (count <= 1) return [text];
    const words = text.split(" ");
    const total = sum(widths);
    const lines = [];
    let current = [];
    let width = 0;
    let line = 1; // the line being filled, counted from one

    for (let i = 0; i < words.length; i++) {
      current.push(words[i]);
      width += widths[i];
      if (line >= count) continue; // the last line takes whatever is left

      const wordsLeft = words.length - 1 - i;
      if (wordsLeft <= 0) break;

      const target = (total * line) / count;
      const nextWord = widths[i + 1] || 0;
      const longEnough = width >= target - nextWord / 2;
      const endsAClause = /[.,;:!?،؛]$/.test(words[i]) && width >= target - (total / count) * 0.16;
      const oneWordPerLineLeft = wordsLeft <= count - line;

      if (longEnough || endsAClause || oneWordPerLineLeft) {
        lines.push(current.join(" "));
        current = [];
        line++;
      }
    }
    lines.push(current.join(" "));
    while (lines.length < count) lines.push("");
    return lines;
  }

  // How many rows a line takes once the browser has wrapped it in `room`
  // pixels. `gap` is the width of a space, which does not count at the end of a row.
  function rowsOf(widths, room, gap) {
    let rows = 1;
    let width = 0;
    widths.forEach((word) => {
      if (width > 0 && width + word - gap > room) {
        rows++;
        width = 0;
      }
      // A word too long for a row is broken over as many rows as it needs.
      while (word - gap > room) {
        rows++;
        word -= room;
      }
      width += word;
    });
    return rows;
  }

  // Turn the story into steps. The three languages are always cut into the
  // same number of lines, so that a line of English and its Arabic share a step.
  // A step holds two rows of words and no more.
  function cutStory(lineWidth) {
    const dieWidth = fontSize * 2.4; // a die and the gap after it
    const noteWidth = fontSize * 1.1; // a footnote number
    const cut = [];
    let below = false; // are we under the ground yet?
    measureWords();

    const rest = (count) => {
      for (let i = 0; i < count; i++) cut.push({ blank: true, below });
    };

    segments.forEach((segment) => {
      if (segment.kind === "ground") {
        rest(3);
        below = true;
        rest(3);
        return;
      }

      // The dice passages and the stanzas are lists of lines. Anything else
      // is a single sentence.
      const dice = segment.kind === "dice";
      const sentences =
        dice || segment.kind === "stanza"
          ? segment.en.map((_, i) => ({
              en: segment.en[i],
              lb: segment.lb[i],
              ar: segment.ar[i],
            }))
          : [segment];

      sentences.forEach((sentence, s) => {
        const room = (lineWidth - (dice ? dieWidth : 0)) * 0.97;
        const roomy = room * 1.62; // a step holds a line and a half comfortably, wrapped
        const full = room * 1.82; // past this the words would spill out of it
        const lastSentence = s === sentences.length - 1;

        const widths = {};
        LANGUAGES.forEach((language) => {
          widths[language] = wordWidths(sentence[language], language);
        });

        const cutAll = (count) => {
          const lines = {};
          LANGUAGES.forEach((language) => {
            lines[language] = cutIntoLines(sentence[language], count, widths[language]);
          });
          return lines;
        };
        const fits = (lines) =>
          LANGUAGES.every((language) =>
            lines[language].every((line, i) => {
              if (!line) return true;
              const noted = segment.note && lastSentence && i === lines[language].length - 1;
              const words = wordWidths(line, language);
              const gap = measured[language].get("");
              return (
                sum(words) - gap <= full && rowsOf(words, room - (noted ? noteWidth : 0), gap) <= 2
              );
            }),
          );

        // Start from the count the longest language needs, and add a step
        // while any line is still too long for two rows.
        let count = Math.max(
          ...LANGUAGES.map((language) => Math.ceil(sum(widths[language]) / roomy)),
        );
        let lines = cutAll(count);
        for (let tries = 1; tries < 8 && !fits(lines); tries++) lines = cutAll(++count);

        for (let i = 0; i < count; i++) {
          cut.push({
            en: lines.en[i],
            lb: lines.lb[i],
            ar: lines.ar[i],
            // In a dice passage, line 1 gets face 1 of the die, line 2 face 2,
            // and so on. If a line runs over two steps the second one is
            // indented by the width of a die.
            die: dice && i === 0 ? s + 1 : 0,
            indent: dice && i > 0,
            fire: segment.kind === "fire",
            quote: !!segment.quote,
            noted: i === count - 1 && lastSentence && segment.note ? segment : null, // the footnote number goes here
            below,
          });
        }
      });

      rest(Math.round((segment.pause || 0) * 2.4));
    });
    return cut;
  }

  /* ------------------------------------------------------------ the stair */

  // How light a step is. Above ground the stair goes from white to a light
  // grey. Below ground it starts near black and ends black.
  function lightness(i) {
    return i < ground
      ? lerp(100, 86, i / Math.max(1, ground - 1))
      : lerp(17, 0, ease(i, ground, steps.length - 8));
  }

  // The dice and the flames are white with black edges above the ground, and
  // black with white edges below it. They turn as the black page reaches them.
  // `depth` is the step a thing is level with.
  function coat(el, depth) {
    const under = ease(depth, ground - 1, ground);
    el.style.setProperty("--solid", grey(100 * (1 - under)));
    el.style.setProperty("--line", under > 0.5 ? "#fff" : "#000");
  }

  // Each step is one twelfth of a turn further round, and one step lower.
  function placeOf(i) {
    return `translateY(${px(i * stepH)}) rotateY(${i * TURN}deg) translateX(${px(axisGap)})`;
  }

  function noteHTML(segment, language) {
    const number = language === "en" ? segment.note : arabicDigits(segment.note);
    return `<sup class="note" tabindex="0" role="button" data-note="${segment.note}">${number}</sup>`;
  }

  const SIDES =
    '<div class="top"></div><div class="end outer"></div><div class="end inner"></div><div class="bottom"></div>';

  function buildStep(step, i) {
    const el = document.createElement("div");
    el.className = "step" + (step.fire ? " fire" : "") + (step.quote ? " quote" : "");

    // Above ground the sides of a step are darker than its face. Below ground
    // they are lighter, so that an edge still shows on black.
    const light = lightness(i);
    const side = (above, under) => grey(light + (step.below ? under : above));
    el.style.setProperty("--face", grey(light));
    el.style.setProperty("--top", side(-5, 7));
    el.style.setProperty("--end", side(-9, 10));
    el.style.setProperty("--bottom", side(-16, 14));
    el.style.setProperty("--ink", step.below ? "#fff" : "#000");
    el.style.transform = placeOf(i);
    el.style.display = "none";
    coat(el, i);

    if (step.blank) {
      el.innerHTML = '<div class="front"></div><div class="back"></div>' + SIDES;
    } else {
      const die = step.die
        ? '<span class="die">' + cubeHTML() + "</span>"
        : step.indent
          ? '<span class="die"></span>'
          : "";
      const note = (language) => (step.noted ? noteHTML(step.noted, language) : "");
      el.innerHTML =
        `<div class="front">${die}<p lang="en">${step.en}${note("en")}</p></div>` +
        `<div class="back">${die}` +
        `<p lang="apc" class="lebanese">${step.lb}${note("lb")}</p>` +
        `<p lang="ar" class="fusha">${step.ar}${note("ar")}</p>` +
        `</div>` +
        SIDES;
    }

    if (step.die) {
      const cubes = el.querySelectorAll(".die .cube");
      step.frontCube = cubes[0];
      step.backCube = cubes[1];
    }
    return el;
  }

  function layout() {
    W = innerWidth;
    H = innerHeight;
    // Never so wide that the Arabic face, which comes closer to the eye and
    // so looks a tenth larger, would leave a narrow window on the left.
    stepW = clamp(W * 0.38, Math.min(150, W * 0.4), 600);
    // Six steps separate the English of a line from its Arabic, lower down.
    // In a low window the steps get lower too, so that the Arabic stays in it.
    stepH = Math.min(clamp(H * 0.092, 64, 90), (H * 0.75 - 10) / 7.2);
    stepD = stepW * 0.26;
    axisGap = stepW * 0.1;
    scrollPerStep = stepH * 1.5;
    eyeLine = H * 0.25;
    fontSize = W < 700 || H < 500 ? 15 : 17;

    root.style.setProperty("--step-w", stepW + "px");
    root.style.setProperty("--step-h", stepH + "px");
    root.style.setProperty("--step-d", stepD + "px");
    root.style.setProperty("--font-size", fontSize + "px");

    // The story only needs cutting again when the room for a line has changed.
    const lineWidth = stepW - 34;
    const key = Math.round(lineWidth / 6) + "/" + fontSize;
    if (key !== cutFor) {
      cutFor = key;
      steps = cutStory(lineWidth);
      ground = steps.findIndex((step) => step.below);
      fireLines = steps.flatMap((step, i) => (step.fire ? [i] : []));
      throws = steps.flatMap((step, i) => (step.die === 1 ? [i] : []));

      stair.textContent = "";
      stepEls = steps.map(buildStep);
      stepEls.forEach((el) => stair.appendChild(el));
      shown = [0, 0];
      hangPictures();
    } else {
      stepEls.forEach((el, i) => (el.style.transform = placeOf(i)));
    }

    sizePictures();
    lightFire();

    // The page is as long as the stair, plus one screen to arrive on.
    $("#scroll").style.height =
      Math.ceil((steps.length - 1 + HALF_TURN) * scrollPerStep + H) + "px";
    drawnAt = -1;
  }

  /* ------------------------------------------------------------ dice */

  // A die is a cube: a white solid with a thin edge, in the colours coat()
  // gives it. It is drawn flat, as what the cube shows from the front: the
  // faces that look at the reader, each one a square with its pips, pushed
  // into the slant it has from there. A small one opens each line of the dice
  // passages. Two bigger ones tumble over the left of the page all the way
  // down.

  // A turn is a table of three rows that says where a point goes: x is to the
  // right, y is down and z comes towards the reader.
  const aboutX = (degrees) => {
    const [c, s] = [Math.cos(degrees * RAD), Math.sin(degrees * RAD)];
    return [
      [1, 0, 0],
      [0, c, -s],
      [0, s, c],
    ];
  };
  const aboutY = (degrees) => {
    const [c, s] = [Math.cos(degrees * RAD), Math.sin(degrees * RAD)];
    return [
      [c, 0, s],
      [0, 1, 0],
      [-s, 0, c],
    ];
  };
  // One turn after another: `first` is done first.
  const after = (second, first) =>
    second.map((row) => [0, 1, 2].map((j) => sum(row.map((value, k) => value * first[k][j]))));
  const undo = (turn) => turn.map((_, i) => turn.map((row) => row[i]));

  // The turn that takes the front of the cube to where face 1 to 6 sits.
  // Opposite faces add up to seven.
  const FACE = [null, aboutY(0), aboutY(90), aboutX(90), aboutX(-90), aboutY(-90), aboutY(180)];
  // A die on a step is seen a little from above and from the side.
  const TILT = after(aboutX(-20), aboutY(-26));

  // Where the pips of each face are, on a face that goes from -0.5 to 0.5.
  const PIPS = [
    [],
    [[0, 0]],
    [
      [-1, -1],
      [1, 1],
    ],
    [
      [-1, -1],
      [0, 0],
      [1, 1],
    ],
    [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ],
    [
      [-1, -1],
      [1, -1],
      [0, 0],
      [-1, 1],
      [1, 1],
    ],
    [
      [-1, -1],
      [-1, 0],
      [-1, 1],
      [1, -1],
      [1, 0],
      [1, 1],
    ],
  ];

  function cubeHTML() {
    // The drawing is twice as wide as a face, so that a cube seen corner first
    // still fits in it.
    let html = '<svg class="cube" viewBox="-1 -1 2 2">';
    for (let face = 1; face <= 6; face++) {
      const pips = PIPS[face]
        .map(
          ([x, y]) => `<circle cx="${x * 0.25}" cy="${y * 0.25}" r="${face === 1 ? 0.15 : 0.1}"/>`,
        )
        .join("");
      html += `<g><rect x="-0.5" y="-0.5" width="1" height="1"/>${pips}</g>`;
    }
    return html + "</svg>";
  }

  // Draw a cube as it looks once turned. A face that looks away is left out.
  function turnCube(cube, turn) {
    for (let face = 1; face <= 6; face++) {
      const el = cube.children[face - 1];
      const [across, down, towards] = after(turn, FACE[face]);
      if (towards[2] < 0.01) {
        el.style.display = "none";
        continue;
      }
      // The face is a square in front of the cube: its two sides go where the
      // turn sends them, and its middle is half a cube out.
      const numbers = [across[0], down[0], across[1], down[1], across[2] / 2, down[2] / 2];
      el.style.display = "";
      el.setAttribute("transform", `matrix(${numbers.map((n) => n.toFixed(4)).join(" ")})`);
    }
  }

  // The two big dice. Each wanders on slow sines of the scroll: a centre and a
  // swing, as shares of the window, then a period in pixels and a phase.
  const TUMBLERS = [
    {
      x: [0.1, 0.07, 1100, 0],
      y: [0.16, 0.06, 470, 0],
      hop: [310, 0],
      spin: [0.42, 0.29],
      thrown: [540, -380],
    },
    {
      x: [0.25, 0.13, 830, 2],
      y: [0.31, 0.07, 610, 1],
      hop: [230, 1],
      spin: [-0.31, 0.47],
      thrown: [-420, 660],
    },
  ];
  TUMBLERS.forEach((tumbler) => {
    const el = document.createElement("div");
    el.className = "tumbler";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = cubeHTML();
    document.body.appendChild(el);
    tumbler.el = el;
    tumbler.cube = el.firstChild;
  });

  const wander = ([centre, swing, period, phase], scroll) =>
    centre + swing * Math.sin(scroll / period + phase);

  function moveDice(scroll, here) {
    // How many times the story has thrown the dice so far. Each throw spins
    // them hard and drops them a little lower.
    const thrown = sum(throws.map((i) => ease(here, i - 3, i + 4)));
    const size = clamp(W * 0.036, 30, 54);

    TUMBLERS.forEach((tumbler) => {
      const [hopPeriod, hopPhase] = tumbler.hop;
      const hop = Math.abs(Math.sin(scroll / hopPeriod + hopPhase)) * H * 0.03;
      const x = W * wander(tumbler.x, scroll);
      const y = H * wander(tumbler.y, scroll) - hop + thrown * H * 0.02;
      const turnX = tumbler.spin[0] * scroll + thrown * tumbler.thrown[0] + 20;
      const turnY = tumbler.spin[1] * scroll + thrown * tumbler.thrown[1] + 30;

      tumbler.el.style.setProperty("--size", size + "px");
      coat(tumbler.el, here + (y - eyeLine) / stepH);
      tumbler.el.style.transform = `translate(${px(x - size / 2)},${px(y - size / 2)})`;
      turnCube(tumbler.cube, after(aboutX(turnX), aboutY(turnY)));
    });
  }

  // The die on a step rolls as its step comes round and lands on its number
  // just as the line faces the reader.
  function settleDie(cube, face, distance) {
    const roll = clamp(Math.abs(distance) - 0.35, 0, 3) * 130;
    const rolled = after(aboutX(roll), aboutY(roll * 0.6));
    turnCube(cube, after(TILT, after(rolled, undo(FACE[face]))));
  }

  /* ------------------------------------------------------------ pictures */

  // The pictures are always there, greyed and almost gone, behind the stair.
  // Each one sits on one side only and drifts up more slowly than the steps.
  // The ones on the left keep to the open upper left of the page, the ones on
  // the right to the open lower right. Touch a footnote number and its picture
  // comes up plain. Click a picture and the page walks to its line.

  const DRIFT = 0.4; // a picture moves at four tenths of the speed of the stair

  // Sizes vary with the order of the pictures: most are small, now and then
  // one is nearly twice as big.
  const SIZES = [1, 0.8, 1.5, 0.85, 1.15, 0.75, 1.9, 0.9, 1.3, 0.8, 1.65, 1];

  let pictures = [];
  let open = null; // the picture that was clicked open, if any

  function hangPictures() {
    document.querySelectorAll(".picture").forEach((el) => el.remove());
    pictures = [];
    open = null;

    steps.forEach((step, i) => {
      const segment = step.noted;
      if (!segment || !segment.pictures.length) return;

      const order = pictures.length;
      const side = scatter(order * 3 + 1) < 0.5 ? "left" : "right";
      const images = segment.pictures
        .map(
          (image) => `<span><img loading="lazy" decoding="async" alt="" src="${image.src}"></span>`,
        )
        .join("");

      const el = document.createElement("button");
      el.type = "button";
      el.className = "picture " + side;
      const plainCaption = segment.caption.replace(/<[^>]+>/g, "");
      el.setAttribute("aria-label", `Picture ${segment.note}, ${plainCaption}. Go to its step.`);
      el.innerHTML =
        `<span class="frame">${images}</span>` +
        `<span class="caption">${segment.note}. ${segment.caption}</span>`;
      document.body.appendChild(el);

      pictures.push({
        el,
        step: i,
        side,
        order,
        note: segment.note,
        ratio: sum(segment.pictures.map((image) => image.w / image.h)),
        several: segment.pictures.length > 1,
        size: segment.size || SIZES[order % SIZES.length],
        visible: false,
        onBlack: false,
      });
    });
  }

  function sizePictures() {
    const phone = W < 700;
    const base = phone ? clamp(W * 0.21, 70, 120) : clamp(W * 0.125, 120, 200);
    const lanes = phone ? [0.02, 0.25] : [0.03, 0.165, 0.3]; // distance from the edge, as a share of the window

    pictures.forEach((picture) => {
      const upright = picture.ratio < 0.9;
      let width = (picture.several ? base * 1.5 : upright ? base * 0.78 : base) * picture.size;
      let height = width / picture.ratio;

      const tallest = Math.min(
        H * (0.18 + 0.13 * picture.size),
        (W * (phone ? 0.44 : 0.3)) / Math.max(picture.ratio, 0.01),
      );
      if (height > tallest) {
        width *= tallest / height;
        height = tallest;
      }

      const lane = W * lanes[picture.order % lanes.length];
      const nudgeX = (scatter(picture.order) - 0.5) * W * 0.025;
      const nudgeY = (scatter(picture.order + 50) - 0.5) * stepH * 0.7;

      picture.width = width;
      picture.height = height;
      picture.nudgeY = nudgeY;

      // Where the middle of the picture is when its line is read in English.
      // However big it is, a picture stays clear of the step being read.
      if (picture.side === "left") {
        picture.restY = Math.max(H * 0.17, height / 2 + 12 - nudgeY);
        picture.x = clamp(lane + nudgeX, 8, Math.max(8, W * 0.47 - width));
      } else {
        picture.restY = Math.min(H * 0.62, H - 2.4 * stepH - height * 0.4 - nudgeY);
        picture.x = clamp(
          W - lane - width - nudgeX,
          Math.min(W - width - 8, W * 0.53),
          W - width - 8,
        );
      }

      // Opened, a picture grows by a third. A large one grows by less, so that
      // it stays on the screen.
      picture.zoom = clamp(
        Math.min((H * 0.6) / height, (W * (phone ? 0.9 : 0.4)) / width),
        1,
        1.35,
      );

      picture.el.style.width = px(width);
      picture.el.style.setProperty("--zoom", picture.zoom.toFixed(3));
    });

    keepPicturesApart();
  }

  // No picture may hide another. All the pictures drift at the same speed, so
  // two of them keep the same distance all the way down, and it is enough to
  // look at where each one is at the top of the page. Where two on the same
  // side would overlap by more than a quarter of the smaller one, the later
  // one moves: sideways if there is room, otherwise up or down.
  function keepPicturesApart() {
    const TOO_MUCH = 0.25;
    const placed = [];

    const covered = (picture, x, middle) =>
      Math.max(
        0,
        ...placed
          .filter((other) => other.side === picture.side)
          .map((other) => {
            const across =
              Math.min(x + picture.width, other.x + other.width) - Math.max(x, other.x);
            const down =
              Math.min(middle + picture.height / 2, other.middle + other.height / 2) -
              Math.max(middle - picture.height / 2, other.middle - other.height / 2);
            if (across <= 0 || down <= 0) return 0;
            const smaller = Math.min(picture.width * picture.height, other.width * other.height);
            return (across * down) / smaller;
          }),
      );

    pictures.forEach((picture) => {
      const [nearest, furthest] =
        picture.side === "left"
          ? [8, Math.max(8, W * 0.47 - picture.width)]
          : [Math.min(W - picture.width - 8, W * 0.53), W - picture.width - 8];
      const across = [picture.x, nearest, furthest, (nearest + furthest) / 2];
      const middle = picture.restY + picture.step * stepH * DRIFT + picture.nudgeY;

      // Try where it is, then the other places on its side, then a little
      // lower, a little higher, and so on until it is clear.
      search: for (let tries = 0; tries < 24; tries++) {
        const shift = Math.ceil(tries / 2) * (tries % 2 ? 1 : -1) * picture.height * 0.3;
        for (const x of across) {
          if (covered(picture, x, middle + shift) <= TOO_MUCH) {
            picture.x = x;
            picture.restY += shift;
            break search;
          }
        }
      }
      picture.middle = picture.restY + picture.step * stepH * DRIFT + picture.nudgeY;
      placed.push(picture);
    });
  }

  function movePictures(here, groundY) {
    pictures.forEach((picture) => {
      const middle = picture.restY + (picture.step - here) * stepH * DRIFT + picture.nudgeY;
      const top = middle - picture.height / 2;

      const visible = top < H + 60 && top + picture.height * 1.4 > -60;
      if (visible !== picture.visible) {
        picture.visible = visible;
        picture.el.style.display = visible ? "block" : "none";
        if (!visible && open === picture) closeOpen();
      }
      if (!visible) return;

      // On the black half of the page a picture needs a little more presence.
      const onBlack = middle > groundY;
      if (onBlack !== picture.onBlack) {
        picture.onBlack = onBlack;
        picture.el.classList.toggle("on-black", onBlack);
      }

      picture.top = top;
      picture.el.style.transform = `translate(${px(picture.x)},${px(top)})`;
    });
  }

  const pictureOf = (note) => pictures.find((picture) => picture.note === +note);

  // Show a picture plain. It slides up or down just enough to be seen whole,
  // caption included.
  function show(picture, yes) {
    if (!picture) return;
    if (yes) {
      const top = picture.top || 0;
      const lowest = H - picture.height * picture.zoom - (W < 700 ? 90 : 58);
      picture.el.style.setProperty("--lift", px(clamp(top, 8, Math.max(8, lowest)) - top));
    }
    picture.el.classList.toggle("open", !!yes);
  }

  function openUp(picture) {
    if (open && open !== picture) show(open, false);
    open = picture;
    show(picture, true);
  }

  function closeOpen() {
    if (open) show(open, false);
    open = null;
  }

  // Light up the footnote number a picture belongs to, for a moment.
  function pointAt(picture) {
    const notes = stepEls[picture.step].querySelectorAll(".note");
    notes.forEach((note) => note.classList.add("lit"));
    setTimeout(() => notes.forEach((note) => note.classList.remove("lit")), 1800);
  }

  // A click on a picture walks the page to its line: a slow start, a slow
  // arrival, never a jump. This is the one thing on the page that keeps time.
  let walk = null;

  function walkTo(y, arrive) {
    y = clamp(y, 0, root.scrollHeight - innerHeight);
    const from = scrollY;
    const distance = y - from;
    if (calm || Math.abs(distance) < 2) {
      scrollTo(0, y);
      arrive();
      return;
    }
    const duration = clamp(Math.abs(distance) * 1.6 + 900, 1100, 3200);
    walk = { from, distance, duration, start: performance.now(), arrive };
  }

  const inOut = (t) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2);

  function keepWalking(now) {
    const t = clamp((now - walk.start) / walk.duration, 0, 1);
    scrollTo(0, walk.from + walk.distance * inOut(t));
    if (t >= 1) {
      const arrive = walk.arrive;
      walk = null;
      arrive();
    }
  }

  const pictureUnder = (event) => event.target.closest && event.target.closest(".picture");
  const noteUnder = (event) => event.target.closest && event.target.closest(".note");

  // The reader takes the page back: stop walking.
  ["wheel", "touchstart", "keydown", "mousedown"].forEach((type) => {
    addEventListener(
      type,
      (event) => {
        if (walk && !pictureUnder(event)) walk = null;
      },
      { passive: true },
    );
  });

  document.addEventListener("click", (event) => {
    const el = pictureUnder(event);
    const note = noteUnder(event);

    if (el) {
      const picture = pictures.find((candidate) => candidate.el === el);
      if (!picture) return;
      if (open === picture && !walk) return closeOpen();
      closeOpen();
      walkTo((picture.step + HALF_TURN) * scrollPerStep, () => {
        openUp(picture);
        pointAt(picture);
      });
    } else if (note) {
      const picture = pictureOf(note.dataset.note);
      if (!picture) return;
      if (open === picture) closeOpen();
      else openUp(picture);
    } else {
      closeOpen();
    }
  });

  // Passing over a footnote number, or tabbing to it, is enough to see its picture.
  const peek = (yes) => (event) => {
    const note = noteUnder(event);
    const picture = note && pictureOf(note.dataset.note);
    if (picture && (yes || picture !== open)) show(picture, yes);
  };
  document.addEventListener("mouseover", peek(true));
  document.addEventListener("mouseout", peek(false));
  document.addEventListener("focusin", peek(true));
  document.addEventListener("focusout", peek(false));

  document.addEventListener("keydown", (event) => {
    const note = noteUnder(event);
    if (note && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      note.click();
    }
  });

  /* ------------------------------------------------------------ fire */

  // The fire is made like the dice: solids with a thin edge, in the same
  // colours. A flame is a spire on a square foot, with four curved ridges,
  // turning on itself. It is drawn flat, as what the spire shows from the
  // front: its outline, and the one ridge that faces the reader. The fire
  // starts in the bottom right corner and spreads along the bottom edge,
  // behind the stair, until it holds the whole width of the page at the end of
  // the story.

  // Three sines of different lengths: a movement that never quite repeats.
  const flicker = (t, k) =>
    Math.sin(t * 1.7 + k * 2.1) * 0.5 +
    Math.sin(t * 3.1 + k * 5.3) * 0.3 +
    Math.sin(t * 5.3 + k * 1.3) * 0.2;

  // One flame, standing on 0,0. `reach` is how far a corner of its foot is from
  // its middle. A ridge is a single curve from the tip down to the foot, thin
  // at the top and full at the bottom. The lines go on a little below the foot
  // so that a leaning flame never shows where it ends.
  function flameHTML(reach, height) {
    const n = (x) => x.toFixed(1);
    const ridge = (side) =>
      `C${n(side * reach * 0.14)} ${n(-height * 0.64)} ${n(side * reach)} ${n(-height * 0.4)} ${n(side * reach)} 0`;
    const up = `C${n(-reach)} ${n(-height * 0.4)} ${n(-reach * 0.14)} ${n(-height * 0.64)} 0 ${n(-height)}`;
    return (
      `<path d="M${n(-reach)} 40V0${up}${ridge(1)}V40"/>` +
      `<path class="ridge" d="M0 ${n(-height)}${ridge(1)}V40"/>`
    );
  }

  let flames = [];

  function lightFire() {
    const count = clamp(Math.round(W / 46), 9, 34);
    const scale = W < 700 ? 0.7 : 1;
    let html = "";
    flames = [];

    // Flames are counted from the right corner. They get shorter towards the left.
    for (let i = 0; i < count; i++) {
      const height = (150 - (80 * i) / count) * (0.65 + 0.7 * scatter(i + 3)) * scale;
      flames.push({
        x: W - 26 - (i * (W - 40)) / count + (scatter(i + 11) - 0.5) * 14,
        // How far into the story this flame catches. The first two burn from the start.
        catches: i < 2 ? -1 : 0.02 + (0.9 * i) / count,
      });
      html += "<g>" + flameHTML(height * 0.24, height) + "</g>";
    }
    // The inner drawing starts at the bottom edge of the window.
    fire.innerHTML = `<svg y="100%" overflow="visible">${html}</svg>`;
    fire.querySelectorAll("g").forEach((el, i) => {
      flames[i].el = el;
      [flames[i].body, flames[i].ridge] = el.children;
    });
  }

  function moveFire(scroll, here) {
    const progress = clamp((here + HALF_TURN) / (steps.length + HALF_TURN - 4), 0, 1);

    // The fire rises when the refrain comes round, and again at the very end.
    const nearRefrain = Math.max(0, ...fireLines.map((i) => 1 - Math.abs(i - here) / 3.2));
    const ending = ease(here, steps.length - 9, steps.length - 3) * 0.7;
    const heat = 0.4 + 0.6 * Math.max(nearRefrain, ending);

    // The flames stand on the bottom edge of the window.
    coat(fire, here + (H - 50 - eyeLine) / stepH);

    flames.forEach((flame, i) => {
      const grown = ease(progress, flame.catches, flame.catches + 0.06);
      if (grown <= 0) {
        flame.el.style.display = "none";
        return;
      }
      const lean = flicker(scroll / 150 - i * 0.4, 0) * 11;
      const size = grown * (0.8 + 0.3 * heat);
      const stretch = 1 + flicker(scroll / 100 - i * 0.5, 2) * 0.22;

      // A square foot seen from the front, a quarter turn at a time: its two
      // outer corners give the flame its width, and of the two others the one
      // in front gives the ridge.
      const turn = ((((scroll * 0.15 + i * 37 + 45) % 90) + 90) % 90) * RAD;
      const [across, away] = [Math.cos(turn), Math.sin(turn)];

      flame.el.style.display = "";
      flame.el.setAttribute(
        "transform",
        `translate(${flame.x.toFixed(1)} 0) rotate(${lean.toFixed(2)}) ` +
          `scale(${size.toFixed(3)} ${(size * stretch).toFixed(3)})`,
      );
      flame.body.setAttribute("transform", `scale(${Math.max(across, away).toFixed(3)} 1)`);
      flame.ridge.setAttribute(
        "transform",
        `scale(${(across > away ? -away : across).toFixed(3)} 1)`,
      );
    });
  }

  /* ------------------------------------------------------------ Lebanese or Fusha */

  // The Arabic is Lebanese. A small switch in the corner changes it to Fusha,
  // for readers of Arabic who are not at home in the Lebanese dialect.

  function speak(variety) {
    const fusha = variety === "fusha";
    document.body.classList.toggle("in-fusha", fusha);
    $("#lebanese").setAttribute("aria-pressed", !fusha);
    $("#fusha").setAttribute("aria-pressed", fusha);
    try {
      localStorage.setItem("i-live-here-arabic", variety);
    } catch (error) {
      // No storage, in a private window for instance: the choice lasts for this visit only.
    }
  }

  function addSwitch() {
    const nav = document.createElement("nav");
    nav.id = "arabic";
    nav.setAttribute("aria-label", "Arabic variety");
    nav.innerHTML =
      '<button id="lebanese" type="button" lang="apc" aria-pressed="true" title="Lebanese Arabic">لبناني</button>' +
      '<button id="fusha" type="button" lang="ar" aria-pressed="false" title="Fusha, classical Arabic">فصحى</button>';
    document.body.appendChild(nav);

    ["lebanese", "fusha"].forEach((variety) => {
      $("#" + variety).addEventListener("click", (event) => {
        event.stopPropagation();
        speak(variety);
      });
    });

    try {
      if (localStorage.getItem("i-live-here-arabic") === "fusha") speak("fusha");
    } catch (error) {
      // Same as above.
    }
  }

  /* ------------------------------------------------------------ every frame */

  let shown = [0, 0]; // the steps that are in the document flow right now
  let drawnAt = -1; // the scroll position of the last drawing
  let drawnFade = 1;
  let deepest = 0; // the furthest down the reader has been
  // The rule is lifted once the reader has reached the bottom. (#free lifts it from the start.)
  let free = location.hash === "#free";

  function frame(now) {
    requestAnimationFrame(frame);
    if (walk) keepWalking(now);

    const scroll = scrollY;
    // The step that faces the reader in English right now. It starts at minus
    // six, so the page opens on the Arabic of the first line.
    const here = scroll / scrollPerStep - HALF_TURN;

    if (scroll > deepest || walk) deepest = scroll;
    if (here > steps.length - 3) free = true;

    // Scroll back up and the text fades, almost to nothing.
    const fade = free ? 1 : 1 - 0.97 * ease(deepest - scroll, 120, 620);

    if (scroll === drawnAt && Math.abs(fade - drawnFade) <= 0.004) return;
    drawnAt = scroll;
    drawnFade = fade;

    // Turn the stair so that step `here` is level with the eye line.
    stair.style.setProperty("--fade", fade.toFixed(3));
    stair.style.transform = `translateY(${px(-here * stepH)}) rotateY(${(-here * TURN).toFixed(2)}deg)`;

    // Only the steps near the reader are kept in the page.
    const first = clamp(Math.floor(here) - 5, 0, steps.length);
    const last = clamp(Math.ceil(here) + 13, 0, steps.length);
    for (let i = shown[0]; i < shown[1]; i++) {
      if (i < first || i >= last) stepEls[i].style.display = "none";
    }
    for (let i = first; i < last; i++) {
      const step = steps[i];
      const el = stepEls[i];
      el.style.display = "block";
      if (step.blank) continue;

      // Words only show while their face looks at the reader, so there is
      // never a squeezed line at the turn.
      const facing = Math.cos((i - here) * TURN * RAD);
      el.style.setProperty("--front", ease(facing, 0.8, 0.98).toFixed(3));
      el.style.setProperty("--back", ease(-facing, 0.8, 0.98).toFixed(3));

      if (step.die) {
        settleDie(step.frontCube, step.die, i - here);
        settleDie(step.backCube, step.die, i - here - HALF_TURN);
      }
    }
    shown = [first, last];

    // The page is white above the ground and black below it. The ground comes
    // up the screen as the stair goes down through it.
    const groundY = eyeLine + (ground - here) * stepH - stepH / 2;
    underground.style.top = clamp(groundY, 0, H) + "px";
    underground.style.background = grey(lightness(clamp(here, ground, steps.length - 1)));
    document.body.style.background = grey(lightness(clamp(here, 0, ground - 1)));

    // A faint light at the very bottom.
    glow.style.opacity = ease(here, steps.length - 9, steps.length - 2).toFixed(3);

    // The title leaves after the first lines.
    title.style.opacity = (1 - ease(scroll, scrollPerStep * 2, scrollPerStep * 5)).toFixed(3);
    title.style.color = groundY < eyeLine ? "#fff" : "#000";

    movePictures(here, groundY);
    moveDice(scroll, here);
    moveFire(scroll, here);
  }

  // When the window changes size the steps change size with it, and on a
  // narrow window the story is cut into more of them. Either way the reader
  // stays on the line they were reading.
  let resizing;
  addEventListener("resize", () => {
    clearTimeout(resizing);
    resizing = setTimeout(() => {
      const count = steps.length;
      const here = scrollY / scrollPerStep - HALF_TURN;
      const ahead = (deepest - scrollY) / scrollPerStep;
      layout();
      const y = ((here * steps.length) / count + HALF_TURN) * scrollPerStep;
      deepest = y + ahead * scrollPerStep;
      scrollTo(0, y);
    }, 150);
  });

  addSwitch();
  layout();
  requestAnimationFrame(frame);
})();
