import { useEffect, useRef, useState } from "react";
import { store } from "../state/store";
import { isPortraitMobile } from "./isPortraitMobile";

const PAD_GLYPH = { dl: "↙", ul: "↖", c: "◯", ur: "↗", dr: "↘" } as const;

const LANES = [
  { key: "z", dir: "dl", color: "#ff3d55" },
  { key: "q", dir: "ul", color: "#ff3d55" },
  { key: "s", dir: "c", color: "#ffe14a" },
  { key: "e", dir: "ur", color: "#ff3d55" },
  { key: "c", dir: "dr", color: "#ff3d55" },
] as const;

type Judgment = "PERFECT" | "GREAT" | "GOOD" | "BAD" | "MISS";

interface Note {
  lane: number;
  time: number;
  hold: number;
  hit: boolean;
  holding: boolean;
  missed: boolean;
}

interface Burst {
  lane: number;
  born: number;
  color: string;
}

const BPM = 120;
const BEAT = 60 / BPM;
const LEAD = 2.4;
const SONG = 40;

function chart(): Note[] {
  const notes: Note[] = [];
  const pattern = [2, 0, 4, 1, 3, 2, 0, 1, 4, 3, 2, 4, 0, 3, 1, 2];
  for (let beat = 0; beat < 68; beat += 1) {
    const time = LEAD + beat * BEAT;
    if (time > SONG - 1.2) break;
    const lane = pattern[beat % pattern.length];
    const hold = beat % 8 === 4 ? BEAT * 1.5 : 0;
    notes.push({ lane, time, hold, hit: false, holding: false, missed: false });
    if (beat % 4 === 2) {
      const other = pattern[(beat + 3) % pattern.length];
      if (other !== lane) notes.push({ lane: other, time, hold: 0, hit: false, holding: false, missed: false });
    }
  }
  return notes;
}

function gradeFor(score: number): string {
  if (score >= 990000) return "SSS";
  if (score >= 980000) return "SS";
  if (score >= 970000) return "S";
  if (score >= 950000) return "AAA";
  if (score >= 900000) return "AA";
  if (score >= 750000) return "A";
  if (score >= 700000) return "B";
  if (score >= 600000) return "C";
  if (score >= 450000) return "D";
  return "F";
}

function judge(delta: number): Judgment | null {
  const ms = Math.abs(delta) * 1000;
  if (ms <= 80) return "PERFECT";
  if (ms <= 130) return "GREAT";
  if (ms <= 180) return "GOOD";
  if (ms <= 230) return "BAD";
  return null;
}

function drawArrow(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, dir: string, fill: string, stroke: string, line: number) {
  ctx.save();
  ctx.translate(x, y);
  if (dir === "c") {
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = line;
    ctx.strokeStyle = stroke;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = stroke;
    ctx.fill();
    ctx.restore();
    return;
  }
  const tip = dir === "ul" ? [-0.34, -0.34] : dir === "ur" ? [0.34, -0.34] : dir === "dl" ? [-0.34, 0.34] : [0.34, 0.34];
  const side = dir === "ul" || dir === "dr" ? [0.16, -0.16] : [0.16, 0.16];
  const point = (along: number, across: number) => [
    (tip[0] * along + side[0] * across) * size,
    (tip[1] * along + side[1] * across) * size,
  ];
  const corners = [
    point(1, 0),
    point(0.15, 1),
    point(0.15, 0.38),
    point(-0.85, 0.38),
    point(-0.85, -0.38),
    point(0.15, -0.38),
    point(0.15, -1),
  ];
  ctx.beginPath();
  corners.forEach(([px, py], index) => (index === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = line;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

export function PumpGame({ onDone }: { onDone: () => void }) {
  const lang = store.data.lang;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padsRef = useRef<HTMLDivElement>(null);
  const notes = useRef(chart());
  const held = useRef(new Set<number>());
  const score = useRef(0);
  const combo = useRef(0);
  const maxCombo = useRef(0);
  const life = useRef(0.62);
  const counts = useRef({ PERFECT: 0, GREAT: 0, GOOD: 0, BAD: 0, MISS: 0 });
  const judgment = useRef("");
  const bursts = useRef<Burst[]>([]);
  const finished = useRef(false);
  const [hud, setHud] = useState({ score: 0, combo: 0, judgment: "" });
  const [result, setResult] = useState<{ score: number; grade: string; maxCombo: number } | null>(null);
  const pressRef = useRef<(lane: number) => void>(() => undefined);
  const releaseRef = useRef<(lane: number) => void>(() => undefined);

  const apply = (kind: Judgment) => {
    counts.current[kind] += 1;
    judgment.current = kind;
    if (kind === "PERFECT" || kind === "GREAT") {
      combo.current += 1;
      maxCombo.current = Math.max(maxCombo.current, combo.current);
      life.current = Math.min(1, life.current + (kind === "PERFECT" ? 0.03 : 0.018));
    } else if (kind === "GOOD") {
      life.current = Math.min(1, life.current + 0.006);
    } else {
      combo.current = 0;
      life.current = Math.max(0, life.current - (kind === "BAD" ? 0.045 : 0.075));
    }
    const total = Math.max(1, notes.current.length);
    const accuracy =
      (counts.current.PERFECT + counts.current.GREAT * 0.6 + counts.current.GOOD * 0.2 + counts.current.BAD * 0.1) / total;
    score.current = Math.round(accuracy * 995000 + (maxCombo.current / total) * 5000);
    setHud({ score: score.current, combo: combo.current, judgment: judgment.current });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const playerSheet = new Image();
    const girlSheet = new Image();
    playerSheet.src = "./game/chars/player.png";
    girlSheet.src = "./assets/sprites_clean/chica_rescatista_sheet.png";

    const audio = new AudioContext();
    if (!store.data.muted) void audio.resume();
    const startAt = audio.currentTime + 0.08;
    let nextBeat = 0;
    let frame = 0;
    let layout = { left: 0, top: 0, width: 0, lane: 0, receptor: 0, size: 0 };

    const songTime = () => audio.currentTime - startAt;

    const tone = (time: number, freq: number, duration: number, gain: number, type: OscillatorType) => {
      if (store.data.muted) return;
      const osc = audio.createOscillator();
      const amp = audio.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      amp.gain.setValueAtTime(gain, time);
      amp.gain.exponentialRampToValueAtTime(0.001, time + duration);
      osc.connect(amp).connect(audio.destination);
      osc.start(time);
      osc.stop(time + duration);
    };

    const press = (lane: number) => {
      if (finished.current) return;
      held.current.add(lane);
      const now = songTime();
      const note = notes.current
        .filter((item) => !item.hit && !item.missed && item.lane === lane)
        .sort((a, b) => Math.abs(a.time - now) - Math.abs(b.time - now))[0];
      if (!note) return;
      const kind = judge(now - note.time);
      if (!kind) return;
      bursts.current.push({ lane, born: now, color: kind === "BAD" ? "#ff9a3d" : "#fff6a8" });
      if (note.hold > 0 && kind !== "BAD") {
        note.holding = true;
        apply(kind);
        return;
      }
      note.hit = true;
      apply(kind);
    };
    const release = (lane: number) => {
      held.current.delete(lane);
      const now = songTime();
      notes.current.forEach((note) => {
        if (!note.holding || note.lane !== lane) return;
        note.holding = false;
        note.hit = true;
        apply(now + 0.08 < note.time + note.hold ? "MISS" : "PERFECT");
      });
    };
    pressRef.current = press;
    releaseRef.current = release;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const drawDancer = (sheet: HTMLImageElement, x: number, y: number, scale: number, frameIndex: number, frames: number, fw: number, fh: number) => {
      if (!sheet.complete || !sheet.naturalWidth) return;
      const col = frameIndex % frames;
      ctx.drawImage(sheet, col * fw, 0, fw, fh, x - (fw * scale) / 2, y - fh * scale, fw * scale, fh * scale);
    };

    const draw = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const now = songTime();
      const beatPulse = Math.max(0, 1 - ((now / BEAT) % 1) * 3);
      ctx.imageSmoothingEnabled = false;
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, "#12081c");
      sky.addColorStop(1, "#05060d");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      for (let i = 0; i < 8; i += 1) {
        const gx = ((i * 173 + now * 40) % (width + 80)) - 40;
        ctx.strokeStyle = i % 2 ? "rgba(255, 61, 140, 0.18)" : "rgba(80, 240, 255, 0.16)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx + 80, height);
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(255, 70, 160, ${0.05 + beatPulse * 0.08})`;
      ctx.fillRect(0, 0, width, height);

      while (nextBeat * BEAT < now + 0.12 && nextBeat * BEAT < SONG) {
        const at = startAt + nextBeat * BEAT;
        tone(at, nextBeat % 4 === 0 ? 98 : 73, 0.09, 0.06, "square");
        tone(at, [262, 330, 392, 494][nextBeat % 4], 0.14, 0.04, "triangle");
        if (nextBeat % 2 === 0) tone(at, 880, 0.04, 0.02, "square");
        nextBeat += 1;
      }

      const mobile = width < 760;
      const fieldW = Math.min(mobile ? width - 88 : 460, width * (mobile ? 0.72 : 0.42));
      const portrait = isPortraitMobile();
      // Portrait: end the note highway above the thumb pads.
      const padsTop = portrait ? padsRef.current?.getBoundingClientRect().top : undefined;
      const fieldH = padsTop ? padsTop - 72 - 8 : Math.min(height - (mobile ? 176 : 132), height * 0.74);
      const fieldX = (width - fieldW) / 2;
      const fieldY = mobile ? 72 : 64;
      const laneW = fieldW / 5;
      const size = Math.min(laneW * 0.78, mobile ? 54 : 68);
      const receptorY = fieldY + size * 0.7;
      layout = { left: fieldX, top: fieldY, width: fieldW, lane: laneW, receptor: receptorY, size };

      const dancerScale = mobile ? 0.42 : 0.62;
      const danceFrame = Math.floor(Math.max(0, now) / (BEAT / 2)) % 3;
      const bob = Math.sin(Math.max(0, now) * Math.PI * 2 / BEAT) * (mobile ? 4 : 8);
      const dancerY = fieldY + fieldH * 0.78 + bob;
      drawDancer(playerSheet, Math.max(42, fieldX - (mobile ? 28 : 96)), dancerY, mobile ? 0.34 : dancerScale, danceFrame, 3, 168, 244);
      drawDancer(girlSheet, Math.min(width - 42, fieldX + fieldW + (mobile ? 28 : 96)), dancerY - bob * 2, mobile ? 1.35 : 2.4, danceFrame, 3, 64, 64);

      ctx.fillStyle = "rgba(6, 8, 18, 0.82)";
      ctx.fillRect(fieldX, fieldY, fieldW, fieldH);
      ctx.strokeStyle = `rgba(90, 240, 255, ${0.55 + beatPulse * 0.4})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(fieldX, fieldY, fieldW, fieldH);
      for (let lane = 1; lane < 5; lane += 1) {
        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.beginPath();
        ctx.moveTo(fieldX + lane * laneW, fieldY);
        ctx.lineTo(fieldX + lane * laneW, fieldY + fieldH);
        ctx.stroke();
      }

      const speed = (fieldH - size) / 1.35;
      LANES.forEach((lane, index) => {
        const x = fieldX + laneW * index + laneW / 2;
        const lit = held.current.has(index);
        drawArrow(ctx, x, receptorY, size, lane.dir, lit ? lane.color : "rgba(8,10,18,0.2)", lane.color, lit ? 5 : 3);
      });

      notes.current.forEach((note) => {
        if (note.hit) return;
        const lane = LANES[note.lane];
        const x = fieldX + laneW * note.lane + laneW / 2;
        const y = receptorY + (note.time - now) * speed;
        if (note.hold > 0) {
          const tail = Math.min(fieldY + fieldH - 4, receptorY + (note.time + note.hold - now) * speed);
          const head = Math.max(fieldY + 4, Math.min(fieldY + fieldH - 4, y));
          ctx.fillStyle = note.holding ? "#fff4a8" : lane.color;
          ctx.fillRect(x - size * 0.055, Math.min(head, tail), size * 0.11, Math.abs(tail - head));
        }
        if (y > fieldY + size * 0.2 && y < fieldY + fieldH - size * 0.15) {
          drawArrow(ctx, x, y, size, lane.dir, note.holding ? "#fff4a8" : lane.color, "#1a1020", 3);
        }
        if (!note.holding && !note.missed && now - note.time > 0.23) {
          note.missed = true;
          apply("MISS");
        }
        if (note.holding && now >= note.time + note.hold) {
          note.holding = false;
          note.hit = true;
          apply(held.current.has(note.lane) ? "PERFECT" : "GOOD");
        }
      });

      bursts.current = bursts.current.filter((burst) => now - burst.born < 0.28);
      bursts.current.forEach((burst) => {
        const age = (now - burst.born) / 0.28;
        const x = fieldX + laneW * burst.lane + laneW / 2;
        ctx.strokeStyle = burst.color;
        ctx.globalAlpha = 1 - age;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, receptorY, size * (0.4 + age * 0.7), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      });

      ctx.fillStyle = "#f4fbff";
      ctx.font = `700 ${mobile ? 16 : 20}px monospace`;
      ctx.textAlign = "left";
      ctx.fillText("PUMP", 16, 28);
      ctx.textAlign = "right";
      ctx.fillText(score.current.toString().padStart(7, "0"), width - 16, 28);
      const gaugeX = 16;
      const gaugeW = width - 32;
      ctx.fillStyle = "#1a2230";
      ctx.fillRect(gaugeX, 40, gaugeW, 12);
      ctx.fillStyle = life.current > 0.3 ? "#5dffb0" : "#ff5d73";
      ctx.fillRect(gaugeX, 40, gaugeW * life.current, 12);
      ctx.strokeStyle = "#7af7ff";
      ctx.strokeRect(gaugeX, 40, gaugeW, 12);

      if (judgment.current) {
        ctx.textAlign = "center";
        ctx.fillStyle = judgment.current === "MISS" || judgment.current === "BAD" ? "#ff6b7d" : "#ffe14a";
        ctx.font = `700 ${mobile ? 22 : 28}px monospace`;
        ctx.fillText(judgment.current, width / 2, fieldY + fieldH * 0.55);
      }
      if (combo.current > 3) {
        ctx.fillStyle = "#ffffff";
        ctx.font = `700 ${mobile ? 18 : 24}px monospace`;
        ctx.fillText(`${combo.current} COMBO`, width / 2, fieldY + fieldH * 0.55 + 28);
      }
      if (now < LEAD) {
        ctx.fillStyle = "#ffffff";
        ctx.font = `700 ${mobile ? 42 : 56}px monospace`;
        ctx.fillText(String(Math.max(1, Math.ceil(LEAD - now))), width / 2, height / 2);
      }

      ctx.textAlign = "center";
      ctx.fillStyle = "#d7fbff";
      ctx.font = `${mobile ? 12 : 14}px monospace`;
      const keysHint = portrait ? "" : "Z Q S E C   ·   ";
      const help = keysHint + (lang === "es" ? "mantén las notas largas" : "hold the long notes");
      ctx.fillText(help, width / 2, height - 6);

      if (now >= SONG && !finished.current) {
        finished.current = true;
        setResult({ score: score.current, grade: gradeFor(score.current), maxCombo: maxCombo.current });
        return;
      }
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);

    const laneAt = (clientX: number) => {
      if (clientX < layout.left || clientX > layout.left + layout.width) return -1;
      return Math.max(0, Math.min(4, Math.floor((clientX - layout.left) / layout.lane)));
    };
    const onPointer = (event: PointerEvent) => {
      const lane = laneAt(event.clientX);
      if (lane < 0) return;
      event.preventDefault();
      if (event.type === "pointerdown") press(lane);
      else release(lane);
    };
    canvas.addEventListener("pointerdown", onPointer);
    canvas.addEventListener("pointerup", onPointer);
    canvas.addEventListener("pointercancel", onPointer);

    const onKey = (event: KeyboardEvent) => {
      const lane = LANES.findIndex((item) => item.key === event.key.toLowerCase());
      if (lane < 0) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.type === "keydown" && !event.repeat) press(lane);
      if (event.type === "keyup") release(lane);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      canvas.removeEventListener("pointerdown", onPointer);
      canvas.removeEventListener("pointerup", onPointer);
      canvas.removeEventListener("pointercancel", onPointer);
      void audio.close();
    };
  }, [lang]);

  return (
    <div className="story-pump" data-testid="pump-game">
      <canvas ref={canvasRef} data-testid="pump-canvas" />
      <span className="sr-only" data-testid="pump-score">{hud.score}</span>
      <span className="sr-only" data-testid="pump-judgment">{hud.judgment}</span>
      <span className="sr-only" data-testid="pump-combo">{hud.combo}</span>
      <div className="pump-pads" ref={padsRef} aria-hidden="true">
        {LANES.map((lane, index) => (
          <button
            key={lane.key}
            type="button"
            className={`pump-pad pump-pad-${lane.dir}`}
            data-testid={`pump-pad-${lane.key}`}
            onPointerDown={(event) => {
              event.preventDefault();
              pressRef.current(index);
            }}
            onPointerUp={() => releaseRef.current(index)}
            onPointerCancel={() => releaseRef.current(index)}
            onLostPointerCapture={() => releaseRef.current(index)}
            onContextMenu={(event) => event.preventDefault()}
          >
            {isPortraitMobile() ? PAD_GLYPH[lane.dir] : lane.key.toUpperCase()}
          </button>
        ))}
      </div>
      {result && (
        <div className="pump-result" data-testid="pump-result">
          <strong>{result.grade}</strong>
          <span>{result.score.toString().padStart(7, "0")}</span>
          <span>{lang === "es" ? `Combo máximo ${result.maxCombo}` : `Max combo ${result.maxCombo}`}</span>
          <button type="button" className="btn primary" data-testid="pump-continue" onClick={onDone}>
            {lang === "es" ? "Seguir la cita" : "Continue the date"}
          </button>
        </div>
      )}
    </div>
  );
}
