import Phaser from "phaser";
import type { GameManifest } from "../manifest";
import type { CleanSpriteManifest } from "../sprites";
import { FX_SHEETS } from "../ambient";
import { SCENE_TEXTURES } from "../sceneCatalog";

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
      "bgm_brossnet",
      "bgm_capitol",
      "bgm_dreamworld",
      "bgm_dreamworld_rave",
      "bgm_dreamworld_rave_redeemed",
      "sfx_dialogue",
      "sfx_footstep",
      "sfx_pc_boot",
      "sfx_pet_rescue",
      "sfx_portal",
      "sfx_quest_complete",
      "sfx_shigerugear_ping",
      "sfx_ui_select",
      "sfx_meow",
      "sfx_bark",
      "sfx_firework",
      "sfx_firework_rocket",
      "sfx_firework_boom",
      "sfx_car_horn",
    ];
    audio.forEach((key) => this.load.audio(key, `./assets/audio/${key}.ogg`));
    this.load.spritesheet("fx_fireworks", "./assets/fx/fireworks.png", { frameWidth: 96, frameHeight: 72 });
    this.load.spritesheet("player_throw", "./assets/sprites_clean/player_throw_sheet.png", { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet("tutuke_fetch", "./assets/sprites_clean/tutuke_fetch_sheet.png", { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet("sajani_eat", "./assets/sprites_clean/sajani_eat_sheet.png", { frameWidth: 64, frameHeight: 64 });
    this.load.image("apt_corner_plant", "./game/props/apt_corner_plant.png");
    this.load.spritesheet("apt_console_sos", "./assets/fx/apt_console_sos.png", { frameWidth: 426, frameHeight: 434 });
    this.load.image("red_ball", "./game/props/red_ball.png");
    this.load.spritesheet("sajani_plate", "./game/props/sajani_plate.png", { frameWidth: 32, frameHeight: 32 });
    this.load.spritesheet("street_car", "./game/props/car_sheet.png", { frameWidth: 256, frameHeight: 152 });
    this.load.spritesheet("street_car_honk", "./game/props/honk_sheet.png", { frameWidth: 64, frameHeight: 64 });
    this.load.image("street_car_beam", "./game/props/headlight_beam.png");
    this.load.image("portrait_nyx", "./game/portraits/nyx.png");
    this.load.image("fx_ui_spark", "./game/fx/fx_spark.png");
    this.load.image("fx_ui_stars", "./game/fx/fx_stars.png");
    this.load.spritesheet("koda_cage", "./game/props/koda_cage.png", { frameWidth: 48, frameHeight: 72 });
    this.load.spritesheet("koda_cage_bird", "./assets/sprites_clean/koda_cage_sheet.png", { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet("chispita_scared", "./assets/sprites_clean/chispita_scared_sheet.png", { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet("koda_fly", "./assets/sprites_clean/koda_fly_sheet.png", { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet("cheek_kiss", "./assets/sprites_clean/cheek_kiss_sheet.png", { frameWidth: 128, frameHeight: 64 });
    this.load.image("dinner_table", "./__cursor/assets/dinner/table_food.png");
    this.load.image("dinner_chair_far_left", "./__cursor/assets/dinner/chairs/chair_far_left.png");
    this.load.image("dinner_chair_far_right", "./__cursor/assets/dinner/chairs/chair_far_right.png");
    this.load.image("dinner_chair_side_left", "./__cursor/assets/dinner/chairs/chair_side_left.png");
    this.load.image("dinner_chair_side_right", "./__cursor/assets/dinner/chairs/chair_side_right.png");
    this.load.image("dinner_chair_near_left_seat", "./__cursor/assets/dinner/chairs/chair_near_left_seat.png");
    this.load.image("dinner_chair_near_right_seat", "./__cursor/assets/dinner/chairs/chair_near_right_seat.png");
    this.load.image("dinner_chair_near_left_back", "./__cursor/assets/dinner/chairs/chair_near_left_back.png");
    this.load.image("dinner_chair_near_right_back", "./__cursor/assets/dinner/chairs/chair_near_right_back.png");
    this.load.image("dinner_mami_angry", "./game/dinner/mami_angry/hands_on_hips.png");
    this.load.spritesheet("dinner_mami", "./game/dinner/seated/mami.png", { frameWidth: 85, frameHeight: 136 });
    this.load.spritesheet("dinner_dax", "./game/dinner/seated/dax.png", { frameWidth: 98, frameHeight: 138 });
    this.load.spritesheet("dinner_saulo", "./game/dinner/seated/saulo.png", { frameWidth: 78, frameHeight: 112 });
    this.load.spritesheet("dinner_player", "./game/dinner/seated/player.png", { frameWidth: 94, frameHeight: 138 });
    this.load.spritesheet("dinner_girl", "./game/dinner/seated/girl.png", { frameWidth: 85, frameHeight: 140 });
    this.load.spritesheet("dinner_steam", "./game/dinner/steam/steam_sheet.png", { frameWidth: 23, frameHeight: 26 });
    // Rave finale: back-facing 4-frame dance sheets (56×70, raised-arm height).
    (
      [
        "dance_hugo",
        "dance_amelia",
        "dance_mami",
        "dance_saulo",
        "dance_dash",
        "dance_pao_dash",
        "dance_orsy",
        "dance_neih",
        "dance_girl",
      ] as const
    ).forEach((key) => {
      this.load.spritesheet(key, `./game/rave/${key}_sheet.png`, { frameWidth: 56, frameHeight: 70 });
    });
  }

  create(): void {
    const manifest = this.cache.json.get("manifest") as GameManifest;
    const clean = this.cache.json.get("spritesClean") as CleanSpriteManifest;
    this.registry.set("manifest", manifest);
    this.registry.set("spritesClean", clean);

    Object.keys(clean.characters).forEach((key) => {
      this.load.spritesheet(key, key === "dexter" ? "./assets/sprites_clean/dexter_sheet_v2.png" : key === "sheldon" ? "./assets/sprites_clean/sheldon_sheet_v2.png" : `./assets/sprites_clean/${key}_sheet.png`, {
        frameWidth: clean.cell_width,
        frameHeight: clean.cell_height,
      });
    });
    this.load.image("map_apartment", "./assets/maps/map_apartment.png");
    this.load.image("map_mami_house", "./assets/maps/map_mami_house.png");
    this.load.image("map_street_park", "./assets/maps/map_street_park.png");
    this.load.image("map_brossnet", "./assets/maps/map_brossnet.png");
    this.load.image("map_capitol", "./assets/maps/map_capitol.png");
    this.load.image("map_dreamworld", "./assets/maps/map_dreamworld.png");
    this.load.image("map_dreamworld_rave", "./assets/maps/map_dreamworld_rave.png");
    Object.entries(manifest.tiles).forEach(([key, file]) => this.load.image(`tile_${key}`, `./${file}`));
    Object.entries(manifest.props).forEach(([key, file]) => this.load.image(`prop_${key}`, `./${file}`));
    Object.entries(manifest.icons).forEach(([key, file]) => this.load.image(key, `./${file}`));
    FX_SHEETS.forEach((sheet) => {
      this.load.spritesheet(sheet.key, `./assets/fx/${sheet.file}`, {
        frameWidth: sheet.frameWidth,
        frameHeight: sheet.frameHeight,
      });
    });
    SCENE_TEXTURES.forEach((texture) => {
      if (texture.animated) {
        this.load.spritesheet(texture.key, texture.url, {
          frameWidth: texture.frameWidth,
          frameHeight: texture.frameHeight,
        });
      } else {
        this.load.image(texture.key, texture.url);
      }
    });

    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      const nearest = (key: string) => {
        if (!this.textures.exists(key)) return;
        this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
      };
      Object.keys(clean.characters).forEach(nearest);
      [
        "map_apartment",
        "map_mami_house",
        "map_street_park",
        "map_brossnet",
        "map_capitol",
        "map_dreamworld",
        "map_dreamworld_rave",
      ].forEach(nearest);
      FX_SHEETS.forEach((sheet) => nearest(sheet.key));
      nearest("fx_fireworks");
      nearest("koda_fly");
      nearest("cheek_kiss");
      nearest("apt_corner_plant");
      nearest("street_car");
      nearest("street_car_honk");
      nearest("street_car_beam");
      [
        "dinner_table",
        "dinner_chair_far_left",
        "dinner_chair_far_right",
        "dinner_chair_side_left",
        "dinner_chair_side_right",
        "dinner_chair_near_left_seat",
        "dinner_chair_near_right_seat",
        "dinner_chair_near_left_back",
        "dinner_chair_near_right_back",
        "dinner_mami_angry",
        "dinner_mami",
        "dinner_dax",
        "dinner_saulo",
        "dinner_player",
        "dinner_girl",
        "dinner_steam",
        "dance_hugo",
        "dance_amelia",
        "dance_mami",
        "dance_saulo",
        "dance_dash",
        "dance_pao_dash",
        "dance_orsy",
        "dance_neih",
        "dance_girl",
      ].forEach(nearest);
      // If layered scene props failed to load from app storage, keep the pack copies ready.
      if (!this.textures.exists("scene_03_street_park_props_static_park_slide_png") && this.textures.exists("prop_playground")) {
        nearest("prop_playground");
      }
      if (!this.textures.exists("scene_05_capitol_props_animated_capitol_pump_platform_sheet_png") && this.textures.exists("prop_pump")) {
        nearest("prop_pump");
      }
      SCENE_TEXTURES.forEach((texture) => nearest(texture.key));
      this.scene.start("world");
    });
    this.load.start();
  }
}
