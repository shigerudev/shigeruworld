import { useEffect, useState } from "react";
import { MEMORY_IDS, store } from "../state/store";
import { memoryCopy, t } from "../i18n/strings";
import { bus } from "../game/bus";
import type { ZoneId } from "../state/store";
import { isPortraitMobile, isTouchUi, onPortraitChange } from "./isPortraitMobile";

interface Props {
  zone: ZoneId;
  rave: boolean;
  onGear: () => void;
}

export function Hud({ zone, rave, onGear }: Props) {
  const lang = store.data.lang;
  const [zoom, setZoom] = useState(1);
  const [portrait, setPortrait] = useState(() => isPortraitMobile());
  const [touchUi, setTouchUi] = useState(() => isTouchUi());
  const [expanded, setExpanded] = useState(false);
  useEffect(() => bus.on("zoom-level", (payload) => setZoom(Number(payload) || 1)), []);
  useEffect(() => onPortraitChange(setPortrait), []);
  useEffect(() => {
    const sync = () => setTouchUi(isTouchUi());
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);
  const mobileUi = portrait || touchUi;

  const zoneKey =
    rave
    ? "hudZoneRave"
    : zone === "apartment"
      ? "hudZoneApartment"
      : zone === "mami"
        ? "hudZoneMami"
        : zone === "street"
          ? "hudZoneStreet"
          : zone === "brossnet"
            ? "hudZoneBrossnet"
            : zone === "capitol"
              ? "hudZoneCapitol"
              : "hudZoneDream";
  const flags = store.data.flags;
  const objective = store.data.finaleSeen
    ? t(lang, "objectiveFinale")
    : flags.nyxGoodbye && !(flags.dinnerDone && flags.photoDone && flags.pumpDone)
      ? t(lang, "objectiveDate").replaceAll("{rescuer}", store.data.rescuerName || (lang === "es" ? "la chica" : "the girl"))
      : flags.nyxGoodbye && !flags.hugoDateTalk
      ? t(lang, "objectiveSeeHugo")
      : flags.nyxGoodbye
      ? t(lang, "objectiveRave")
      : flags.dreamEntered
        ? t(lang, "objectiveArchetypes")
        : flags.hypnosisDone
          ? t(lang, "objectiveThreshold")
          : (flags.cheekKissDone || flags.seeHugoAgain || flags.returnedWithChispita) && !flags.dreamBriefed && !flags.hypnosisDone && !flags.dreamEntered
          ? t(lang, "objectiveDreamBrief")
          : flags.dreamItemsFirst && !flags.dreamEntered && !(store.data.items.includes("vinyl") && store.data.items.includes("arrow") && store.data.items.includes("usb"))
          ? t(lang, "objectiveDreamGifts")
          : flags.cheekKissDone || flags.seeHugoAgain || flags.returnedWithChispita
          ? t(lang, "objectiveRug")
          : flags.rescuerNamed
            ? t(lang, "objectiveAct2")
            : flags.therapyDone
              ? t(lang, zone === "street" ? "objectiveRescuerStreet" : "objectiveRescuer")
              : store.data.hasGear
                ? t(lang, "objectivePetsHome")
                : flags.escaped
                  ? t(lang, "objectiveGear")
                  : t(lang, "objectiveStart");

  return (
    <div className={`hud${portrait ? " hud-portrait" : ""}`} data-expanded={expanded ? "1" : "0"}>
      <div className="hud-left">
        {portrait ? (
          <button
            type="button"
            className="hud-brand"
            data-testid="hud-toggle"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label="SHIGERU WORLD"
          >
            <strong>{expanded ? "SHIGERU WORLD" : "SW"}</strong>
            <span className="hud-chevron">{expanded ? "▾" : "▸"}</span>
          </button>
        ) : (
          <strong>SHIGERU WORLD</strong>
        )}
        {(!portrait || expanded) && (
          <>
            <span className="hud-zone">{t(lang, zoneKey)}</span>
            <em className="hud-objective">{objective}</em>
          </>
        )}
      </div>
      <div className="hud-right">
        <span className="hud-stat" title={t(lang, "hudPets")}>
          <span className="hud-stat-label">{portrait ? "🐾" : t(lang, "hudPets")}</span> {store.data.pets.length}/10
        </span>
        <span className="hud-stat" title={t(lang, "hudMemories")}>
          <span className="hud-stat-label">{portrait ? "★" : t(lang, "hudMemories")}</span>{" "}
          {store.data.memories.length}/{MEMORY_IDS.length}
        </span>
        {!mobileUi && (
          <button className="btn hud-icon-btn" onClick={onGear} aria-label={t(lang, "hudGear")} title={t(lang, "hudGear")}>
            {t(lang, "hudGear")}
          </button>
        )}
        <button className="btn hud-icon-btn" onClick={() => store.toggleLang()} aria-label={lang.toUpperCase()}>
          {lang.toUpperCase()}
        </button>
        <button
          className="btn hud-icon-btn"
          onClick={() => store.toggleMute()}
          aria-label={store.data.muted ? t(lang, "unmute") : t(lang, "mute")}
        >
          {portrait ? (store.data.muted ? "🔇" : "🔊") : store.data.muted ? t(lang, "unmute") : t(lang, "mute")}
        </button>
        {!portrait && <span>{Math.round(zoom * 100)}%</span>}
      </div>
    </div>
  );
}

export function memoryTitle(id: string): string {
  const memory = memoryCopy[store.data.lang][id as keyof typeof memoryCopy.es];
  return memory?.title ?? id;
}
