import Phaser from "phaser";
import type { GameManifest } from "../manifest";
import type { CleanSpriteManifest } from "../sprites";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  preload(): void {
    this.load.json("manifest", "./game/manifest.json");
    this.load.json("spritesClean", "./assets/sprites_clean/sprites_clean_manifest.json");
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
    const clean = this.cache.json.get("spritesClean") as CleanSpriteManifest;
    this.registry.set("manifest", manifest);
    this.registry.set("spritesClean", clean);

    Object.keys(clean.characters).forEach((key) => {
      this.load.spritesheet(key, `./assets/sprites_clean/${key}_sheet.png`, {
        frameWidth: clean.cell_width,
        frameHeight: clean.cell_height,
      });
    });
    this.load.image("map_apartment", "./assets/maps/map_apartment.png");
    this.load.image("map_mami_house", "./assets/maps/map_mami_house.png");
    Object.entries(manifest.tiles).forEach(([key, file]) => this.load.image(`tile_${key}`, `./${file}`));
    Object.entries(manifest.props).forEach(([key, file]) => this.load.image(`prop_${key}`, `./${file}`));
    Object.entries(manifest.icons).forEach(([key, file]) => this.load.image(key, `./${file}`));

    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      Object.keys(clean.characters).forEach((key) => {
        this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
      });
      this.textures.get("map_apartment").setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.textures.get("map_mami_house").setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.scene.start("world");
    });
    this.load.start();
  }
}
