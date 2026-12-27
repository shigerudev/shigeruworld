import { useEffect, useMemo, useRef, useState } from "react";
import {
  daysNyxPing,
  monthsAgree,
  monthsDoubt,
  outsideMessages,
  prologueCopy,
  sceneLine,
  sleepReply,
  trustReply,
  whoReply,
  worryReply,
  type NyxTone,
  type PrologueAnswers,
  type SleepAnswer,
  type WhoAnswer,
  type WorryAnswer,
} from "../i18n/prologue";
import { cleanNyxName, store } from "../state/store";
import { NyxPhone, type NyxMessage } from "./NyxPhone";

type Step =
  | "arrive"
  | "offer"
  | "install"
  | "setup"
  | "sleep"
  | "sleepReply"
  | "worry"
  | "worryReply"
  | "who"
  | "whoReply"
  | "trust"
  | "days"
  | "daysChoice"
  | "months"
  | "suspicion"
  | "agree"
  | "doubt"
  | "doubtReply"
  | "outside"
  | "realize"
  | "refuse";

const ORDER: Step[] = [
  "arrive", "offer", "install", "setup", "sleep", "sleepReply", "worry", "worryReply",
  "who", "whoReply", "trust", "days", "daysChoice", "months", "suspicion", "agree",
  "doubt", "doubtReply", "outside", "realize", "refuse",
];

const PHONE_STEPS = new Set<Step>([
  "offer", "install", "setup", "sleep", "sleepReply", "worry", "worryReply", "who", "whoReply",
  "trust", "daysChoice", "suspicion", "agree", "doubt", "doubtReply", "outside", "refuse",
]);

interface Props {
  onDone: () => void;
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Prologue({ onDone }: Props) {
  const lang = store.data.lang;
  const copy = prologueCopy(lang);
  const [step, setStep] = useState<Step>("arrive");
  const [progress, setProgress] = useState(0);
  const [nameDraft, setNameDraft] = useState("Nyx");
  const [tone, setTone] = useState<NyxTone>("gentle");
  const [answers, setAnswers] = useState<PrologueAnswers>({ tone: "gentle", sleep: "awake", worry: "work", who: "nobody" });
  const [history, setHistory] = useState<NyxMessage[]>([]);
  const bgRef = useRef<HTMLImageElement>(null);
  const sleeperRef = useRef<HTMLImageElement>(null);
  const name = cleanNyxName(nameDraft);
  const late = ORDER.indexOf(step) >= ORDER.indexOf("months");
  const bg = late ? "./__cursor/assets/bg_prologue_apartment_neglected.webp" : "./__cursor/assets/bg_prologue_apartment_night.webp";
  const portrait = late ? "./__cursor/assets/portrait_nyx_unsettling.webp" : "./__cursor/assets/portrait_nyx.png";
  const face = step === "realize" || step === "refuse" ? "./game/portraits/player_wow.png" : "./game/portraits/player.png";
  const scene = sceneLine(lang, step, name);

  const finish = (chosen: string) => {
    store.setNyxName(chosen);
    onDone();
  };
  const skip = () => finish("Nyx");
  const go = (next: Step) => setStep(next);

  const placeSleeper = () => {
    const image = bgRef.current;
    const sleeper = sleeperRef.current;
    if (!image || !sleeper || !image.naturalWidth) return;
    const rect = image.getBoundingClientRect();
    const scale = Math.max(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
    const drawH = image.naturalHeight * scale;
    const offsetY = (rect.height - drawH) / 2;
    sleeper.style.left = `${86 * scale}px`;
    sleeper.style.top = `${offsetY + 206 * scale}px`;
    sleeper.style.width = `${168 * scale}px`;
  };

  useEffect(() => {
    placeSleeper();
    window.addEventListener("resize", placeSleeper);
    return () => window.removeEventListener("resize", placeSleeper);
  }, [bg]);

  useEffect(() => {
    if (step !== "install") return;
    setProgress(0);
    if (reducedMotion()) {
      setProgress(100);
      const timer = window.setTimeout(() => setStep("setup"), 400);
      return () => window.clearTimeout(timer);
    }
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const value = Math.min(100, Math.round(((now - started) / 2400) * 100));
      setProgress(value);
      if (value >= 100) {
        window.setTimeout(() => setStep("setup"), 280);
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [step]);

  const advance = () => {
    if (step === "refuse") {
      finish(name);
      return;
    }
    if (step === "install" || step === "setup") return;
    const next = ORDER[ORDER.indexOf(step) + 1];
    if (next) setStep(next);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        skip();
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (PHONE_STEPS.has(step) && step !== "offer") return;
      if (event.key === "Enter" || event.key === " " || event.key === "e" || event.key === "E") {
        event.preventDefault();
        advance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, name]);

  const remember = (nyx: string, player?: string) => {
    setHistory((current) => {
      const next = [...current];
      if (player) next.push({ from: "player", text: player });
      next.push({ from: "nyx", text: nyx });
      return next.slice(-4);
    });
  };

  const chooseSleep = (sleep: SleepAnswer) => {
    setAnswers((current) => ({ ...current, sleep, tone }));
    remember(sleepReply(lang, name, { ...answers, sleep, tone }), copy.sleep[sleep]);
    go("sleepReply");
  };
  const chooseWorry = (worry: WorryAnswer) => {
    setAnswers((current) => ({ ...current, worry }));
    remember(worryReply(lang, name, { ...answers, worry }), copy.worry[worry]);
    go("worryReply");
  };
  const chooseWho = (who: WhoAnswer) => {
    setAnswers((current) => ({ ...current, who }));
    remember(whoReply(lang, name, { ...answers, who }), copy.who[who]);
    go("whoReply");
  };

  const chat = useMemo(() => {
    if (step === "sleep") return { ask: copy.sleepAsk, choices: [
      { id: "awake", label: copy.sleep.awake },
      { id: "restless", label: copy.sleep.restless },
    ] };
    if (step === "sleepReply") return { ask: sleepReply(lang, name, answers) };
    if (step === "worry") return { ask: copy.worryAsk, choices: [
      { id: "work", label: copy.worry.work },
      { id: "alone", label: copy.worry.alone },
    ] };
    if (step === "worryReply") return { ask: worryReply(lang, name, answers) };
    if (step === "who") return { ask: copy.whoAsk, choices: [
      { id: "nobody", label: copy.who.nobody },
      { id: "coworker", label: copy.who.coworker },
    ] };
    if (step === "whoReply") return { ask: whoReply(lang, name, answers) };
    if (step === "trust") return { ask: trustReply(lang, name, answers) };
    if (step === "daysChoice") return { ask: daysNyxPing(lang, name, answers) };
    if (step === "suspicion") return { ask: copy.suspicionAsk };
    if (step === "agree") return { ask: monthsAgree(lang, name, answers) };
    if (step === "doubt") return { ask: copy.doubt };
    if (step === "doubtReply") return { ask: monthsDoubt(lang, name, answers) };
    if (step === "outside") return { ask: outsideMessages(lang, name).join(" ") };
    if (step === "refuse") return { ask: `${name}: ${copy.stillHere}` };
    return null;
  }, [answers, copy, lang, name, step]);

  const phoneMessages: NyxMessage[] = chat
    ? [...history.filter((message) => message.text !== chat.ask), { from: step === "suspicion" || step === "doubt" ? "player" : "nyx", text: chat.ask }]
    : history;

  return (
    <div className={`prologue ${late ? "late" : ""} ${step === "outside" ? "distort" : ""}`} data-testid="prologue" data-step={step}>
      <img ref={bgRef} className="prologue-bg" src={bg} alt="" onLoad={placeSleeper} />
      <img ref={sleeperRef} className="prologue-sleeper" data-testid="prologue-sleeper" src="./__cursor/assets/player_in_bed.png" alt="" />
      <button type="button" className="prologue-skip" data-testid="prologue-skip" onClick={skip}>
        {copy.skip}
      </button>

      {scene && (
        <div className="prologue-voices">
          <div className="prologue-narrator" data-testid="prologue-narrator">
            <span>{scene.narratorLabel}</span>
            <p>{scene.narrator}</p>
            {step === "realize" && <p className="prologue-clock" data-testid="prologue-clock">4:18</p>}
          </div>
          <div className="prologue-thought" data-testid="prologue-thought">
            <img src={face} alt="" />
            <div>
              <span>{scene.thoughtLabel}</span>
              <p data-testid="prologue-thought-text">{scene.thought}</p>
            </div>
          </div>
          {!PHONE_STEPS.has(step) && (
            <button type="button" className="btn primary" data-testid="prologue-continue" onClick={advance}>
              {step === "refuse" ? copy.seekHelp : copy.continue}
            </button>
          )}
          {step === "refuse" && (
            <button type="button" className="btn primary" data-testid="prologue-seek" onClick={() => finish(name)}>
              {copy.seekHelp}
            </button>
          )}
        </div>
      )}

      {PHONE_STEPS.has(step) && (
        <div data-testid="prologue-phone">
          {chat && <span className="sr-only" data-testid="prologue-line">{chat.ask}</span>}
          <span className="sr-only" data-testid="prologue-nyx-name">{name}</span>
          <NyxPhone
            portrait={portrait}
            displayName={step === "setup" || step === "offer" || step === "install" ? "Nyx" : name}
            messages={phoneMessages}
            choices={chat?.choices}
            onAdvance={(choice) => {
              if (choice === "awake" || choice === "restless") chooseSleep(choice);
              else if (choice === "work" || choice === "alone") chooseWorry(choice);
              else if (choice === "nobody" || choice === "coworker") chooseWho(choice);
              else if (step === "agree") go("doubt");
              else if (step === "suspicion") go("agree");
              else if (step === "doubt") go("doubtReply");
              else if (step === "outside") go("realize");
              else advance();
            }}
          >
            {step === "offer" ? (
              <div className="phone-panel" data-testid="prologue-offer">
                <img className="prologue-icon" src="./__cursor/assets/icon_nyx_app.webp" alt="" />
                <strong>{copy.offerTitle}</strong>
                <p>{copy.offerBody}</p>
                <button type="button" className="btn primary" data-testid="prologue-install" onClick={() => go("install")}>{copy.install}</button>
              </div>
            ) : step === "install" ? (
              <div className="phone-panel" data-testid="prologue-installing">
                <img className="prologue-icon" src="./__cursor/assets/icon_nyx_app.webp" alt="" />
                <strong>{progress >= 100 ? copy.installed : copy.installing}</strong>
                <div className="prologue-bar" data-testid="prologue-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
                  <span style={{ width: `${progress}%` }} />
                </div>
                <p>{progress}%</p>
              </div>
            ) : step === "setup" ? (
              <form
                className="phone-panel"
                data-testid="prologue-setup"
                onSubmit={(event) => {
                  event.preventDefault();
                  setAnswers((current) => ({ ...current, tone }));
                  store.setNyxName(name);
                  setHistory([{ from: "nyx", text: copy.sleepAsk }]);
                  go("sleep");
                }}
              >
                <strong>{copy.setupTitle}</strong>
                <label>
                  {copy.nameLabel}
                  <input
                    data-testid="prologue-name"
                    value={nameDraft}
                    maxLength={16}
                    placeholder={copy.nameHint}
                    autoComplete="off"
                    onChange={(event) => setNameDraft(event.target.value)}
                    onKeyDown={(event) => event.stopPropagation()}
                  />
                </label>
                <div className="phone-tones">
                  {(Object.keys(copy.tones) as NyxTone[]).map((id) => (
                    <button key={id} type="button" className={tone === id ? "btn primary" : "btn"} data-testid={`prologue-tone-${id}`} onClick={() => setTone(id)}>
                      {copy.tones[id]}
                    </button>
                  ))}
                </div>
                <button type="submit" className="btn primary" data-testid="prologue-begin">{copy.begin}</button>
              </form>
            ) : step === "daysChoice" ? (
              <div className="phone-panel">
                <p className="prologue-friend" data-testid="prologue-friend">{copy.friendPing}</p>
                <p className="nyx-bubble nyx">{daysNyxPing(lang, name, answers)}</p>
                <button type="button" className="btn primary" data-testid="prologue-answer-nyx" onClick={() => go("months")}>{copy.answerNyx}</button>
                <button type="button" className="btn" data-testid="prologue-ignore-friend" onClick={() => go("months")}>{copy.ignoreFriend}</button>
              </div>
            ) : step === "refuse" ? (
              <div className="phone-panel">
                <p className="nyx-bubble nyx">{copy.stillHere}</p>
                <button type="button" className="btn" data-testid="prologue-close" onClick={() => go("refuse")}>{copy.closeApp}</button>
              </div>
            ) : undefined}
          </NyxPhone>
          {chat?.choices?.map((choice) => (
            <button
              key={choice.id}
              type="button"
              className="prologue-hidden-choice"
              data-testid={`prologue-choice-${choice.id}`}
              onClick={() => {
                if (step === "sleep") chooseSleep(choice.id as SleepAnswer);
                if (step === "worry") chooseWorry(choice.id as WorryAnswer);
                if (step === "who") chooseWho(choice.id as WhoAnswer);
              }}
            >
              {choice.label}
            </button>
          ))}
          {step === "suspicion" && <button type="button" className="prologue-hidden-choice" data-testid="prologue-suspicion" onClick={() => go("agree")}>{copy.suspicion}</button>}
          {step === "doubt" && <button type="button" className="prologue-hidden-choice" data-testid="prologue-doubt" onClick={() => go("doubtReply")}>{copy.continue}</button>}
        </div>
      )}
    </div>
  );
}
