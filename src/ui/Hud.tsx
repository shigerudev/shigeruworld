import { useEffect, useState } from "react";
import { store } from "../state/store";
import { memoryCopy, t } from "../i18n/strings";
import { bus } from "../game/bus";
import type { ZoneId } from "../state/store";

interface Props {
  zone: ZoneId;
  rave: boolean;
  onGear: () => void;
}

export function Hud({ zone, rave, onGear }: Props) {
  const lang = store.data.lang;
  const [zoom, setZoom] = useState(1);
  useEffect(() => bus.on("zoom-level", (payload) => setZoom(Number(payload) || 1)), []);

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
    <div className="hud">
      <div className="hud-left">
        <strong>SHIGERU WORLD</strong>
        <span>{t(lang, zoneKey)}</span>
        <em>{objective}</em>
      </div>
      <div className="hud-right">
        <span>
          {t(lang, "hudPets")} {store.data.pets.length}/10
        </span>
        <span>
          {t(lang, "hudMemories")} {store.data.memories.length}/12
        </span>
        <button className="btn" onClick={onGear}>
          {t(lang, "hudGear")}
        </button>
        <button className="btn" onClick={() => store.toggleLang()}>
          {lang.toUpperCase()}
        </button>
        <button className="btn" onClick={() => store.toggleMute()}>
          {store.data.muted ? t(lang, "unmute") : t(lang, "mute")}
        </button>
        <span>{Math.round(zoom * 100)}%</span>
      </div>
    </div>
  );
}

export function memoryTitle(id: string): string {
  const memory = memoryCopy[store.data.lang][id as keyof typeof memoryCopy.es];
  return memory?.title ?? id;
}
