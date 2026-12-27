import { useEffect, useRef, useState } from "react";
import { store } from "../state/store";

const LANES = [
  { id: 0, key: "q", label: "Q", arrow: "↖", x: 0.22, y: 0.22 },
  { id: 1, key: "e", label: "E", arrow: "↗", x: 0.78, y: 0.22 },
  { id: 2, key: "s", label: "S", arrow: "●", x: 0.5, y: 0.5 },
  { id: 3, key: "z", label: "Z", arrow: "↙", x: 0.22, y: 0.78 },
  { id: 4, key: "c", label: "C", arrow: "↘", x: 0.78, y: 0.78 },
] as const;

type Judgment = "PERFECT" | "GREAT" | "GOOD" | "BAD" | "MISS";

interface Note {
  id: number;
  lane: number;
  time: number;
  hold: number;
  hit: boolean;
  holding: boolean;
  missed: boolean;
}

interface Hud {
  score: number;
  combo: number;
  life: number;
  judgment: string;
  progress: number;
}

const BPM = 112;
const BEAT = 60 / BPM;
const SONG = 42;
const SCROLL = 1.55;

function chart(): Note[] {
  const notes: Note[] = [];
  let id = 0;
  const pattern = [0, 2, 1, 2, 3, 2, 4, 0, 1, 3, 4, 2, 0, 4, 1, 3];
  for (let beat = 4; beat < SONG / BEAT - 2; beat += 1) {
    const time = beat * BEAT;
    const lane = pattern[beat % pattern.length];
    const hold = beat % 8 === 0 ? BEAT * 1.5 : 0;
    notes.push({ id: id++, lane, time, hold, hit: false, holding: false, missed: false });
    if (beat % 4 === 2) {
      const other = pattern[(beat + 5) % pattern.length];
      if (other !== lane) notes.push({ id: id++, lane: other, time, hold: 0, hit: false, holding: false, missed: false });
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
  if (ms <= 70) return "PERFECT";
  if (ms <= 120) return "GREAT";
  if (ms <= 170) return "GOOD";
  if (ms <= 220) return "BAD";
  return null;
}

export function PumpGame({ onDone }: { onDone: () => void }) {
  const lang = store.data.lang;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const notes = useRef(chart());
  const held = useRef(new Set<number>());
  const started = useRef(0);
  const score = useRef(0);
  const combo = useRef(0);
  const maxCombo = useRef(0);
  const life = useRef(0.55);
  const counts = useRef({ PERFECT: 0, GREAT: 0, GOOD: 0, BAD: 0, MISS: 0 });
  const judgment = useRef("");
  const audio = useRef<AudioContext | null>(null);
  const finished = useRef(false);
  const [hud, setHud] = useState<Hud>({ score: 0, combo: 0, life: 0.55, judgment: "", progress: 0 });
  const [result, setResult] = useState<{ score: number; grade: string; maxCombo: number } | null>(null);

  const publish = (progress: number) => {
    setHud({ score: score.current, combo: combo.current, life: life.current, judgment: judgment.current, progress });
  };

  const apply = (kind: Judgment) => {
    counts.current[kind] += 1;
    judgment.current = kind;
    if (kind === "PERFECT" || kind === "GREAT") {
      combo.current += 1;
      maxCombo.current = Math.max(maxCombo.current, combo.current);
      life.current = Math.min(1, life.current + (kind === "PERFECT" ? 0.035 : 0.02));
    } else if (kind === "GOOD") {
      life.current = Math.min(1, life.current + 0.008);
    } else {
      combo.current = 0;
      life.current = Math.max(0, life.current - (kind === "BAD" ? 0.04 : 0.07));
    }
    const total = Math.max(1, notes.current.length);
    const accuracy =
      (counts.current.PERFECT * 1 + counts.current.GREAT * 0.6 + counts.current.GOOD * 0.2 + counts.current.BAD * 0.1) / total;
    score.current = Math.round(accuracy * 995000 + (maxCombo.current / total) * 5000);
  };

  const press = (lane: number) => {
    if (finished.current || result) return;
    held.current.add(lane);
    const now = (performance.now() - started.current) / 1000;
    const note = notes.current
      .filter((item) => !item.hit && !item.missed && item.lane === lane)
      .sort((a, b) => Math.abs(a.time - now) - Math.abs(b.time - now))[0];
    if (!note) return;
    const kind = judge(now - note.time);
    if (!kind) return;
    if (note.hold > 0 && (kind === "PERFECT" || kind === "GREAT" || kind === "GOOD")) {
      note.holding = true;
      apply(kind);
      return;
    }
    note.hit = true;
    apply(kind);
  };

  const release = (lane: number) => {
    held.current.delete(lane);
    const now = (performance.now() - started.current) / 1000;
    notes.current.forEach((note) => {
      if (!note.holding || note.lane !== lane) return;
      note.holding = false;
      note.hit = true;
      if (now + 0.08 < note.time + note.hold) apply("MISS");
      else apply("PERFECT");
    });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    started.current = performance.now();
    const context = new AudioContext();
    audio.current = context;
    if (!store.data.muted) void context.resume();
    let nextBeat = 0;
    let frame = 0;

    const beep = (time: number, freq: number, duration: number, gain: number) => {
      if (store.data.muted) return;
      const osc = context.createOscillator();
      const amp = context.createGain();
      osc.type = "square";
      osc.frequency.value = freq;
      amp.gain.setValueAtTime(gain, time);
      amp.gain.exponentialRampToValueAtTime(0.001, time + duration);
      osc.connect(amp).connect(context.destination);
      osc.start(time);
      osc.stop(time + duration);
    };

    const draw = () => {
      const now = (performance.now() - started.current) / 1000;
      const width = canvas.width;
      const height = canvas.height;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#070812";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#12182a";
      ctx.fillRect(36, 24, width - 72, height - 48);

      while (nextBeat * BEAT < now + 0.05 && nextBeat * BEAT < SONG) {
        const t = context.currentTime + Math.max(0, nextBeat * BEAT - now);
        beep(t, nextBeat % 4 === 0 ? 110 : 82, 0.08, 0.05);
        beep(t, [262, 330, 392, 330][nextBeat % 4], 0.12, 0.035);
        nextBeat += 1;
      }

      const receptorY = 92;
      LANES.forEach((lane) => {
        const x = 70 + lane.x * (width - 140);
        const y = receptorY + lane.y * 36;
        ctx.strokeStyle = held.current.has(lane.id) ? "#fcee0a" : "#7af7ff";
        ctx.lineWidth = 3;
        ctx.strokeRect(x - 22, y - 22, 44, 44);
        ctx.fillStyle = held.current.has(lane.id) ? "#fcee0a" : "#d7fbff";
        ctx.font = "20px monospace";
        ctx.textAlign = "center";
        ctx.fillText(lane.arrow, x, y + 7);
      });

      notes.current.forEach((note) => {
        if (note.hit) return;
        const lane = LANES[note.lane];
        const x = 70 + lane.x * (width - 140);
        const target = receptorY + lane.y * 36;
        const y = target + (note.time - now) * (height - 80) / SCROLL;
        if (note.hold > 0) {
          const tail = target + (note.time + note.hold - now) * (height - 80) / SCROLL;
          ctx.fillStyle = note.holding ? "#fcee0a" : "#ff7ad9";
          ctx.fillRect(x - 8, Math.min(y, tail), 16, Math.abs(tail - y));
        }
        if (y > -30 && y < height + 30) {
          ctx.fillStyle = note.holding ? "#fcee0a" : ["#7af7ff", "#ff7ad9", "#fcee0a", "#7af7ff", "#ff7ad9"][note.lane];
          ctx.fillRect(x - 18, y - 18, 36, 36);
          ctx.fillStyle = "#101018";
          ctx.font = "18px monospace";
          ctx.fillText(lane.arrow, x, y + 6);
        }
        if (!note.holding && !note.missed && now - note.time > 0.22) {
          note.missed = true;
          apply("MISS");
        }
        if (note.holding && now >= note.time + note.hold) {
          note.holding = false;
          note.hit = true;
          apply(held.current.has(note.lane) ? "PERFECT" : "GOOD");
        }
      });

      publish(Math.min(1, now / SONG));
      if (now >= SONG && !finished.current) {
        finished.current = true;
        setResult({ score: score.current, grade: gradeFor(score.current), maxCombo: maxCombo.current });
        return;
      }
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);

    const onKey = (event: KeyboardEvent) => {
      const lane = LANES.find((item) => item.key === event.key.toLowerCase());
      if (!lane) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.type === "keydown" && !event.repeat) press(lane.id);
      if (event.type === "keyup") release(lane.id);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      void context.close();
    };
  }, []);

  return (
    <div className="story-pump" data-testid="pump-game">
      <div className="pump-stage">
        <aside className="pump-date">
          <img src="./game/portraits/rescuer.png" alt="" />
          <strong>{store.data.rescuerName || (lang === "es" ? "Chica" : "Girl")}</strong>
          <span>{lang === "es" ? "Cita" : "Date"}</span>
        </aside>
        <div className="pump-board">
          <header>
            <strong>PUMP</strong>
            <span data-testid="pump-score">{hud.score.toString().padStart(7, "0")}</span>
            <em data-testid="pump-judgment">{hud.judgment}</em>
          </header>
          <div className="pump-life" aria-label={lang === "es" ? "Vida" : "Life"}>
            <i style={{ width: `${Math.round(hud.life * 100)}%` }} />
          </div>
          <canvas ref={canvasRef} width={420} height={560} data-testid="pump-canvas" />
          <p className="pump-combo" data-testid="pump-combo">{hud.combo > 3 ? `${hud.combo} COMBO` : " "}</p>
            <div className="pump-pads">
            {LANES.map((lane) => (
              <button
                key={lane.key}
                type="button"
                className="pump-pad"
                data-testid={`pump-pad-${lane.key}`}
                onPointerDown={(event) => {
                  event.preventDefault();
                  press(lane.id);
                }}
                onPointerUp={() => release(lane.id)}
                onPointerLeave={() => release(lane.id)}
              >
                <b>{lane.arrow}</b>
                <span>{lane.label}</span>
              </button>
            ))}
          </div>
          <p className="pump-help">{lang === "es" ? "Q E / S / Z C · mantén las notas largas" : "Q E / S / Z C · hold the long notes"}</p>
        </div>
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
