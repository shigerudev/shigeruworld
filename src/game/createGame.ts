import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene";
import { WorldScene } from "./scenes/WorldScene";
import { isPortraitMobile } from "../ui/isPortraitMobile";

const GAME_W = 960;
const GAME_H = 540;

function applyScaleMode(game: Phaser.Game): void {
  const portrait = isPortraitMobile();
  // Portrait phones: cover the screen height and crop the sides (world is horizontal).
  // Desktop + phone landscape: keep FIT letterboxing exactly as before.
  const mode = portrait ? Phaser.Scale.ENVELOP : Phaser.Scale.FIT;
  if (game.scale.scaleMode !== mode) {
    game.scale.scaleMode = mode;
  }
  game.scale.setParentSize(game.scale.parentSize.width, game.scale.parentSize.height);
  game.scale.refresh();
  const scene = game.scene.getScene("world") as (WorldScene & { onDisplayResize?: () => void }) | null;
  scene?.onDisplayResize?.();
}

export function createGame(parent: HTMLElement): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#0B0F14",
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    scale: {
      mode: isPortraitMobile() ? Phaser.Scale.ENVELOP : Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: GAME_W,
      height: GAME_H,
    },
    physics: {
      default: "arcade",
      arcade: { debug: false },
    },
    audio: {
      disableWebAudio: false,
    },
    scene: [BootScene, WorldScene],
    banner: false,
  });
  (window as Window & { __SHIGERU_GAME?: Phaser.Game }).__SHIGERU_GAME = game;

  const onResize = () => applyScaleMode(game);
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);
  const mql = window.matchMedia("(orientation: portrait)");
  mql.addEventListener?.("change", onResize);

  const prevDestroy = game.destroy.bind(game);
  game.destroy = ((removeCanvas?: boolean, noReturn?: boolean) => {
    window.removeEventListener("resize", onResize);
    window.removeEventListener("orientationchange", onResize);
    mql.removeEventListener?.("change", onResize);
    return prevDestroy(removeCanvas as boolean, noReturn as boolean);
  }) as typeof game.destroy;

  // Ensure mode matches the live viewport after mount.
  window.setTimeout(() => applyScaleMode(game), 0);
  return game;
}
