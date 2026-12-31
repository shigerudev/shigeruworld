import { useEffect, useState } from "react";
import { bus } from "../game/bus";
import { store } from "../state/store";
import { isPortraitMobile } from "./isPortraitMobile";

const BLOCKERS = [
  ".dialogue", ".overlay", ".gear-screen", ".pc-screen", ".item-menu", ".item-reveal",
  ".nyx-stage", ".story-eyelids", ".story-white", ".story-uninstall", ".uninstall-panel",
  ".story-pump", ".story-catharsis", ".story-polaroid", ".story-dinner", ".story-breath",
  ".nyx-ending", ".redemption-screen", ".player-name", ".rescuer-name",
].join(",");

type SceneState = {
  zone?: { id: string };
  rave?: boolean;
  threshold?: boolean;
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
  if (!scene || !scene.sys?.isActive() || !scene.rave || scene.threshold || scene.zone?.id !== "dream") return false;
  if (store.uiLock || scene.storyBusy || scene.introWalking || scene.transitioning || scene.talkingTo) return false;
  if (
    store.hasFlag("nyxEnding") ||
    store.hasFlag("nyxEndingDone") ||
    store.hasFlag("nyxRedemption") ||
    store.hasFlag("nyxHappyEnding") ||
    store.hasFlag("nyxWhiteThreshold")
  ) return false;
  return !document.querySelector(".app")?.querySelector(BLOCKERS);
}

export function RaveLeaveButton({ onLeave }: { onLeave: (redeemed: boolean) => void }) {
  const [visible, setVisible] = useState(canShow);
  const [touch, setTouch] = useState(false);
  const [portrait, setPortrait] = useState(() => isPortraitMobile());
  const [redeemed, setRedeemed] = useState(() => store.hasFlag("nyxRedeemed"));

  useEffect(() => {
    const sync = () => {
      setVisible(canShow());
      setRedeemed(store.hasFlag("nyxRedeemed"));
      setPortrait(isPortraitMobile());
      const controls = document.querySelector<HTMLElement>(".touch");
      setTouch(Boolean(controls && getComputedStyle(controls).display !== "none"));
    };
    sync();
    const timer = window.setInterval(sync, 100);
    const observer = new MutationObserver(sync);
    const root = document.querySelector(".app");
    if (root) observer.observe(root, { childList: true, subtree: true });
    const off = [bus.on("controls-hidden", sync), bus.on("zone", sync), bus.on("white-threshold:crossed", sync)];
    window.addEventListener("resize", sync);
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      off.forEach((unsubscribe) => unsubscribe());
      window.removeEventListener("resize", sync);
    };
  }, []);

  if (!visible) return null;
  const label = redeemed
    ? (store.data.lang === "es" ? "Vuelve a la realidad" : "Return to reality")
    : (store.data.lang === "es" ? "Salir del sueño" : "Leave the dream");

  return (
    <button
      type="button"
      className={`btn rave-leave-dream${redeemed ? " redeemed" : ""}${touch ? " with-touch" : ""}${portrait ? " portrait-touch" : ""}`}
      data-testid="rave-leave-dream"
      data-redeemed={redeemed ? "1" : "0"}
      onClick={() => {
        onLeave(store.hasFlag("nyxRedeemed"));
      }}
    >
      {label}
    </button>
  );
}
