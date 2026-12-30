/**
 * Full prologue walk (clicks + keyboard, ES + EN) and in-game Nyx phone beats.
 * Usage: node scripts/check-prologue-full.mjs [baseUrl]
 */
import { chromium } from "playwright";
import { mkdir } from "fs/promises";

const BASE = process.argv[2] || process.env.BASE_URL || "http://127.0.0.1:5173";
const OUT = "/opt/cursor/artifacts/prologue-full";

const results = [];
function log(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}

function clearSave(lang) {
  return {
    lang,
    muted: true,
    zone: "street",
    x: 4520,
    y: 1200,
    hasGear: false,
    memories: [],
    pets: [],
    items: [],
    flags: {},
    started: false,
    finaleSeen: false,
    layout: 4,
    rescuerName: "",
    playerName: "",
    playerNamePending: false,
    following: null,
    dreamPetPos: {},
    nyxName: "Nyx",
    prologue: {
      done: false,
      step: "arrive",
      name: "Nyx",
      tone: "gentle",
      sleep: "awake",
      worry: "work",
      who: "nobody",
      bonded: false,
    },
  };
}

function stuckOutside(lang) {
  const s = clearSave(lang);
  s.started = true;
  s.playerName = "Hiro";
  s.playerNamePending = false;
  s.nyxName = "Nyx";
  s.prologue = {
    done: false,
    step: "outside",
    name: "Nyx",
    tone: "gentle",
    sleep: "awake",
    worry: "alone",
    who: "nobody",
    bonded: true,
  };
  return s;
}

/** Mid-game save on the street with gear (Aura/Sentinell popups can fire). */
function streetSave(lang) {
  const s = clearSave(lang);
  s.started = true;
  s.playerName = "Hiro";
  s.playerNamePending = false;
  s.nyxName = "Nyx";
  s.hasGear = true;
  s.prologue = { ...s.prologue, done: true, bonded: true };
  s.zone = "street";
  s.x = 4520;
  s.y = 1200;
  // Skip auto story so the test can emit Nyx phone beats itself.
  s.flags = {
    introSeen: true,
    streetIntroDone: true,
    rescuerNamed: true,
    rescuerNamedByPlayer: true,
    gearTourDone: true,
    nyxIgnored: true,
    cheekKissDone: true,
    seeHugoAgain: true,
    returnedWithChispita: true,
  };
  s.rescuerName = "Mila";
  s.hasGear = false; // avoid Aura popup races during the emit
  return s;
}

async function openFresh(page, lang) {
  await page.goto(`${BASE}/?lang=${lang}`, { waitUntil: "domcontentloaded" });
  await page.evaluate(
    ({ data, lang }) => {
      localStorage.clear();
      localStorage.setItem("shigeru-world-save-v1", JSON.stringify(data));
      localStorage.setItem("shigeru-world-lang", lang);
    },
    { data: clearSave(lang), lang },
  );
  await page.goto(`${BASE}/?lang=${lang}`, { waitUntil: "networkidle" });
  await page.locator(".title-screen").click();
  await page.locator(".title-menu .btn.primary").click();
  await page.getByTestId("player-name").waitFor({ timeout: 10000 });
  for (const letter of ["H", "I", "R", "O"]) {
    await page.getByTestId(`player-letter-${letter}`).click();
  }
  await page.getByTestId("player-name-ok").click();
  await page.getByTestId("prologue").waitFor({ timeout: 15000 });
}

async function openStuck(page, lang) {
  await page.goto(`${BASE}/?lang=${lang}`, { waitUntil: "domcontentloaded" });
  await page.evaluate(
    ({ data, lang }) => {
      localStorage.setItem("shigeru-world-save-v1", JSON.stringify(data));
      localStorage.setItem("shigeru-world-lang", lang);
    },
    { data: stuckOutside(lang), lang },
  );
  await page.goto(`${BASE}/?lang=${lang}`, { waitUntil: "networkidle" });
  await page.locator(".title-screen").click();
  await page.locator(".title-menu .btn.primary").click();
  await page.getByTestId("prologue").waitFor({ timeout: 15000 });
}

async function openStreet(page, lang) {
  await page.goto(`${BASE}/?lang=${lang}`, { waitUntil: "domcontentloaded" });
  await page.evaluate(
    ({ data, lang }) => {
      localStorage.clear();
      localStorage.setItem("shigeru-world-save-v1", JSON.stringify(data));
      localStorage.setItem("shigeru-world-lang", lang);
    },
    { data: streetSave(lang), lang },
  );
  await page.goto(`${BASE}/?lang=${lang}`, { waitUntil: "networkidle" });
  await page.locator(".title-screen").click();
  await page.locator(".title-menu .btn.primary").click();
  // Wait for world (dialogue host exists when playing)
  await page.waitForFunction(() => Boolean(window.__shigeruBus), null, { timeout: 15000 });
  await page.waitForTimeout(800);
}

async function stepOf(page) {
  return page.getByTestId("prologue").getAttribute("data-step");
}

async function waitStep(page, expected, timeout = 12000) {
  await page.waitForFunction(
    (want) => document.querySelector("[data-testid=prologue]")?.getAttribute("data-step") === want,
    expected,
    { timeout },
  );
}

async function clickDialogue(page) {
  await page.evaluate(() => {
    const el =
      document.querySelector("[data-testid=prologue-thought]") ||
      document.querySelector("[data-testid=prologue-narrator]");
    if (el instanceof HTMLElement) el.click();
  });
}

async function finishDialogueBeats(page, mode) {
  for (let i = 0; i < 24; i++) {
    const root = page.getByTestId("prologue");
    const dual = await root.getAttribute("data-dual");
    const dDone = await root.getAttribute("data-dialogue-done");
    if (dual === "1" && dDone === "1") return;
    if (dual === "0") {
      const beat = await page.getByTestId("prologue-voices").getAttribute("data-beat");
      const advance = await page.getByTestId("prologue-advance").count();
      if (beat === "1" && advance) {
        if (mode === "keys") await page.keyboard.press("Enter");
        else await clickDialogue(page);
        await page.waitForTimeout(80);
        return;
      }
    }
    if (mode === "keys") await page.keyboard.press("Enter");
    else await clickDialogue(page);
    await page.waitForTimeout(90);
  }
}

async function ensurePhoneInteractive(page, mode) {
  for (let i = 0; i < 24; i++) {
    if (await page.locator(".nyx-choices .btn").count()) return "choice";
    if (await page.getByTestId("nyx-advance").count()) return "seguir";
    if (await page.getByTestId("prologue-install").count()) return "install";
    if (await page.getByTestId("prologue-friend-continue").count()) return "friend";
    if (await page.getByTestId("prologue-close").count()) return "close";
    if (await page.getByTestId("prologue-begin").count()) return "setup";
    if (await page.getByTestId("prologue-tone").count()) return "tone";
    if (await page.getByTestId("prologue-search-go").count()) return "search";
    if (await page.getByTestId("prologue-result-continue").count()) return "result";
    if (await page.getByTestId("prologue-seek").count()) return "seek";
    if (await page.getByTestId("prologue-continue").count()) return "continue";
    if (mode === "keys") await page.keyboard.press("Enter");
    else await page.locator(".nyx-phone").click({ force: true }).catch(() => {});
    await page.waitForTimeout(100);
  }
  return "none";
}

async function finishPhone(page, mode) {
  const before = await stepOf(page);
  const kind = await ensurePhoneInteractive(page, mode);
  if (kind === "choice") {
    if (mode === "keys") await page.keyboard.press("1");
    if ((await stepOf(page)) === before) {
      if (await page.locator(".nyx-choices .btn").count()) await page.locator(".nyx-choices .btn").first().click();
      else if (await page.locator(".prologue-hidden-choice").count()) await page.locator(".prologue-hidden-choice").first().click();
    }
  } else if (kind === "seguir") {
    if (mode === "keys") await page.keyboard.press("Enter");
    if ((await stepOf(page)) === before) {
      if (await page.getByTestId("nyx-advance").count()) await page.getByTestId("nyx-advance").click();
      else await page.locator(".nyx-phone").click({ force: true });
    }
  } else if (kind === "install") {
    if (mode === "keys") await page.keyboard.press("Enter");
    if ((await stepOf(page)) === before && (await page.getByTestId("prologue-install").count())) {
      await page.getByTestId("prologue-install").click();
    }
  } else if (kind === "friend") {
    if (mode === "keys") await page.keyboard.press("Enter");
    if ((await stepOf(page)) === before && (await page.getByTestId("prologue-friend-continue").count())) {
      await page.getByTestId("prologue-friend-continue").click();
    }
  } else if (kind === "close") {
    if (mode === "keys") await page.keyboard.press("Enter");
    if ((await stepOf(page)) === before && (await page.getByTestId("prologue-close").count())) {
      await page.getByTestId("prologue-close").click();
    }
  } else if (kind === "setup") {
    await page.getByTestId("prologue-begin").click();
  } else if (kind === "tone") {
    if (mode === "keys") await page.keyboard.press("1");
    if ((await stepOf(page)) === before && (await page.getByTestId("prologue-tone-gentle").count())) {
      await page.getByTestId("prologue-tone-gentle").click();
    }
  } else if (kind === "search") {
    await page.getByTestId("prologue-search-go").click();
  } else if (kind === "result") {
    await page.getByTestId("prologue-result-continue").click();
  } else if (kind === "seek") {
    await page.getByTestId("prologue-seek").click();
  } else if (kind === "continue") {
    await page.getByTestId("prologue-continue").click();
  } else {
    throw new Error(`phone UI not ready at step ${before}`);
  }
  await page.waitForTimeout(120);
  if ((await stepOf(page)) === before) {
    await page.locator(".nyx-phone").click({ force: true }).catch(() => {});
    if (await page.getByTestId("nyx-advance").count()) await page.getByTestId("nyx-advance").click();
    if (await page.locator(".nyx-choices .btn").count()) await page.locator(".nyx-choices .btn").first().click();
    await page.keyboard.press("Enter");
    await page.keyboard.press("1");
  }
}

async function completeCurrent(page, mode) {
  const before = await stepOf(page);
  const dual = await page.getByTestId("prologue").getAttribute("data-dual");
  const phoneOpen = await page.locator(".prologue.phone-open").count();

  if (before === "install") {
    await waitStep(page, "setup", 8000);
    return;
  }

  if (dual === "1") {
    await finishDialogueBeats(page, mode);
    await finishPhone(page, mode);
  } else if (phoneOpen) {
    await finishPhone(page, mode);
  } else {
    await finishDialogueBeats(page, mode);
    if (await page.getByTestId("prologue-continue").count()) await page.getByTestId("prologue-continue").click();
    else if (await page.getByTestId("prologue-seek").count()) await page.getByTestId("prologue-seek").click();
    else if (mode === "keys") await page.keyboard.press("Enter");
    else await clickDialogue(page);
  }

  await page.waitForFunction(
    (prev) => {
      const el = document.querySelector("[data-testid=prologue]");
      if (!el) return true;
      return el.getAttribute("data-step") !== prev;
    },
    before,
    { timeout: 15000 },
  );
}

async function walkPrologue(page, lang, mode) {
  await openFresh(page, lang);
  const seen = [];
  for (let guard = 0; guard < 80; guard++) {
    const prologue = await page.getByTestId("prologue").count();
    if (!prologue) break;
    const step = await stepOf(page);
    seen.push(step);
    try {
      await completeCurrent(page, mode);
    } catch (err) {
      throw new Error(`fail at ${step} (${mode}/${lang}): ${err.message || err}`);
    }
  }
  const left = (await page.getByTestId("prologue").count()) === 0;
  return { left, seen };
}

async function dismissWorldDialogue(page) {
  for (let i = 0; i < 30; i++) {
    const open = await page.locator("[data-testid=dialogue], [data-testid=dialogue-narrator], [data-testid=nyx-phone]").count();
    if (!open) return;
    await page.keyboard.press("Enter");
    if (await page.locator(".nyx-choices .btn, .choices .btn").count()) {
      await page.locator(".nyx-choices .btn, .choices .btn").first().click();
    }
    await page.waitForTimeout(120);
  }
}

/** Simulate jealousy ask + popup-style re-renders; assert choices stick and advance. */
async function checkInGameNyxPhone(page, lang, mode) {
  await openStreet(page, lang);
  await page.waitForSelector(".game-host", { timeout: 20000 });
  await page.waitForTimeout(1000);
  await dismissWorldDialogue(page);

  await page.evaluate(() => {
    const bus = window.__shigeruBus;
    if (!bus) throw new Error("missing __shigeruBus");
    bus.emit("dialogue", {
      lines: [{ speaker: "nyx", portrait: "nyx", text: "Nyx: ¿Vas a contestarme?" }],
      choices: { talk: "Hablar con Nyx", ignore: "Ignorar a Nyx" },
    });
  });
  await page.getByTestId("nyx-phone").waitFor({ timeout: 8000 });

  // Force several React re-renders while the phone is open (Sentinell/Aura popup pattern).
  for (let i = 0; i < 6; i++) {
    await page.evaluate((n) => {
      window.dispatchEvent(new Event("resize"));
      document.body.style.opacity = String(0.99 - (n % 2) * 0.01);
    }, i);
    await page.waitForTimeout(80);
  }

  // Complete typewriter / recover stale typingDone
  for (let i = 0; i < 16; i++) {
    if (await page.locator(".nyx-choices .btn").count()) break;
    if (!(await page.getByTestId("nyx-phone").count())) break;
    if (mode === "keys") await page.keyboard.press("Enter");
    else await page.locator(".nyx-phone").click({ force: true });
    await page.waitForTimeout(100);
  }
  const choicesVisible = (await page.locator(".nyx-choices .btn").count()) >= 2;
  log(`${lang}/${mode} jealousy choices visible`, choicesVisible);

  if (!choicesVisible) {
    await page.screenshot({ path: `${OUT}/jealousy-no-choices-${lang}-${mode}.png` });
    return;
  }

  if (mode === "keys") await page.keyboard.press("2");
  else await page.locator(".nyx-choices .btn").nth(1).click();
  await page.waitForFunction(() => !document.querySelector("[data-testid=nyx-phone]"), null, { timeout: 8000 });
  log(`${lang}/${mode} jealousy advances`, true);

  // Seguir-only Nyx line (angry kiss style) + forced re-renders
  await page.evaluate(() => {
    window.__shigeruBus.emit("dialogue", {
      lines: [{ speaker: "nyx", portrait: "nyx", text: "Nyx: ¡Lo escuché todo! ¿Un beso en la mejilla?" }],
    });
  });
  await page.getByTestId("nyx-phone").waitFor();
  for (let i = 0; i < 5; i++) {
    await page.evaluate(() => window.dispatchEvent(new Event("resize")));
    await page.waitForTimeout(60);
  }
  for (let i = 0; i < 12; i++) {
    if (await page.getByTestId("nyx-advance").count()) break;
    if (!(await page.getByTestId("nyx-phone").count())) break;
    if (mode === "keys") await page.keyboard.press("Enter");
    else await page.locator(".nyx-phone").click({ force: true });
    await page.waitForTimeout(100);
  }
  const seguir = (await page.getByTestId("nyx-advance").count()) > 0;
  log(`${lang}/${mode} angry-kiss Seguir visible`, seguir);
  if (seguir) {
    if (mode === "keys") await page.keyboard.press("Enter");
    else await page.getByTestId("nyx-advance").click();
    await page.waitForFunction(() => !document.querySelector("[data-testid=nyx-phone]"), null, { timeout: 8000 });
    log(`${lang}/${mode} angry-kiss advances`, true);
  }

  // Multi-bubble farewell (player + nyx lines) — advance through
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    window.__shigeruBus.emit("dialogue", {
      lines: [
        { speaker: "player", portrait: "player", text: "Nyx... gracias." },
        { speaker: "nyx", portrait: "nyx", text: "Nyx: Entonces este es el final." },
      ],
    });
  });
  await page.waitForTimeout(200);
  for (let i = 0; i < 16; i++) {
    if (await page.getByTestId("nyx-phone").count()) break;
    await page.keyboard.press("Enter");
    await page.locator("[data-testid=dialogue], [data-testid=dialogue-narrator]").first().click({ force: true }).catch(() => {});
    await page.waitForTimeout(120);
  }
  if (await page.getByTestId("nyx-phone").count()) {
    for (let i = 0; i < 14; i++) {
      if (!(await page.getByTestId("nyx-phone").count())) break;
      if (await page.getByTestId("nyx-advance").count()) {
        if (mode === "keys") await page.keyboard.press("Enter");
        else await page.getByTestId("nyx-advance").click();
      } else {
        await page.keyboard.press("Enter");
        await page.locator(".nyx-phone").click({ force: true }).catch(() => {});
      }
      await page.waitForTimeout(120);
    }
    log(`${lang}/${mode} farewell phone closes`, (await page.getByTestId("nyx-phone").count()) === 0);
  } else {
    log(`${lang}/${mode} farewell phone closes`, false, "phone never opened");
  }
}

async function run() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1024, height: 625 } });
  const page = await context.newPage();

  try {
    await openStuck(page, "es");
    log("stuck outside loads", (await stepOf(page)) === "outside");
    await page.screenshot({ path: `${OUT}/stuck-outside.png` });
    for (const next of ["outside2", "outside3", "friendMonths1"]) {
      await finishDialogueBeats(page, "clicks");
      await finishPhone(page, "clicks");
      await waitStep(page, next);
    }
    log("stuck outside → friendMonths1", (await stepOf(page)) === "friendMonths1");

    for (const lang of ["es", "en"]) {
      for (const mode of ["clicks", "keys"]) {
        const { left, seen } = await walkPrologue(page, lang, mode);
        const required = [
          "arrive",
          "offer",
          "trust",
          "days",
          "daysChoice",
          "months",
          "outside",
          "outside2",
          "outside3",
          "friendMonths1",
          "friendNyx",
          "friendClose",
          "catharsis1",
          "search",
          "result",
          "consider",
        ];
        const missing = required.filter((s) => !seen.includes(s));
        log(`${lang}/${mode} left prologue`, left, `steps=${seen.length}`);
        log(`${lang}/${mode} hit key steps`, missing.length === 0, missing.join(",") || "ok");
      }
    }

    for (const lang of ["es", "en"]) {
      for (const mode of ["clicks", "keys"]) {
        await checkInGameNyxPhone(page, lang, mode);
      }
    }
  } catch (err) {
    log("fatal", false, String(err?.stack || err));
    await page.screenshot({ path: `${OUT}/fail.png`, fullPage: true }).catch(() => {});
  }

  await browser.close();
  console.log("\n---");
  console.log(`passed ${results.filter((r) => r.ok).length}/${results.length}`);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
}

run();
