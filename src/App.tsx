import { useEffect, useRef, useState } from "react";
import { createGame } from "./game/createGame";
import { bus } from "./game/bus";
import { store } from "./state/store";
import { memoryCopy, t } from "./i18n/strings";
import { TitleScreen } from "./ui/TitleScreen";
import { Prologue } from "./ui/Prologue";
import { withNyxName } from "./state/store";
import { Hud } from "./ui/Hud";
import { DialogueBox } from "./ui/DialogueBox";
import { ItemReveal } from "./ui/ItemReveal";
import { ItemMenu } from "./ui/ItemMenu";
import { ShigeruGear } from "./ui/ShigeruGear";
import { AgentPopup } from "./ui/AgentPopup";
import { HugoPC } from "./ui/HugoPC";
import { TouchControls } from "./ui/TouchControls";
import { GamepadSupport } from "./ui/GamepadSupport";
import { StoryOverlays } from "./ui/StoryOverlays";
import { RescuerName } from "./ui/RescuerName";
import { PlayerName } from "./ui/PlayerName";
import { NyxEnding } from "./ui/NyxEnding";
import { HauntedTitle } from "./ui/HauntedTitle";
import { readHaunt, writeHaunt, type HauntState } from "./ui/nyxHaunt";
import { RedemptionEnding } from "./ui/RedemptionEnding";
import { flushPendingSurvey, SurveyAgent, type SurveyEnding } from "./ui/SurveyAgent";
import { RaveLeaveButton } from "./ui/RaveLeaveButton";
import { MemoryPopup } from "./ui/MemoryPopup";
import { nyxEndingUiBgm, uiBgm } from "./audio/uiBgm";
import { isPortraitMobile, onPortraitChange } from "./ui/isPortraitMobile";
import type { AgentId, GearTabId } from "./i18n/gearGuide";
import type { ZoneId } from "./state/store";
import type Phaser from "phaser";

interface Toast {
  title: string;
  body: string;
}

interface AgentPopupState {
  agent: AgentId;
  toast: string;
  tip: string;
}

interface GearFocus {
  tab?: GearTabId;
  agent?: AgentId;
  tip?: string | null;
  tour?: boolean;
}

export default function App() {
  const [, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [gameRestore, setGameRestore] = useState(0);
  const [naming, setNaming] = useState(false);
  const [prologue, setPrologue] = useState(false);
  const [gear, setGear] = useState(false);
  const [gearFocus, setGearFocus] = useState<GearFocus>({});
  const [agentPopup, setAgentPopup] = useState<AgentPopupState | null>(null);
  const [pc, setPc] = useState(false);
  const [finale, setFinale] = useState(false);
  const [nyxEnding, setNyxEnding] = useState(
    () => store.hasFlag("nyxEnding") || store.hasFlag("nyxEndingDone"),
  );
  const [redemption, setRedemption] = useState<"awaken" | "happy" | null>(() => (readHaunt() === "awaken" ? "awaken" : null));
  const [debugSurvey, setDebugSurvey] = useState<{ lang: "es" | "en"; ending: SurveyEnding } | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("survey") === "1") {
        const qLang = params.get("lang") === "en" ? "en" : "es";
        const rawEnd = params.get("ending");
        const qEnd: SurveyEnding =
          rawEnd === "nyx_redemption" || rawEnd === "both" ? rawEnd : "happy";
        return { lang: qLang, ending: qEnd };
      }
    } catch { /* ignore */ }
    return null;
  });
  const [haunt, setHaunt] = useState<HauntState | null>(() => readHaunt());
  /** True once the player pressed Continuar on the haunted title (the déjà-vu replay). */
  const [hauntReplay, setHauntReplay] = useState(false);
  const hauntShort = useRef(readHaunt() !== null);
  const [zone, setZone] = useState<ZoneId>(store.data.zone);
  const [rave, setRave] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [raveNote, setRaveNote] = useState(false);
  const [portraitMobile, setPortraitMobile] = useState(() => isPortraitMobile());
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<Phaser.Game | null>(null);
  const agentPopupRef = useRef<AgentPopupState | null>(null);
  agentPopupRef.current = agentPopup;

  useEffect(() => store.subscribe(() => setTick((value) => value + 1)), []);

  useEffect(() => {
    document.documentElement.lang = store.data.lang;
  });

  useEffect(() => {
    const root = document.documentElement;
    return onPortraitChange((portrait) => {
      setPortraitMobile(portrait);
      root.classList.toggle("portrait-mobile", portrait);
      document.body.classList.toggle("portrait-mobile", portrait);
    });
  }, []);

  useEffect(() => {
    uiBgm.init();
    if (new URLSearchParams(window.location.search).get("smoke") === "1") {
      (window as Window & { __UI_BGM__?: typeof uiBgm; __START_REDEMPTION__?: (m: "awaken" | "happy") => void }).__UI_BGM__ = uiBgm;
      void flushPendingSurvey();
      (window as Window & { __OPEN_SURVEY__?: (opts?: { lang?: "es" | "en"; ending?: SurveyEnding }) => void }).__OPEN_SURVEY__ = (opts) => {
        setDebugSurvey({
          lang: opts?.lang || store.data.lang,
          ending: opts?.ending || "happy",
        });
      };
      (window as Window & { __START_REDEMPTION__?: (m: "awaken" | "happy") => void }).__START_REDEMPTION__ = (m) => {
        setFinale(false);
        setNyxEnding(false);
        setRedemption(m);
      };
    }
    return () => uiBgm.dispose();
  }, []);

  // Title / naming: intro. Prologue owns its own track switch. Main game / ending set elsewhere.
  useEffect(() => {
    if (haunt && !hauntReplay && !playing) return; // HauntedTitle drives its own music.
    if (redemption) {
      uiBgm.set("nyxAngelic");
      bus.emit("world-bgm-stop");
      try { game.current?.sound?.stopAll(); } catch { /* ignore */ }
      return;
    }
    if (nyxEnding) {
      uiBgm.set(nyxEndingUiBgm());
      // Stop Phaser rave/world BGM (mute alone is overwritten by applyMute / loadZone).
      bus.emit("world-bgm-stop");
      game.current?.sound.stopAll();
      return;
    }
    if (playing) {
      if (store.hasFlag("nyxWhiteThreshold")) {
        uiBgm.set("nyxAngelic");
      } else {
        uiBgm.set(null);
      }
      return;
    }
    if (prologue) return; // Prologue drives intro → neglected
    uiBgm.set("intro");
  }, [playing, prologue, naming, nyxEnding, redemption, haunt, hauntReplay, store.data.muted]);

  useEffect(() => {
    const offs = [
      bus.on("zone", (payload) => {
        const data = payload as { zone: ZoneId; rave: boolean };
        setZone(data.zone);
        setRave(data.rave);
        if (!data.rave) setRaveNote(false);
      }),
      bus.on("rave-note", () => setRaveNote(true)),
      bus.on("white-threshold:crossed", () => uiBgm.set(null)),
      bus.on("gear", (payload) => {
        const data = (payload ?? {}) as GearFocus;
        setGearFocus({
          tour: Boolean(data.tour),
          tab: data.tab,
          agent: data.agent,
          tip: data.tip ?? null,
        });
        setGear(true);
        store.setUiLock(true);
      }),
      bus.on("agent-popup", (payload) => {
        const data = payload as AgentPopupState & { flag?: string };
        if (!store.data.hasGear) return;
        if (data.flag && store.hasFlag(data.flag)) return;
        if (data.flag) store.setFlag(data.flag);
        setAgentPopup({ agent: data.agent, toast: data.toast, tip: data.tip });
      }),
      bus.on("pc", () => {
        setPc(true);
        store.setUiLock(true);
      }),
      bus.on("finale", () => setFinale(true)),
      bus.on("toast", (payload) => {
        const data = payload as Toast;
        const body =
          data.title === t(store.data.lang, "toastMemory")
            ? memoryCopy[store.data.lang][data.body as keyof typeof memoryCopy.es]?.title ?? data.body
            : data.body;
        setToast({ title: data.title, body });
        window.setTimeout(() => setToast(null), 2600);
      }),
      bus.on("memory", () => setTick((value) => value + 1)),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  useEffect(() => {
    if (!playing || !host.current) return;
    game.current = createGame(host.current);
    return () => {
      game.current?.destroy(true);
      game.current = null;
    };
  }, [playing, gameRestore]);

  const openGear = (focus: GearFocus = {}) => {
    setGearFocus(focus);
    setGear(true);
    store.setUiLock(true);
    if (!store.data.muted) {
      const ping = new Audio("./assets/audio/sfx_shigerugear_ping.ogg");
      ping.volume = 0.55;
      void ping.play().catch(() => undefined);
    }
  };

  const openAgentFromPopup = (popup: AgentPopupState) => {
    setAgentPopup(null);
    openGear({ tab: "agents", agent: popup.agent, tip: popup.tip, tour: false });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!playing) return;
      if (event.key === "g" || event.key === "G" || event.key === "Tab") {
        event.preventDefault();
        if (gear) closeGear();
        else if (agentPopupRef.current) openAgentFromPopup(agentPopupRef.current);
        else openGear();
      }
      if (event.key === "Escape") {
        closeGear();
        closePc();
        if (!nyxEnding) setFinale(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing, gear, nyxEnding]);

  const closeGear = () => {
    setGear(false);
    setGearFocus({});
    if (!pc) store.setUiLock(false);
  };
  const closePc = () => {
    setPc(false);
    if (!gear) store.setUiLock(false);
  };

  const beginStory = () => {
    if (!store.prologueDone()) {
      setPrologue(true);
      return;
    }
    if (store.hasFlag("nyxEnding") || store.hasFlag("nyxEndingDone")) {
      setNyxEnding(true);
    }
    setPlaying(true);
  };

  const play = (fresh: boolean) => {
    if (fresh) {
      store.startNew();
      setNaming(true);
      return;
    }
    store.continueGame();
    setFinale(false);
    setNyxEnding(store.hasFlag("nyxEnding") || store.hasFlag("nyxEndingDone"));
    if (store.needsPlayerName()) {
      setNaming(true);
      return;
    }
    beginStory();
  };

  const leaveDream = () => {
    setFinale(false);
    store.clearFlag("nyxEndingDone");
    store.clearFlag("nyxEndingMetal");
    store.setFlag("nyxEnding");
    setNyxEnding(true);
  };

  return (
    <div className={`app${portraitMobile ? " portrait-mobile" : ""}`}>
      <GamepadSupport />
      {naming ? (
        <PlayerName
          onDone={(name) => {
            store.setPlayerName(name);
            setNaming(false);
            beginStory();
          }}
        />
      ) : prologue ? (
        <Prologue
          onDone={() => {
            setPrologue(false);
            setPlaying(true);
          }}
        />
      ) : !playing && (haunt === "title" || haunt === "loop") ? (
        <HauntedTitle
          short={hauntShort.current}
          onContinue={() => {
            writeHaunt("loop");
            setHaunt("loop");
            setHauntReplay(true);
            store.clearFlag("nyxEndingDone");
            store.clearFlag("nyxEndingMetal");
            store.setFlag("nyxEnding");
            setNyxEnding(true);
            setPlaying(true);
          }}
        />
      ) : !playing ? (
        <>
          <TitleScreen onPlay={play} />
          {debugSurvey && (
            <SurveyAgent
              lang={debugSurvey.lang}
              detectedEnding={debugSurvey.ending}
              debugMode
              onDismiss={() => setDebugSurvey(null)}
              onReturnToTitle={() => setDebugSurvey(null)}
            />
          )}
        </>
      ) : (
        <>
          <div className="game-host" ref={host} />
          <Hud zone={zone} rave={rave} onGear={() => openGear()} />
          <DialogueBox />
          <ItemReveal />
          <MemoryPopup />
          <ItemMenu />
          <StoryOverlays />
          <RescuerName />
          {gear && (
            <ShigeruGear
              onClose={closeGear}
              tour={Boolean(gearFocus.tour)}
              focusTab={gearFocus.tab}
              focusAgent={gearFocus.agent}
              tipOverride={gearFocus.tip}
              onTourDone={() => setGearFocus((current) => ({ ...current, tour: false }))}
            />
          )}
          {pc && <HugoPC onClose={closePc} />}
          {agentPopup && !gear && (
            <AgentPopup
              agent={agentPopup.agent}
              text={agentPopup.toast}
              onOpen={() => openAgentFromPopup(agentPopup)}
              onDismiss={() => setAgentPopup(null)}
            />
          )}
          {finale && !nyxEnding && (
            <div className="overlay">
              <div className="finale-card">
                <h2>{t(store.data.lang, "finaleTitle")}</h2>
                <p>{withNyxName(t(store.data.lang, "finaleBody"))}</p>
                <button className="btn primary" onClick={() => setFinale(false)}>
                  {t(store.data.lang, "finaleStay")}
                </button>
                <button
                  className="btn finale-replay"
                  data-testid="finale-replay"
                  onClick={leaveDream}
                >
                  {t(store.data.lang, "finaleReplay")}
                </button>
              </div>
            </div>
          )}
          {nyxEnding && (
            <NyxEnding
              dejaVu={hauntReplay}
              loopEnd={haunt === "loop"}
              onWake={() => {
                writeHaunt("awaken");
                setHaunt("awaken");
                store.setUiLock(false);
                store.clearFlag("nyxEnding");
                store.clearFlag("nyxEndingDone");
                store.clearFlag("nyxEndingMetal");
                setNyxEnding(false);
                setRedemption("awaken");
              }}
              onRave={() => {
                store.setUiLock(false);
                store.clearFlag("nyxEnding");
                store.clearFlag("nyxEndingDone");
                store.clearFlag("nyxEndingMetal");
                setNyxEnding(false);
                setRedemption("awaken");
              }}
              onTitle={() => {
                // Not the normal title any more: the haunted title takes over.
                writeHaunt("title");
                hauntShort.current = false;
                setHaunt("title");
                setHauntReplay(false);
                setNyxEnding(false);
                setRedemption(null);
                setPlaying(false);
              }}
            />
          )}
          {redemption && (
            <RedemptionEnding
              mode={redemption}
              loopIntro={haunt === "awaken"}
              onEnterWhiteDoor={() => {
                writeHaunt(null);
                setHaunt(null);
                store.setUiLock(false);
                store.setFlag("nyxRedeemed");
                store.setFlag("nyxWhiteThreshold");
                setFinale(false);
                setRedemption(null);
                setGameRestore((value) => value + 1);
              }}
              onTitle={() => {
                store.setUiLock(false);
                store.clearFlag("nyxRedemption");
                store.clearFlag("nyxHappyEnding");
                store.clearFlag("nyxWhiteThreshold");
                store.clearFlag("nyxRedeemed");
                uiBgm.set("intro");
                setRedemption(null);
                setFinale(false);
                setPlaying(false);
              }}
            />
          )}
          {toast && (
            <div className="toast">
              <strong>{toast.title}</strong>
              <span>{toast.body}</span>
            </div>
          )}
          {rave && raveNote && !store.hasFlag("nyxWhiteThreshold") && (
            <aside className="rave-note" data-testid="rave-note">
              <strong>Hugo</strong>
              <p>
                {store.data.lang === "es"
                  ? `Gracias por recorrer mi mundo, ${store.data.playerName || "viajero"}. Lo creé con inteligencia artificial y 100% intención humana. Todavía guarda detalles por descubrir.`
                  : `Thank you for exploring my world, ${store.data.playerName || "traveler"}. I created it with artificial intelligence and 100% human intention. It still holds details to discover.`}
              </p>
              {portraitMobile && (
                <button
                  type="button"
                  className="btn rave-note-close"
                  data-testid="rave-note-close"
                  aria-label={t(store.data.lang, "close")}
                  onClick={() => setRaveNote(false)}
                >
                  ✕
                </button>
              )}
              <div className="rave-note-links">
                <a href="https://shigeru.dev" target="_blank" rel="noreferrer">
                  shigeru.dev
                </a>
                <a href="https://www.linkedin.com/in/shigerudev/" target="_blank" rel="noreferrer">
                  LinkedIn
                </a>
              </div>
            </aside>
          )}
          <TouchControls />
          {debugSurvey && (
            <SurveyAgent
              lang={debugSurvey.lang}
              detectedEnding={debugSurvey.ending}
              debugMode
              onDismiss={() => setDebugSurvey(null)}
              onReturnToTitle={() => {
                setDebugSurvey(null);
                setPlaying(false);
              }}
            />
          )}
          {rave && zone === "dream" && !finale && !nyxEnding && !redemption && !gear && !pc && (
            <RaveLeaveButton
              onLeave={(redeemed) => {
                if (redeemed) {
                  setFinale(false);
                  setRedemption("happy");
                  bus.emit("world-bgm-stop");
                  try { game.current?.sound?.stopAll(); } catch { /* ignore */ }
                } else {
                  leaveDream();
                }
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
