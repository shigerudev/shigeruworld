import type { Lang, PetId } from "../state/store";
import { itemCopy, petCopy } from "./strings";

export type GearTabId = "agents" | "radar" | "journal" | "bag";
export type AgentId = "sentinell" | "ataraxia" | "aura" | "kaikei";

export const GEAR_TOUR_ORDER: GearTabId[] = ["agents", "radar", "journal", "bag"];

export const gearTourCopy: Record<
  Lang,
  {
    title: string;
    next: string;
    skip: string;
    done: string;
    tabs: Record<GearTabId, string>;
  }
> = {
  es: {
    title: "Tour del ShigeruGear",
    next: "Siguiente",
    skip: "Saltar",
    done: "Listo",
    tabs: {
      agents:
        "Agentes: Sentinell, Ataraxia, Kaikei y Aura. Aparecen cuando hace falta una pista; te orientan, no deciden por ti.",
      radar: "Radar: aquí ves qué mascotas siguen perdidas y cuáles ya están a salvo.",
      journal: "Diario: memorias que desbloqueas al hablar, inspeccionar y abrir la PC de Hugo.",
      bag: "Bolsa: los objetos que llevas. Cada mascota responde a su señuelo.",
    },
  },
  en: {
    title: "ShigeruGear tour",
    next: "Next",
    skip: "Skip",
    done: "Done",
    tabs: {
      agents:
        "Agents: Sentinell, Ataraxia, Kaikei, and Aura. They show up when a hint helps; they guide you, they do not decide for you.",
      radar: "Radar: see which pets are still missing and which are already safe.",
      journal: "Journal: memories you unlock by talking, inspecting, and opening Hugo's PC.",
      bag: "Bag: the items you carry. Each pet answers to its own lure.",
    },
  },
};

export function agentPopupLines(
  lang: Lang,
  kind: "sentinell_block" | "kaikei_pet" | "kaikei_wrong" | "ataraxia_breath" | "aura_choice",
  pet?: PetId,
  auraIndex = 0,
): { toast: string; tip: string } {
  const es = lang === "es";
  if (kind === "sentinell_block") {
    return {
      toast: es
        ? "Sentinell filtró la interrupción. Puedes seguir."
        : "Sentinell filtered the interruption. You can keep going.",
      tip: es
        ? "Sentinell reporta: bloqueé/filtré los avisos celosos para que no te arranquen del rescate. La historia de Nyx sigue ahí; yo solo te dejo aire para elegir."
        : "Sentinell reports: I blocked/filtered the jealous pings so they cannot yank you off the rescue. Nyx's story is still there; I only leave you air to choose.",
    };
  }
  if (kind === "ataraxia_breath") {
    return {
      toast: es ? "Ataraxia: inhala 4… exhala 6." : "Ataraxia: inhale 4… exhale 6.",
      tip: es
        ? "Ataraxia susurra: no fuerces la puerta del sueño. Inhala en 4, suelta en 6, y deja que el cuerpo marque el ritmo antes de cruzar."
        : "Ataraxia whispers: do not force the dream door. Inhale for 4, release for 6, and let the body set the pace before you cross.",
    };
  }
  if (kind === "aura_choice") {
    const variants = es
      ? [
          {
            toast: "Aura: mira ambas opciones sin prisa.",
            tip: "Aura lee el patrón: las dos luces están abiertas. Ninguna te obliga; elige la que deja más aire.",
          },
          {
            toast: "Aura: la decisión es tuya.",
            tip: "Aura compara dos caminos. Yo encuadro; tú eliges. No hay opción 'correcta' marcada por mí.",
          },
          {
            toast: "Aura: respira y elige.",
            tip: "Aura sugiere mirar qué opción te acerca a personas reales y cuál te pega otra vez a la pantalla.",
          },
        ]
      : [
          {
            toast: "Aura: look at both options without rushing.",
            tip: "Aura reads the pattern: both lights are open. Neither forces you; pick the one that leaves more air.",
          },
          {
            toast: "Aura: the choice is yours.",
            tip: "Aura compares two paths. I frame; you choose. There is no 'correct' option marked by me.",
          },
          {
            toast: "Aura: breathe, then choose.",
            tip: "Aura suggests noticing which option brings you toward real people and which pulls you back to the screen.",
          },
        ];
    return variants[Math.min(auraIndex, variants.length - 1)];
  }

  // Kaikei pet / wrong-item
  const id = pet || "tutuke";
  const petName = petCopy[lang][id]?.name ?? id;
  const lure = petCopy[lang][id]?.lure;
  const lureName = lure ? itemCopy[lang][lure]?.name ?? lure : es ? "su señuelo" : "its lure";
  const who =
    id === "tutuke"
      ? es
        ? "la pelota roja de Amelia"
        : "Amelia's red ball"
      : id === "sajani" || id === "chispita"
        ? es
          ? "el plato de doña Tala"
          : "doña Tala's plate"
        : id === "isis" || id === "nube"
          ? es
            ? "el Churu de Tía Paola"
            : "Tía Paola's Churu"
          : id === "mew"
            ? es
              ? "el láser de Neih"
              : "Neih's laser"
            : lureName;

  if (kind === "kaikei_wrong") {
    return {
      toast: es ? `Kaikei: ${petName} quiere ${who}.` : `Kaikei: ${petName} wants ${who}.`,
      tip: es
        ? `Kaikei ordena la lista: ese objeto no era. ${petName} responde a ${who}. Revisa la Bolsa y vuelve cuando lo tengas.`
        : `Kaikei sorts the list: that was the wrong item. ${petName} answers to ${who}. Check the Bag and come back when you have it.`,
    };
  }

  return {
    toast: es ? `Kaikei: prueba con ${who}.` : `Kaikei: try ${who}.`,
    tip: es
      ? `Kaikei ordena la lista: primera interacción con ${petName}. Su señuelo es ${who}. Los agentes guían; tú decides cuándo usarlo.`
      : `Kaikei sorts the list: first contact with ${petName}. Their lure is ${who}. Agents guide; you decide when to use it.`,
  };
}
