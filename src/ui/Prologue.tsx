import { useEffect, useMemo, useState } from "react";
import {
  daysNyxPing,
  monthsAgree,
  monthsDoubt,
  outsideMessages,
  prologueCopy,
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
import { NyxPhone } from "./NyxPhone";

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
  "arrive",
  "offer",
  "install",
  "setup",
  "sleep",
  "sleepReply",
  "worry",
  "worryReply",
  "who",
  "whoReply",
  "trust",
  "days",
  "daysChoice",
  "months",
  "suspicion",
  "agree",
  "doubt",
  "doubtReply",
  "outside",
  "realize",
  "refuse",
];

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
  const [answers, setAnswers] = useState<PrologueAnswers>({
    tone: "gentle",
    sleep: "awake",
    worry: "work",
    who: "nobody",
  });
  const name = cleanNyxName(nameDraft);
  const late = ORDER.indexOf(step) >= ORDER.indexOf("months");
  const bg = late ? "./__cursor/assets/bg_prologue_apartment_neglected.webp" : "./__cursor/assets/bg_prologue_apartment_night.webp";
  const portrait = late ? "./__cursor/assets/portrait_nyx_unsettling.webp" : "./__cursor/assets/portrait_nyx.png";

  const finish = (chosen: string) => {
    store.setNyxName(chosen);
    onDone();
  };

  const skip = () => finish("Nyx");

  const go = (next: Step) => setStep(next);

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

  useEffect(() => {
    if (step !== "days" && step !== "outside") return;
    if (reducedMotion()) return;
    const timer = window.setTimeout(() => setStep(step === "days" ? "daysChoice" : "realize"), step === "days" ? 2800 : 2600);
    return () => window.clearTimeout(timer);
  }, [step]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        skip();
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (step === "setup" || step === "install" || step === "offer" || step === "daysChoice" || step === "suspicion" || step === "doubt" || step === "refuse") return;
      if (event.key === "Enter" || event.key === " " || event.key === "e" || event.key === "E") {
        event.preventDefault();
        advance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, name]);

  const advance = () => {
    const index = ORDER.indexOf(step);
    if (step === "refuse") {
      finish(name);
      return;
    }
    if (step === "install" || step === "setup" || step === "offer") return;
    const next = ORDER[index + 1];
    if (next) setStep(next);
  };

  const chooseSleep = (sleep: SleepAnswer) => {
    setAnswers((current) => ({ ...current, sleep, tone }));
    go("sleepReply");
  };
  const chooseWorry = (worry: WorryAnswer) => {
    setAnswers((current) => ({ ...current, worry }));
    go("worryReply");
  };
  const chooseWho = (who: WhoAnswer) => {
    setAnswers((current) => ({ ...current, who }));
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
    if (step === "refuse") return { ask: `${name}: ${copy.stillHere}` };
    return null;
  }, [answers, copy, lang, name, step]);

  return (
    <div className={`prologue ${late ? "late" : ""} ${step === "outside" ? "distort" : ""}`} data-testid="prologue" data-step={step}>
      <img className="prologue-bg" src={bg} alt="" />
      <button type="button" className="prologue-skip" data-testid="prologue-skip" onClick={skip}>
        {copy.skip}
      </button>

      {(step === "arrive" || step === "realize") && (
        <div className="prologue-card" data-testid="prologue-card">
          <h2>{step === "arrive" ? copy.arriveTitle : copy.realizeTitle}</h2>
          <p>{step === "arrive" ? copy.arriveBody : copy.realizeBody}</p>
          {step === "realize" && <p className="prologue-clock" data-testid="prologue-clock">4:18</p>}
          <button type="button" className="btn primary" data-testid="prologue-continue" onClick={advance}>
            {copy.continue}
          </button>
        </div>
      )}

      {step === "offer" && (
        <div className="prologue-card" data-testid="prologue-offer">
          <img className="prologue-icon" src="./__cursor/assets/icon_nyx_app.webp" alt="" />
          <h2>{copy.offerTitle}</h2>
          <p>{copy.offerBody}</p>
          <button type="button" className="btn primary" data-testid="prologue-install" onClick={() => go("install")}>
            {copy.install}
          </button>
        </div>
      )}

      {step === "install" && (
        <div className="prologue-card" data-testid="prologue-installing">
          <img className="prologue-icon" src="./__cursor/assets/icon_nyx_app.webp" alt="" />
          <h2>{progress >= 100 ? copy.installed : copy.installing}</h2>
          <div className="prologue-bar" data-testid="prologue-progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} role="progressbar">
            <span style={{ width: `${progress}%` }} />
          </div>
          <p>{progress}%</p>
        </div>
      )}

      {step === "setup" && (
        <form
          className="prologue-card"
          data-testid="prologue-setup"
          onSubmit={(event) => {
            event.preventDefault();
            setAnswers((current) => ({ ...current, tone }));
            store.setNyxName(name);
            go("sleep");
          }}
        >
          <h2>{copy.setupTitle}</h2>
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
          <fieldset>
            <legend>{copy.toneLabel}</legend>
            {(Object.keys(copy.tones) as NyxTone[]).map((id) => (
              <button
                key={id}
                type="button"
                className={tone === id ? "btn primary" : "btn"}
                data-testid={`prologue-tone-${id}`}
                onClick={() => setTone(id)}
              >
                {copy.tones[id]}
              </button>
            ))}
          </fieldset>
          <button type="submit" className="btn primary" data-testid="prologue-begin">
            {copy.begin}
          </button>
        </form>
      )}

      {chat && step !== "daysChoice" && step !== "suspicion" && step !== "doubt" && step !== "refuse" && (
        <div data-testid="prologue-phone">
          <span className="sr-only" data-testid="prologue-line">{chat.ask}</span>
          <span className="sr-only" data-testid="prologue-nyx-name">{name}</span>
          <NyxPhone
            portrait={portrait}
            messages={[{ from: step === "sleep" || step === "worry" || step === "who" ? "nyx" : "nyx", text: chat.ask }]}
            choices={chat.choices}
            onAdvance={(choice) => {
              if (choice === "awake" || choice === "restless") chooseSleep(choice);
              else if (choice === "work" || choice === "alone") chooseWorry(choice);
              else if (choice === "nobody" || choice === "coworker") chooseWho(choice);
              else if (step === "agree") go("doubt");
              else advance();
            }}
          />
          {chat.choices?.map((choice) => (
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
        </div>
      )}

      {(step === "suspicion" || step === "doubt" || step === "refuse" || step === "daysChoice") && chat && (
        <div className="prologue-phone" data-testid="prologue-phone">
          <div className="prologue-phone-head">
            <img src={portrait} alt="" />
            <strong data-testid="prologue-nyx-name">{name}</strong>
          </div>
          {step === "daysChoice" && <p className="prologue-friend" data-testid="prologue-friend">{copy.friendPing}</p>}
          <p className="prologue-line" data-testid="prologue-line">{chat.ask}</p>
          {step === "suspicion" ? (
            <button type="button" className="btn primary" data-testid="prologue-suspicion" onClick={() => go("agree")}>
              {copy.suspicion}
            </button>
          ) : step === "doubt" ? (
            <button type="button" className="btn primary" data-testid="prologue-doubt" onClick={() => go("doubtReply")}>
              {copy.continue}
            </button>
          ) : step === "refuse" ? (
            <div className="prologue-choices">
              <button type="button" className="btn" data-testid="prologue-close" onClick={() => go("refuse")}>
                {copy.closeApp}
              </button>
              <button type="button" className="btn primary" data-testid="prologue-seek" onClick={() => finish(name)}>
                {copy.seekHelp}
              </button>
            </div>
          ) : null}
        </div>
      )}

      {step === "days" && (
        <div className="prologue-card montage" data-testid="prologue-days">
          <h2>{copy.daysTitle}</h2>
          <p>{copy.daysBody}</p>
          <div className="prologue-notes" aria-hidden="true">
            <span>1</span><span>3</span><span>7</span>
          </div>
          <button type="button" className="btn primary" data-testid="prologue-continue" onClick={() => go("daysChoice")}>
            {copy.continue}
          </button>
        </div>
      )}

      {step === "daysChoice" && (
        <div className="prologue-choice-bar">
          <button type="button" className="btn primary" data-testid="prologue-answer-nyx" onClick={() => go("months")}>
            {copy.answerNyx}
          </button>
          <button type="button" className="btn" data-testid="prologue-ignore-friend" onClick={() => go("months")}>
            {copy.ignoreFriend}
          </button>
        </div>
      )}

      {step === "months" && (
        <div className="prologue-card montage" data-testid="prologue-months">
          <h2>{copy.monthsTitle}</h2>
          <p>{copy.monthsBody}</p>
          <button type="button" className="btn primary" data-testid="prologue-continue" onClick={() => go("suspicion")}>
            {copy.continue}
          </button>
        </div>
      )}

      {step === "outside" && (
        <div className="prologue-outside" data-testid="prologue-outside">
          {outsideMessages(lang, name).map((line) => (
            <p key={line}>{line}</p>
          ))}
          <button type="button" className="btn primary" data-testid="prologue-continue" onClick={() => go("realize")}>
            {copy.continue}
          </button>
        </div>
      )}
    </div>
  );
}
