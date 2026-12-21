import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene";
import { WorldScene } from "./scenes/WorldScene";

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
      width: 960,
      height: 540,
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
  return game;
}
