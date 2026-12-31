import { useEffect, useMemo, useState } from "react";
import { GEAR_TOUR_ORDER, gearTourCopy, type AgentId, type GearTabId } from "../i18n/gearGuide";
import { agentLinks, storyHint } from "../i18n/story";
import { itemCopy, memoryCopy, petCopy, speakerName, t } from "../i18n/strings";
import { ITEM_IDS, MEMORY_IDS, PET_IDS, store, withNyxName, type MemoryId } from "../state/store";
import { DiaryMemoryCard } from "./MemoryPopup";

const AGENTS = ["sentinell", "ataraxia", "aura", "kaikei"] as const;
const TABS = ["agents", "radar", "journal", "bag"] as const;

interface Props {
  onClose: () => void;
  /** Guided first-time tour after Hugo hands the Gear. */
  tour?: boolean;
  onTourDone?: () => void;
  focusTab?: GearTabId;
  focusAgent?: AgentId;
  /** Longer tip shown on the Agents tab when opened from a popup. */
  tipOverride?: string | null;
}

export function ShigeruGear({ onClose, tour = false, onTourDone, focusTab, focusAgent, tipOverride = null }: Props) {
  const lang = store.data.lang;
  const copy = gearTourCopy[lang];
  const [tab, setTab] = useState<GearTabId>(focusTab ?? "agents");
  const [agent, setAgent] = useState<AgentId>(focusAgent ?? "sentinell");
  const [tourStep, setTourStep] = useState(0);
  const [tourActive, setTourActive] = useState(tour);
  const [diaryMemory, setDiaryMemory] = useState<MemoryId | null>(null);
  const hint = useMemo(() => {
    if (tipOverride) return withNyxName(tipOverride);
    return withNyxName(storyHint(lang, agent, store.data.flags, store.data.items, store.isFollowedPet("mew") ? "mew" : store.data.following));
  }, [lang, agent, tipOverride, store.data.flags, store.data.items, store.data.following, store.data.followingExtra, store.data.nyxName]);

  useEffect(() => {
    if (focusTab) setTab(focusTab);
  }, [focusTab]);
  useEffect(() => {
    if (focusAgent) setAgent(focusAgent);
  }, [focusAgent]);

  useEffect(() => {
    if (!tourActive) return;
    setTab(GEAR_TOUR_ORDER[tourStep] ?? "agents");
  }, [tourActive, tourStep]);

  const finishTour = () => {
    setTourActive(false);
    store.setFlag("gearTourDone");
    onTourDone?.();
  };

  const nextTour = () => {
    if (tourStep >= GEAR_TOUR_ORDER.length - 1) {
      finishTour();
      return;
    }
    setTourStep((value) => value + 1);
  };

  useEffect(() => {
    if (!tourActive) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "s" || event.key === "S") {
        event.preventDefault();
        finishTour();
        return;
      }
      if (event.key === "Enter" || event.key === " " || event.key === "n" || event.key === "N" || event.key === "e" || event.key === "E") {
        event.preventDefault();
        nextTour();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tourActive, tourStep]);

  // Tab normally toggles the Gear; within the journal it moves between unlocked memories.
  useEffect(() => {
    if (tab !== "journal" || tourActive || diaryMemory) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if ((event.key === "Enter" || event.key === " ") && target instanceof HTMLElement &&
          target.closest('[data-testid="gear-journal"]') && target.matches("button.memory-diary-more, a[href]")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) target.click();
        return;
      }
      if (event.key !== "Tab") return;
      const inJournal = target.closest('[data-testid="gear-journal"]') !== null;
      const onJournalTab = target.closest('[data-testid="gear-tab-journal"]') !== null;
      if (!inJournal && !onJournalTab) return;
      const journal = document.querySelector('[data-testid="gear-journal"]');
      if (!journal) return;
      const items = Array.from(journal.querySelectorAll<HTMLElement>("button, a[href]"));
      const journalTab = document.querySelector<HTMLElement>('[data-testid="gear-tab-journal"]');
      if (journalTab) items.unshift(journalTab);
      event.preventDefault();
      event.stopImmediatePropagation();
      const index = items.indexOf(target as HTMLElement);
      const next = index < 0
        ? (event.shiftKey ? items.length - 1 : 0)
        : (index + (event.shiftKey ? -1 : 1) + items.length) % items.length;
      items[next].focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [tab, tourActive, diaryMemory]);

  const tourTab = GEAR_TOUR_ORDER[tourStep];

  return (
    <div className="overlay" data-testid="shigeru-gear">
      <div className={`gear${tourActive ? " gear-touring" : ""}`}>
        <img className="gear-art" src="./game/ui/shigerugear.png" alt="" />
        <div className="gear-screen">
          <header>
            <h2>{t(lang, "gearTitle")}</h2>
            <button className="btn" onClick={onClose} disabled={tourActive}>
              {t(lang, "close")}
            </button>
          </header>
          <div className="panel-body">
            {!store.data.hasGear ? (
              <p>{t(lang, "gearLocked")}</p>
            ) : (
              <>
                <div className="tabs" data-testid="gear-tabs">
                  {TABS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`${tab === id ? "tab active" : "tab"}${tourActive && tourTab === id ? " tour-hot" : ""}${tourActive && tourTab !== id ? " tour-dim" : ""}`}
                      data-testid={`gear-tab-${id}`}
                      onClick={() => {
                        if (tourActive) return;
                        setTab(id);
                      }}
                    >
                      {t(lang, id === "agents" ? "tabAgents" : id === "radar" ? "tabRadar" : id === "journal" ? "tabJournal" : "tabBag")}
                    </button>
                  ))}
                </div>
                {tab === "agents" && (
                  <div className="agents" data-testid="gear-agents">
                    <div className="agent-row">
                      {AGENTS.map((id) => (
                        <button
                          key={id}
                          type="button"
                          className={agent === id ? "agent active" : "agent"}
                          data-testid={`gear-agent-${id}`}
                          onClick={() => setAgent(id)}
                        >
                          <img src={`./game/portraits/${id}.png`} alt={id} />
                          <span>{speakerName[lang][id]}</span>
                        </button>
                      ))}
                    </div>
                    <p className="hint-text">{tipOverride ? (lang === "es" ? "Pista del agente" : "Agent tip") : t(lang, "agentPrompt")}</p>
                    <p className="agent-line" data-testid="gear-agent-line">
                      {hint}
                    </p>
                    <div className="agent-links">
                      {agentLinks[agent].map((link) => (
                        <a key={link.href} className="btn" href={link.href} target="_blank" rel="noopener noreferrer">
                          {lang === "es" ? link.es : link.en}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                {tab === "radar" && (
                  <div className="grid pets" data-testid="gear-radar">
                    {PET_IDS.map((pet) => {
                      const found = store.data.pets.includes(pet);
                      return (
                        <article key={pet} className={found ? "card found" : "card"}>
                          <img src={`./game/portraits/${pet}.png`} alt={pet} />
                          <strong>{petCopy[lang][pet].name}</strong>
                          <span>{found ? t(lang, "radarFound") : t(lang, "radarMissing")}</span>
                          <small>{petCopy[lang][pet].hint}</small>
                        </article>
                      );
                    })}
                  </div>
                )}
                {tab === "journal" && (
                  <div className="journal" data-testid="gear-journal">
                    <p className="hint-text">{t(lang, "journalHint")}</p>
                    {MEMORY_IDS.map((memory, index) => {
                      const open = store.data.memories.includes(memory);
                      const badge = [
                        "badge_identity",
                        "badge_psychologist",
                        "badge_developer",
                        "badge_philosophy",
                        "badge_repair",
                        "badge_design",
                        "badge_play",
                        "badge_home",
                        "badge_justice",
                        "badge_pets",
                        "badge_sos",
                        "badge_music",
                        "memory_futbol",
                        "memory_gameboy",
                        "memory_clubnintendo",
                        "memory_pumpitup",
                      ][index];
                      return (
                        <article
                          key={memory}
                          className={open ? "memory open memory-reopenable" : "memory"}
                          onClick={open && !tourActive ? (event) => {
                            event.currentTarget.querySelector<HTMLElement>(".memory-diary-more")?.focus({ preventScroll: true });
                            setDiaryMemory(memory);
                          } : undefined}
                        >
                          <img src={`./game/icons/${badge}.png`} alt="" />
                          <div>
                            <strong>{open ? memoryCopy[lang][memory].title : t(lang, "journalLocked")}</strong>
                            <p>{open ? memoryCopy[lang][memory].body : "???"}</p>
                            {open && memory === "pumpitup" && (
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
                            {open && !tourActive && (
                              <button
                                type="button"
                                className="memory-diary-more"
                                data-testid={"diary-memory-" + memory}
                                aria-haspopup="dialog"
                                aria-label={(lang === "es" ? "ver más" : "more") + ": " + memoryCopy[lang][memory].title}
                              >
                                {lang === "es" ? "ver más" : "more"} ›
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
                {tab === "bag" && (
                  <div className="bag" data-testid="gear-bag">
                    <p className="hint-text">{store.data.items.length ? t(lang, "bagHint") : t(lang, "bagEmpty")}</p>
                    <div className="grid">
                      {ITEM_IDS.filter((item) => store.data.items.includes(item)).map((item) => (
                        <article key={item} className="card">
                          <img src={`./game/icons/item_${item}.png`} alt="" />
                          <strong>{itemCopy[lang][item].name}</strong>
                          <small>{itemCopy[lang][item].body}</small>
                        </article>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          {tourActive && store.data.hasGear && (
            <div className="gear-tour" data-testid="gear-tour" data-step={tourStep} data-tab={tourTab}>
              <strong>{copy.title}</strong>
              <p data-testid="gear-tour-line">{copy.tabs[tourTab]}</p>
              <div className="gear-tour-actions">
                <button type="button" className="btn" data-testid="gear-tour-skip" onClick={finishTour}>
                  {copy.skip}
                </button>
                <button type="button" className="btn primary" data-testid="gear-tour-next" onClick={nextTour}>
                  {tourStep >= GEAR_TOUR_ORDER.length - 1 ? copy.done : copy.next}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      {diaryMemory && store.data.memories.includes(diaryMemory) && (
        <DiaryMemoryCard id={diaryMemory} onClose={() => setDiaryMemory(null)} />
      )}
    </div>
  );
}
