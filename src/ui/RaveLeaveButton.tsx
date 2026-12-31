import { useEffect, useState } from "react";
import { bus } from "../game/bus";
import { store } from "../state/store";
import { isPortraitMobile } from "./isPortraitMobile";

const BLOCKERS = [
  ".dialogue", ".overlay", ".gear-screen", ".pc-screen", ".item-menu", ".item-reveal",
  ".nyx-stage", ".story-eyelids", ".story-white", ".story-uninstall", ".uninstall-panel",
  ".story-pump", ".story-catharsis", ".story-polaroid", ".story-dinner", ".story-breath",
  ".nyx-ending", ".player-name", ".rescuer-name",
].join(",");

type SceneState = {
  zone?: { id: string };
  rave?: boolean;
  storyBusy?: boolean;
  introWalking?: boolean;
  transitioning?: boolean;
  talkingTo?: string | null;
  sys?: { isActive(): boolean };
};

function canShow(): boolean {
  const game = (window as Window & {
    __SHIGERU_GAME?: { scene: { getScene(key: string): SceneState | null } };
  }).__SHIGERU_GAME;
  const scene = game?.scene.getScene("world");
  if (!scene || !scene.sys?.isActive() || !scene.rave || scene.zone?.id !== "dream") return false;
  if (store.uiLock || scene.storyBusy || scene.introWalking || scene.transitioning || scene.talkingTo) return false;
  if (store.hasFlag("nyxEnding") || store.hasFlag("nyxEndingDone")) return false;
  return !document.querySelector(".app")?.querySelector(BLOCKERS);
}

export function RaveLeaveButton({ onLeave }: { onLeave: () => void }) {
  const [visible, setVisible] = useState(canShow);
  const [touch, setTouch] = useState(false);
  const [portrait, setPortrait] = useState(() => isPortraitMobile());

  useEffect(() => {
    const sync = () => {
      setVisible(canShow());
      setPortrait(isPortraitMobile());
      const controls = document.querySelector<HTMLElement>(".touch");
      setTouch(Boolean(controls && getComputedStyle(controls).display !== "none"));
    };
    sync();
    const timer = window.setInterval(sync, 100);
    const observer = new MutationObserver(sync);
    const root = document.querySelector(".app");
    if (root) observer.observe(root, { childList: true, subtree: true });
    const off = [bus.on("controls-hidden", sync), bus.on("zone", sync)];
    window.addEventListener("resize", sync);
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      off.forEach((unsubscribe) => unsubscribe());
      window.removeEventListener("resize", sync);
    };
  }, []);

  if (!visible) return null;
  return (
    <button
      type="button"
      className={`btn rave-leave-dream${touch ? " with-touch" : ""}${portrait ? " portrait-touch" : ""}`}
      data-testid="rave-leave-dream"
      onClick={() => {
        if (canShow()) onLeave();
      }}
    >
      {store.data.lang === "es" ? "Salir del sueño" : "Leave the dream"}
    </button>
  );
}
