import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { bus } from "../game/bus";
import type { DialogueLine } from "../i18n/dialogue";
import { nyxDisplayName, playerDisplayName, store } from "../state/store";
import { uiBgm } from "../audio/uiBgm";
import { startDarkpsy, type DarkpsyHandle } from "../audio/darkpsy";
import { TitleScreen } from "./TitleScreen";
import { DialogueBox } from "./DialogueBox";

const CG_FINAL = "./__cursor/assets/nyx-ending/cg_final.webp";
const LOGO = "./assets/ui/title_logo_shigeru.png";
const LAUGH = "./assets/audio/sfx_evil_laugh.ogg";
/** Drop position in the haunted-title track, and when the short reload transition settles. */
const DROP_AT = 6.082;
const SHORT_SETTLE = 3.506;
const DISSOLVE_KEY = "shigeru-world-nyx-haunt-newgame";

type Step = "intro" | "flicker" | "settled";

function newGameDissolved(): boolean {
  try {
    return localStorage.getItem(DISSOLVE_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberDissolved(): void {
  try {
    localStorage.setItem(DISSOLVE_KEY, "1");
  } catch {
    /* ignore */
  }
}

function say(lines: DialogueLine[]): Promise<void> {
  return new Promise((resolve) => {
    const off = bus.on("dialogue:done", () => {
      off();
      resolve();
    });
    bus.emit("dialogue", { lines });
  });
}

function fill(text: string, lang: "es" | "en"): string {
  return text.replaceAll("{player}", playerDisplayName(lang)).replaceAll("{nyx}", nyxDisplayName());
}

/** Irregular, accelerating cuts. Each screen stays at least 340 ms (under 3 switches per second). */
function flickerPlan(short: boolean): { at: number; show: "title" | "haunt" }[] {
  const plan: { at: number; show: "title" | "haunt" }[] = [];
  let t = short ? 650 : 1300;
  let gap = short ? 620 : 760;
  let show: "title" | "haunt" = "haunt";
  const count = short ? 5 : 9;
  for (let i = 0; i < count; i++) {
    plan.push({ at: t, show });
    show = show === "haunt" ? "title" : "haunt";
    t += gap;
    gap = Math.max(350, gap * 0.86);
  }
  plan.push({ at: t + 120, show: "haunt" });
  return plan;
}

export function HauntedTitle({
  short,
  onContinue,
}: {
  short: boolean;
  onContinue: () => void;
}) {
  const lang = store.data.lang;
  const [step, setStep] = useState<Step>("intro");
  const [shown, setShown] = useState<"title" | "haunt">("title");
  const [tear, setTear] = useState(0);
  const [glitchName, setGlitchName] = useState(false);
  const [buttons, setButtons] = useState(false);
  const [gone, setGone] = useState(() => newGameDissolved());
  const [dissolving, setDissolving] = useState(false);
  const laugh = useRef<HTMLAudioElement | null>(null);
  const darkpsy = useRef<DarkpsyHandle | null>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);
  const aiWorld = `${nyxDisplayName().toLocaleUpperCase()} WORLD`;


  // Transition: normal title, irregular accelerating cuts, settle on the haunted title.
  useEffect(() => {
    const timers: number[] = [];
    const plan = flickerPlan(short);
    uiBgm.set("intro");
    const music = { current: startDarkpsy(short ? DROP_AT - SHORT_SETTLE : 0) };
    darkpsy.current = music.current;
    music.current.setAudible(false);
    for (const p of plan) {
      timers.push(
        window.setTimeout(() => {
          setShown(p.show);
          setTear((n) => n + 1);
          // Stutter between the normal title music and the dark psytrance buildup.
          uiBgm.set(p.show === "haunt" ? null : "intro", { punchy: true });
          music.current?.setAudible(p.show === "haunt");
        }, p.at),
      );
    }
    const end = plan[plan.length - 1].at + 380;
    timers.push(
      window.setTimeout(() => {
        setShown("haunt");
        setStep("settled");
        uiBgm.set(null);
        music.current.setAudible(true);
        if (!store.data.muted) {
          const a = new Audio(LAUGH);
          a.volume = 0.8;
          laugh.current = a;
          void a.play().catch(() => undefined);
        }
      }, end),
    );
    timers.push(window.setTimeout(() => setStep("flicker"), short ? 650 : 1300));
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      laugh.current?.pause();
      music.current.stop();
    };
  }, [short]);

  // Dialogue once settled.
  useEffect(() => {
    if (step !== "settled") return;
    let alive = true;
    void (async () => {
      await new Promise((r) => window.setTimeout(r, 900));
      if (!alive) return;
      await say([
        {
          speaker: "nyx",
          portrait: "nyx_succubus",
          name: nyxDisplayName(),
          glitch: true,
          text: fill(
            lang === "es"
              ? "¿Volver al título? Qué tierno, {player}. Aquí no hay título. Solo yo."
              : "Back to the title? How sweet, {player}. There is no title here. Only me.",
            lang,
          ),
        },
        {
          speaker: "player",
          portrait: "player_bad_desperate",
          text: lang === "es" ? "Alguien… por favor, ayúdenme." : "Someone… please, help me.",
        },
      ]);
      if (alive) setButtons(true);
    })();
    return () => {
      alive = false;
    };
  }, [step, lang]);

  useEffect(() => {
    if (buttons) continueRef.current?.focus();
  }, [buttons, gone]);

  // Logo: SHIGERU WORLD glitches into "{AI} WORLD" intermittently.
  useEffect(() => {
    if (shown !== "haunt") return;
    let timer = 0;
    let on = false;
    const tick = () => {
      on = !on;
      setGlitchName(on);
      timer = window.setTimeout(tick, on ? 260 + Math.random() * 420 : 1400 + Math.random() * 2600);
    };
    timer = window.setTimeout(tick, 1600);
    return () => {
      window.clearTimeout(timer);
      setGlitchName(false);
    };
  }, [shown]);

  const newGame = () => {
    if (busy.current || gone) return;
    busy.current = true;
    void (async () => {
      await say([
        {
          speaker: "nyx",
          portrait: "nyx_succubus",
          name: nyxDisplayName(),
          glitch: true,
          text: lang === "es" ? "¿Empezar de nuevo? No. Este es MI juego." : "Start over? No. This is MY game.",
        },
      ]);
      setDissolving(true);
      window.setTimeout(() => {
        setGone(true);
        setDissolving(false);
        rememberDissolved();
        busy.current = false;
      }, 1500);
    })();
  };

  const activate = (fn: () => void) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) fn();
    }
  };

  const hauntVisible = shown === "haunt";
  const logoSize = Math.max(22, Math.min(64, 620 / Math.max(6, aiWorld.length) * 1.35));

  return (
    <div className={`haunt-root step-${step}`} data-testid="haunted-title" data-step={step} data-shown={shown}>
      <div className={`haunt-layer haunt-normal${hauntVisible ? " hidden" : ""}`} aria-hidden={hauntVisible}>
        <TitleScreen onPlay={() => undefined} />
      </div>
      <div className={`haunt-layer haunt-scene${hauntVisible ? "" : " hidden"}`} aria-hidden={!hauntVisible}>
        <div className="haunt-cg">
          <img src={CG_FINAL} alt="" draggable={false} />
        </div>
        <div className="haunt-shade" aria-hidden />
        <div className={`haunt-logo${glitchName ? " glitching" : ""}`} data-testid="haunt-logo" data-text={glitchName ? aiWorld : "SHIGERU WORLD"}>
          {glitchName ? (
            <span className="haunt-logo-text" data-text={aiWorld} style={{ fontSize: `clamp(20px, ${logoSize}px, 9vw)` } as CSSProperties}>
              {aiWorld}
            </span>
          ) : (
            <img src={LOGO} alt="SHIGERU WORLD" draggable={false} />
          )}
        </div>
        {buttons && (
          <div className="haunt-menu" data-testid="haunt-menu">
            <button
              ref={continueRef}
              type="button"
              className="btn primary"
              data-testid="haunt-continue"
              onClick={onContinue}
              onKeyDown={activate(onContinue)}
            >
              {lang === "es" ? "Continuar" : "Continue"}
            </button>
            {!gone && (
              <button
                type="button"
                className={`btn haunt-new${dissolving ? " dissolving" : ""}`}
                data-testid="haunt-new"
                onClick={newGame}
                onKeyDown={activate(newGame)}
                disabled={dissolving}
              >
                {lang === "es" ? "Juego nuevo" : "New game"}
                {dissolving && <span className="haunt-pixels" aria-hidden>{Array.from({ length: 48 }, (_, i) => <i key={i} style={{ "--i": i } as CSSProperties} />)}</span>}
              </button>
            )}
          </div>
        )}
      </div>
      {step !== "settled" && tear > 0 && <div key={tear} className="haunt-tear" aria-hidden />}
      {step === "settled" && <div className="haunt-scan" aria-hidden />}
      <div className="title-tools haunt-tools">
        <button className="title-pill" onClick={() => store.toggleLang()}>
          {lang.toUpperCase()}
        </button>
        <button
          className="title-pill"
          onClick={() => {
            store.toggleMute();
            if (store.data.muted) laugh.current?.pause();
            darkpsy.current?.setMuted(store.data.muted);
          }}
        >
          {store.data.muted ? (lang === "es" ? "Sonido" : "Sound") : lang === "es" ? "Silencio" : "Mute"}
        </button>
      </div>
      <DialogueBox />
    </div>
  );
}
