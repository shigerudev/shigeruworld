import { store } from "../state/store";
import { memoryCopy, t } from "../i18n/strings";
import type { ZoneId } from "../state/store";

interface Props {
  zone: ZoneId;
  rave: boolean;
  onGear: () => void;
}

export function Hud({ zone, rave, onGear }: Props) {
  const lang = store.data.lang;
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
  const objective = !store.data.hasGear
    ? t(lang, "objectiveStart")
    : store.finaleReady()
      ? t(lang, "objectiveFinale")
      : store.data.pets.length >= 7
        ? t(lang, "objectiveDream")
        : t(lang, "objectiveExplore");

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
      </div>
    </div>
  );
}

export function memoryTitle(id: string): string {
  const memory = memoryCopy[store.data.lang][id as keyof typeof memoryCopy.es];
  return memory?.title ?? id;
}
