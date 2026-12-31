import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "../state/store";

export type SurveyEnding = "happy" | "nyx_redemption" | "both";
type SurveyIdentified = "mucho" | "algo" | "poco" | "nada";
type SurveyKnowHugo = "mucho" | "algo" | "no";
type SurveyRecommend = "si" | "tal_vez" | "no";
type Emotion = "happy" | "neutral" | "thinking" | "surprised" | "calm";

interface SurveyPayload {
  lang: Lang;
  ending: SurveyEnding;
  rating: number;
  identified: SurveyIdentified;
  know_hugo: SurveyKnowHugo;
  recommend: SurveyRecommend;
  comment: string | null;
  client_id: string;
}

interface Msg {
  id: number;
  who: "hugo" | "player";
  text: string;
  emotion?: Emotion;
}

type Step =
  | "greeting"
  | "q1_rating"
  | "q2_ending"
  | "q3_identified"
  | "q4_know_hugo"
  | "q5_recommend"
  | "q6_comment"
  | "submitting"
  | "thanks";

const SURVEY_ENDPOINT = "https://api.shigeru.dev/survey";
const WEBSITE_URL = "https://shigeru.dev";
const KEY_SUBMITTED = "shigeru_world_survey_submitted";
const KEY_CLIENT_ID = "shigeru_world_survey_client_id";
const KEY_PENDING = "shigeru_world_survey_pending";

const CELL_W = 128;
const CELL_H = 96;
const SHEET_FRAMES = 60;

const WALK_IN_FRAMES = [6, 7, 6, 8];
const IDLE_FRAMES: readonly { frames: readonly number[]; fps: number; duration: number }[] = [
  { frames: [0], fps: 1, duration: 2200 },
  { frames: [0, 53, 0], fps: 1.5, duration: 2400 },
  { frames: [6, 0, 9, 0], fps: 1.5, duration: 2800 },
  { frames: [21, 22, 21, 22], fps: 1.8, duration: 2600 },
  { frames: [15, 13, 15, 0], fps: 2.5, duration: 2200 },
];

export function hasSubmittedSurvey(): boolean {
  try {
    return window.localStorage.getItem(KEY_SUBMITTED) === "1";
  } catch {
    return false;
  }
}

function markSurveySubmitted(): void {
  try {
    window.localStorage.setItem(KEY_SUBMITTED, "1");
  } catch {
    /* ignore storage errors */
  }
}

export function getOrCreateSurveyClientId(): string {
  try {
    const existing = window.localStorage.getItem(KEY_CLIENT_ID);
    if (existing && /^[A-Za-z0-9_-]{8,80}$/.test(existing)) return existing;
    const raw =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? "sw_" + crypto.randomUUID().replace(/-/g, "").slice(0, 20)
        : "sw_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    window.localStorage.setItem(KEY_CLIENT_ID, raw);
    return raw;
  } catch {
    return "sw_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

async function postSurveyOnce(payload: SurveyPayload): Promise<{ ok: boolean; permanentError?: boolean }> {
  try {
    const res = await fetch(SURVEY_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Client-Id": payload.client_id,
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) return { ok: true };
    if (res.status >= 400 && res.status < 500 && res.status !== 429) {
      return { ok: false, permanentError: true };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

async function submitSurveyWithRetry(payload: SurveyPayload): Promise<boolean> {
  const first = await postSurveyOnce(payload);
  if (first.ok) return true;
  if (first.permanentError) return false;
  await new Promise((r) => window.setTimeout(r, 900));
  const second = await postSurveyOnce(payload);
  if (second.ok) return true;
  try {
    window.localStorage.setItem(KEY_PENDING, JSON.stringify(payload));
  } catch {
    /* ignore */
  }
  return false;
}

export async function flushPendingSurvey(): Promise<void> {
  try {
    const raw = window.localStorage.getItem(KEY_PENDING);
    if (!raw) return;
    const parsed = JSON.parse(raw) as SurveyPayload;
    const res = await postSurveyOnce(parsed);
    if (res.ok || res.permanentError) {
      window.localStorage.removeItem(KEY_PENDING);
    }
  } catch {
    /* ignore */
  }
}

const COPY = {
  es: {
    title: "Hugo Pixelado",
    speakerHugo: "Hugo",
    speakerYou: "Tú",
    greeting: "¡Llegaste al final! ¿Me ayudas con 6 preguntas rápidas para mejorar el juego?",
    sure: "Claro",
    notNow: "Ahora no",
    q1: "1/6 — ¿Qué tanto te gustó SHIGERU WORLD?",
    q2: "2/6 — ¿Qué final viviste?",
    q3: "3/6 — ¿Te sentiste identificado con la historia de Nyx y las pantallas?",
    q4: "4/6 — ¿El juego te ayudó a conocerme mejor?",
    q5: "5/6 — ¿Se lo recomendarías a alguien?",
    q6: "6/6 — ¿Algo que quieras contarme o mejorar? (Opcional)",
    detected: "Detectado",
    endings: [
      { value: "happy" as const, label: "Final feliz" },
      { value: "nyx_redemption" as const, label: "Final de Nyx y redención" },
      { value: "both" as const, label: "Los dos" },
    ],
    identified: [
      { value: "mucho" as const, label: "Mucho" },
      { value: "algo" as const, label: "Algo" },
      { value: "poco" as const, label: "Poco" },
      { value: "nada" as const, label: "Nada" },
    ],
    knowHugo: [
      { value: "mucho" as const, label: "Mucho" },
      { value: "algo" as const, label: "Algo" },
      { value: "no" as const, label: "No" },
    ],
    recommend: [
      { value: "si" as const, label: "Sí" },
      { value: "tal_vez" as const, label: "Tal vez" },
      { value: "no" as const, label: "No" },
    ],
    commentPlaceholder: "Escribe lo que quieras contarme o mejorar...",
    send: "Enviar",
    skip: "Saltar",
    skippedLabel: "(Sin comentario)",
    sending: "Guardando tus respuestas...",
    thanks:
      "¡Gracias! Esto me ayuda muchísimo. Si quieres conocer más de mí o de lo que hago, visita mi website.",
    visitSite: "Visitar shigeru.dev",
    backToTitle: "Volver al título",
    openAvatarAria: "Abrir encuesta de Hugo Pixelado",
    closeAria: "Cerrar encuesta",
  },
  en: {
    title: "Pixel Hugo",
    speakerHugo: "Hugo",
    speakerYou: "You",
    greeting: "You made it to the end! Can you help me with 6 quick questions to improve the game?",
    sure: "Sure",
    notNow: "Not now",
    q1: "1/6 — How much did you enjoy SHIGERU WORLD?",
    q2: "2/6 — Which ending did you experience?",
    q3: "3/6 — Did you relate to the story of Nyx and screens?",
    q4: "4/6 — Did the game help you get to know me better?",
    q5: "5/6 — Would you recommend it to someone?",
    q6: "6/6 — Anything you'd like to share or suggest? (Optional)",
    detected: "Detected",
    endings: [
      { value: "happy" as const, label: "Happy ending" },
      { value: "nyx_redemption" as const, label: "Nyx & redemption ending" },
      { value: "both" as const, label: "Both" },
    ],
    identified: [
      { value: "mucho" as const, label: "A lot" },
      { value: "algo" as const, label: "Somewhat" },
      { value: "poco" as const, label: "A little" },
      { value: "nada" as const, label: "Not at all" },
    ],
    knowHugo: [
      { value: "mucho" as const, label: "A lot" },
      { value: "algo" as const, label: "Somewhat" },
      { value: "no" as const, label: "No" },
    ],
    recommend: [
      { value: "si" as const, label: "Yes" },
      { value: "tal_vez" as const, label: "Maybe" },
      { value: "no" as const, label: "No" },
    ],
    commentPlaceholder: "Write anything you'd like to share or improve...",
    send: "Send",
    skip: "Skip",
    skippedLabel: "(No comment)",
    sending: "Saving your answers...",
    thanks:
      "Thank you! This helps me a lot. If you want to know more about me and what I do, visit my website.",
    visitSite: "Visit shigeru.dev",
    backToTitle: "Back to title",
    openAvatarAria: "Open Pixel Hugo survey",
    closeAria: "Close survey",
  },
} as const;

export function SurveyAgent({
  lang,
  detectedEnding = "happy",
  onDismiss,
  onReturnToTitle,
  debugMode = false,
}: {
  lang: Lang;
  detectedEnding?: SurveyEnding;
  onDismiss?: () => void;
  onReturnToTitle: () => void;
  debugMode?: boolean;
}) {
  const c = COPY[lang];
  const [open, setOpen] = useState(true);
  const [entered, setEntered] = useState(false);
  const [frame, setFrame] = useState(6);
  const [step, setStep] = useState<Step>("greeting");
  const [messages, setMessages] = useState<Msg[]>([
    { id: 1, who: "hugo", text: c.greeting, emotion: "happy" },
  ]);

  const [rating, setRating] = useState<number>(5);
  const [ending, setEnding] = useState<SurveyEnding>(detectedEnding);
  const [identified, setIdentified] = useState<SurveyIdentified>("mucho");
  const [knowHugo, setKnowHugo] = useState<SurveyKnowHugo>("mucho");
  const [recommend, setRecommend] = useState<SurveyRecommend>("si");
  const [comment, setComment] = useState("");

  const nextId = useRef(2);
  const historyRef = useRef<HTMLDivElement | null>(null);

  const pushMsg = useCallback((who: "hugo" | "player", text: string, emotion?: Emotion) => {
    const id = nextId.current++;
    setMessages((prev) => [...prev, { id, who, text, emotion }]);
  }, []);

  useEffect(() => {
    const el = historyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, step, open]);

  useEffect(() => {
    let cancelled = false;
    const walkStart = window.setTimeout(() => {
      if (!cancelled) setEntered(true);
    }, 30);

    let stepIdx = 0;
    const walkTimer = window.setInterval(() => {
      stepIdx = (stepIdx + 1) % WALK_IN_FRAMES.length;
      setFrame(WALK_IN_FRAMES[stepIdx]);
    }, 130);

    let idleTimer: number | null = null;
    let actionTimer: number | null = null;

    const finishWalk = window.setTimeout(() => {
      window.clearInterval(walkTimer);
      if (cancelled) return;
      setFrame(0);

      let actionIdx = 0;
      const runIdle = () => {
        if (cancelled) return;
        const action = IDLE_FRAMES[actionIdx % IDLE_FRAMES.length];
        actionIdx += 1;
        let fIdx = 0;
        setFrame(action.frames[0]);
        if (idleTimer) window.clearInterval(idleTimer);
        if (action.frames.length > 1) {
          idleTimer = window.setInterval(() => {
            fIdx = (fIdx + 1) % action.frames.length;
            setFrame(action.frames[fIdx]);
          }, Math.round(1000 / action.fps));
        }
        actionTimer = window.setTimeout(runIdle, action.duration);
      };
      runIdle();
    }, 680);

    return () => {
      cancelled = true;
      window.clearTimeout(walkStart);
      window.clearInterval(walkTimer);
      window.clearTimeout(finishWalk);
      if (idleTimer) window.clearInterval(idleTimer);
      if (actionTimer) window.clearTimeout(actionTimer);
    };
  }, []);

  const handleDecline = () => {
    setOpen(false);
    onDismiss?.();
  };

  const handleStart = () => {
    pushMsg("player", c.sure);
    pushMsg("hugo", c.q1, "happy");
    setStep("q1_rating");
  };

  const handleRating = (val: number) => {
    setRating(val);
    pushMsg("player", "★".repeat(val) + " (" + val + "/5)");
    pushMsg("hugo", c.q2, "thinking");
    setStep("q2_ending");
  };

  const handleEnding = (val: SurveyEnding, label: string) => {
    setEnding(val);
    pushMsg("player", label);
    pushMsg("hugo", c.q3, "calm");
    setStep("q3_identified");
  };

  const handleIdentified = (val: SurveyIdentified, label: string) => {
    setIdentified(val);
    pushMsg("player", label);
    pushMsg("hugo", c.q4, "neutral");
    setStep("q4_know_hugo");
  };

  const handleKnowHugo = (val: SurveyKnowHugo, label: string) => {
    setKnowHugo(val);
    pushMsg("player", label);
    pushMsg("hugo", c.q5, "happy");
    setStep("q5_recommend");
  };

  const handleRecommend = (val: SurveyRecommend, label: string) => {
    setRecommend(val);
    pushMsg("player", label);
    pushMsg("hugo", c.q6, "thinking");
    setStep("q6_comment");
  };

  const handleFinalSubmit = async (skipComment: boolean) => {
    const trimmed = skipComment ? "" : comment.trim().slice(0, 1000);
    pushMsg("player", trimmed || c.skippedLabel);
    setStep("submitting");

    const payload: SurveyPayload = {
      lang,
      ending,
      rating,
      identified,
      know_hugo: knowHugo,
      recommend,
      comment: trimmed || null,
      client_id: getOrCreateSurveyClientId(),
    };

    await submitSurveyWithRetry(payload);
    if (!debugMode) markSurveySubmitted();
    pushMsg("hugo", c.thanks, "happy");
    setStep("thanks");
  };

  const scale = typeof window !== "undefined" && window.innerWidth <= 640 ? 1.35 : 1.75;
  const spriteW = Math.round(CELL_W * scale);
  const spriteH = Math.round(CELL_H * scale);
  const bgPosX = -Math.round(frame * CELL_W * scale);
  const bgSizeW = Math.round(SHEET_FRAMES * CELL_W * scale);

  return (
    <div
      className={"sw-survey-root" + (entered ? " entered" : "") + (open ? " open" : "")}
      data-testid="survey-agent"
      data-step={step}
    >
      {open && (
        <section
          className="sw-survey-panel"
          role="dialog"
          aria-label={c.title}
          data-testid="survey-panel"
        >
          <header className="sw-survey-header">
            <span className="sw-survey-title">{c.title}</span>
            <button
              type="button"
              className="sw-survey-close"
              aria-label={c.closeAria}
              data-testid="survey-close"
              onClick={step === "thanks" ? onReturnToTitle : handleDecline}
            >
              ✕
            </button>
          </header>

          <div className="sw-survey-history" ref={historyRef}>
            {messages.map((m) => (
              <div
                key={m.id}
                className={
                  m.who === "hugo"
                    ? "sw-survey-bubble sw-survey-bubble-hugo"
                    : "sw-survey-bubble sw-survey-bubble-player"
                }
              >
                {m.who === "hugo" && (
                  <img
                    className="sw-survey-portrait"
                    src={"./pixel-helper/portraits/" + (m.emotion || "happy") + ".webp"}
                    alt=""
                    width={58}
                    height={58}
                    draggable={false}
                  />
                )}
                <div className="sw-survey-bubble-body">
                  <div className="sw-survey-speaker">
                    {m.who === "hugo" ? c.speakerHugo : c.speakerYou}
                  </div>
                  <p>{m.text}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="sw-survey-controls" data-testid="survey-controls">
            {step === "greeting" && (
              <div className="sw-survey-choices">
                <button
                  type="button"
                  className="sw-survey-choice primary"
                  data-testid="survey-accept"
                  onClick={handleStart}
                >
                  {c.sure}
                </button>
                <button
                  type="button"
                  className="sw-survey-choice secondary"
                  data-testid="survey-decline"
                  onClick={handleDecline}
                >
                  {c.notNow}
                </button>
              </div>
            )}

            {step === "q1_rating" && (
              <div className="sw-survey-stars" role="group" aria-label={c.q1}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="sw-survey-choice star"
                    data-testid={"survey-star-" + n}
                    onClick={() => handleRating(n)}
                  >
                    <span className="sw-star-glyph">{"★".repeat(n)}</span>
                    <span className="sw-star-num">{n}</span>
                  </button>
                ))}
              </div>
            )}

            {step === "q2_ending" && (
              <div className="sw-survey-choices">
                {c.endings.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={"sw-survey-choice" + (opt.value === detectedEnding ? " detected" : "")}
                    data-testid={"survey-ending-" + opt.value}
                    onClick={() => handleEnding(opt.value, opt.label)}
                  >
                    {opt.label}
                    {opt.value === detectedEnding && (
                      <span className="sw-survey-badge">{c.detected}</span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {step === "q3_identified" && (
              <div className="sw-survey-choices">
                {c.identified.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="sw-survey-choice"
                    data-testid={"survey-identified-" + opt.value}
                    onClick={() => handleIdentified(opt.value, opt.label)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {step === "q4_know_hugo" && (
              <div className="sw-survey-choices">
                {c.knowHugo.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="sw-survey-choice"
                    data-testid={"survey-know-" + opt.value}
                    onClick={() => handleKnowHugo(opt.value, opt.label)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {step === "q5_recommend" && (
              <div className="sw-survey-choices">
                {c.recommend.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="sw-survey-choice"
                    data-testid={"survey-recommend-" + opt.value}
                    onClick={() => handleRecommend(opt.value, opt.label)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {step === "q6_comment" && (
              <form
                className="sw-survey-comment-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleFinalSubmit(false);
                }}
              >
                <textarea
                  className="sw-survey-textarea"
                  data-testid="survey-comment"
                  maxLength={1000}
                  rows={3}
                  placeholder={c.commentPlaceholder}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
                <div className="sw-survey-comment-actions">
                  <span className="sw-survey-charcount">{comment.length}/1000</span>
                  <div className="sw-survey-comment-btns">
                    <button
                      type="button"
                      className="sw-survey-choice secondary"
                      data-testid="survey-skip"
                      onClick={() => void handleFinalSubmit(true)}
                    >
                      {c.skip}
                    </button>
                    <button
                      type="submit"
                      className="sw-survey-choice primary"
                      data-testid="survey-submit"
                    >
                      {c.send}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {step === "submitting" && (
              <div className="sw-survey-status">{c.sending}</div>
            )}

            {step === "thanks" && (
              <div className="sw-survey-choices">
                <a
                  href={WEBSITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sw-survey-choice primary"
                  data-testid="survey-visit-site"
                >
                  {c.visitSite}
                </a>
                <button
                  type="button"
                  className="sw-survey-choice secondary"
                  data-testid="survey-back-title"
                  onClick={onReturnToTitle}
                >
                  {c.backToTitle}
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      <button
        type="button"
        className="sw-survey-avatar"
        aria-label={c.openAvatarAria}
        data-testid="survey-avatar"
        onClick={() => setOpen((v) => !v)}
        style={{ width: spriteW, height: spriteH }}
      >
        <span
          className="sw-survey-sprite"
          aria-hidden
          style={{
            width: spriteW,
            height: spriteH,
            backgroundPosition: bgPosX + "px 0px",
            backgroundSize: bgSizeW + "px " + spriteH + "px",
          }}
        />
      </button>
    </div>
  );
}
