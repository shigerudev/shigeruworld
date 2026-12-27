import { useMemo, useState } from "react";
import { agentLinks, storyHint } from "../i18n/story";
import { itemCopy, memoryCopy, petCopy, speakerName, t } from "../i18n/strings";
import { ITEM_IDS, MEMORY_IDS, PET_IDS, store, withNyxName } from "../state/store";

const AGENTS = ["sentinell", "ataraxia", "aura", "kaikei"] as const;
const TABS = ["agents", "radar", "journal", "bag"] as const;

interface Props {
  onClose: () => void;
}

export function ShigeruGear({ onClose }: Props) {
  const lang = store.data.lang;
  const [tab, setTab] = useState<(typeof TABS)[number]>("agents");
  const [agent, setAgent] = useState<(typeof AGENTS)[number]>("sentinell");
  const hint = useMemo(
    () => withNyxName(storyHint(lang, agent, store.data.flags, store.data.items, store.data.following)),
    [lang, agent, store.data.flags, store.data.items, store.data.following, store.data.nyxName],
  );

  return (
    <div className="overlay">
      <div className="gear">
        <img className="gear-art" src="./game/ui/shigerugear.png" alt="" />
        <div className="gear-screen">
          <header>
            <h2>{t(lang, "gearTitle")}</h2>
            <button className="btn" onClick={onClose}>
              {t(lang, "close")}
            </button>
          </header>
          <div className="panel-body">
          {!store.data.hasGear ? (
            <p>{t(lang, "gearLocked")}</p>
          ) : (
            <>
              <div className="tabs">
                {TABS.map((id) => (
                  <button key={id} className={tab === id ? "tab active" : "tab"} onClick={() => setTab(id)}>
                    {t(lang, id === "agents" ? "tabAgents" : id === "radar" ? "tabRadar" : id === "journal" ? "tabJournal" : "tabBag")}
                  </button>
                ))}
              </div>
              {tab === "agents" && (
                <div className="agents">
                  <div className="agent-row">
                    {AGENTS.map((id) => (
                      <button key={id} className={agent === id ? "agent active" : "agent"} onClick={() => setAgent(id)}>
                        <img src={`./game/portraits/${id}.png`} alt={id} />
                        <span>{speakerName[lang][id]}</span>
                      </button>
                    ))}
                  </div>
                  <p className="hint-text">{t(lang, "agentPrompt")}</p>
                  <p className="agent-line">{hint}</p>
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
                <div className="grid pets">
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
                <div className="journal">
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
                    ][index];
                    return (
                      <article key={memory} className={open ? "memory open" : "memory"}>
                        <img src={`./game/icons/${badge}.png`} alt="" />
                        <div>
                          <strong>{open ? memoryCopy[lang][memory].title : t(lang, "journalLocked")}</strong>
                          <p>{open ? memoryCopy[lang][memory].body : "???"}</p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
              {tab === "bag" && (
                <div className="bag">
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
        </div>
      </div>
    </div>
  );
}
