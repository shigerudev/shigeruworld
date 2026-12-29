import { chromium } from "playwright";

const BASE = process.env.SHIGERU_URL || "http://127.0.0.1:4173";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const save = {
  lang: "es",
  muted: true,
  zone: "apartment",
  x: 899,
  y: 690,
  hasGear: true,
  memories: [],
  pets: ["tutuke", "mew", "isis", "sajani"],
  items: ["vinyl", "arrow", "usb", "crystal"],
  flags: {
    introSeen: true,
    escaped: true,
    rescuerNamed: true,
    rescued_chispita: true,
    rescued_nube: true,
    rescued_koda: true,
    cheekKissDone: true,
    seeHugoAgain: true,
    returnedWithChispita: true,
    dreamEntered: true,
    hypnosisDone: true,
    dreamBriefingDone: true,
  },
  started: true,
  finaleSeen: false,
  layout: 4,
  rescuerName: "Luna",
  playerName: "Hugo",
  playerNamePending: false,
  following: null,
  dreamPetPos: {},
  nyxName: "Nyx",
  prologue: { done: true, step: "done", name: "Nyx", tone: "gentle", sleep: "awake", worry: "work", who: "nobody", bonded: true },
};

async function waitDebug(page) {
  await page.waitForFunction(() => window.__SHIGERU_DEBUG && window.__SHIGERU_GAME, null, { timeout: 60000 });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.addInitScript((data) => {
    localStorage.setItem("shigeru-world-save-v1", JSON.stringify(data));
    localStorage.setItem("shigeru-world-lang", "es");
  }, save);
  await page.goto(`${BASE}/?smoke=1&lang=es`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  await page.keyboard.press("Space");
  await page.waitForTimeout(600);
  const cont = page.getByRole("button", { name: /Continuar|Continue/i });
  await cont.first().click();
  await waitDebug(page);
  await page.waitForTimeout(800);

  const briefing = await page.evaluate(() => window.__SHIGERU_DEBUG.briefing());
  assert(briefing.es.some((t) => t.includes("mis amigos")), "ES briefing should say mis amigos");
  assert(!briefing.es.some((t) => t.includes("tus amigos")), "ES briefing must not say tus amigos");
  assert(briefing.en.some((t) => t.includes("my friends")), "EN briefing should say my friends");
  assert(!briefing.en.some((t) => t.includes("your friends")), "EN briefing must not say your friends");
  console.log("OK 1 briefing mis/my friends");

  // Followers persist after returnedWithChispita across apartment -> street -> mami -> dream hide -> back
  for (const id of ["chispita", "nube", "koda"]) {
    const follows = await page.evaluate((pet) => window.__SHIGERU_DEBUG.parkFollows(pet), id);
    assert(follows, `${id} should keep following after returnedWithChispita`);
  }

  const checkFollowers = async (zone, x, y, expectPets) => {
    await page.evaluate(({ zone, x, y }) => window.__SHIGERU_DEBUG.warp(zone, x, y), { zone, x, y });
    await page.waitForTimeout(400);
    const actors = await page.evaluate(() => window.__SHIGERU_DEBUG.actors());
    const ids = actors.map((a) => a.id);
    for (const pet of ["chispita", "nube", "koda"]) {
      const present = ids.includes(pet);
      assert(present === expectPets, `${zone}: ${pet} present=${present} expected=${expectPets}`);
    }
    if (expectPets) {
      assert(ids.includes("rescuer"), `${zone}: girl should be present`);
    }
    return actors;
  };

  await checkFollowers("apartment", 899, 690, true);
  await checkFollowers("street", 672, 1120, true);
  await checkFollowers("mami", 778, 900, true);
  await checkFollowers("brossnet", 768, 700, true);
  await checkFollowers("capitol", 768, 700, true);
  await checkFollowers("dream", 768 * 3, 790 * 3, false);
  await checkFollowers("apartment", 899, 690, true);
  console.log("OK 2 followers across zones (hidden in dream, resume after)");

  // Reload persistence
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  await page.keyboard.press("Space");
  await page.waitForTimeout(600);
  const cont2 = page.getByRole("button", { name: /Continuar|Continue/i });
  if (await cont2.count()) await cont2.first().click();
  await waitDebug(page);
  await page.waitForTimeout(800);
  await checkFollowers("street", 672, 1120, true);
  console.log("OK 2b followers after reload");

  // Ataraxia shrine at brain
  await page.evaluate(() => window.__SHIGERU_DEBUG.warp("dream", 768 * 3, 790 * 3));
  await page.waitForTimeout(500);
  const spots = await page.evaluate(() => window.__SHIGERU_DEBUG.spots());
  const shrine = spots.find((s) => s.id === "shrine");
  assert(shrine, "shrine spot exists");
  // activeZone scales by 3
  assert(Math.abs(shrine.x - 404 * 3) < 2 && Math.abs(shrine.y - 490 * 3) < 2, `shrine at brain front, got ${shrine.x},${shrine.y}`);
  const shrineWalk = await page.evaluate(({ x, y }) => !window.__SHIGERU_DEBUG.blocked(x, y), { x: shrine.x, y: shrine.y });
  assert(shrineWalk, "shrine stand point walkable");
  console.log("OK 3 Ataraxia shrine at brain", shrine);

  // Noctis visible/reachable
  const actorsDream = await page.evaluate(() => window.__SHIGERU_DEBUG.actors());
  const noctis = actorsDream.find((a) => a.id === "noctis");
  assert(noctis, "noctis spawned");
  assert(noctis.visible, "noctis visible");
  const scale = 3;
  const expected = { x: 1318 * scale, y: 738 * scale };
  const distHome = Math.hypot(noctis.x - expected.x, noctis.y - expected.y);
  assert(distHome < 220, `noctis near new spawn (got ${noctis.x},${noctis.y} vs ${expected.x},${expected.y})`);
  // Player path from entrance
  await page.evaluate(() => window.__SHIGERU_DEBUG.warp("dream", 768 * 3, 790 * 3));
  await page.waitForTimeout(200);
  const pathOk = await page.evaluate(({ x, y }) => window.__SHIGERU_DEBUG.pathClear(x, y), { x: noctis.x, y: noctis.y });
  assert(pathOk, "noctis reachable by path from entrance");
  const notOldDark = Math.hypot(noctis.x - 1400 * scale, noctis.y - 200 * scale) > 400;
  assert(notOldDark, "noctis no longer at old dark NE void");
  console.log("OK 4 noctis visible+reachable", { x: noctis.x, y: noctis.y, pathOk });

  // Archetype follow + wrong item flee for all three
  for (const pet of ["axolux", "noctis", "byte"]) {
    await page.evaluate(() => window.__SHIGERU_DEBUG.warp("dream", 768 * 3, 790 * 3));
    await page.waitForTimeout(300);
    // Ensure pet exists (may have been fled previously)
    let actors = await page.evaluate(() => window.__SHIGERU_DEBUG.actors());
    if (!actors.find((a) => a.id === pet)) {
      // re-warp to respawn missing? loadZone already spawned non-rescued. If missing, clear dreamPetPos by reload save
      await page.evaluate((id) => {
        const st = window.__SHIGERU_DEBUG.state();
        delete st.dreamPetPos[id];
        localStorage.setItem("shigeru-world-save-v1", JSON.stringify(st));
        window.__SHIGERU_DEBUG.warp("dream", 768 * 3, 790 * 3);
      }, pet);
      await page.waitForTimeout(300);
      actors = await page.evaluate(() => window.__SHIGERU_DEBUG.actors());
    }
    const before = actors.find((a) => a.id === pet);
    assert(before, `${pet} present before flee`);
    await page.evaluate((id) => window.__SHIGERU_DEBUG.setDreamFollower(id), pet);
    const following = await page.evaluate(() => window.__SHIGERU_DEBUG.dreamFollower());
    assert(following === pet, `${pet} should follow after find`);
    const beforePos = { x: before.x, y: before.y };
    await page.evaluate((id) => window.__SHIGERU_DEBUG.fleePet(id), pet);
    await page.waitForTimeout(2500);
    const afterFollow = await page.evaluate(() => window.__SHIGERU_DEBUG.dreamFollower());
    assert(afterFollow === null, `${pet} stops following after flee`);
    const afterActors = await page.evaluate(() => window.__SHIGERU_DEBUG.actors());
    const after = afterActors.find((a) => a.id === pet);
    assert(after, `${pet} still on map after flee`);
    const moved = Math.hypot(after.x - beforePos.x, after.y - beforePos.y);
    assert(moved > 80, `${pet} fled to another spot (moved ${moved})`);
    // Pet body occupies its own tile, so probe stand-near offsets / pathClear instead of blocked(self).
    const stand = await page.evaluate(({ x, y }) => window.__SHIGERU_DEBUG.pathClear(x, y), { x: after.x, y: after.y });
    assert(stand, `${pet} fled to walkable/reachable tile`);
    await page.evaluate(() => window.__SHIGERU_DEBUG.warp("dream", 768 * 3, 790 * 3));
    await page.waitForTimeout(200);
    const reachable = await page.evaluate(({ x, y }) => window.__SHIGERU_DEBUG.pathClear(x, y), { x: after.x, y: after.y });
    assert(reachable, `${pet} flee destination reachable from entrance`);
    const persisted = await page.evaluate((id) => window.__SHIGERU_DEBUG.state().dreamPetPos[id], pet);
    assert(persisted && typeof persisted.x === "number", `${pet} position persisted in save`);
    // Leave and return keeps fled pos
    await page.evaluate(() => window.__SHIGERU_DEBUG.warp("apartment", 899, 690));
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__SHIGERU_DEBUG.warp("dream", 768 * 3, 790 * 3));
    await page.waitForTimeout(400);
    const back = (await page.evaluate(() => window.__SHIGERU_DEBUG.actors())).find((a) => a.id === pet);
    assert(back, `${pet} still present after leave/return`);
    const backDist = Math.hypot(back.x - after.x, back.y - after.y);
    assert(backDist < 260, `${pet} kept fled-ish position after leave/return (dist ${backDist})`);
    console.log(`OK 5 flee ${pet}`, { moved: Math.round(moved), to: [Math.round(after.x), Math.round(after.y)] });
  }

  // Correct-item flow still rescues (simulate integrate outcome via pet())
  for (const pet of ["axolux", "noctis", "byte"]) {
    await page.evaluate((id) => {
      window.__SHIGERU_DEBUG.pet(id);
      const st = window.__SHIGERU_DEBUG.state();
      delete st.dreamPetPos[id];
    }, pet);
  }
  await page.evaluate(() => window.__SHIGERU_DEBUG.warp("dream", 768 * 3, 790 * 3));
  await page.waitForTimeout(400);
  const afterRescue = await page.evaluate(() => window.__SHIGERU_DEBUG.actors());
  for (const pet of ["axolux", "noctis", "byte"]) {
    assert(!afterRescue.find((a) => a.id === pet), `${pet} removed from dream after rescue`);
    const inPets = await page.evaluate((id) => window.__SHIGERU_DEBUG.state().pets.includes(id), pet);
    assert(inPets, `${pet} in save pets after correct rescue`);
  }
  console.log("OK 5b correct-item rescue outcome for all three");

  // Girl-absent roam scenes outside dream?
  const girlZones = {};
  for (const [zone, x, y] of [
    ["apartment", 899, 690],
    ["street", 672, 1120],
    ["mami", 778, 900],
    ["brossnet", 768, 700],
    ["capitol", 768, 700],
  ]) {
    await page.evaluate(({ zone, x, y }) => window.__SHIGERU_DEBUG.warp(zone, x, y), { zone, x, y });
    await page.waitForTimeout(250);
    const ids = (await page.evaluate(() => window.__SHIGERU_DEBUG.actors())).map((a) => a.id);
    girlZones[zone] = ids.includes("rescuer");
  }
  console.log("Girl present by zone:", girlZones);

  console.log("ALL CHECKS PASSED");
  await browser.close();
}

main().catch((err) => {
  console.error("FAIL", err);
  process.exit(1);
});
