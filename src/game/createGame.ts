import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene";
import { WorldScene } from "./scenes/WorldScene";
import { isPortraitMobile } from "../ui/isPortraitMobile";

const GAME_W = 960;
const GAME_H = 540;
const PORTRAIT_H = 600;

/** Portrait phones match the viewport aspect (so camera width = visible width); everything else is 960x540. */
function gameSize(parent: HTMLElement): { width: number; height: number } {
  const vw = parent.clientWidth || window.innerWidth;
  const vh = parent.clientHeight || window.innerHeight;
  if (!isPortraitMobile()) return { width: GAME_W, height: GAME_H };
  return { width: Math.round((PORTRAIT_H * vw) / vh), height: PORTRAIT_H };
}

function applyGameSize(game: Phaser.Game, parent: HTMLElement): void {
  const { width, height } = gameSize(parent);
  game.scale.getParentBounds();
  if (game.scale.width !== width || game.scale.height !== height) {
    // Emits "resize": cameras follow the new size and WorldScene re-applies zoom and bounds.
    game.scale.setGameSize(width, height);
  }
  game.scale.refresh();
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
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      ...gameSize(parent),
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

  // iOS can report stale dimensions on rotation, so measure again shortly after.
  let late = 0;
  const onResize = () => {
    applyGameSize(game, parent);
    window.clearTimeout(late);
    late = window.setTimeout(() => applyGameSize(game, parent), 300);
  };
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);

  const prevDestroy = game.destroy.bind(game);
  game.destroy = ((removeCanvas?: boolean, noReturn?: boolean) => {
    window.clearTimeout(late);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("orientationchange", onResize);
    return prevDestroy(removeCanvas as boolean, noReturn as boolean);
  }) as typeof game.destroy;

  return game;
}
