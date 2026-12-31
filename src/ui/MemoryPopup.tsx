import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { bus } from "../game/bus";
import { isPortraitMobile } from "./isPortraitMobile";
import { memoryCopy, t } from "../i18n/strings";
import { MEMORY_IDS, store, withNyxName, type Lang, type MemoryId } from "../state/store";
import { memoryIcon } from "./memoryIcons";
import "./MemoryPopup.css";

const MORE: Record<Lang, Partial<Record<MemoryId, string>>> = {
  es: {
    identity: "En su tiempo libre, Hugo practica magia e ilusionismo y hace trucos de cardistry. Los videojuegos y el pixel art inspiraron SHIGERU WORLD.",
    psychologist: "Hugo es psicólogo clínico y forense. En su maestría investigó la trata de personas y la reparación digna del daño en Guatemala, y lleva esa forma de comprender a las personas al diseño de experiencias tecnológicas.",
    developer: "RedTec.AI construye agentes de inteligencia artificial para empresas de América Latina.",
    philosophy: "Hugo diseña pensando en cómo las personas entienden una interfaz, toman decisiones, desarrollan confianza y mantienen el control.",
    sentinell: "Sentinell agrupa los intentos de acceso en incidentes, envía alertas por Telegram y redacta informes basados en los registros del servidor. Un bloqueo solo se aplica cuando una persona lo aprueba.",
    aura: "Aura Engine analiza publicaciones de la competencia, detecta fallas en sus argumentos y calcula el Aura Opportunity Score (0–100). Propone respuestas con distintos tonos, imágenes y narración de voz.",
    churn: "Churn Alert detecta señales tempranas de abandono de clientes en los datos y las convierte en acciones para retenerlos.",
    cuchulink: "Hugo construyó Cuchulink con HTML, CSS, JavaScript y contratos inteligentes en Solidity.",
    kaikei: "Kaikei convierte presupuestos a una moneda común, elimina operaciones entre empresas y permite rastrear cada cifra hasta su origen.",
    sos: "En SOS: Save Our Souls, el jugador sigue a Alba por un hotel de otro mundo. Hugo diseñó la mecánica BubbleSoul, la narración ramificada y la progresión del juego.",
    ataraxia: "Ataraxia ofrece apoyo psicológico anónimo por chat o voz e incluye supervisión de personal clínico.",
  },
  en: {
    identity: "In his free time, Hugo practices magic and cardistry. Video games and pixel art inspired SHIGERU WORLD.",
    psychologist: "Hugo is a clinical and forensic psychologist. His master's research covered human trafficking and dignified reparation for harm in Guatemala, and he brings that understanding of people to the design of technology experiences.",
    developer: "RedTec.AI builds artificial intelligence agents for businesses in Latin America.",
    philosophy: "Hugo designs around how people understand an interface, make decisions, build trust, and stay in control.",
    sentinell: "Sentinell groups access attempts into incidents, sends alerts on Telegram, and writes reports based on server logs. A block is applied only after a person approves it.",
    aura: "Aura Engine analyzes competitors' posts, finds flaws in their arguments, and computes an Aura Opportunity Score (0–100). It proposes responses in different tones, with images and voice narration.",
    churn: "Churn Alert detects early signs of customer churn in data and turns them into actions to retain customers.",
    cuchulink: "Hugo built Cuchulink with HTML, CSS, JavaScript, and Solidity smart contracts.",
    kaikei: "Kaikei converts budgets to a common currency, eliminates transactions between companies, and lets users trace each figure to its source.",
    sos: "In SOS: Save Our Souls, the player follows Alba through an otherworldly hotel. Hugo designed the BubbleSoul mechanic, branching narrative, and game progression.",
    ataraxia: "Ataraxia offers anonymous psychological support through chat or voice and includes supervision by clinical staff.",
  },
};

const MODALS = [
  ".overlay", ".gear-screen", ".pc-screen", ".item-menu", ".item-reveal", ".nyx-stage",
  ".story-eyelids", ".story-white", ".story-uninstall", ".uninstall-panel", ".story-pump",
  ".story-catharsis", ".story-polaroid", ".story-dinner", ".story-breath", ".nyx-ending",
  ".player-name", ".rescuer-name",
].join(",");

const VISIBLE_MS = 7000;
const FADE_MS = 700;

interface Box { l: number; t: number; r: number; b: number }
interface Entry { id: MemoryId; seq: number }

function shown(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  for (let node: Element | null = el; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden") return false;
  }
  return true;
}

function boxOf(el: Element, pad: number): Box {
  const r = el.getBoundingClientRect();
  return { l: r.left - pad, t: r.top - pad, r: r.right + pad, b: r.bottom + pad };
}

function modalOpen(): boolean {
  const root = document.querySelector(".app");
  if (!root) return false;
  // Hugo's PC stays open while its trophies are unlocked; show the popup above it.
  return Array.from(root.querySelectorAll(MODALS)).some(
    (el) => !el.closest(".hugo-pc-overlay") && shown(el),
  );
}

function intersects(a: Box, b: Box): boolean {
  return a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
}

function MemoryCard({ id, lang, onClose, modal = false }: { id: MemoryId; lang: Lang; onClose: () => void; modal?: boolean }) {
  const copy = memoryCopy[lang][id];
  const more = MORE[lang][id];
  const icon = memoryIcon(id);
  return (
        <section className="memory-popup-card" role="dialog" aria-modal={modal} aria-label={copy.title} data-testid="memory-popup-card">
          <header>
            <img src={icon} alt="" draggable={false} />
            <div>
              <span className="memory-popup-kicker">{t(lang, "toastMemory")}</span>
              <h2>{copy.title}</h2>
            </div>
            <button
              type="button"
              className="memory-popup-close"
              data-testid="memory-popup-close"
              aria-label={t(lang, "close")}
              title={t(lang, "close")}
              onClick={(event) => {
                event.stopPropagation();
                onClose();
              }}
            >
              ✕
            </button>
          </header>
          <p>{withNyxName(copy.body)}</p>
          {id === "pumpitup" && (
            <a
              className="memory-pump-link"
              data-testid="memory-pump-link"
              href="https://www.instagram.com/reel/DfeJnNgtFGX/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
            >
              {lang === "es"
                ? "Ver a Joshua y Pao con el campeón mundial de PIU, Fefemz"
                : "Watch Joshua and Pao with PIU world champion Fefemz"} ↗
            </a>
          )}
          {more && (
            <div className="memory-popup-more">
              <strong>{lang === "es" ? "Más sobre Hugo" : "More about Hugo"}</strong>
              <p>{more}</p>
            </div>
          )}
        </section>
  );
}

export function DiaryMemoryCard({ id, onClose }: { id: MemoryId; onClose: () => void }) {
  const lang = store.data.lang;
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusables = () =>
      Array.from(ref.current?.querySelectorAll<HTMLElement>("button, a[href]") ?? []);
    focusables()[0]?.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if ((event.key === "Enter" || event.key === " ") && target instanceof HTMLElement &&
          ref.current?.contains(target) && target.matches("button, a[href]")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) target.click();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeRef.current();
      } else if (event.key === "Tab") {
        event.preventDefault();
        event.stopImmediatePropagation();
        const items = focusables();
        if (!items.length) return;
        const index = items.indexOf(document.activeElement as HTMLElement);
        const next = event.shiftKey
          ? (index <= 0 ? items.length - 1 : index - 1)
          : (index + 1) % items.length;
        items[next].focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
  const container = document.querySelector(".app") ?? document.body;
  return createPortal(
    <div
      className="memory-diary-overlay"
      data-testid="memory-diary-overlay"
      onPointerDown={stop}
      onPointerUp={stop}
      onTouchStart={stop}
      onTouchEnd={stop}
      onDoubleClick={stop}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        className="memory-popup is-open memory-diary-card"
        data-testid="memory-diary-card"
        data-memory={id}
      >
        <MemoryCard id={id} lang={lang} onClose={onClose} modal />
      </div>
    </div>,
    container,
  );
}

export function MemoryPopup() {
  const queueRef = useRef<Entry[]>([]);
  const seq = useRef(0);
  const [queue, setQueue] = useState<Entry[]>([]);
  const [opened, setOpened] = useState<number | null>(null);
  const [fading, setFading] = useState(false);
  const [paused, setPaused] = useState(false);
  const [, setLangTick] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef({ seq: -1, elapsed: 0 });

  const current = queue[0] ?? null;
  const currentSeq = current?.seq ?? null;
  const isOpen = current !== null && opened === current.seq;

  const dismiss = (id: number) => {
    queueRef.current = queueRef.current.filter((entry) => entry.seq !== id);
    setQueue([...queueRef.current]);
    setOpened(null);
    setFading(false);
  };

  useEffect(() => {
    const offMemory = bus.on("memory", (payload) => {
      if (typeof payload !== "string" || !(MEMORY_IDS as readonly string[]).includes(payload)) return;
      const id = payload as MemoryId;
      if (queueRef.current.some((entry) => entry.id === id)) return;
      seq.current += 1;
      queueRef.current = [...queueRef.current, { id, seq: seq.current }];
      setPaused(modalOpen());
      setQueue([...queueRef.current]);
    });
    let lang = store.data.lang;
    const offStore = store.subscribe(() => {
      if (store.data.lang !== lang) {
        lang = store.data.lang;
        setLangTick((n) => n + 1);
      }
    });
    return () => {
      offMemory();
      offStore();
    };
  }, []);

  useLayoutEffect(() => {
    if (currentSeq === null) return;
    if (timer.current.seq !== currentSeq) timer.current = { seq: currentSeq, elapsed: 0 };

    const place = () => {
      const el = ref.current;
      if (!el) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 10;

      const hard: Box[] = [];
      const soft: Box[] = [];
      const root = document.querySelector(".app") ?? document;
      root.querySelectorAll(".dialogue").forEach((d) => {
        if (shown(d)) {
          hard.push(boxOf(d, 10));
          d.querySelectorAll(".portrait").forEach((p) => {
            if (shown(p)) hard.push(boxOf(p, 10));
          });
        }
      });
      root.querySelectorAll(".touch").forEach((touch) => {
        if (getComputedStyle(touch).display === "none") return;
        touch.querySelectorAll(".touch-move-zone").forEach((zone) => {
          if (shown(zone)) {
            const box = boxOf(zone, 8);
            // The floating joystick can extend beyond the edge of its touch area.
            box.t -= 60;
            box.r += 60;
            hard.push(box);
            soft.push(box);
          }
        });
        touch.querySelectorAll(".joystick-base, .touch-btn").forEach((control) => {
          if (shown(control)) hard.push(boxOf(control, 10));
        });
      });
      root.querySelectorAll(".hugo-pc-overlay header").forEach((header) => {
        if (shown(header)) hard.push(boxOf(header, 10));
      });
      root.querySelectorAll(".hugo-pc-overlay .trophy-row").forEach((row) => {
        if (shown(row)) soft.push(boxOf(row, 8));
      });
      root.querySelectorAll(".hud-left, .hud-right, .toast, .agent-popup, .rave-note, .rave-leave-dream").forEach((other) => {
        if (shown(other)) soft.push(boxOf(other, 8));
      });

      const widths = isOpen
        ? [Math.min(350, vw - margin * 2)]
        : [Math.min(270, vw - margin * 2)];
      if (vw >= 600) widths.push(isOpen ? 280 : 220);
      if (vw < 600 && isOpen) widths.push(vw - margin * 2, 240);

      el.style.maxHeight = "";
      if (isOpen && (isPortraitMobile(vw, vh) || vw < 600)) {
        // The expanded card is read intentionally, so give it the viewport instead of
        // shrinking it to avoid the mobile movement and touch controls.
        const w = vw - 24;
        el.style.width = `${w}px`;
        const natural = el.scrollHeight + (el.offsetHeight - el.clientHeight);
        const h = Math.min(natural, vh - 24);
        el.style.left = "12px";
        el.style.top = `${Math.round((vh - h) / 2)}px`;
        el.style.maxHeight = `${Math.ceil(h)}px`;
        el.style.visibility = "";
        return;
      }
      let best: { l: number; t: number; w: number; h: number; score: number } | null = null;
      const obstacles = hard;

      const search = (avoid: Box[], limitHeight: boolean) => {
        for (const [wi, w] of widths.entries()) {
          el.style.width = `${w}px`;
          const natural = el.scrollHeight + (el.offsetHeight - el.clientHeight);
          const heights = [natural];
          if (limitHeight) {
            // Allow the opened card to scroll internally when space is limited.
            for (let h = 120; h < natural; h += 20) heights.push(h);
          }
          const xs = new Set<number>([vw - margin - w, margin, (vw - w) / 2]);
          const ys = new Set<number>([margin, vh - margin]);
          for (const o of [...avoid, ...soft]) {
            xs.add(o.r);
            xs.add(o.l - w);
            ys.add(o.b);
          }
          for (const h of heights) {
            const yCandidates = new Set(ys);
            yCandidates.add(vh - margin - h);
            for (const o of [...avoid, ...soft]) yCandidates.add(o.t - h);
            for (const x of xs) {
              for (const y of yCandidates) {
                if (x < margin || y < margin || x + w > vw - margin + 0.5 || y + h > vh - margin + 0.5) continue;
                const candidate = { l: x, t: y, r: x + w, b: y + h };
                if (avoid.some((o) => intersects(candidate, o))) continue;
                let score = wi * 120 + (natural - h) * 20;
                for (const o of soft) if (intersects(candidate, o)) score += 2000;
                score += y * 1.2 + (vw - (x + w)) * 0.6;
                if (!best || score < best.score) best = { l: x, t: y, w, h, score };
              }
            }
            if (limitHeight && best && (best as { score: number }).score < 100000) {
              // A shorter card is only needed if no larger one fits.
              if (h < natural) break;
            }
          }
        }
      };

      search(obstacles, false);
      if (!best && isOpen) search(obstacles, true);
      if (!best) {
        // Last resort on very small screens: avoid the visible joystick and dialogue.
        const minimal: Box[] = [];
        root.querySelectorAll(".dialogue, .joystick-base, .touch-btn").forEach((other) => {
          if (shown(other)) minimal.push(boxOf(other, 6));
        });
        if (!best) search(minimal, false);
        if (!best) search(minimal, true);
      }

      const chosen = best as { l: number; t: number; w: number; h: number; score: number } | null;
      if (chosen) {
        el.style.width = `${chosen.w}px`;
        el.style.left = `${Math.round(chosen.l)}px`;
        el.style.top = `${Math.round(chosen.t)}px`;
        el.style.maxHeight = `${Math.ceil(chosen.h)}px`;
        el.style.visibility = "";
      } else {
        el.style.visibility = "hidden";
      }
    };

    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(500, now - last);
      last = now;
      const blocked = modalOpen();
      setPaused(blocked);
      if (!blocked) place();
      if (!blocked && !isOpen) {
        timer.current.elapsed += dt;
        if (timer.current.elapsed >= VISIBLE_MS + FADE_MS) dismiss(currentSeq);
        else if (timer.current.elapsed >= VISIBLE_MS) setFading(true);
      }
    };
    setFading(!isOpen && timer.current.elapsed >= VISIBLE_MS);
    tick();
    const interval = window.setInterval(tick, 100);
    const onResize = () => { if (!modalOpen()) place(); };
    window.addEventListener("resize", onResize);
    const observer = new MutationObserver(onResize);
    const root = document.querySelector(".app");
    if (root) observer.observe(root, { childList: true, subtree: true });
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("resize", onResize);
      observer.disconnect();
    };
  }, [currentSeq, isOpen]);

  useEffect(() => {
    if (!isOpen || currentSeq === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !modalOpen()) dismiss(currentSeq);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [currentSeq, isOpen]);

  if (!current) return null;
  const lang = store.data.lang;
  const copy = memoryCopy[lang][current.id];
  const icon = memoryIcon(current.id);

  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
  const openCard = () => {
    setFading(false);
    setOpened(current.seq);
  };

  return (
    <div
      key={current.seq}
      ref={ref}
      className={`memory-popup${isOpen ? " is-open" : ""}${fading && !isOpen ? " is-fading" : ""}${paused ? " is-paused" : ""}`}
      style={{ "--memory-fade": `${FADE_MS}ms` } as CSSProperties}
      data-testid="memory-popup"
      data-memory={current.id}
      onPointerDown={stop}
      onPointerUp={stop}
      onTouchStart={stop}
      onTouchEnd={(event) => {
        event.stopPropagation();
        if (!isOpen) {
          event.preventDefault();
          openCard();
        }
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (!isOpen && !(event.target as HTMLElement).closest(".memory-popup-trigger")) openCard();
      }}
      onDoubleClick={stop}
    >
      {isOpen ? (
        <MemoryCard id={current.id} lang={lang} onClose={() => dismiss(current.seq)} />
      ) : (
        <button
          type="button"
          className="memory-popup-trigger"
          data-testid="memory-popup-trigger"
          aria-haspopup="dialog"
          aria-expanded={false}
          onClick={(event) => {
            event.stopPropagation();
            event.currentTarget.blur();
            setFading(false);
            setOpened(current.seq);
          }}
        >
          <img src={icon} alt="" draggable={false} />
          <span className="memory-popup-label">
            <strong>{copy.title}</strong>
            <span className="memory-popup-teaser">{withNyxName(copy.teaser)}</span>
          </span>
        </button>
      )}
    </div>
  );
}
