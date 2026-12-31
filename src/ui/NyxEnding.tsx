import { useEffect, useRef, useState, type CSSProperties } from "react";
import { bus } from "../game/bus";
import type { DialogueLine } from "../i18n/dialogue";
import { storyLines } from "../i18n/story";
import { uiBgm } from "../audio/uiBgm";
import { nyxDisplayName, playerDisplayName, store } from "../state/store";
import { isTouchUi } from "./isPortraitMobile";
import { setDialogueRate } from "./useTypewriter";

const BG = "./__cursor/assets/bg_prologue_apartment_neglected_nophone.png";
const CG = {
  a: "./__cursor/assets/nyx-ending/cg_transform_a.webp",
  b: "./__cursor/assets/nyx-ending/cg_transform_b.webp",
  c: "./__cursor/assets/nyx-ending/cg_transform_c.webp",
  d: "./__cursor/assets/nyx-ending/cg_transform_d.webp",
  final: "./__cursor/assets/nyx-ending/cg_final.webp",
};
const SHEET = {
  player: "./assets/sprites_clean/player_sheet.png",
  playerBad: "./__cursor/assets/nyx-ending/sheets/player_bad_sheet.png",
  nyxSweet: "./__cursor/assets/nyx-ending/sheets/nyx_sweet_hologram_sheet.png",
  nyxSuccubus: "./__cursor/assets/nyx-ending/sheets/nyx_succubus_sheet.png",
};

type Phase =
  | "blink"
  | "map"
  | "materialize"
  | "mapTalk"
  | "cgA"
  | "cgB"
  | "cgC"
  | "cgD"
  | "walk"
  | "final"
  | "endcard";

type Dir = "down" | "up" | "left" | "right";

const DIR_BASE: Record<Dir, number> = { down: 0, up: 3, left: 6, right: 9 };
const WALK_MS = 16000;

// The drawn exit is at the bottom center; the background is rendered with object-fit: cover.
function alignedWithBottomDoor(x: number): boolean {
  const bg = document.querySelector<HTMLImageElement>(".nyx-ending-bg");
  const stage = document.querySelector<HTMLElement>(".nyx-ending-stage");
  if (!bg || !stage) return x >= 38 && x <= 62;
  const b = bg.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const width = (bg.naturalWidth || 1536) * Math.max(b.width / (bg.naturalWidth || 1536), b.height / (bg.naturalHeight || 1024));
  const left = b.left + (b.width - width) / 2;
  const imageX = (s.left + (s.width * x) / 100 - left) / width;
  return imageX >= 0.405 && imageX <= 0.595;
}

function girlLabel(lang: "es" | "en"): string {
  if (store.hasFlag("rescuerNamedByPlayer") && store.data.rescuerName) return store.data.rescuerName;
  return lang === "es" ? "la chica" : "the girl";
}

function fillEnding(text: string, lang: "es" | "en"): string {
  return text
    .replaceAll("{player}", playerDisplayName(lang))
    .replaceAll("{nyx}", nyxDisplayName())
    .replaceAll("{girl}", girlLabel(lang));
}

function pack(lines: DialogueLine[], lang: "es" | "en"): DialogueLine[] {
  return lines.map((line) => ({ ...line, text: fillEnding(line.text, lang) }));
}

const DISTRESSED_PLAYER_PORTRAITS = new Set(["player_bad_exhausted", "player_bad_hollow", "player_bad_desperate"]);

function waitDialogue(lines: DialogueLine[]): Promise<void> {
  return new Promise((resolve) => {
    const off = bus.on("dialogue:done", () => {
      off();
      resolve();
    });
    bus.emit("dialogue", { lines });
  });
}

function playSfx(file: string, volume = 0.45): void {
  if (store.data.muted) return;
  const audio = new Audio(`./assets/audio/${file}`);
  audio.volume = volume;
  void audio.play().catch(() => undefined);
}

let feedLaugh: HTMLAudioElement | null = null;
let stopFeedLaughListener: (() => void) | null = null;

function stopFeedLaugh(target?: HTMLAudioElement | null): void {
  const a = feedLaugh;
  if (!a || (target && target !== a)) return;
  feedLaugh = null;
  a.pause();
  stopFeedLaughListener?.();
  stopFeedLaughListener = null;
}

function playFeedLaugh(): HTMLAudioElement | null {
  stopFeedLaugh();
  if (store.data.muted) return null;
  const a = new Audio("./assets/audio/sfx_evil_laugh.ogg");
  a.volume = 0.7;
  feedLaugh = a;
  stopFeedLaughListener = store.subscribe(() => {
    if (store.data.muted) stopFeedLaugh(a);
  });
  a.addEventListener("ended", () => {
    if (feedLaugh !== a) return;
    feedLaugh = null;
    stopFeedLaughListener?.();
    stopFeedLaughListener = null;
  }, { once: true });
  void a.play().catch(() => stopFeedLaugh(a));
  return a;
}

function Sprite({
  sheet,
  dir,
  walking,
  x,
  y,
  scale = 2.4,
  opacity = 1,
  className = "",
}: {
  sheet: string;
  dir: Dir;
  walking: boolean;
  x: number;
  y: number;
  scale?: number;
  opacity?: number;
  className?: string;
}) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!walking) {
      setFrame(0);
      return;
    }
    const id = window.setInterval(() => setFrame((f) => (f + 1) % 3), 140);
    return () => window.clearInterval(id);
  }, [walking]);
  const index = DIR_BASE[dir] + (walking ? frame : 0);
  const style: CSSProperties = {
    left: `${x}%`,
    top: `${y}%`,
    width: 64 * scale,
    height: 64 * scale,
    opacity,
    backgroundImage: `url(${sheet})`,
    backgroundPosition: `-${index * 64 * scale}px 0`,
    backgroundSize: `${768 * scale}px ${64 * scale}px`,
  };
  return <div className={`nyx-ending-sprite ${className}`} style={style} aria-hidden />;
}

export function NyxEnding({
  onTitle,
  onRave,
  onWake,
  dejaVu = false,
  loopEnd = false,
}: {
  onTitle: () => void;
  onRave: () => void;
  onWake?: () => void;
  /** Replaying the horror scene after "Continuar" on the haunted title. */
  dejaVu?: boolean;
  /** The haunted loop is active: the end card offers only "Despertar". */
  loopEnd?: boolean;
}) {
  const lang = store.data.lang;
  const resumeEndcard = !dejaVu && store.hasFlag("nyxEndingDone") && !store.hasFlag("nyxEnding");
  const [phase, setPhase] = useState<Phase>(resumeEndcard ? "endcard" : "blink");
  const [nyxVisible, setNyxVisible] = useState(0);
  const [phoneGlow, setPhoneGlow] = useState(0);
  const [cg, setCg] = useState<"a" | "b" | "c" | "d" | "final" | null>(null);
  const [cgOpacity, setCgOpacity] = useState(0);
  const [glitch, setGlitch] = useState(0);
  const [playerBad, setPlayerBad] = useState(false);
  const [pos, setPos] = useState({ x: 48, y: 52 });
  const [nyxPos, setNyxPos] = useState({ x: 58, y: 48 });
  const [dir, setDir] = useState<Dir>("down");
  const [walking, setWalking] = useState(false);
  const [doorBlocked, setDoorBlocked] = useState(false);
  const [canWalk, setCanWalk] = useState(false);
  const keys = useRef<Record<string, boolean>>({});
  /** Virtual joystick vector from the game's TouchControls (bus "touch"). */
  const stick = useRef({ x: 0, y: 0 });
  const posRef = useRef(pos);
  const dirRef = useRef(dir);
  const nyxPosRef = useRef(nyxPos);
  const doorSaid = useRef(false);
  const doorBusy = useRef(false);
  const bottomDoorSaid = useRef(false);
  const bottomDoorBusy = useRef(false);
  const bottomDoorWaitRelease = useRef(false);

  useEffect(() => {
    posRef.current = pos;
  }, [pos]);
  useEffect(() => {
    dirRef.current = dir;
  }, [dir]);
  useEffect(() => {
    nyxPosRef.current = nyxPos;
  }, [nyxPos]);

  useEffect(() => {
    store.setUiLock(true);
    // Dark track until transformation; metal after CG A / on resume past that beat.
    uiBgm.set(store.hasFlag("nyxEndingDone") || store.hasFlag("nyxEndingMetal") ? "nyxSuccubus" : "nyxEnding");
    const imgs = [BG, CG.a, CG.b, CG.c, CG.d, CG.final, SHEET.player, SHEET.playerBad, SHEET.nyxSweet, SHEET.nyxSuccubus];
    imgs.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
    return () => {
      store.setUiLock(false);
      setDialogueRate(1);
    };
  }, []);

  useEffect(() => {
    setDialogueRate(dejaVu ? 1.35 : 1);
    return () => setDialogueRate(1);
  }, [dejaVu]);

  useEffect(() => {
    // Only pin the in-progress flag once on a live ending mount — never when
    // resuming the endcard, and never again if startNew clears flags mid-unmount.
    if (resumeEndcard) return;
    store.setFlag("nyxEnding");
  }, []);

  useEffect(() => {
    if (resumeEndcard) return;
    let cancelled = false;
    let endingLaugh: HTMLAudioElement | null = null;
    const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
    const run = async () => {
      setPhase("blink");
      await sleep(700);
      if (cancelled) return;

      setPhase("map");
      setPhoneGlow(0);
      if (dejaVu) {
        setPlayerBad(true);
        await sleep(500);
        if (cancelled) return;
        await waitDialogue(
          pack(
            [
              {
                speaker: "player",
                portrait: "player_bad_desperate",
                text:
                  lang === "es"
                    ? "Espera… esto ya lo viví. Este momento, este cuarto… Me estoy volviendo loco. Tengo mucho miedo."
                    : "Wait… I've lived this before. This moment, this room… I'm going crazy. I'm so scared.",
              },
            ],
            lang,
          ),
        );
        if (cancelled) return;
      }
      await sleep(450);
      if (cancelled) return;
      for (let i = 0; i <= 12; i++) {
        setPhoneGlow(i / 12);
        await sleep(55);
        if (cancelled) return;
      }
      playSfx("sfx_portal.ogg", 0.35);

      setPhase("materialize");
      for (let i = 0; i <= 20; i++) {
        setNyxVisible(i / 20);
        await sleep(65);
        if (cancelled) return;
      }

      setPhase("mapTalk");
      let mapLines = [...storyLines.nyxEndingMap1[lang]];
      if (dejaVu) {
        mapLines.splice(
          2,
          1,
          ...storyLines.nyxDejaVuDream[lang],
          ...storyLines.nyxDejaVuButHugo[lang],
          ...storyLines.nyxDejaVuDetail[lang],
        );
        mapLines = mapLines.map((line) =>
          line.speaker === "player" && !DISTRESSED_PLAYER_PORTRAITS.has(line.portrait)
            ? { ...line, portrait: "player_bad_desperate" }
            : line,
        );
      } else {
        mapLines = mapLines.map((line) =>
          line.speaker === "player" && line.portrait === "player"
            ? { ...line, portrait: "player_bad_hollow" }
            : line,
        );
      }
      await waitDialogue(pack(mapLines, lang));
      if (cancelled) return;

      setPlayerBad(true);

      setPhase("cgA");
      setCg("a");
      setCgOpacity(0);
      // Transformation hit: punchy switch to death-metal succubus BGM for the rest.
      store.setFlag("nyxEndingMetal");
      uiBgm.set("nyxSuccubus", { punchy: true });
      for (let i = 0; i <= 12; i++) {
        setCgOpacity(i / 12);
        await sleep(40);
        if (cancelled) return;
      }
      await sleep(350);
      if (cancelled) return;

      setPhase("cgB");
      setGlitch(1);
      playSfx("sfx_ui_select.ogg", 0.5);
      setCg("b");
      await sleep(450);
      if (cancelled) return;
      await waitDialogue(pack(storyLines.nyxEndingFlicker[lang], lang));
      if (cancelled) return;

      setPhase("cgC");
      setGlitch(2);
      playSfx("sfx_portal.ogg", 0.4);
      setCg("c");
      await sleep(400);
      if (cancelled) return;
      await waitDialogue(pack(storyLines.nyxEndingReveal[lang], lang));
      if (cancelled) return;

      if (dejaVu) {
        await waitDialogue(pack(storyLines.nyxDejaVuReveal[lang], lang));
        if (cancelled) return;
      }

      setPhase("cgD");
      setGlitch(1);
      setCg("d");
      await sleep(400);
      if (cancelled) return;
      setGlitch(0);
      if (dejaVu) {
        await waitDialogue(pack(storyLines.nyxDejaVuFeed[lang], lang));
        if (cancelled) return;
      }
      // The feeding line is the first line of this dialogue in both languages and in the déjà-vu replay.
      endingLaugh = playFeedLaugh();
      await waitDialogue(pack(storyLines.nyxEndingFeed[lang], lang));
      if (cancelled) return;

      if (dejaVu) {
        await waitDialogue(pack(storyLines.nyxDejaVuMove[lang], lang));
        if (cancelled) return;
      }

      setCg(null);
      setCgOpacity(0);
      setPhase("walk");
      store.setUiLock(false);
      doorSaid.current = false;
      doorBusy.current = false;
      bottomDoorSaid.current = false;
      bottomDoorBusy.current = false;
      bottomDoorWaitRelease.current = false;
      setCanWalk(true);
      let walkStart = performance.now();
      let lastTick = walkStart;
      await new Promise<void>((resolve) => {
        const tick = () => {
          const now = performance.now();
          // Give the player time to read Nyx's line without overlapping the next scene.
          if (bottomDoorBusy.current) walkStart += now - lastTick;
          lastTick = now;
          if (cancelled || performance.now() - walkStart >= WALK_MS) {
            resolve();
            return;
          }
          window.setTimeout(tick, 200);
        };
        tick();
      });
      if (cancelled) return;
      setCanWalk(false);
      store.setUiLock(true);

      if (dejaVu) {
        await waitDialogue(pack(storyLines.nyxDejaVuScroll[lang], lang));
        if (cancelled) return;
      }
      await waitDialogue(pack(storyLines.nyxEndingScroll[lang], lang));
      if (cancelled) return;

      setPhase("final");
      setCg("final");
      setCgOpacity(0);
      for (let i = 0; i <= 14; i++) {
        setCgOpacity(i / 14);
        await sleep(45);
        if (cancelled) return;
      }
      await waitDialogue(pack(storyLines.nyxEndingFinal[lang], lang));
      if (cancelled) return;

      if (dejaVu) {
        await waitDialogue(pack(storyLines.nyxDejaVuFinal[lang], lang));
        if (cancelled) return;
      }

      store.setFlag("nyxEndingDone");
      store.clearFlag("nyxEnding");
      setPhase("endcard");
    };
    void run();
    return () => {
      cancelled = true;
      if (endingLaugh) stopFeedLaugh(endingLaugh);
    };
  }, [lang, resumeEndcard]);

  useEffect(() => {
    if (phase !== "walk") return;
    const onDown = (e: KeyboardEvent) => {
      keys.current[e.key.toLowerCase()] = true;
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "w", "a", "s", "d"].includes(e.key.toLowerCase())) {
        e.preventDefault();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keys.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (doorBusy.current) {
        setWalking(false);
        raf = requestAnimationFrame(loop);
        return;
      }
      const k = keys.current;
      let dx = 0;
      let dy = 0;
      if (k.arrowleft || k.a) dx -= 1;
      if (k.arrowright || k.d) dx += 1;
      if (k.arrowup || k.w) dy -= 1;
      if (k.arrowdown || k.s) dy += 1;
      // Same virtual stick as the rest of the game (already 8-direction snapped).
      if (Math.abs(stick.current.x) > 0.2 || Math.abs(stick.current.y) > 0.2) {
        dx = stick.current.x;
        dy = stick.current.y;
      }
      if (bottomDoorWaitRelease.current) {
        if (dx === 0 && dy === 0) bottomDoorWaitRelease.current = false;
        else {
          dx = 0;
          dy = 0;
        }
      }
      const moving = dx !== 0 || dy !== 0;
      setWalking(moving);
      if (moving) {
        const nextDir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
        dirRef.current = nextDir;
        setDir(nextDir);
        const speed = 11;
        const p = posRef.current;
        let nx = Math.max(12, Math.min(88, p.x + dx * speed * dt));
        let ny = Math.max(28, Math.min(82, p.y + dy * speed * dt));
        // Door band near the top-center of the neglected apartment art.
        if (ny < 42 && nx > 34 && nx < 66) {
          ny = 42;
          if (!doorSaid.current && !doorBusy.current) {
            doorSaid.current = true;
            doorBusy.current = true;
            setDoorBlocked(true);
            store.setUiLock(true);
            void (async () => {
              await waitDialogue(storyLines.nyxEndingDoorPlayer[lang]);
              await waitDialogue(pack(storyLines.nyxEndingDoorNyx[lang], lang));
              setDoorBlocked(false);
              doorBusy.current = false;
              store.setUiLock(false);
            })();
          }
        }
        const approachingBottomDoor =
          ny >= 82 && alignedWithBottomDoor(nx) && (dy > 0 || (dx !== 0 && !alignedWithBottomDoor(p.x)));
        if (approachingBottomDoor && !doorBusy.current) {
          // Entering sideways along the bottom edge must not pass through the exit either.
          if (!alignedWithBottomDoor(p.x) && p.y >= 82) nx = p.x;
          ny = 82;
          const repeat = bottomDoorSaid.current;
          bottomDoorSaid.current = true;
          doorBusy.current = true;
          bottomDoorBusy.current = true;
          setDoorBlocked(true);
          store.setUiLock(true);
          stick.current = { x: 0, y: 0 };
          const text = repeat
            ? lang === "es"
              ? "Ya te lo dije: no hay salida. Solo yo."
              : "I told you: there's no way out. Only me."
            : lang === "es"
              ? "¿A dónde vas, {player}? Esa puerta no lleva a ningún lado. Estás dentro de un constructo mental… el mío. Aquí te tengo, y aquí te quedas."
              : "Where are you going, {player}? That door leads nowhere. You're inside a mental construct… mine. I have you here, and here you'll stay.";
          void (async () => {
            await waitDialogue(pack([{ speaker: "nyx", portrait: "nyx_succubus", name: nyxDisplayName(), text }], lang));
            const from = posRef.current;
            const next = { x: from.x, y: Math.max(28, from.y - 8) };
            posRef.current = next;
            setPos(next);
            dirRef.current = "up";
            setDir("up");
            setWalking(false);
            bottomDoorWaitRelease.current = true;
            setDoorBlocked(false);
            doorBusy.current = false;
            bottomDoorBusy.current = false;
            store.setUiLock(false);
          })();
        }
        posRef.current = { x: nx, y: ny };
        setPos({ x: nx, y: ny });
      }
      const followDir = dirRef.current;
      const player = posRef.current;
      const tx = player.x + (followDir === "left" ? 6 : followDir === "right" ? -6 : 4);
      const ty = player.y + (followDir === "up" ? 5 : followDir === "down" ? -4 : 0);
      const n = nyxPosRef.current;
      const nextNyx = {
        x: n.x + (tx - n.x) * Math.min(1, dt * 2.2),
        y: n.y + (ty - n.y) * Math.min(1, dt * 2.2),
      };
      nyxPosRef.current = nextNyx;
      setNyxPos(nextNyx);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [phase, lang]);

  const showStick = isTouchUi() && phase === "walk" && canWalk && !doorBlocked;
  // Listen to the shared TouchControls joystick only while the walk phase accepts movement.
  useEffect(() => {
    if (!showStick) {
      stick.current = { x: 0, y: 0 };
      return;
    }
    const off = bus.on("touch", (payload) => {
      const data = payload as { x?: number; y?: number };
      if (typeof data.x === "number") stick.current.x = data.x;
      if (typeof data.y === "number") stick.current.y = data.y;
    });
    return () => {
      off();
      stick.current = { x: 0, y: 0 };
    };
  }, [showStick]);

  const showMap = phase === "map" || phase === "materialize" || phase === "mapTalk" || phase === "walk";
  const showCg = cg !== null && (phase === "cgA" || phase === "cgB" || phase === "cgC" || phase === "cgD" || phase === "final");
  const playerSheet = playerBad || phase === "walk" || phase === "final" || phase === "endcard" ? SHEET.playerBad : SHEET.player;
  const nyxSheet = phase === "walk" || phase === "final" ? SHEET.nyxSuccubus : SHEET.nyxSweet;

  return (
    <div
      className={`nyx-ending${glitch ? ` glitch-${glitch}` : ""}${phase === "blink" ? " black" : ""}${showStick ? " walk-stick" : ""}${dejaVu ? " dejavu" : ""}`}
      data-testid="nyx-ending"
      data-phase={phase}
    >
      {showMap && (
        <div className="nyx-ending-map" data-testid="nyx-ending-map">
          <img className="nyx-ending-bg" src={BG} alt="" draggable={false} />
          <div className="nyx-ending-stage">
            <div
              className="nyx-ending-phone-glow"
              style={{ opacity: phoneGlow * 0.85, left: `${pos.x + 2}%`, top: `${pos.y + 2}%` }}
            />
            {nyxVisible > 0 && phase !== "walk" && (
              <>
                <div className="nyx-ending-particles" aria-hidden>
                  {Array.from({ length: 10 }, (_, i) => (
                    <span key={i} style={{ "--i": i } as CSSProperties} />
                  ))}
                </div>
                <Sprite
                  sheet={SHEET.nyxSweet}
                  dir="down"
                  walking={false}
                  x={58}
                  y={50}
                  opacity={nyxVisible}
                  className="nyx-holo"
                />
              </>
            )}
            {phase === "walk" && (
              <Sprite sheet={nyxSheet} dir={dir} walking={walking} x={nyxPos.x} y={nyxPos.y} className="nyx-follow" />
            )}
            <Sprite
              sheet={playerSheet}
              dir={dir}
              walking={phase === "walk" && walking}
              x={pos.x}
              y={pos.y}
            />
          </div>
          {phase === "walk" && !doorBlocked && (
            <div className={`nyx-ending-hint${isTouchUi() ? " touch-hint" : ""}`}>
              {isTouchUi()
                ? lang === "es" ? "Muévete…" : "Move…"
                : lang === "es" ? "Muévete… (WASD / flechas)" : "Move… (WASD / arrows)"}
            </div>
          )}
        </div>
      )}

      {showCg && (
        <div className={`nyx-ending-cg${glitch ? " shaking" : ""}`} data-testid="nyx-ending-cg" data-cg={cg}>
          <img src={CG[cg!]} alt="" style={{ opacity: cgOpacity }} draggable={false} />
          {/* Blurred fill behind the zoomed CG; portrait mobile only (hidden by default in CSS). */}
          <img className="nyx-ending-cg-back" src={CG[cg!]} alt="" aria-hidden style={{ opacity: cgOpacity }} draggable={false} />
          {glitch > 0 && <div className="nyx-ending-rgb" aria-hidden />}
          {glitch > 0 && <div className="nyx-ending-flicker" aria-hidden />}
        </div>
      )}

      {phase === "endcard" && (
        <div className="nyx-ending-card" data-testid="nyx-ending-card">
          <h2>
            {lang === "es" ? "FINAL DEL JUEGO: Esclavo de la pantalla" : "GAME OVER: Slave to the Screen"}
          </h2>
          <p>
            {lang === "es"
              ? "La fiesta era real. Elegir la pantalla otra vez no lo fue."
              : "The party was real. Choosing the screen again was not."}
          </p>
          {loopEnd ? (
          <button
            type="button"
            className="btn primary"
            data-testid="nyx-ending-wake"
            onClick={onWake}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                if (!e.repeat) onWake?.();
              }
            }}
          >
            {lang === "es" ? "Despertar" : "Wake up"}
          </button>
          ) : (
          <>
          <button
            type="button"
            className="btn primary"
            data-testid="nyx-ending-title"
            onClick={onTitle}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                if (!e.repeat) onTitle();
              }
            }}
          >
            {lang === "es" ? "Volver al título" : "Back to title"}
          </button>
          <button
            type="button"
            className="btn"
            data-testid="nyx-ending-rave"
            onClick={onRave}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                if (!e.repeat) onRave();
              }
            }}
          >
            {lang === "es" ? "Respirar de nuevo" : "Breathe again"}
          </button>
          </>
          )}
        </div>
      )}
    </div>
  );
}
