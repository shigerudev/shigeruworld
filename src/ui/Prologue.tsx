import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { voiceForSpeaker } from "../audio/babble";
import { uiBgm } from "../audio/uiBgm";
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
import { cleanNyxName, playerDisplayName, store } from "../state/store";
import { NyxPhone, type NyxMessage, type NyxPhoneHandle } from "./NyxPhone";
import { useTypewriter } from "./useTypewriter";

type Step =
  | "arrive"
  | "offer"
  | "install"
  | "setup"
  | "setupTone"
  | "sleep"
  | "sleepReply"
  | "worry"
  | "worryReply"
  | "who"
  | "whoReply"
  | "trust"
  | "days"
  | "daysFriend"
  | "daysChoice"
  | "months"
  | "lovePlayer"
  | "loveNyx"
  | "suspicion"
  | "agree"
  | "doubt"
  | "doubtReply"
  | "outside"
  | "outside2"
  | "outside3"
  | "friendMonths1"
  | "friendMonths2"
  | "friendMonths3"
  | "friendNyx"
  | "friendClose"
  | "catharsis1"
  | "catharsis2"
  | "catharsis3"
  | "catharsisShame"
  | "catharsis4"
  | "realize"
  | "refuse"
  | "stillHere"
  | "search"
  | "result"
  | "consider";

const ORDER: Step[] = [
  "arrive", "offer", "install", "setup", "setupTone", "sleep", "sleepReply", "worry", "worryReply",
  "who", "whoReply", "trust", "days", "daysFriend", "daysChoice", "months", "lovePlayer", "loveNyx", "suspicion", "agree",
  "doubt", "doubtReply", "outside", "outside2", "outside3",
  "friendMonths1", "friendMonths2", "friendMonths3", "friendNyx", "friendClose",
  "catharsis1", "catharsis2", "catharsis3", "catharsisShame", "catharsis4",
  "search", "result", "consider",
];

const PHONE_STEPS = new Set<Step>([
  "offer", "install", "setup", "setupTone", "sleep", "sleepReply", "worry", "worryReply", "who", "whoReply",
  "trust", "daysFriend", "daysChoice", "lovePlayer", "loveNyx", "suspicion", "agree", "doubt", "doubtReply", "outside", "outside2",
  "outside3", "friendMonths1", "friendMonths2", "friendMonths3", "friendNyx", "friendClose", "search", "result",
]);

const TONES: NyxTone[] = ["gentle", "direct", "warm"];

interface Props {
  onDone: () => void;
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function sceneStep(step: Step): string {
  if (step === "daysFriend" || step === "daysChoice") return "days";
  if (step === "outside2" || step === "outside3") return "outside";
  return step;
}

function savedStep(value: string, bonded: boolean): Step {
  const legacy: Record<string, Step> = { realize: "friendMonths1", refuse: "friendMonths1", stillHere: "friendMonths1" };
  const raw = legacy[value] ?? value;
  const step = ORDER.includes(raw as Step) ? raw as Step : "arrive";
  if (!bonded && ORDER.indexOf(step) > ORDER.indexOf("months") && step !== "lovePlayer" && step !== "loveNyx") return "lovePlayer";
  return step;
}

/** One large bottom box: narrator first, then player — never both at once. */
function PrologueVoiceBox({
  beat,
  narratorLabel,
  thoughtLabel,
  narrator,
  thought,
  portrait,
  showContinue,
  continueLabel,
  seekLabel,
  isConsider,
  onContinue,
  onSeek,
  onBeatDone,
  /** Still needs input (typewriter, next beat, or waiting while dual-gate partner finishes). */
  pending,
  /** When false, parent owns Enter/Space (dual phone+dialogue). */
  keysEnabled,
  activateRef,
}: {
  beat: 0 | 1;
  narratorLabel: string;
  thoughtLabel: string;
  narrator: string;
  thought: string;
  portrait: string;
  showContinue: boolean;
  continueLabel: string;
  seekLabel: string;
  isConsider: boolean;
  onContinue: () => void;
  onSeek: () => void;
  onBeatDone: () => void;
  pending: boolean;
  keysEnabled: boolean;
  activateRef?: MutableRefObject<(() => void) | null>;
}) {
  const isNarrator = beat === 0;
  const text = isNarrator ? narrator : thought;
  const voice = isNarrator ? voiceForSpeaker("narrator") : voiceForSpeaker("player");
  const { shown, done, complete } = useTypewriter(text, voice, true);

  const activate = () => {
    if (!done) {
      complete();
      return;
    }
    onBeatDone();
  };

  useEffect(() => {
    if (!activateRef) return;
    activateRef.current = activate;
    return () => {
      activateRef.current = null;
    };
  });

  useEffect(() => {
    if (!keysEnabled) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (event.key === "Enter" || event.key === " " || event.key === "e" || event.key === "E") {
        event.preventDefault();
        event.stopPropagation();
        activate();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [done, beat, text, keysEnabled]);

  return (
    <div
      className="prologue-voices"
      data-testid="prologue-voices"
      data-beat={beat}
      data-pending={pending ? "1" : "0"}
      onClick={(event) => event.stopPropagation()}
    >
      <div
        className={`prologue-line ${isNarrator ? "prologue-narrator" : "prologue-thought"}`}
        data-testid={isNarrator ? "prologue-narrator" : "prologue-thought"}
        onClick={activate}
        role="button"
        tabIndex={0}
      >
        {!isNarrator && <img src={portrait} alt="" />}
        <div className="prologue-line-body">
          <span>{isNarrator ? narratorLabel : thoughtLabel}</span>
          <p data-testid={isNarrator ? "prologue-narrator-text" : "prologue-thought-text"}>{shown}</p>
          {pending && done && (
            <em className="advance blink" data-testid="prologue-advance">
              ▼
            </em>
          )}
        </div>
      </div>
      {showContinue && done && beat === 1 && !isConsider && (
        <button type="button" className="btn primary" data-testid="prologue-continue" onClick={onContinue}>
          {continueLabel}
        </button>
      )}
      {showContinue && done && beat === 1 && isConsider && (
        <button type="button" className="btn primary" data-testid="prologue-seek" onClick={onSeek}>
          {seekLabel}
        </button>
      )}
    </div>
  );
}

export function Prologue({ onDone }: Props) {
  const lang = store.data.lang;
  const copy = prologueCopy(lang);
  const saved = store.data.prologue;
  const [step, setStep] = useState<Step>(() => savedStep(saved.step, saved.bonded));
  const [progress, setProgress] = useState(0);
  const [nameDraft, setNameDraft] = useState(saved.name || "Nyx");
  const [tone, setTone] = useState<NyxTone>(saved.tone);
  const [answers, setAnswers] = useState<PrologueAnswers>({ tone: saved.tone, sleep: saved.sleep, worry: saved.worry, who: saved.who });
  /** 0 = narrator line only, 1 = player line only. */
  const [voiceBeat, setVoiceBeat] = useState<0 | 1>(0);
  const [dialogueDone, setDialogueDone] = useState(false);
  const [phoneDone, setPhoneDone] = useState(false);
  const bgRef = useRef<HTMLImageElement>(null);
  const sleeperRef = useRef<HTMLImageElement>(null);
  const phoneHandleRef = useRef<NyxPhoneHandle | null>(null);
  const dialogueActivateRef = useRef<(() => void) | null>(null);
  const dialogueDoneRef = useRef(false);
  const phoneDoneRef = useRef(false);
  const dualFlushedRef = useRef(false);
  const phoneActionRef = useRef<(() => void) | null>(null);
  const name = cleanNyxName(nameDraft);
  const late = ORDER.indexOf(step) >= ORDER.indexOf("months");
  const phoneOpen = PHONE_STEPS.has(step);
  const bg = late ? "./__cursor/assets/bg_prologue_apartment_neglected_nophone.png" : "./__cursor/assets/bg_prologue_apartment_night_nophone.png";
  const portrait = late ? "./__cursor/assets/portrait_nyx_unsettling.webp" : "./__cursor/assets/portrait_nyx.png";
  const ashamed = step === "catharsisShame";
  const face = ashamed
    ? "./game/portraits/player_ashamed.png"
    : step === "catharsis1" || step === "catharsis2" || step === "catharsis3" || step === "catharsis4" || step === "search" || step === "result" || step === "consider"
      ? "./game/portraits/player_wow.png"
      : "./game/portraits/player.png";
  const sleeper = ashamed ? "./game/props/player_in_bed_ashamed.png" : "./__cursor/assets/player_in_bed_lying_phone_hires.png";
  const playerLabel = playerDisplayName(lang);
  const sceneCopy = sceneLine(lang, sceneStep(step), name);
  const scene = sceneCopy ? { ...sceneCopy, thoughtLabel: playerLabel } : null;
  /** Phone UI + bottom dialogue together — both must finish before the scene continues. */
  const dualMode = Boolean(phoneOpen && scene);

  const finish = (chosen: string) => {
    store.completePrologue(chosen);
    onDone();
  };
  const skip = () => finish("Nyx");
  const go = (next: Step) => setStep(next);

  const advance = () => {
    if (step === "consider") {
      finish(name);
      return;
    }
    if (step === "install" || step === "setup" || step === "setupTone") return;
    const next = ORDER[ORDER.indexOf(step) + 1];
    if (next) setStep(next);
  };

  const flushDual = () => {
    if (!dialogueDoneRef.current || !phoneDoneRef.current) return;
    if (dualFlushedRef.current) return;
    dualFlushedRef.current = true;
    const action = phoneActionRef.current;
    phoneActionRef.current = null;
    if (action) action();
    else advance();
  };

  const markDialogueDone = () => {
    if (!dialogueDoneRef.current) {
      dialogueDoneRef.current = true;
      setDialogueDone(true);
    }
    flushDual();
  };

  const markPhoneDone = (action?: () => void) => {
    if (action) phoneActionRef.current = action;
    if (!phoneDoneRef.current) {
      phoneDoneRef.current = true;
      setPhoneDone(true);
    }
    flushDual();
  };

  const runPhoneOrGate = (action: () => void) => {
    if (dualMode) markPhoneDone(action);
    else action();
  };

  const placeSleeper = () => {
    const image = bgRef.current;
    const sleeper = sleeperRef.current;
    if (!image || !sleeper || !image.naturalWidth) return;
    const rect = image.getBoundingClientRect();
    const scale = Math.max(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
    const drawH = image.naturalHeight * scale;
    const offsetY = (rect.height - drawH) / 2;
    sleeper.style.left = `${115 * scale}px`;
    sleeper.style.top = `${offsetY + 200 * scale}px`;
    sleeper.style.width = `${140 * scale}px`;
    sleeper.style.height = `${186 * scale}px`;
  };

  useEffect(() => {
    placeSleeper();
    window.addEventListener("resize", placeSleeper);
    return () => window.removeEventListener("resize", placeSleeper);
  }, [bg]);

  useEffect(() => {
    uiBgm.set(late ? "neglected" : "intro");
  }, [late]);

  useEffect(() => {
    setVoiceBeat(0);
    setDialogueDone(false);
    setPhoneDone(false);
    dialogueDoneRef.current = false;
    phoneDoneRef.current = false;
    dualFlushedRef.current = false;
    phoneActionRef.current = null;
    // Non-dual steps don't use the gate flags; keep them satisfied so pending props stay simple.
    if (!dualMode) {
      phoneDoneRef.current = true;
      setPhoneDone(true);
      dialogueDoneRef.current = true;
      setDialogueDone(true);
    }
    // Intentionally step/dualMode only — `scene` is a fresh object each render.
  }, [step, dualMode]);

  useEffect(() => {
    store.savePrologue({
      done: false,
      step,
      name: nameDraft,
      tone: answers.tone,
      sleep: answers.sleep,
      worry: answers.worry,
      who: answers.who,
      bonded: ORDER.indexOf(step) > ORDER.indexOf("loveNyx"),
    });
  }, [step, nameDraft, answers]);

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

  const chooseTone = (next: NyxTone) => {
    setTone(next);
    setAnswers((current) => ({ ...current, tone: next }));
    store.setNyxName(name);
    go("sleep");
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
      if (step === "setupTone") {
        if (event.key === "1" || event.key === "2" || event.key === "3") {
          event.preventDefault();
          chooseTone(TONES[Number(event.key) - 1]);
        }
        return;
      }

      if (dualMode) {
        if (event.key === "1" || event.key === "2") {
          if (phoneDoneRef.current) return;
          const buttons = Array.from(
            document.querySelectorAll<HTMLButtonElement>(".nyx-choices .btn, .prologue-hidden-choice"),
          );
          const index = Number(event.key) - 1;
          if (buttons[index]) {
            event.preventDefault();
            event.stopPropagation();
            buttons[index].click();
          }
          return;
        }
        if (event.key === "Enter" || event.key === " " || event.key === "e" || event.key === "E") {
          event.preventDefault();
          event.stopPropagation();
          // Dialogue pending first, then phone — never soft-lock.
          if (!dialogueDoneRef.current) {
            dialogueActivateRef.current?.();
            return;
          }
          if (!phoneDoneRef.current) {
            const phone = phoneHandleRef.current;
            if (phone?.choosing && phone.typingDone) return; // wait for 1/2
            // Children panels (install / friend SMS / close): nudge via tryAdvance → onAdvance.
            phone?.tryAdvance();
          }
          return;
        }
        return;
      }

      if (step === "daysFriend" && (event.key === "Enter" || event.key === " " || event.key === "e" || event.key === "E")) {
        event.preventDefault();
        go("daysChoice");
        return;
      }
      if (step === "friendClose" && (event.key === "Enter" || event.key === " " || event.key === "e" || event.key === "E")) {
        event.preventDefault();
        go("catharsis1");
        return;
      }
      // Non-phone scene lines: PrologueVoiceBox owns Enter/Space (typewriter + alternate).
      if (scene && !phoneOpen) return;
      if (phoneOpen && step !== "offer") return;
      if (event.key === "Enter" || event.key === " " || event.key === "e" || event.key === "E") {
        event.preventDefault();
        advance();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [step, name, phoneOpen, scene, dualMode]);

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
    if (step === "daysChoice") return {
      ask: daysNyxPing(lang, name, answers),
      choices: [
        { id: "answer", label: copy.answerNyx(name) },
        { id: "ignore", label: copy.ignoreFriend(name) },
      ],
    };
    if (step === "lovePlayer") return { ask: copy.loveAsk(name) };
    if (step === "loveNyx") return { ask: copy.loveReply(name) };
    if (step === "suspicion") return { ask: copy.suspicionAsk(name) };
    if (step === "agree") return { ask: monthsAgree(lang, name, answers) };
    if (step === "doubt") return { ask: copy.doubt(name) };
    if (step === "doubtReply") return { ask: monthsDoubt(lang, name, answers) };
    if (step === "outside" || step === "outside2" || step === "outside3") {
      const lines = outsideMessages(lang, name);
      const index = step === "outside" ? 0 : step === "outside2" ? 1 : 2;
      return { ask: lines[index] };
    }
    if (step === "friendMonths1") return { ask: copy.friendMonths[0] };
    if (step === "friendMonths2") return { ask: copy.friendMonths[1] };
    if (step === "friendMonths3") return { ask: copy.friendMonths[2] };
    if (step === "friendNyx") return { ask: copy.friendNyx(name) };
    return null;
  }, [answers, copy, lang, name, step]);

  const friendStep = step === "friendMonths1" || step === "friendMonths2" || step === "friendMonths3";
  const phoneMessages: NyxMessage[] = useMemo(() => {
    if (!chat) return [];
    const from: NyxMessage["from"] = friendStep
      ? "friend"
      : step === "lovePlayer" || step === "suspicion" || step === "doubt"
        ? "player"
        : "nyx";
    return [{ from, text: chat.ask }];
  }, [chat, friendStep, step]);

  const activatePendingSide = () => {
    if (!dualMode) return;
    if (!dialogueDoneRef.current) {
      dialogueActivateRef.current?.();
      return;
    }
    if (!phoneDoneRef.current) {
      const phone = phoneHandleRef.current;
      if (phone?.choosing && phone.typingDone) return;
      phone?.tryAdvance();
    }
  };

  return (
    <div
      className={`prologue ${late ? "late" : ""} ${phoneOpen ? "phone-open" : ""} ${step === "daysChoice" ? "days-choice" : ""} ${step === "search" || step === "result" ? "search-step" : ""} ${step === "outside" || step === "outside2" || step === "outside3" ? "distort" : ""}`}
      data-testid="prologue"
      data-step={step}
      data-dual={dualMode ? "1" : "0"}
      data-dialogue-done={dialogueDone ? "1" : "0"}
      data-phone-done={phoneDone ? "1" : "0"}
      onClick={(event) => {
        if (!dualMode) return;
        const target = event.target as HTMLElement | null;
        if (!target) return;
        if (target.closest("button, input, textarea, a, label, .nyx-choices, .phone-tones, .phone-panel, .phone-search, .phone-result")) return;
        activatePendingSide();
      }}
    >
      <img ref={bgRef} className="prologue-bg" src={bg} alt="" onLoad={placeSleeper} />
      <img ref={sleeperRef} className="prologue-sleeper" data-testid="prologue-sleeper" src={sleeper} alt="" />
      {phoneOpen && <div className="prologue-dim" data-testid="prologue-dim" />}
      {(step === "days" || step === "months") && (
        <div className="prologue-calendar" data-testid="prologue-calendar" data-calendar={step} aria-hidden="true">
          <div className="calendar-rings"><span /><span /><span /></div>
          <p className="calendar-kicker">{copy.calendarLabel}</p>
          <strong>{step === "months" ? copy.calendarMonths : copy.calendarDays}</strong>
          <div className="calendar-stack">
            {(step === "months" ? copy.calendarMonthNames.slice(0, 6) : ["1", "2", "3", "4", "5", "6"]).map((label, index) => (
              <div key={label} className={`calendar-page ${step === "months" ? "calendar-month" : ""}`} style={{ animationDelay: `${index * 0.38}s` }}>
                <span>{label}</span>
              </div>
            ))}
            <div className={`calendar-page calendar-page-final ${step === "months" ? "calendar-month" : ""}`}>
              <span>{step === "months" ? copy.calendarMonthNames[6] : "7"}</span>
            </div>
          </div>
        </div>
      )}
      <button type="button" className="prologue-skip" data-testid="prologue-skip" onClick={skip}>
        {copy.skip}
      </button>

      {scene && (
        <PrologueVoiceBox
          key={`${step}-${voiceBeat}`}
          beat={voiceBeat}
          narratorLabel={scene.narratorLabel}
          thoughtLabel={scene.thoughtLabel}
          narrator={scene.narrator}
          thought={scene.thought}
          portrait={face}
          showContinue={!dualMode && (!phoneOpen || step === "consider")}
          continueLabel={copy.continue}
          seekLabel={copy.seekHelp}
          isConsider={step === "consider"}
          onContinue={advance}
          onSeek={() => finish(name)}
          pending={dualMode ? !dialogueDone : true}
          keysEnabled={!dualMode}
          activateRef={dialogueActivateRef}
          onBeatDone={() => {
            if (voiceBeat === 0) {
              setVoiceBeat(1);
              return;
            }
            if (dualMode) {
              markDialogueDone();
              return;
            }
            // After player line: advance step when no phone UI is driving the beat.
            if (!phoneOpen && step !== "consider") advance();
          }}
        />
      )}

      {phoneOpen && (
        <div data-testid="prologue-phone" onClick={(event) => event.stopPropagation()}>
          {chat && <span className="sr-only" data-testid="prologue-line">{chat.ask}</span>}
          <span className="sr-only" data-testid="prologue-nyx-name">{name}</span>
          <NyxPhone
            portrait={portrait}
            playerPortrait="./game/portraits/player.png"
            playerLabel={playerLabel}
            friendPortrait="./game/portraits/friend.svg"
            friendLabel={copy.friendName}
            channelLabel={friendStep ? copy.friendChannel : undefined}
            displayName={friendStep || step === "daysFriend" ? copy.friendName : step === "setup" || step === "setupTone" || step === "offer" || step === "install" ? "Nyx" : step === "search" || step === "result" ? copy.searchLabel : name}
            variant={friendStep || step === "daysFriend" ? "sms" : "nyx"}
            messages={phoneMessages}
            choices={chat?.choices}
            disableKeys={dualMode}
            pending={dualMode ? !phoneDone : true}
            handleRef={phoneHandleRef}
            onAdvance={(choice) => {
              runPhoneOrGate(() => {
                if (choice === "awake" || choice === "restless") chooseSleep(choice);
                else if (choice === "work" || choice === "alone") chooseWorry(choice);
                else if (choice === "nobody" || choice === "coworker") chooseWho(choice);
                else if (choice === "answer" || choice === "ignore") go("months");
                else if (step === "agree") go("doubt");
                else if (step === "suspicion") go("agree");
                else if (step === "doubt") go("doubtReply");
                else if (step === "outside3") go("friendMonths1");
                else advance();
              });
            }}
          >
            {step === "offer" ? (
              <div className="phone-panel" data-testid="prologue-offer">
                <img className="prologue-icon" src="./__cursor/assets/icon_nyx_app.webp" alt="" />
                <strong>{copy.offerTitle}</strong>
                <p>{copy.offerBody}</p>
                <button type="button" className="btn primary" data-testid="prologue-install" onClick={() => runPhoneOrGate(() => go("install"))}>{copy.install}</button>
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
                  store.setNyxName(name);
                  go("setupTone");
                }}
              >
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
                <button type="submit" className="btn primary" data-testid="prologue-begin">{copy.continue}</button>
              </form>
            ) : step === "setupTone" ? (
              <div className="phone-panel" data-testid="prologue-tone">
                <strong>{copy.toneLabel}</strong>
                <div className="phone-tones">
                  {TONES.map((id, index) => (
                    <button key={id} type="button" className="btn" data-testid={`prologue-tone-${id}`} onClick={() => chooseTone(id)}>
                      {index + 1}. {copy.tones[id]}
                    </button>
                  ))}
                </div>
              </div>
            ) : step === "daysFriend" ? (
              <div className="phone-panel" data-testid="prologue-friend-panel">
                <p className="phone-sms-label" data-testid="prologue-friend-channel">{copy.friendChannel}</p>
                <p className="phone-sms-bubble prologue-friend" data-testid="prologue-friend">{copy.friendPing}</p>
                <button type="button" className="btn primary" data-testid="prologue-friend-continue" onClick={() => runPhoneOrGate(() => go("daysChoice"))}>{copy.continue}</button>
              </div>
            ) : step === "friendClose" ? (
              <div className="phone-panel">
                <button type="button" className="btn" data-testid="prologue-close" onClick={() => runPhoneOrGate(() => go("catharsis1"))}>{copy.closePhone}</button>
              </div>
            ) : step === "search" ? (
              <form
                className="phone-search"
                data-testid="prologue-search"
                onSubmit={(event) => {
                  event.preventDefault();
                  runPhoneOrGate(() => go("result"));
                }}
              >
                <label>
                  {copy.searchLabel}
                  <input data-testid="prologue-search-query" defaultValue={copy.searchQuery} readOnly />
                </label>
                <button type="submit" className="btn primary" data-testid="prologue-search-go">{copy.searchAction}</button>
              </form>
            ) : step === "result" ? (
              <div className="phone-result" data-testid="prologue-search-result">
                <img src="./game/portraits/hugo.png" alt="" />
                <strong>{copy.resultName}</strong>
                <p data-testid="prologue-search-role">{copy.resultRole}</p>
                <p>{copy.resultBody}</p>
                <button type="button" className="btn primary" data-testid="prologue-result-continue" onClick={() => runPhoneOrGate(() => go("consider"))}>{copy.continue}</button>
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
          {step === "daysChoice" && (
            <>
              <button type="button" className="prologue-hidden-choice" data-testid="prologue-answer-nyx" onClick={() => runPhoneOrGate(() => go("months"))}>{copy.answerNyx(name)}</button>
              <button type="button" className="prologue-hidden-choice" data-testid="prologue-ignore-friend" onClick={() => runPhoneOrGate(() => go("months"))}>{copy.ignoreFriend(name)}</button>
            </>
          )}
          {step === "suspicion" && <button type="button" className="prologue-hidden-choice" data-testid="prologue-suspicion" onClick={() => runPhoneOrGate(() => go("agree"))}>{copy.suspicion}</button>}
          {step === "doubt" && <button type="button" className="prologue-hidden-choice" data-testid="prologue-doubt" onClick={() => runPhoneOrGate(() => go("doubtReply"))}>{copy.continue}</button>}
          {step === "friendClose" && <button type="button" className="prologue-hidden-choice" data-testid="prologue-close-hidden" onClick={() => runPhoneOrGate(() => go("catharsis1"))}>{copy.closePhone}</button>}
        </div>
      )}
    </div>
  );
}
