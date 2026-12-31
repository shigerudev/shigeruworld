import { useEffect, useMemo, useState } from "react";
import { actorScale, type SpriteDir } from "../game/sprites";
import { store } from "../state/store";

const W = 1536;
const H = 1024;
const BG = "./__cursor/assets/bg_prologue_apartment_night_nophone.png";
const ADULT = 64 * actorScale("player", true);
const GIRL_X = 768 - 60;
const PLAYER_X = 768 + 60;
const PAIR_Y = 620;

type Point = { x: number; y: number };
type PetId = "koda" | "nube" | "chispita";
type Pet = Point & { id: PetId; dir: SpriteDir; path: Point[]; wait: number; speed: number; elapsed: number };

// Furniture footprints in the 1536 × 1024 apartment image.
const FURNITURE: Array<[number, number, number, number]> = [
  [38, 250, 310, 668],    // bed
  [284, 202, 410, 464],   // lamp and nightstand
  [30, 626, 190, 824],    // chair
  [18, 798, 166, 970],    // plant
  [1200, 195, 1472, 426], // upper boxes
  [1245, 392, 1495, 624], // open box
  [1305, 700, 1495, 945], // lower boxes
  [650, 902, 892, 1024],  // doorway
  [GIRL_X - 60, PAIR_Y - 170, PLAYER_X + 60, PAIR_Y + 12], // the two people
];

function walkable(x: number, y: number): boolean {
  if (x < 130 || x > 1406 || y < 420 || y > 956) return false;
  // Keep the pet's body, as well as its feet, clear of furniture and the couple.
  const left = x - 38, right = x + 38, top = y - 72, bottom = y + 5;
  return !FURNITURE.some(([x1, y1, x2, y2]) => left < x2 && right > x1 && top < y2 && bottom > y1);
}

const CELL = 32;
const COLS = W / CELL;
const ROWS = H / CELL;

function clearLine(a: Point, b: Point): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!walkable(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
  }
  return true;
}

function findPath(a: Point, b: Point): Point[] {
  if (clearLine(a, b)) return [b];
  const start = Math.floor(a.y / CELL) * COLS + Math.floor(a.x / CELL);
  const end = Math.floor(b.y / CELL) * COLS + Math.floor(b.x / CELL);
  const center = (i: number): Point => ({ x: (i % COLS) * CELL + CELL / 2, y: Math.floor(i / CELL) * CELL + CELL / 2 });
  const prev = new Map<number, number>([[start, -1]]);
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    const cur = queue[q];
    if (cur === end) break;
    const cx = cur % COLS, cy = Math.floor(cur / COLS);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const next = ny * COLS + nx;
      if (prev.has(next)) continue;
      const from = cur === start ? a : center(cur);
      if (!clearLine(from, center(next))) continue;
      prev.set(next, cur);
      queue.push(next);
    }
  }
  if (!prev.has(end)) return [];
  const raw: Point[] = [b];
  for (let i = end; i !== -1; i = prev.get(i)!) {
    raw.unshift(center(i));
    if (i === start) break;
  }
  const path: Point[] = [];
  let current = a;
  let index = 0;
  while (index < raw.length) {
    let far = raw.length - 1;
    while (far > index && !clearLine(current, raw[far])) far--;
    if (!clearLine(current, raw[far])) return [];
    path.push(raw[far]);
    current = raw[far];
    index = far + 1;
  }
  return path;
}

const BASE: Record<SpriteDir, number> = { down: 0, up: 3, left: 6, right: 9 };

function visibleRatio(w: number, h: number): number {
  return h < 500 && w > h ? 0.48 : 0.78;
}

function petFrame(p: Pet): number {
  const dir = p.id === "koda" && (p.dir === "left" || p.dir === "right")
    ? (p.dir === "left" ? "right" : "left")
    : p.dir;
  const base = BASE[dir];
  if (!p.path.length) return base;
  const step = Math.floor(p.elapsed / 0.14) % 4;
  return base + [1, 0, 2, 0][step];
}

export function HappyApartment({ player, girl, kissing = false }: { player: string; girl: string; kissing?: boolean }) {
  const [kissTime, setKissTime] = useState(-1);

  useEffect(() => {
    const image = new Image();
    image.src = "./assets/sprites_clean/cheek_kiss_sheet.png";
  }, []);

  useEffect(() => {
    if (!kissing) {
      setKissTime(-1);
      return;
    }
    const start = performance.now();
    setKissTime(0);
    let raf = 0;
    const tick = () => {
      setKissTime(performance.now() - start);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [kissing]);


  const [view, setView] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const container = useState(() => ({ current: null as HTMLDivElement | null }))[0];

  useEffect(() => {
    const sync = () => {
      const el = container.current;
      const w = el?.clientWidth || window.innerWidth;
      const h = el?.clientHeight || window.innerHeight;
      setView((old) => old.w === w && old.h === h ? old : { w, h });
    };
    sync();
    const observer = new ResizeObserver(sync);
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, [container]);

  const camera = useMemo(() => {
    const { w, h } = view;
    const portrait = h > w;
    const cover = Math.max(w / W, h / H);
    const scale = cover * (portrait ? 1 : w / h > 2 ? 1.12 : 1.3);
    const x = Math.min(0, Math.max(w - W * scale, w / 2 - 768 * scale));
    const focusY = !portrait && h < 500 ? 0.30 : 0.47;
    const y = Math.min(0, Math.max(h - H * scale, h * focusY - (PAIR_Y - 84) * scale));
    return { scale, x, y, portrait, left: -x / scale, right: (w - x) / scale, top: -y / scale, bottom: (h - y) / scale };
  }, [view]);

  const initialPortrait = view.h > view.w;
  const [pets] = useState<Pet[]>(() => initialPortrait ? [
    { id: "koda", x: 650, y: 435, dir: "right", path: [], wait: 0.4, speed: 105, elapsed: 0 },
    { id: "nube", x: 680, y: 760, dir: "down", path: [], wait: 0.8, speed: 95, elapsed: 0 },
    { id: "chispita", x: 880, y: 850, dir: "left", path: [], wait: 0.2, speed: 115, elapsed: 0 },
  ] : [
    { id: "koda", x: 510, y: 480, dir: "right", path: [], wait: 0.4, speed: 105, elapsed: 0 },
    { id: "nube", x: 610, y: 790, dir: "down", path: [], wait: 0.8, speed: 95, elapsed: 0 },
    { id: "chispita", x: 1040, y: 720, dir: "left", path: [], wait: 0.2, speed: 115, elapsed: 0 },
  ]);
  const [, setFrame] = useState(0);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      for (const p of pets) {
        p.elapsed += dt;
        if (!p.path.length) {
          p.wait -= dt;
          if (p.wait > 0) continue;
          for (let attempt = 0; attempt < 40; attempt++) {
            const local = camera.portrait;
            const minX = local ? camera.left + 65 : 130;
            const maxX = local ? camera.right - 65 : 1406;
            const minY = Math.max(420, camera.top + 115);
            const maxY = Math.min(956, camera.top + view.h / camera.scale * (visibleRatio(view.w, view.h)));
            const target = { x: minX + Math.random() * (maxX - minX), y: minY + Math.random() * Math.max(0, maxY - minY) };
            if (!walkable(target.x, target.y) || Math.hypot(target.x - p.x, target.y - p.y) < 120) continue;
            if (pets.some((o) => {
              if (o === p) return false;
              const dest = o.path.length ? o.path[o.path.length - 1] : o;
              return Math.hypot(dest.x - target.x, dest.y - target.y) < 120;
            })) continue;
            const path = findPath(p, target);
            if (path.length) { p.path = path; break; }
          }
          if (!p.path.length) p.wait = 0.5;
          continue;
        }
        const target = p.path[0];
        const dx = target.x - p.x, dy = target.y - p.y;
        const dist = Math.hypot(dx, dy);
        const move = p.speed * dt;
        if (dist > 0.01) {
          if (Math.abs(dx) >= Math.abs(dy)) p.dir = dx < 0 ? "left" : "right";
          else if (p.id !== "koda") p.dir = dy < 0 ? "up" : "down";
        }
        const nx = dist <= move ? target.x : p.x + dx / dist * move;
        const ny = dist <= move ? target.y : p.y + dy / dist * move;
        if (!walkable(nx, ny)) {
          p.path = [];
          p.wait = 0.3;
          continue;
        }
        p.x = nx;
        p.y = ny;
        if (dist <= move) {
          p.path.shift();
          if (!p.path.length) p.wait = 0.5 + Math.random() * 1.4;
        }
      }
      setFrame((f) => (f + 1) % 100000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pets, camera, view]);

  // Real-world pets only make animal sounds.
  useEffect(() => {
    const audio: HTMLAudioElement[] = [];
    let ctx: AudioContext | null = null;
    const timers: number[] = [];
    let turn = 0;
    const play = (id: PetId) => {
      if (store.data.muted) return;
      if (id === "koda") {
        try {
          ctx ??= new AudioContext();
          void ctx.resume().catch(() => undefined);
          const start = ctx.currentTime;
          [0, 0.13, 0.27].forEach((offset, i) => {
            if (!ctx) return;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(1900 + i * 170, start + offset);
            osc.frequency.exponentialRampToValueAtTime(2900 + i * 100, start + offset + 0.08);
            gain.gain.setValueAtTime(0.0001, start + offset);
            gain.gain.exponentialRampToValueAtTime(0.055, start + offset + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.1);
            osc.connect(gain).connect(ctx.destination);
            osc.start(start + offset);
            osc.stop(start + offset + 0.11);
          });
        } catch { /* audio unavailable */ }
        return;
      }
      const sound = new Audio(id === "nube" ? "./assets/audio/sfx_meow.ogg" : "./assets/audio/sfx_bark.ogg");
      sound.volume = 0.45;
      audio.push(sound);
      void sound.play().catch(() => undefined);
    };
    const order: PetId[] = ["koda", "nube", "chispita"];
    order.forEach((id, i) => timers.push(window.setTimeout(() => play(id), 1100 + i * 1050)));
    const interval = window.setInterval(() => play(order[turn++ % order.length]), 4500);
    const unsubscribe = store.subscribe(() => {
      if (!store.data.muted) return;
      audio.forEach((a) => a.pause());
      if (ctx) void ctx.suspend().catch(() => undefined);
    });
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearInterval(interval);
      audio.forEach((a) => a.pause());
      unsubscribe();
      if (ctx) void ctx.close().catch(() => undefined);
    };
  }, []);

  const sprite = (file: string, x: number, y: number, size: number, frame: number, testId: string, label?: string) => (
    <div
      key={testId}
      className={`happy-scene-actor happy-scene-${testId}`}
      data-testid={`happy-${testId}`}
      data-x={Math.round(x)}
      data-y={Math.round(y)}
      data-frame={frame}
      style={{ left: x, top: y, width: size, height: size, zIndex: Math.round(y) }}
    >
      <div
        className="happy-scene-sprite"
        style={{ backgroundImage: `url("./assets/sprites_clean/${file}_sheet.png")`, backgroundPosition: `${-frame * size}px 0`, backgroundSize: `auto ${size}px` }}
        aria-hidden
      />
      {label && <span className="happy-scene-label" style={{ fontSize: Math.max(12, 14 / camera.scale), top: -4 / camera.scale }}>{label}</span>}
    </div>
  );

  return (
    <div
      ref={(el) => { container.current = el; }}
      className="happy-scene-camera"
      style={{ pointerEvents: "none" }}
    >
      <div className="happy-scene-world" style={{ width: W, height: H, transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})` }}>
        <img className="happy-scene-bg" src={BG} alt="" draggable={false} />
        <div className="happy-apartment-warmth" />
        {kissing && kissTime >= 750 ? (
          <div
            className="happy-scene-actor happy-kiss"
            data-testid="happy-kiss"
            data-frame={kissTime < 1150 ? 1 : kissTime < 1550 ? 2 : 3}
            style={{
              left: 768,
              top: PAIR_Y,
              width: ADULT,
              height: ADULT,
              zIndex: PAIR_Y + 4,
            }}
          >
            <div
              className="happy-kiss-sprite"
              style={{
                width: ADULT * 2,
                height: ADULT,
                left: ADULT * (0.5 - 75.5 / 64),
                backgroundImage: 'url("./assets/sprites_clean/cheek_kiss_sheet.png")',
                backgroundPosition: `${-(kissTime < 1150 ? 1 : kissTime < 1550 ? 2 : 3) * ADULT * 2}px 0`,
                backgroundSize: `${ADULT * 8}px ${ADULT}px`,
              }}
              aria-hidden
            />
            {kissTime >= 1550 && (
              <div className="happy-kiss-hearts" data-testid="happy-kiss-hearts" aria-hidden>
                <svg className="happy-kiss-heart" viewBox="0 0 11 10" shapeRendering="crispEdges">
                  <path fill="#ff4fb8" d="M2 1h3v1h1V1h3v1h2v3H10v1H9v1H8v1H7v1H4V8H3V7H2V6H1V5H0V2h2z" />
                  <path fill="#fff" d="M2 2h2v1H3v1H2z" />
                </svg>
                <svg className="happy-kiss-heart small" viewBox="0 0 11 10" shapeRendering="crispEdges">
                  <path fill="#ff9ed8" d="M2 1h3v1h1V1h3v1h2v3H10v1H9v1H8v1H7v1H4V8H3V7H2V6H1V5H0V2h2z" />
                </svg>
                <i className="happy-kiss-sparkle" />
              </div>
            )}
          </div>
        ) : (
          <>
            {sprite(
              "chica_rescatista",
              GIRL_X + (kissing && kissTime >= 0 && kissTime < 750 ? 30 * (kissTime / 750) : 0),
              PAIR_Y,
              ADULT,
              kissing && kissTime >= 0 && kissTime < 750 ? [10, 9, 11, 9][Math.floor(kissTime / 130) % 4] : 9,
              "girl",
              kissing ? undefined : girl,
            )}
            {sprite("player", PLAYER_X, PAIR_Y, ADULT, 6, "player", kissing ? undefined : player)}
          </>
        )}
        {pets.map((p) => sprite(p.id, p.x, p.y, 64 * actorScale(p.id, true), petFrame(p), p.id))}
      </div>
    </div>
  );
}
