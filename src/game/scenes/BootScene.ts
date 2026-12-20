import Phaser from "phaser";
import type { GameManifest } from "../manifest";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  preload(): void {
    this.load.json("manifest", "./game/manifest.json");
    const audio = [
      "bgm_title",
      "bgm_apartment",
      "bgm_mami_house",
      "bgm_street_park",
      "bgm_dreamworld",
      "bgm_dreamworld_rave",
      "sfx_dialogue",
      "sfx_footstep",
      "sfx_pc_boot",
      "sfx_pet_rescue",
      "sfx_portal",
      "sfx_quest_complete",
      "sfx_shigerugear_ping",
      "sfx_ui_select",
    ];
    audio.forEach((key) => this.load.audio(key, `./assets/audio/${key}.ogg`));
  }

  create(): void {
    const manifest = this.cache.json.get("manifest") as GameManifest;
    this.registry.set("manifest", manifest);

    Object.entries(manifest.chars).forEach(([key, sheet]) => {
      this.load.spritesheet(key, `./${sheet.file}`, {
        frameWidth: sheet.frameWidth,
        frameHeight: sheet.frameHeight,
      });
    });
    Object.entries(manifest.tiles).forEach(([key, file]) => this.load.image(`tile_${key}`, `./${file}`));
    Object.entries(manifest.props).forEach(([key, file]) => this.load.image(`prop_${key}`, `./${file}`));
    Object.entries(manifest.icons).forEach(([key, file]) => this.load.image(key, `./${file}`));

    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      this.scene.start("world");
    });
    this.load.start();
  }
}
