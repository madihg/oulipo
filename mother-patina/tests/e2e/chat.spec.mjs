// tests/e2e/chat.spec.mjs - mother-patina

import { test, expect } from "@playwright/test";

async function playScreen(page, n) {
  await page.goto(`/?screen=${n}&fast=1`);
  await page.waitForFunction(() => window.__mp && window.__mp.done, {
    timeout: 10000,
  });
}

// sample a centre patch of the image canvas as a string fingerprint
async function centrePatch(page) {
  return page
    .locator(".msg.image canvas")
    .first()
    .evaluate((c) => {
      const x = Math.max(0, Math.floor(c.width / 2) - 6);
      const y = Math.max(0, Math.floor(c.height / 2) - 6);
      const d = c.getContext("2d").getImageData(x, y, 12, 12).data;
      return Array.from(d).join(",");
    });
}

test.describe("mother-patina", () => {
  test("the landing is a lock screen with the title; tapping opens screen 1", async ({
    page,
    context,
  }, testInfo) => {
    await page.goto("/");
    await expect(page.locator("#lock")).toBeVisible();
    await expect(page.locator(".phone")).toBeHidden();
    await expect(page.locator(".lock-notif-title")).toContainText(
      "Every day my mother sends me a picture of the Virgin Mary on WhatsApp",
    );
    await expect(page.locator(".lock-notif-sub")).toContainText(
      "Every day my mother sends me a WhatsApp",
    );
    const popupP = context
      .waitForEvent("page", { timeout: 2500 })
      .catch(() => null);
    await page.locator("#lock-open").click();
    const popup = await popupP;
    if (testInfo.project.name === "mobile") {
      // a phone opens Maman's chat in place
      expect(popup).toBeNull();
      await expect(page).toHaveURL(/screen=1/);
      await expect(page.locator(".phone")).toBeVisible();
    } else {
      // desktop opens Maman's chat in its own phone-sized window; the lock
      // screen stays behind it and says the chat opened in a new window
      expect(popup).not.toBeNull();
      await popup.waitForLoadState("domcontentloaded");
      expect(popup.url()).toContain("screen=1");
      await expect(popup.locator(".phone")).toBeVisible();
      await expect(page).not.toHaveURL(/screen=/);
      await expect(page.locator("#lock")).toBeVisible();
      await expect(page.locator(".lock-hint")).toHaveText(
        "opened in a new window. click to open it again",
      );
    }
  });

  test("the lock screen falls back to playing in place when the popup is blocked", async ({
    page,
  }) => {
    // a popup blocker makes window.open return null
    await page.addInitScript(() => {
      window.open = () => null;
    });
    await page.goto("/");
    await page.locator("#lock-open").click();
    await expect(page).toHaveURL(/screen=1/);
    await expect(page.locator(".phone")).toBeVisible();
  });

  test("every window has its own title: the piece on the lock screen, the contact in each chat", async ({
    page,
  }) => {
    const expected = {
      en: {
        lock: "Mother Patina",
        1: "Maman · Mother Patina",
        2: "Tantina Auntie · Mother Patina",
        3: "Oukhti Sis · Mother Patina",
        4: "Khalo joj · Mother Patina",
        5: "mum · Mother Patina",
      },
      ar: {
        lock: "Mother Patina",
        1: "ماما · Mother Patina",
        2: "طنطينا · Mother Patina",
        3: "أختي · Mother Patina",
        4: "خالو جوج · Mother Patina",
        5: "إمي · Mother Patina",
      },
    };
    for (const [lang, titles] of Object.entries(expected)) {
      const q = lang === "ar" ? "&lang=ar" : "";
      await page.goto("/?fast=1" + q);
      await expect(page).toHaveTitle(titles.lock);
      const seen = new Set([titles.lock]);
      for (let n = 1; n <= 5; n++) {
        await page.goto(`/?screen=${n}&fast=1` + q);
        await page.waitForFunction(() => window.__mp && window.__mp.done, {
          timeout: 10000,
        });
        await expect(page).toHaveTitle(titles[n]);
        seen.add(await page.title());
      }
      // six different titles, and none is the bare "mother" / "إمي"
      expect(seen.size).toBe(6);
      expect(seen.has("mother")).toBe(false);
      expect(seen.has("إمي")).toBe(false);
    }
  });

  test("a <base> is set so relative assets resolve (with or without a trailing slash)", async ({
    page,
  }) => {
    await page.goto("/?screen=1&fast=1");
    const baseHref = await page.evaluate(() => {
      const b = document.querySelector("base");
      return b ? b.getAttribute("href") : null;
    });
    expect(baseHref).toBeTruthy();
    expect(baseHref.endsWith("/")).toBe(true);
    // and the stylesheet is genuinely applied (the sr-only h1 is hidden)
    const cssApplied = await page.evaluate(() => {
      const h1 = document.querySelector("h1.sr-only");
      return h1 ? getComputedStyle(h1).position === "absolute" : false;
    });
    expect(cssApplied).toBe(true);
  });

  test("screen 1 plays under a date separator, with left/right bubbles", async ({
    page,
  }) => {
    await playScreen(page, 1);
    await expect(page.locator(".date-sep").first()).toBeVisible();
    expect(await page.locator(".thread .msg").count()).toBeGreaterThan(8);
    expect(await page.locator(".msg.in").count()).toBeGreaterThan(0);
    expect(await page.locator(".msg.out").count()).toBeGreaterThan(0);
    await expect(page.locator(".msg.translit .body")).toHaveText(
      "FI 7OUDNIKI KHOUZINA",
    );
    // the Arabic appears BOTH over the image and as the first chat bubble
    await expect(page.locator(".msg.arabic .body")).toHaveText("بحضنك خذينا");
  });

  test("each screen is a chat with a DIFFERENT named contact + profile picture", async ({
    page,
  }) => {
    // [contact name, avatar substring] - the mother's picture IS the Virgin Mary
    const expected = {
      1: ["Maman", "mary.jpg"],
      2: ["Tantina Auntie", "tantina.jpg"],
      3: ["Oukhti Sis", "sis.jpg"],
      4: ["Khalo joj", "khalo.jpg"],
      5: ["mum", "mary.jpg"],
    };
    for (const [n, [name, avatar]] of Object.entries(expected)) {
      await playScreen(page, Number(n));
      await expect(page.locator("#chat-name")).toHaveText(name);
      const bg = await page
        .locator("#chat-avatar")
        .evaluate((el) => getComputedStyle(el).backgroundImage);
      expect(bg).toContain(avatar);
    }
  });

  test("each persona's screen is skinned as their messenger (WhatsApp / iMessage / Telegram)", async ({
    page,
  }) => {
    const expected = { 1: "whatsapp", 3: "imessage", 4: "telegram" };
    const out = {};
    for (const [n, app] of Object.entries(expected)) {
      await playScreen(page, Number(n));
      // the theme is applied to <html data-app="...">
      await expect(page.locator("html")).toHaveAttribute("data-app", app);
      // capture a sent TEXT-bubble colour to prove the skins actually differ
      // (not the image bubble, which iMessage renders flush/transparent)
      out[app] = await page
        .locator(".msg.out:not(.image)")
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    }
    // WhatsApp green, iMessage blue, Telegram mint are three different colours
    expect(new Set(Object.values(out)).size).toBe(3);
    // iMessage sent bubbles are blue-dominant (blue channel beats red + green)
    const [r, g, bl] = out.imessage.match(/\d+/g).map(Number);
    expect(bl).toBeGreaterThan(200);
    expect(bl).toBeGreaterThan(r);
    expect(bl).toBeGreaterThan(g);
  });

  test("iMessage shows the sent photo flush, with no blue bubble fill around it", async ({
    page,
  }) => {
    await playScreen(page, 3); // Oukhti Sis = iMessage, image is reader-sent (out)
    const bg = await page
      .locator(".msg.image.out")
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    // transparent (alpha 0) - the Virgin is not framed in a blue iMessage bubble
    expect(bg).toMatch(/rgba\(\s*0,\s*0,\s*0,\s*0\s*\)|transparent/);
  });

  test("the SAME Mary image is forwarded, with the clean Arabic laid over it", async ({
    page,
  }) => {
    await playScreen(page, 1);
    const frame = page.locator(".msg.image .img-frame").first();
    await expect(frame.locator(".img-arabic")).toHaveText("بحضنك خذينا");
    // the canvas is actually drawn (opaque pixels in the centre)
    const drawn = await frame.locator("canvas").evaluate((c) => {
      const x = Math.max(0, Math.floor(c.width / 2) - 20);
      const y = Math.max(0, Math.floor(c.height / 2) - 20);
      const d = c.getContext("2d").getImageData(x, y, 40, 40).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true;
      return false;
    });
    expect(drawn).toBe(true);
  });

  test("she pixelizes more each screen: gen 0 crisp, later screens are blocky", async ({
    page,
  }) => {
    // screen 1 is gen 0 (no pixelation class); later screens carry it
    await playScreen(page, 1);
    expect(
      await page.locator(".msg.image .img-frame.is-pixelized").count(),
    ).toBe(0);
    const patch1 = await centrePatch(page);

    await playScreen(page, 4);
    await expect(
      page.locator(".msg.image .img-frame.is-pixelized").first(),
    ).toBeVisible();
    const patch4 = await centrePatch(page);

    // same source picture, different decay -> the centre patch differs
    expect(patch1).not.toBe(patch4);
  });

  test("no text bubble runs longer than four lines", async ({ page }) => {
    await playScreen(page, 1); // contains the long 'Do you remember...' message
    const tooLong = await page.evaluate(() => {
      const bad = [];
      for (const b of document.querySelectorAll(".msg:not(.image) .body")) {
        const lh = parseFloat(getComputedStyle(b).lineHeight) || 18;
        const lines = Math.round(b.getBoundingClientRect().height / lh);
        if (lines > 4) bad.push({ lines, text: b.textContent.slice(0, 30) });
      }
      return bad;
    });
    expect(tooLong, JSON.stringify(tooLong)).toEqual([]);
  });

  test("forward: desktop opens a NEW window (main stays); mobile navigates in place", async ({
    page,
    context,
  }, testInfo) => {
    await playScreen(page, 1);
    await expect(page.locator("#notif")).toBeVisible();
    // screen 1 forwards via a notification from the next contact
    await expect(page.locator("#notif-title")).toHaveText("Tantina Auntie");
    const isMobile = testInfo.project.name === "mobile";
    const popupP = context
      .waitForEvent("page", { timeout: 2500 })
      .catch(() => null);
    await page.locator("#notif").click();
    const popup = await popupP;
    if (isMobile) {
      // a phone cannot float windows -> same-window navigation, no popup
      expect(popup).toBeNull();
      await expect(page).toHaveURL(/screen=2/);
    } else {
      // desktop -> a separate window/tab opens screen 2 and the main window stays
      expect(popup).not.toBeNull();
      await popup.waitForLoadState("domcontentloaded");
      expect(popup.url()).toContain("screen=2");
      await expect(page).toHaveURL(/screen=1/);
    }
  });

  test("the forward affordance differs per screen (forward button, then a burst badge)", async ({
    page,
  }) => {
    // screen 2 forwards to the sister via a "Forward" button
    await playScreen(page, 2);
    await expect(page.locator("#notif")).toBeVisible();
    await expect(page.locator("#notif-title")).toHaveText("Forward");
    await expect(page.locator("#notif-sub")).toHaveText("to Oukhti Sis");

    // screen 4 is a burst from mum: the unread badge climbs to 3
    await playScreen(page, 4);
    await expect(page.locator("#notif-title")).toHaveText("mum");
    await expect(page.locator("#notif-badge")).toBeVisible();
    await expect(page.locator("#notif-badge")).toHaveText("3");
  });

  test("screen 5 ends on a Save-the-prayer button that downloads mother-patina.txt", async ({
    page,
  }) => {
    await playScreen(page, 5);
    await expect(
      page.locator(".msg", { hasText: "habibi" }).last(),
    ).toBeVisible();
    // no onward forward: the final affordance saves the prayer
    await expect(page.locator("#notif")).toBeVisible();
    await expect(page.locator("#notif-title")).toHaveText("Save the prayer");
    await expect(page.locator("#notif-sub")).toHaveText("mother-patina.txt");

    const downloadP = page.waitForEvent("download", { timeout: 5000 });
    await page.locator("#notif").click();
    const download = await downloadP;
    expect(download.suggestedFilename()).toBe("mother-patina.txt");
    const stream = await download.createReadStream();
    const text = await new Promise((resolve, reject) => {
      let buf = "";
      stream.on("data", (c) => (buf += c));
      stream.on("end", () => resolve(buf));
      stream.on("error", reject);
    });
    // the saved file is the grandiose ASCII cathedral wrapped around the poem
    expect(text).toContain("✠"); // the cross at the cathedral apex
    expect(text).toContain("When my family forwards Mary");
    expect(text).toContain("to say I love you.");
    expect(text).not.toMatch(/AVE\s+MARIA/); // the old framing is gone
    await expect(page.locator("#notif-sub")).toHaveText("saved to your device");
  });

  test("WhatsApp-style emoji reactions pop onto the right bubbles", async ({
    page,
  }) => {
    // screen 5: two heart reactions (on "I miss you" and "habibi. Me more.")
    await playScreen(page, 5);
    await expect(page.locator(".reaction")).toHaveCount(2);
    for (const r of await page.locator(".reaction").all()) {
      await expect(r).toHaveText("❤️");
    }
    // the reaction clings to its bubble (the bubble carries .has-reaction)
    const miss = page.locator(".msg", { hasText: "I miss you" }).last();
    await expect(miss).toHaveClass(/has-reaction/);

    // screen 3 (iMessage): a single laughing reaction on the death-drive line
    await playScreen(page, 3);
    await expect(page.locator(".reaction")).toHaveCount(1);
    await expect(page.locator(".reaction")).toHaveText("😂");
  });

  test("the whole prayer is hidden in the browser console (no UI hint)", async ({
    page,
  }) => {
    const logs = [];
    page.on("console", (m) => logs.push(m.text()));
    await page.goto("/?screen=5&fast=1");
    await page.waitForFunction(() => window.__mp && window.__mp.done, {
      timeout: 10000,
    });
    await page.waitForTimeout(150);
    const joined = logs.join("\n");
    expect(joined).toContain("When my family forwards Mary"); // the poem
    expect(joined).toContain("to say I love you.");
    expect(joined).toContain("✠"); // the ASCII cathedral apex
    // and nothing in the visible page announces it
    await expect(page.locator("body")).not.toContainText("console");
  });

  test("the forward button carries a per-screen accessible name (not a static 'continue')", async ({
    page,
  }) => {
    const expected = {
      1: "Open new message from Tantina Auntie",
      2: "Forward to Oukhti Sis",
      4: "Open 3 new messages from mum",
      5: "Save the prayer as mother-patina.txt",
    };
    for (const [n, name] of Object.entries(expected)) {
      await playScreen(page, Number(n));
      await expect(page.locator("#notif")).toHaveAttribute("aria-label", name);
    }
  });

  test("the Arabic prayer bubble's timestamp stays LTR ('6:03 AM', not reversed)", async ({
    page,
  }) => {
    await playScreen(page, 1);
    const dir = await page
      .locator(".msg.arabic .meta")
      .first()
      .evaluate((el) => getComputedStyle(el).direction);
    expect(dir).toBe("ltr");
  });

  test("the forward notification does not cover the chat header (current contact stays visible)", async ({
    page,
  }) => {
    await playScreen(page, 3);
    await expect(page.locator("#notif")).toBeVisible();
    // let the drop-in entrance animation settle to the resting position
    await page
      .locator("#notif")
      .evaluate((el) =>
        Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {}))),
      );
    const headBottom = await page
      .locator(".chat-head")
      .evaluate((el) => el.getBoundingClientRect().bottom);
    const notifTop = await page
      .locator("#notif")
      .evaluate((el) => el.getBoundingClientRect().top);
    // the banner sits below the header, so the header name/avatar are not occluded
    expect(notifTop).toBeGreaterThanOrEqual(headBottom - 1);
    await expect(page.locator("#chat-name")).toBeVisible();
  });

  // ── the rhythm pass ────────────────────────────────────────────────────────

  test("rhythm: silences, hesitations and long holds play (instrumented under ?fast=1)", async ({
    page,
  }) => {
    await playScreen(page, 5);
    const mp = await page.evaluate(() => ({ ...window.__mp }));
    const reduced = await page.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
    if (reduced) {
      // reduced motion plays no rhythm at all: no dots, no silences
      expect(mp.typing).toBe(0);
      expect(mp.beats).toBe(0);
      expect(mp.hesitations).toBe(0);
      return;
    }
    // every incoming line (plus the Arabic bubble the sender opens with) shows
    // the dots once; a hesitation shows them a second time.
    const expected = await page.evaluate(async () => {
      const d = await (await fetch("data/screens.json")).json();
      const s = d.screens[4];
      const incoming = s.messages.filter(
        (m) => m.from === "b" && m.kind !== "image",
      ).length;
      const arabic = s.messages[0].from === "b" ? 1 : 0;
      const hesitations = s.messages.filter((m) => m.hesitate).length;
      const beats = s.messages.filter((m) => m.beat).length;
      return { typing: incoming + arabic + hesitations, hesitations, beats };
    });
    expect(mp.beats).toBe(expected.beats); // "I tried to call you" waits first
    expect(mp.hesitations).toBe(expected.hesitations); // "habibi. Me more." starts, stops, starts
    expect(mp.typing).toBe(expected.typing);
    await expect(
      page.locator(".msg", { hasText: "I tried to call you" }),
    ).toBeVisible();
  });

  // ── the Arabic-forward version (?lang=ar) ──────────────────────────────────

  test("?lang=ar: the page flips right-to-left and the lock screen speaks Arabic; the link carries through", async ({
    page,
    context,
  }, testInfo) => {
    await page.goto("/?lang=ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator(".lock-notif-title")).toContainText("العدرا");
    await expect(page.locator(".lock-hint")).toHaveText("اضغط لتفتح");
    const popupP = context
      .waitForEvent("page", { timeout: 2500 })
      .catch(() => null);
    await page.locator("#lock-open").click();
    const popup = await popupP;
    // desktop opens the first chat in a popup, a phone in place
    const opened = testInfo.project.name === "mobile" ? page : popup;
    expect(opened).not.toBeNull();
    await expect(opened).toHaveURL(/screen=1/);
    await expect(opened).toHaveURL(/lang=ar/);
  });

  test("?lang=ar: Arabic chrome and contact names, the prayer line leading, the English lines keeping their direction", async ({
    page,
  }) => {
    await page.goto("/?screen=1&fast=1&lang=ar");
    await page.waitForFunction(() => window.__mp && window.__mp.done);
    await expect(page.locator("#chat-name")).toHaveText("ماما");
    await expect(page.locator("#chat-status")).toHaveText("متصل الآن");
    await expect(page.locator(".foot-input")).toHaveText("رسالة");
    // the date separator is in Arabic too (a weekday: screen 1 is four days back)
    await expect(page.locator(".date-sep").first()).toHaveText(/[\u0600-\u06FF]/);
    await expect(page.locator(".date-sep").first()).not.toHaveText(/[A-Z]/);
    // the Arabic prayer is still the first text bubble, now larger than in English
    const first = page.locator(".thread .msg:not(.image)").first();
    await expect(first).toHaveClass(/arabic/);
    const size = await first.evaluate((n) => parseFloat(getComputedStyle(n).fontSize));
    expect(size).toBeGreaterThan(24);
    // an English line is dir=auto, so it reads left-to-right inside the rtl page
    const en = page.locator(".msg .body", { hasText: "Hi mum, kifik" });
    await expect(en).toHaveAttribute("dir", "auto");
    // the forward names the aunt in Arabic and keeps lang=ar in the link
    await expect(page.locator("#notif-title")).toHaveText("طنطينا");
    await expect(page.locator("#notif-sub")).toHaveText("رسالة جديدة");
    expect(await page.locator("#notif").getAttribute("aria-label")).toContain("طنطينا");
  });

  test("?lang=ar: the forward keeps the Arabic-forward version, screen to screen", async ({
    page,
    context,
  }, testInfo) => {
    await page.goto("/?screen=2&fast=1&lang=ar");
    await page.waitForFunction(() => window.__mp && window.__mp.done);
    await expect(page.locator("#notif-title")).toHaveText("إعادة توجيه");
    await expect(page.locator("#notif-sub")).toHaveText("إلى أختي");
    const popupP = context.waitForEvent("page", { timeout: 2500 }).catch(() => null);
    await page.locator("#notif").click();
    const popup = await popupP;
    if (testInfo.project.name === "mobile") {
      await expect(page).toHaveURL(/screen=3/);
      await expect(page).toHaveURL(/lang=ar/);
    } else {
      expect(popup).not.toBeNull();
      await popup.waitForLoadState("domcontentloaded");
      expect(popup.url()).toContain("screen=3");
      expect(popup.url()).toContain("lang=ar");
    }
  });

  test("?lang=ar: the last screen saves mother-patina-ar.txt, the five Arabic lines above the cathedral", async ({
    page,
  }) => {
    await page.goto("/?screen=5&fast=1&lang=ar");
    await page.waitForFunction(() => window.__mp && window.__mp.done);
    await expect(page.locator("#chat-name")).toHaveText("إمي");
    await expect(page.locator("#notif-title")).toHaveText("احفظ الصلاة");
    await expect(page.locator("#notif-sub")).toHaveText("mother-patina-ar.txt");
    const downloadP = page.waitForEvent("download", { timeout: 5000 });
    await page.locator("#notif").click();
    const download = await downloadP;
    expect(download.suggestedFilename()).toBe("mother-patina-ar.txt");
    const stream = await download.createReadStream();
    const text = await new Promise((resolve, reject) => {
      let buf = "";
      stream.on("data", (c) => (buf += c));
      stream.on("end", () => resolve(buf));
      stream.on("error", reject);
    });
    expect(text).toContain("بحضنك خذينا");
    expect(text).toContain("أمين");
    expect(text).toContain("✠");
    expect(text).toContain("When my family forwards Mary");
    await expect(page.locator("#notif-sub")).toHaveText("تم الحفظ على جهازك");
  });
});
