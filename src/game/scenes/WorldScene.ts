import Phaser from "phaser";
import { bus } from "../bus";
import { choiceLabels, dialogues, type DialogueLine } from "../../i18n/dialogue";
import { itemCopy, petCopy, t } from "../../i18n/strings";
import {
  APARTMENT_SPAWN,
  TILE,
  activeZone,
  zoneSize,
  type Rect,
  type ZoneMap,
} from "../maps";
import { TERRAIN, decodeTerrain, type TerrainMask } from "../terrain";
import { actorScale, adultHeight, PET_CONTENT_H, type CleanSpriteManifest, type SpriteDir } from "../sprites";
import { store, type ItemId, type MemoryId, type PetId, type ZoneId } from "../../state/store";
import { FX_SHEETS } from "../ambient";
import { SCENE_TEXTURES, sceneFor, type ScenePlacement } from "../sceneCatalog";

type Dir = SpriteDir;

interface Actor {
  id: string;
  sprite: Phaser.GameObjects.Sprite;
  kind: "npc" | "pet";
  homeX: number;
  homeY: number;
  wander: number;
  facing: Dir;
  mode: "idle" | "walk";
  timer: number;
  paused: boolean;
  halfW: number;
  halfH: number;
}

interface Pickup {
  id: ItemId;
  sprite: Phaser.GameObjects.Image;
}

const DIRS: Dir[] = ["down", "left", "right", "up"];
const FEET_ORIGIN = 60 / 64;
const PET_LURE: Record<PetId, ItemId> = {
  tutuke: "bone",
  mew: "yarn",
  isis: "laser",
  sajani: "dish",
  chispita: "dish",
  nube: "yarn",
  koda: "vinyl",
  axolux: "crystal",
  noctis: "journal",
  byte: "usb",
};
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25];

export class WorldScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private facing: Dir = "down";
  private zone!: ZoneMap;
  private solids: Rect[] = [];
  private terrainMask: TerrainMask | null = null;
  private terrainCells: Uint8Array | null = null;
  private actors: Actor[] = [];
  private pickups: Pickup[] = [];
  private prompt!: Phaser.GameObjects.Text;
  private bgm?: Phaser.Sound.BaseSound & { volume: number; setVolume(value: number): void };
  private transitioning = false;
  private stepTimer = 0;
  private rave = false;
  private touch = { x: 0, y: 0, action: false };
  private suppressInteract = false;
  private talkingTo: string | null = null;
  private unsubscribers: Array<() => void> = [];
  private zoom = 0.75;
  private leafTimers: Phaser.Time.TimerEvent[] = [];
  private portals: Array<{
    body: Phaser.GameObjects.Sprite;
    upper: Phaser.GameObjects.Sprite;
    left: Phaser.GameObjects.Sprite;
    right: Phaser.GameObjects.Sprite;
    x: number;
    y: number;
    w: number;
    h: number;
    baseline: number;
  }> = [];

  constructor() {
    super("world");
  }

  create(): void {
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = this.input.keyboard!.addKeys("W,A,S,D,E,SPACE,ENTER,G,TAB,M") as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;
    this.ensureFxAnims();
    this.input.keyboard!.on("keydown", (event: KeyboardEvent) => {
      if (store.uiLock) return;
      if (event.key === "-" || event.key === "_" || event.key === "[") this.nudgeZoom(-1);
      if (event.key === "=" || event.key === "+" || event.key === "]") this.nudgeZoom(1);
    });
    this.input.on("wheel", (_pointer: unknown, _over: unknown, _dx: number, dy: number) => {
      if (store.uiLock) return;
      this.nudgeZoom(dy > 0 ? -1 : 1);
    });

    this.prompt = this.add
      .text(0, 0, "[E]", {
        fontFamily: "Orbitron, sans-serif",
        fontSize: "14px",
        color: "#FCEE0A",
        backgroundColor: "#0B0F14cc",
        padding: { x: 4, y: 2 },
      })
      .setDepth(10000)
      .setVisible(false);

    this.unsubscribers.push(
      bus.on("touch", (payload) => {
        const data = payload as { x: number; y: number; action?: boolean };
        this.touch.x = data.x;
        this.touch.y = data.y;
        if (data.action) this.touch.action = true;
      }),
      bus.on("lang", () => this.refreshPrompt()),
      bus.on("mute", () => this.applyMute()),
      bus.on("reload-zone", () => this.loadZone(store.data.zone, store.data.x, store.data.y, false)),
      bus.on("zoom", (payload) => this.nudgeZoom(Number(payload) || 0)),
    );

    this.loadZone(store.data.zone, store.data.x, store.data.y, false);
    this.cameras.main.fadeIn(280, 11, 15, 20);
  }

  shutdown(): void {
    this.unsubscribers.forEach((off) => off());
    this.unsubscribers = [];
  }

  update(_time: number, delta: number): void {
    if (!this.player || this.transitioning) return;
    if (Phaser.Input.Keyboard.JustDown(this.keys.M)) {
      store.toggleMute();
      bus.emit("mute");
      this.applyMute();
    }
    if (store.uiLock) {
      this.player.anims.stop();
      this.suppressInteract = true;
      return;
    }
    if (this.suppressInteract) {
      const held =
        this.keys.E.isDown || this.keys.SPACE.isDown || this.keys.ENTER.isDown || this.touch.action;
      this.touch.action = false;
      if (!held) this.suppressInteract = false;
      this.player.anims.stop();
      return;
    }
    const left = this.cursors.left.isDown || this.keys.A.isDown || this.touch.x < 0;
    const right = this.cursors.right.isDown || this.keys.D.isDown || this.touch.x > 0;
    const up = this.cursors.up.isDown || this.keys.W.isDown || this.touch.y < 0;
    const down = this.cursors.down.isDown || this.keys.S.isDown || this.touch.y > 0;

    let vx = 0;
    let vy = 0;
    if (left) vx -= 1;
    if (right) vx += 1;
    if (up) vy -= 1;
    if (down) vy += 1;
    if (vx !== 0 && vy !== 0) {
      vx *= 0.707;
      vy *= 0.707;
    }

    const speed = this.zone.speed ?? 92;
    const dt = delta / 1000;
    if (vx !== 0 || vy !== 0) {
      if (Math.abs(vx) > Math.abs(vy)) this.facing = vx < 0 ? "left" : "right";
      else this.facing = vy < 0 ? "up" : "down";
      this.tryMove(vx * speed * dt, vy * speed * dt);
      this.player.anims.play(`${this.player.texture.key}-${this.facing}`, true);
      this.stepTimer += delta;
      if (this.stepTimer > 280) {
        this.stepTimer = 0;
        this.playSfx("sfx_footstep", 0.25);
      }
    } else {
      this.player.anims.stop();
      this.player.setFrame(this.idleFrame("player", this.facing));
    }

    this.player.setDepth(this.player.y);
    this.actors.forEach((actor) => this.updateActor(actor, dt));
    this.sortDepths();
    this.updatePortals();
    this.updatePrompt();
    this.checkDoors();
    this.maybeStartFinale();

    const interact =
      Phaser.Input.Keyboard.JustDown(this.keys.E) ||
      Phaser.Input.Keyboard.JustDown(this.keys.SPACE) ||
      Phaser.Input.Keyboard.JustDown(this.keys.ENTER) ||
      this.touch.action;
    this.touch.action = false;
    if (interact) void this.interact();

    store.setPosition(this.zone.id, this.player.x, this.player.y);
  }

  private loadZone(id: ZoneId, x: number, y: number, fade: boolean): void {
    this.rave = id === "dream" && store.data.finaleSeen;
    this.zone = activeZone(id, this.rave);
    this.actors = [];
    this.pickups = [];
    this.portals = [];
    this.leafTimers.forEach((timer) => timer.remove(false));
    this.leafTimers = [];
    this.children.removeAll(true);
    this.solids = [...this.zone.solids];
    const layered = sceneFor(this.zone.id, this.rave);
    const mapScale = this.zone.mapScale ?? 1;
    layered?.placements.forEach((placement) => {
      placement.solids.forEach((solid) => {
        this.solids.push({
          x: solid.x * mapScale,
          y: solid.y * mapScale,
          w: solid.w * mapScale,
          h: solid.h * mapScale,
        });
      });
    });
    this.terrainMask = this.zone.terrain ? TERRAIN[this.zone.terrain] ?? null : null;
    this.terrainCells = this.terrainMask ? decodeTerrain(this.terrainMask) : null;

    const { w: width, h: height } = zoneSize(this.zone);
    this.cameras.main.setBounds(0, 0, width, height);
    this.physics.world.setBounds(0, 0, width, height);
    this.cameras.main.setBackgroundColor(this.zone.outdoor ? "#0B0F14" : "#141A21");

    this.paintFloor();
    this.zone.props.forEach((prop) => this.placeProp(prop.key, prop.x, prop.y, prop.scale ?? 0.4, prop.solid));
    if (this.zone.id === "apartment") this.pulseApartmentRug();
    if (this.zone.id === "dream") this.pulseReturnRug();

    const spawn = this.safeSpawn(x, y, width, height);
    this.player = this.add
      .sprite(spawn.x, spawn.y, "player", this.idleFrame("player", "down"))
      .setOrigin(0.5, FEET_ORIGIN)
      .setScale(this.scaleFor("player"))
      .setDepth(spawn.y);
    this.ensureAnims("player");
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.zoom = this.zone.zoom ?? 0.75;
    this.cameras.main.setZoom(this.zoom);
    bus.emit("zoom-level", this.zoom);

    const wander = this.illustratedRoom() ? 64 * (this.zone.mapScale ?? 1) : 42;
    const openWander = this.zone.mapScale && this.zone.mapScale > 1 ? Math.round(wander * 0.72) : wander;
    this.zone.npcs.forEach((npc) => this.spawnActor(npc.id, npc.char, npc.x, npc.y, "npc", openWander));

    if (!this.rave) {
      this.zone.pets.forEach((pet) => {
        if (!store.data.pets.includes(pet.id)) {
          this.spawnActor(pet.id, pet.id, pet.x, pet.y, "pet", Math.round(openWander * 0.8));
        }
      });
      this.zone.homePets?.forEach((pet) => {
        this.spawnActor(pet.id, pet.id, pet.x, pet.y, "pet", 72);
      });
      this.zone.items.forEach((item) => this.spawnPickup(item.id, item.x, item.y));
      this.separatePlayer();
    } else {
      const scale = this.zone.mapScale ?? 1;
      store.data.pets.forEach((pet, index) => {
        const px = (620 + (index % 5) * 70) * scale;
        const py = (560 + Math.floor(index / 5) * 55) * scale;
        this.spawnActor(pet, pet, px, py, "pet", 48 * scale);
      });
      const dax = this.actors.find((actor) => actor.id === "dax");
      if (dax) {
        const scale = this.zone.mapScale ?? 1;
        dax.sprite.setVisible(false);
        dax.wander = 0;
        dax.sprite.setPosition(768 * scale, 318 * scale);
        dax.homeX = dax.sprite.x;
        dax.homeY = dax.sprite.y;
      }
    }

    this.prompt = this.add
      .text(0, 0, "[E]", {
        fontFamily: "Orbitron, sans-serif",
        fontSize: "14px",
        color: "#FCEE0A",
        backgroundColor: "#0B0F14cc",
        padding: { x: 4, y: 2 },
      })
      .setDepth(10000)
      .setVisible(false);

    this.playBgm(this.rave ? "bgm_dreamworld_rave" : this.zone.bgm);
    bus.emit("zone", { zone: id, rave: this.rave });
    if (fade) this.cameras.main.fadeIn(260, 11, 15, 20);
  }

  private ensureSceneAnim(key: string): string {
    const anim = `scene-anim-${key}`;
    if (!this.anims.exists(anim)) {
      const texture = SCENE_TEXTURES.find((item) => item.key === key);
      this.anims.create({
        key: anim,
        frames: this.anims.generateFrameNumbers(key, { start: 0, end: 3 }),
        frameRate: texture?.fps || 5,
        repeat: -1,
      });
    }
    return anim;
  }

  private addSceneSprite(placement: ScenePlacement, scale: number, depth: number): Phaser.GameObjects.Sprite | Phaser.GameObjects.Image {
    const x = placement.x * scale;
    const y = placement.y * scale;
    const texture = SCENE_TEXTURES.find((item) => item.key === placement.key);
    const sprite = texture?.animated
      ? this.add.sprite(x, y, placement.key, placement.phase % 4)
      : this.add.image(x, y, placement.key);
    sprite.setOrigin(0, 0).setDisplaySize(placement.w * scale, placement.h * scale).setDepth(depth);
    if (placement.flip) sprite.setFlipX(true);
    if (texture?.animated && sprite instanceof Phaser.GameObjects.Sprite) {
      sprite.play({ key: this.ensureSceneAnim(placement.key), startFrame: placement.phase % 4 });
    }
    return sprite;
  }

  private paintLayeredScene(baseKey: string, placements: ScenePlacement[]): void {
    const scale = this.zone.mapScale ?? 1;
    this.add.image(0, 0, baseKey).setOrigin(0, 0).setScale(scale).setDepth(0);
    placements.forEach((placement) => {
      if (placement.role === "bg") {
        this.addSceneSprite(placement, scale, 2);
        return;
      }
      if (placement.role === "floor") {
        this.addSceneSprite(placement, scale, 6);
        return;
      }
      if (placement.role === "wall") {
        this.addSceneSprite(placement, scale, 8);
        return;
      }
      if (placement.role === "stage") {
        const back = this.addSceneSprite(placement, scale, 222 * scale);
        const front = this.addSceneSprite(placement, scale, placement.baseline * scale);
        const texture = SCENE_TEXTURES.find((item) => item.key === placement.key);
        const frameH = texture?.frameHeight ?? 1;
        const frameW = texture?.frameWidth ?? 1;
        const cut = Math.round(frameH * 0.69);
        if (front instanceof Phaser.GameObjects.Sprite || front instanceof Phaser.GameObjects.Image) {
          front.setCrop(0, cut, frameW, frameH - cut);
        }
        void back;
        return;
      }
      if (placement.role === "dax") {
        this.addSceneSprite(placement, scale, placement.baseline * scale);
        return;
      }
      if (placement.role === "portal") {
        this.spawnPortal(placement, scale);
        return;
      }
      const depth =
        placement.depth ??
        (placement.role === "tabletop" ? placement.baseline * scale + 2 : placement.baseline * scale);
      this.addSceneSprite(placement, scale, depth);
    });
  }

  private spawnPortal(placement: ScenePlacement, scale: number): void {
    const baseline = placement.baseline * scale;
    const body = this.addSceneSprite(placement, scale, baseline) as Phaser.GameObjects.Sprite;
    const upper = this.addSceneSprite(placement, scale, baseline + 1) as Phaser.GameObjects.Sprite;
    const left = this.addSceneSprite(placement, scale, baseline) as Phaser.GameObjects.Sprite;
    const right = this.addSceneSprite(placement, scale, baseline) as Phaser.GameObjects.Sprite;
    const texture = SCENE_TEXTURES.find((item) => item.key === placement.key);
    const frameW = texture?.frameWidth ?? 1;
    const frameH = texture?.frameHeight ?? 1;
    upper.setCrop(0, 0, frameW, Math.round(frameH * 0.32)).setVisible(false);
    left.setCrop(0, 0, Math.round(frameW * 0.22), frameH).setVisible(false);
    right.setCrop(Math.round(frameW * 0.78), 0, Math.round(frameW * 0.22), frameH).setVisible(false);
    this.portals.push({
      body,
      upper,
      left,
      right,
      x: placement.x * scale,
      y: placement.y * scale,
      w: placement.w * scale,
      h: placement.h * scale,
      baseline,
    });
  }

  private updatePortals(): void {
    const feet = [this.player, ...this.actors.map((actor) => actor.sprite)];
    this.portals.forEach((portal) => {
      const inside = feet.filter(
        (sprite) =>
          sprite.visible &&
          sprite.x > portal.x + portal.w * 0.2 &&
          sprite.x < portal.x + portal.w * 0.8 &&
          sprite.y > portal.y + portal.h * 0.22 &&
          sprite.y < portal.baseline + 6,
      );
      if (inside.length === 0) {
        portal.body.setDepth(portal.baseline);
        portal.upper.setVisible(false);
        portal.left.setVisible(false);
        portal.right.setVisible(false);
        return;
      }
      const nearest = Math.min(...inside.map((sprite) => sprite.y));
      const farthest = Math.max(...inside.map((sprite) => sprite.y));
      portal.body.setDepth(nearest - 2);
      portal.upper.setVisible(true).setDepth(farthest + 2);
      portal.left.setVisible(true).setDepth(portal.baseline);
      portal.right.setVisible(true).setDepth(portal.baseline);
    });
  }

  private scheduleTreeLeaves(
    trees: Array<{ x: number; y: number; w: number; h: number; baseline: number }>,
    leafKey: string,
  ): void {
    const scale = this.zone.mapScale ?? 1;
    trees.forEach((tree) => {
      const drop = () => {
        if (!this.scene.isActive() || this.zone.id !== "street" || this.rave) return;
        const side = Math.random() < 0.5 ? 0.18 : 0.68;
        const x = (tree.x + tree.w * side) * scale;
        const y = (tree.y + tree.h * 0.22) * scale;
        const leaf = this.add.sprite(x, y, leafKey, 0).setDepth(tree.baseline * scale + 3);
        leaf.setDisplaySize(28 * scale, 44 * scale);
        leaf.play(this.ensureSceneAnim(leafKey));
        this.tweens.add({
          targets: leaf,
          x: x + (side < 0.5 ? -18 : 18) * scale,
          y: y + 54 * scale,
          alpha: 0.15,
          duration: 2400,
          onComplete: () => leaf.destroy(),
        });
        const wait = 26000 + Math.random() * 8000;
        this.leafTimers.push(this.time.delayedCall(wait, drop));
      };
      const initial = 2000 + Math.random() * 26000;
      this.leafTimers.push(this.time.delayedCall(initial, drop));
    });
  }

  private paintFloor(): void {
    const scene = sceneFor(this.zone.id, this.rave);
    if (scene) {
      this.paintLayeredScene(scene.baseKey, scene.placements);
      if (scene.trees.length > 0 && scene.leafKey) this.scheduleTreeLeaves(scene.trees, scene.leafKey);
      return;
    }
    if (this.zone.background) {
      this.add
        .image(0, 0, this.zone.background)
        .setOrigin(0, 0)
        .setScale(this.zone.mapScale ?? 1)
        .setDepth(0);
      return;
    }
    const floorKey = this.rave ? "rave_floor" : this.zone.floor;
    const floorB = this.rave ? "rave_floor_b" : this.zone.floorB;
    for (let row = 0; row < this.zone.rows; row += 1) {
      for (let col = 0; col < this.zone.cols; col += 1) {
        let key = (col + row) % 2 === 0 ? floorKey : floorB;
        if (this.zone.id === "street" && !this.rave) {
          const y = row * TILE;
          if (y < 150) key = (col + row) % 2 === 0 ? "sidewalk" : "sidewalk";
          else if (y < 250) key = col % 6 === 0 ? "road_line" : "road";
          else if (y < 340) key = (col + row) % 3 === 0 ? "path" : "sidewalk";
          else key = (col + row) % 2 === 0 ? "grass" : "grass_b";
        }
        if (!this.zone.outdoor && (row === 0 || col === 0 || col === this.zone.cols - 1)) {
          key = this.zone.wall;
        }
        this.add.image(col * TILE + TILE / 2, row * TILE + TILE / 2, `tile_${key}`).setDepth(0);
      }
    }
    if (this.zone.id === "dream" && !this.rave) {
      for (let i = 0; i < 40; i += 1) {
        const star = this.add.rectangle(
          Phaser.Math.Between(8, zoneSize(this.zone).w - 8),
          Phaser.Math.Between(8, zoneSize(this.zone).h - 8),
          2,
          2,
          i % 2 === 0 ? 0xfcee0a : 0x00e5ff,
          0.8,
        );
        star.setDepth(1);
      }
    }
  }

  private placeProp(key: string, x: number, y: number, scale: number, solid?: Rect): void {
    const image = this.add.image(x, y, `prop_${key}`).setScale(scale).setDepth(y);
    image.setOrigin(0.5, 0.85);
    if (solid) this.solids.push(solid);
  }

  private pulseApartmentRug(): void {
    const glow = this.add.ellipse(899, 563, 300, 220, 0x7af7ff, 0.1).setDepth(1);
    this.tweens.add({
      targets: glow,
      alpha: 0.26,
      scaleX: 1.05,
      scaleY: 1.05,
      duration: 860,
      yoyo: true,
      repeat: -1,
    });
  }

  private pulseReturnRug(): void {
    const scale = this.zone.mapScale ?? 1;
    const glow = this.add.ellipse(768 * scale, 900 * scale, 220 * scale, 90 * scale, 0x7af7ff, 0.16).setDepth(1);
    this.tweens.add({
      targets: glow,
      alpha: 0.34,
      scaleX: 1.06,
      scaleY: 1.06,
      duration: 780,
      yoyo: true,
      repeat: -1,
    });
  }

  private spawnActor(
    id: string,
    char: string,
    x: number,
    y: number,
    kind: "npc" | "pet",
    wander: number,
  ): void {
    const spot = this.freeSpot(x, y, char, kind);
    const sprite = this.add
      .sprite(spot.x, spot.y, char, this.idleFrame(char, "down"))
      .setOrigin(0.5, FEET_ORIGIN)
      .setScale(this.scaleFor(char))
      .setDepth(y);
    this.ensureAnims(char);
    sprite.anims.stop();
    const body = this.solidBodyFor(char, kind);
    this.actors.push({
      id,
      sprite,
      kind,
      homeX: spot.x,
      homeY: spot.y,
      wander,
      facing: "down",
      mode: "idle",
      timer: 1.5 + Math.random() * 2.5,
      paused: false,
      halfW: body.halfW,
      halfH: body.halfH,
    });
  }

  private lureSpent(id: ItemId): boolean {
    if (store.data.pets.length >= 10) return true;
    const owners = (Object.keys(PET_LURE) as PetId[]).filter((pet) => PET_LURE[pet] === id);
    return owners.length > 0 && owners.every((pet) => store.data.pets.includes(pet));
  }

  private spawnPickup(id: ItemId, x: number, y: number): void {
    if (store.hasItem(id) || this.lureSpent(id)) return;
    const image = this.textures.get(`item_${id}`).getSourceImage() as { height: number };
    const target = adultHeight(this.illustratedRoom()) * 0.5;
    const scale = this.illustratedRoom() ? target / image.height : 0.12;
    const sprite = this.add.image(x, y, `item_${id}`).setScale(scale).setDepth(y);
    this.tweens.add({ targets: sprite, y: y - 4, duration: 700, yoyo: true, repeat: -1 });
    this.pickups.push({ id, sprite });
  }

  private cleanManifest(): CleanSpriteManifest {
    return this.registry.get("spritesClean") as CleanSpriteManifest;
  }

  private directionFrames(char: string, dir: Dir): number[] {
    const frames = this.cleanManifest().characters[char]?.frames[dir];
    return frames && frames.length > 0 ? frames : [0];
  }

  private walkFrames(char: string, dir: Dir): number[] {
    const walk = this.cleanManifest().characters[char]?.walk?.[dir];
    if (walk && walk.length > 0) return walk;
    return this.directionFrames(char, dir);
  }

  private idleFrame(char: string, dir: Dir): number {
    return this.directionFrames(char, dir)[0];
  }

  private ensureAnims(char: string): void {
    DIRS.forEach((dir) => {
      const key = `${char}-${dir}`;
      if (this.anims.exists(key)) return;
      const frames = PET_CONTENT_H[char] ? this.walkFrames(char, dir) : this.directionFrames(char, dir);
      this.anims.create({
        key,
        frames: frames.map((frame) => ({ key: char, frame })),
        frameRate: PET_CONTENT_H[char] ? 8 : frames.length > 2 ? 7 : 4,
        repeat: -1,
      });
    });
  }

  private safeSpawn(x: number, y: number, width: number, height: number): { x: number; y: number } {
    const inside = x > 24 && y > 24 && x < width - 24 && y < height - 16;
    if (inside && !this.hits(x, y)) return { x, y };
    if (this.zone.id === "apartment") return { ...APARTMENT_SPAWN };
    return { x: this.zone.spawn.x, y: this.zone.spawn.y };
  }

  private tryMove(dx: number, dy: number): void {
    const nextX = this.player.x + dx;
    const nextY = this.player.y + dy;
    if (!this.blocked(nextX, this.player.y, null)) this.player.x = nextX;
    if (!this.blocked(this.player.x, nextY, null)) this.player.y = nextY;
  }

  private hits(x: number, y: number): boolean {
    const body = this.solidBodyFor("player", "npc");
    return this.hitsSolid(x, y, body.halfW, body.halfH);
  }

  private solidBodyFor(char: string, kind: "npc" | "pet"): { halfW: number; halfH: number } {
    const scale = this.scaleFor(char);
    if (this.illustratedRoom()) {
      return kind === "pet"
        ? { halfW: Math.round(12 * scale), halfH: Math.round(11 * scale) }
        : { halfW: Math.round(12 * scale), halfH: Math.round(14 * scale) };
    }
    return kind === "pet" ? { halfW: 10, halfH: 6 } : { halfW: 12, halfH: 8 };
  }

  private actorBodyFor(char: string, kind: "npc" | "pet"): { halfW: number; halfH: number } {
    const feet = this.solidBodyFor(char, kind);
    return { halfW: feet.halfW + 4, halfH: feet.halfH + 2 };
  }

  private freeSpot(x: number, y: number, char: string, kind: "npc" | "pet"): { x: number; y: number } {
    const solid = this.solidBodyFor(char, kind);
    const actor = this.actorBodyFor(char, kind);
    const clear = (nx: number, ny: number) =>
      !this.hitsSolid(nx, ny, solid.halfW, solid.halfH) && !this.hitsActors(nx, ny, actor.halfW, actor.halfH, null);
    if (clear(x, y)) return { x, y };
    for (let radius = 16; radius <= 220; radius += 16) {
      for (const [dx, dy] of [
        [0, radius],
        [radius, 0],
        [-radius, 0],
        [0, -radius],
        [radius, radius],
        [-radius, radius],
        [radius, -radius],
        [-radius, -radius],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        if (clear(nx, ny)) return { x: nx, y: ny };
      }
    }
    return { x, y };
  }

  private separatePlayer(): void {
    if (!this.player) return;
    const solid = this.solidBodyFor("player", "npc");
    const actor = this.actorBodyFor("player", "npc");
    const clear = (nx: number, ny: number) =>
      !this.hitsSolid(nx, ny, solid.halfW, solid.halfH) && !this.hitsActors(nx, ny, actor.halfW, actor.halfH, null);
    if (clear(this.player.x, this.player.y)) return;
    for (let radius = 12; radius <= 240; radius += 12) {
      for (const [dx, dy] of [
        [0, radius],
        [radius, 0],
        [-radius, 0],
        [0, -radius],
        [radius, radius],
        [-radius, radius],
      ]) {
        const nx = this.player.x + dx;
        const ny = this.player.y + dy;
        if (clear(nx, ny)) {
          this.player.setPosition(nx, ny);
          return;
        }
      }
    }
  }

  private illustratedRoom(): boolean {
    return Boolean(this.zone.background);
  }

  private scaleFor(char: string): number {
    return actorScale(char, this.illustratedRoom());
  }

  private hitsSolid(x: number, y: number, halfW: number, halfH: number): boolean {
    const body = { x: x - halfW, y: y - halfH, w: halfW * 2, h: halfH };
    if (this.hitsTerrain(body)) return true;
    return this.solids.some(
      (solid) => body.x < solid.x + solid.w && body.x + body.w > solid.x && body.y < solid.y + solid.h && body.y + body.h > solid.y,
    );
  }

  private hitsTerrain(body: Rect): boolean {
    if (!this.terrainMask || !this.terrainCells) return false;
    const scale = this.zone.mapScale ?? 1;
    const cell = this.terrainMask.cell;
    const left = Math.floor(body.x / scale / cell);
    const right = Math.floor((body.x + body.w - 1) / scale / cell);
    const top = Math.floor(body.y / scale / cell);
    const bottom = Math.floor((body.y + body.h - 1) / scale / cell);
    for (let gy = top; gy <= bottom; gy += 1) {
      for (let gx = left; gx <= right; gx += 1) {
        if (gx < 0 || gy < 0 || gx >= this.terrainMask.cols || gy >= this.terrainMask.rows) return true;
        if (this.terrainCells[gy * this.terrainMask.cols + gx]) return true;
      }
    }
    return false;
  }

  private overlaps(
    ax: number,
    ay: number,
    aHalfW: number,
    aHalfH: number,
    bx: number,
    by: number,
    bHalfW: number,
    bHalfH: number,
  ): boolean {
    const aLeft = ax - aHalfW;
    const aRight = ax + aHalfW;
    const aTop = ay - aHalfH;
    const aBottom = ay;
    const bLeft = bx - bHalfW;
    const bRight = bx + bHalfW;
    const bTop = by - bHalfH;
    const bBottom = by;
    return aLeft < bRight && aRight > bLeft && aTop < bBottom && aBottom > bTop;
  }

  private hitsActors(x: number, y: number, halfW: number, halfH: number, ignore: Actor | null): boolean {
    if (this.player && ignore) {
      const player = this.actorBodyFor("player", "npc");
      if (this.overlaps(x, y, halfW, halfH, this.player.x, this.player.y, player.halfW, player.halfH)) return true;
    }
    return this.actors.some(
      (actor) =>
        actor !== ignore &&
        this.overlaps(x, y, halfW, halfH, actor.sprite.x, actor.sprite.y, actor.halfW, actor.halfH),
    );
  }

  private blocked(x: number, y: number, ignore: Actor | null): boolean {
    const { w, h } = zoneSize(this.zone);
    const solid = ignore
      ? this.solidBodyFor(ignore.sprite.texture.key, ignore.kind)
      : this.solidBodyFor("player", "npc");
    const actor = ignore ? { halfW: ignore.halfW, halfH: ignore.halfH } : this.actorBodyFor("player", "npc");
    if (x < solid.halfW + 8 || y < solid.halfH + 8 || x > w - solid.halfW - 8 || y > h - 8) return true;
    if (this.hitsSolid(x, y, solid.halfW, solid.halfH)) return true;
    return this.hitsActors(x, y, actor.halfW, actor.halfH, ignore);
  }

  private sortDepths(): void {
    this.player.setDepth(this.player.y);
    this.actors.forEach((actor) => actor.sprite.setDepth(actor.sprite.y));
    this.pickups.forEach((pickup) => pickup.sprite.setDepth(pickup.sprite.y));
  }

  private facePlayer(actor: Actor): void {
    const dx = this.player.x - actor.sprite.x;
    const dy = this.player.y - actor.sprite.y;
    actor.facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
    actor.sprite.anims.stop();
    actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, actor.facing));
  }

  private pauseActor(id: string): void {
    const actor = this.actors.find((item) => item.id === id);
    if (!actor) return;
    this.talkingTo = id;
    actor.paused = true;
    actor.mode = "idle";
    this.facePlayer(actor);
  }

  private resumeActors(): void {
    this.actors.forEach((actor) => {
      actor.paused = false;
      actor.timer = 1.5 + Math.random() * 2;
    });
    this.talkingTo = null;
  }

  private chooseActorAction(actor: Actor): void {
    if (Math.random() < 0.45) {
      actor.mode = "idle";
      actor.timer = 1.5 + Math.random() * 2.5;
      return;
    }
    const options = Phaser.Utils.Array.Shuffle([...DIRS]).filter((dir) => this.canStep(actor, dir));
    if (options.length === 0) {
      actor.mode = "idle";
      actor.timer = 1.5 + Math.random() * 1.5;
      return;
    }
    actor.facing = options[0];
    actor.mode = "walk";
    actor.timer = 0.7 + Math.random() * 1.1;
  }

  private canStep(actor: Actor, dir: Dir): boolean {
    const step = 8;
    const nx = actor.sprite.x + (dir === "left" ? -step : dir === "right" ? step : 0);
    const ny = actor.sprite.y + (dir === "up" ? -step : dir === "down" ? step : 0);
    if (Math.hypot(nx - actor.homeX, ny - actor.homeY) > actor.wander) return false;
    if (this.blocked(nx, ny, actor)) return false;
    return !this.leavesOpenPocket(actor, nx, ny);
  }

  private leavesOpenPocket(actor: Actor, x: number, y: number): boolean {
    if ((this.zone.mapScale ?? 1) < 2) return false;
    return this.cramped(x, y, actor) && !this.cramped(actor.sprite.x, actor.sprite.y, actor);
  }

  private cramped(x: number, y: number, actor: Actor): boolean {
    const solid = this.solidBodyFor(actor.sprite.texture.key, actor.kind);
    const reach = solid.halfW + 12;
    const left = this.hitsSolid(x - reach, y, solid.halfW, solid.halfH);
    const right = this.hitsSolid(x + reach, y, solid.halfW, solid.halfH);
    const up = this.hitsSolid(x, y - reach, solid.halfW, solid.halfH);
    const down = this.hitsSolid(x, y + reach, solid.halfW, solid.halfH);
    return (left && right) || (up && down);
  }

  private updateActor(actor: Actor, dt: number): void {
    actor.sprite.setDepth(actor.sprite.y);
    const key = actor.sprite.texture.key;
    if (actor.paused || this.talkingTo === actor.id) {
      actor.sprite.anims.stop();
      actor.sprite.setFrame(this.idleFrame(key, actor.facing));
      this.applyStepBob(actor.sprite, false);
      return;
    }
    actor.timer -= dt;
    if (actor.timer <= 0) this.chooseActorAction(actor);
    if (actor.mode !== "walk") {
      actor.sprite.anims.stop();
      actor.sprite.setFrame(this.idleFrame(key, actor.facing));
      this.applyStepBob(actor.sprite, false);
      return;
    }
    const speed = actor.kind === "pet" ? (this.illustratedRoom() ? 70 : 38) : this.illustratedRoom() ? 58 : 32;
    const step = speed * dt;
    const nx = actor.sprite.x + (actor.facing === "left" ? -step : actor.facing === "right" ? step : 0);
    const ny = actor.sprite.y + (actor.facing === "up" ? -step : actor.facing === "down" ? step : 0);
    const far = Math.hypot(nx - actor.homeX, ny - actor.homeY) > actor.wander;
    if (far || this.blocked(nx, ny, actor) || this.leavesOpenPocket(actor, nx, ny)) {
      const turn = Phaser.Utils.Array.Shuffle([...DIRS]).find((dir) => dir !== actor.facing && this.canStep(actor, dir));
      if (turn) {
        actor.facing = turn;
        actor.mode = "walk";
        actor.timer = 0.45 + Math.random() * 0.5;
        actor.sprite.anims.play(`${key}-${actor.facing}`, true);
        this.applyStepBob(actor.sprite, actor.kind === "pet");
        return;
      }
      actor.mode = "idle";
      actor.timer = 1.2 + Math.random() * 1.2;
      actor.sprite.anims.stop();
      actor.sprite.setFrame(this.idleFrame(key, actor.facing));
      this.applyStepBob(actor.sprite, false);
      return;
    }
    actor.sprite.x = nx;
    actor.sprite.y = ny;
    actor.sprite.anims.play(`${key}-${actor.facing}`, true);
    this.applyStepBob(actor.sprite, actor.kind === "pet");
  }

  private applyStepBob(sprite: Phaser.GameObjects.Sprite, walking: boolean): void {
    if (!walking) {
      sprite.setOrigin(0.5, FEET_ORIGIN);
      return;
    }
    const step = sprite.anims.currentFrame?.index ?? 0;
    sprite.setOrigin(0.5, FEET_ORIGIN - (step % 2 === 1 ? 0.04 : 0));
  }

  private nudgeZoom(direction: number): void {
    if (!direction) return;
    const current = ZOOM_STEPS.findIndex((step) => Math.abs(step - this.zoom) < 0.01);
    const index = Phaser.Math.Clamp((current < 0 ? 1 : current) + Math.sign(direction), 0, ZOOM_STEPS.length - 1);
    this.zoom = ZOOM_STEPS[index];
    this.cameras.main.setZoom(this.zoom);
    bus.emit("zoom-level", this.zoom);
  }

  private ensureFxAnims(): void {
    FX_SHEETS.forEach((sheet) => {
      if (this.anims.exists(sheet.key)) return;
      this.anims.create({
        key: sheet.key,
        frames: this.anims.generateFrameNumbers(sheet.key, { start: 0, end: sheet.frames - 1 }),
        frameRate: sheet.rate,
        repeat: -1,
      });
    });
  }

  private nearest(): { kind: string; id: string; x: number; y: number } | null {
    const points: Array<{ kind: string; id: string; x: number; y: number }> = [];
    this.actors.forEach((actor) => points.push({ kind: actor.kind, id: actor.id, x: actor.sprite.x, y: actor.sprite.y }));
    this.pickups.forEach((pickup) => points.push({ kind: "item", id: pickup.id, x: pickup.sprite.x, y: pickup.sprite.y }));
    this.zone.spots.forEach((spot) => points.push({ kind: "spot", id: spot.id, x: spot.x, y: spot.y }));
    let bestKind = "";
    let bestId = "";
    let bestX = 0;
    let bestY = 0;
    let bestDist = this.illustratedRoom() ? 168 : 78;
    let found = false;
    points.forEach((point) => {
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, point.x, point.y);
      if (dist < bestDist) {
        bestDist = dist;
        bestKind = point.kind;
        bestId = point.id;
        bestX = point.x;
        bestY = point.y;
        found = true;
      }
    });
    const rug = this.zone.rug;
    const onRug =
      !!rug &&
      this.player.x >= rug.x &&
      this.player.x <= rug.x + rug.w &&
      this.player.y >= rug.y &&
      this.player.y <= rug.y + rug.h;
    if (onRug && (!found || bestKind === "spot")) {
      return { kind: "spot", id: "rug", x: 899, y: 563 };
    }
    return found ? { kind: bestKind, id: bestId, x: bestX, y: bestY } : null;
  }

  private updatePrompt(): void {
    const target = this.nearest();
    if (!target || store.uiLock) {
      this.prompt.setVisible(false);
      return;
    }
    this.prompt.setVisible(true);
    const lift = this.illustratedRoom() ? 188 : 78;
    this.prompt.setPosition(target.x - 10, target.y - lift);
  }

  private refreshPrompt(): void {
    this.prompt.setText(`[${t(store.data.lang, "interact")}]`);
  }

  private async interact(): Promise<void> {
    const target = this.nearest();
    if (!target) return;
    this.playSfx("sfx_ui_select", 0.5);
    if (target.kind === "item") {
      this.collect(target.id as ItemId);
      return;
    }
    if (target.kind === "pet") {
      this.pauseActor(target.id);
      try {
        await this.tryRescue(target.id as PetId);
      } finally {
        this.resumeActors();
      }
      return;
    }
    if (target.kind === "spot") {
      await this.useSpot(target.id);
      return;
    }
    this.pauseActor(target.id);
    try {
      await this.talk(target.id);
    } finally {
      this.resumeActors();
    }
  }

  private collect(id: ItemId): void {
    if (!store.addItem(id)) return;
    const pickup = this.pickups.find((item) => item.id === id);
    pickup?.sprite.destroy();
    this.pickups = this.pickups.filter((item) => item.id !== id);
    const copy = itemCopy[store.data.lang][id];
    bus.emit("toast", { title: t(store.data.lang, "toastItem"), body: copy.name });
    this.playSfx("sfx_quest_complete", 0.45);
    if (id === "journal") this.grant("psychologist");
    if (id === "controller") this.grant("sos");
    if (id === "trophy") this.grant("developer");
    if (id === "coffee") this.grant("philosophy");
  }

  private async tryRescue(id: PetId): Promise<void> {
    const lang = store.data.lang;
    if (store.data.pets.includes(id) || this.rave) {
      await this.say([{ speaker: "system", portrait: id, text: t(lang, "petAlready") }]);
      return;
    }
    if (!store.data.hasGear) {
      await this.say([{ speaker: "system", portrait: "player", text: t(lang, "needGear") }]);
      return;
    }
    const lure = PET_LURE[id];
    if (!store.hasItem(lure)) {
      await this.say([{ speaker: "system", portrait: id, text: `${petCopy[lang][id].hint} ${t(lang, "missingLure")}` }]);
      return;
    }
    store.rescuePet(id);
    const actor = this.actors.find((item) => item.id === id);
    if (actor) {
      actor.sprite.destroy();
      this.actors = this.actors.filter((item) => item.id !== id);
    }
    this.playSfx("sfx_pet_rescue", 0.7);
    bus.emit("toast", { title: t(lang, "toastPet"), body: petCopy[lang][id].name });
    await this.say([{ speaker: "system", portrait: id, text: t(lang, "rescuedLine") }]);
    if (store.data.pets.length >= 4) this.grant("identity");
  }

  private async talk(id: string): Promise<void> {
    if (id === "hugo") {
      await this.talkHugo();
      return;
    }
    if (id === "mami") {
      if (!store.hasFlag("mami")) {
        await this.say(dialogues.mami[store.data.lang]);
        store.setFlag("mami");
        if (store.addItem("dish")) {
          bus.emit("toast", { title: t(store.data.lang, "toastItem"), body: itemCopy[store.data.lang].dish.name });
        }
        this.grant("psychologist");
      } else {
        await this.say(dialogues.mamiAgain[store.data.lang]);
      }
      return;
    }
    if (id === "dax") {
      if (!store.hasFlag("dax")) {
        await this.say(dialogues.dax[store.data.lang]);
        store.setFlag("dax");
        if (store.addItem("vinyl")) {
          bus.emit("toast", { title: t(store.data.lang, "toastItem"), body: itemCopy[store.data.lang].vinyl.name });
        }
      } else await this.say(dialogues.daxAgain[store.data.lang]);
      return;
    }
    if (id === "dash") {
      await this.say(dialogues.dash[store.data.lang]);
      if (store.addItem("arrow")) {
        bus.emit("toast", { title: t(store.data.lang, "toastItem"), body: itemCopy[store.data.lang].arrow.name });
      }
      this.grant("philosophy");
      return;
    }
    if (id === "orsy") {
      await this.say(dialogues.orsy[store.data.lang]);
      if (store.addItem("usb")) {
        bus.emit("toast", { title: t(store.data.lang, "toastItem"), body: itemCopy[store.data.lang].usb.name });
      }
      this.grant("developer");
      return;
    }
    if (id === "neih") {
      await this.say(dialogues.neih[store.data.lang]);
      this.grant("philosophy");
      return;
    }
    const pack = dialogues[id];
    if (pack) await this.say(pack[store.data.lang]);
    if (id === "amelia") this.grant("identity");
    if (id === "saulo") this.grant("identity");
    if (id === "pao") this.grant("philosophy");
  }

  private async talkHugo(): Promise<void> {
    const lang = store.data.lang;
    if (!store.data.hasGear) {
      await this.say(dialogues.hugoIntro[lang]);
      store.giveGear();
      store.setFlag("hugo");
      this.playSfx("sfx_shigerugear_ping", 0.6);
      bus.emit("toast", { title: t(lang, "toastGear"), body: "ShigeruGear" });
      this.grant("identity");
      return;
    }
    if (this.rave) {
      await this.say(dialogues.finaleHugo[lang]);
      return;
    }
    const choice = await this.ask(choiceLabels[lang]);
    if (choice === "life") {
      await this.say(dialogues.hugoMenuLife[lang]);
      this.grant("psychologist");
      this.grant("developer");
    } else if (choice === "philosophy") {
      await this.say(dialogues.hugoMenuPhilosophy[lang]);
      this.grant("philosophy");
    } else if (choice === "eye") {
      await this.say(dialogues.hugoMenuEye[lang]);
      store.setFlag("eye");
      this.grant("ataraxia");
    } else if (store.finaleReady()) {
      await this.say(dialogues.hugoNeedPets[lang]);
    }
  }

  private async useSpot(id: string): Promise<void> {
    const lang = store.data.lang;
    if (id === "pc") {
      this.playSfx("sfx_pc_boot", 0.6);
      this.grant("developer");
      bus.emit("pc");
      return;
    }
    if (id === "bookshelf") {
      await this.say(dialogues.bookshelf[lang]);
      this.grant("psychologist");
      return;
    }
    if (id === "trophy") {
      await this.say(dialogues.trophy[lang]);
      this.grant("developer");
      return;
    }
    if (id === "console") {
      await this.say(dialogues.console[lang]);
      this.grant("sos");
      return;
    }
    if (id === "photos") {
      await this.say(dialogues.photos[lang]);
      this.grant("identity");
      return;
    }
    if (id === "rug") {
      if (!store.hasFlag("eye") && !store.data.hasGear) {
        await this.say(dialogues.rugLocked[lang]);
        return;
      }
      if (!store.hasFlag("eye")) {
        await this.say(dialogues.rugLocked[lang]);
        return;
      }
      this.playSfx("sfx_portal", 0.7);
      await this.say(dialogues.dreamIntro[lang]);
      const dreamSpawn = activeZone("dream").spawn;
      this.changeZone("dream", dreamSpawn.x, dreamSpawn.y);
      return;
    }
    if (id === "returnRug") {
      this.playSfx("sfx_portal", 0.7);
      this.changeZone("apartment", APARTMENT_SPAWN.x, APARTMENT_SPAWN.y);
      return;
    }
    if (id === "shrine") {
      await this.say(dialogues.shrine[lang]);
      if (store.addItem("crystal")) {
        bus.emit("toast", { title: t(lang, "toastItem"), body: itemCopy[lang].crystal.name });
        this.grant("ataraxia");
      }
    }
  }

  private grant(memory: MemoryId): void {
    if (store.unlockMemory(memory)) {
      this.playSfx("sfx_quest_complete", 0.4);
      bus.emit("toast", { title: t(store.data.lang, "toastMemory"), body: memory });
      bus.emit("memory", memory);
    }
  }

  private checkDoors(): void {
    if (this.transitioning) return;
    const door = this.zone.doors.find(
      (item) =>
        this.player.x > item.x &&
        this.player.x < item.x + item.w &&
        this.player.y > item.y &&
        this.player.y < item.y + item.h,
    );
    if (door) this.changeZone(door.to, door.spawnX, door.spawnY);
  }

  private changeZone(zone: ZoneId, x: number, y: number): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.cameras.main.fadeOut(220, 11, 15, 20);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      store.setPosition(zone, x, y);
      this.loadZone(zone, x, y, true);
      this.transitioning = false;
    });
  }

  private maybeStartFinale(): void {
    if (this.zone.id !== "dream" || this.rave || store.data.finaleSeen) return;
    if (!store.finaleReady()) return;
    store.markFinale();
    bus.emit("toast", { title: t(store.data.lang, "toastFinale"), body: t(store.data.lang, "hudZoneRave") });
    this.playSfx("sfx_quest_complete", 0.7);
    const raveSpawn = activeZone("dream", true).spawn;
    this.changeZone("dream", raveSpawn.x, raveSpawn.y);
    window.setTimeout(() => {
      void this.say(dialogues.finaleHugo[store.data.lang]).then(() => bus.emit("finale"));
    }, 500);
  }

  private playBgm(key: string): void {
    if (this.bgm?.key === key && (this.bgm.isPlaying || store.data.muted)) {
      this.applyMute();
      return;
    }
    const previous = this.bgm;
    if (previous) this.tweens.killTweensOf(previous);
    const next = this.sound.add(key, { loop: true, volume: store.data.muted ? 0.38 : 0 }) as Phaser.Sound.BaseSound & {
      volume: number;
      setVolume(value: number): void;
    };
    this.bgm = next;
    this.applyMute();
    if (!store.data.muted) {
      next.play();
      this.tweens.add({ targets: next, volume: 0.38, duration: 320 });
    }
    if (previous && previous !== next) {
      this.tweens.add({
        targets: previous,
        volume: 0,
        duration: 280,
        onComplete: () => {
          previous.stop();
          previous.destroy();
        },
      });
    }
  }

  private playSfx(key: string, volume: number): void {
    if (store.data.muted) return;
    this.sound.play(key, { volume });
  }

  private applyMute(): void {
    this.sound.mute = store.data.muted;
    if (!this.bgm) return;
    if (store.data.muted) {
      this.tweens.killTweensOf(this.bgm);
      this.bgm.setVolume(0.38);
      return;
    }
    if (!this.bgm.isPlaying) this.bgm.play();
    if (this.bgm.volume < 0.37) this.tweens.add({ targets: this.bgm, volume: 0.38, duration: 180 });
  }

  private say(lines: DialogueLine[]): Promise<void> {
    store.setUiLock(true);
    this.playSfx("sfx_dialogue", 0.4);
    return new Promise((resolve) => {
      const off = bus.on("dialogue:done", () => {
        off();
        store.setUiLock(false);
        resolve();
      });
      bus.emit("dialogue", { lines });
    });
  }

  private ask(choices: Record<string, string>): Promise<string> {
    store.setUiLock(true);
    return new Promise((resolve) => {
      const off = bus.on("dialogue:done", (payload) => {
        off();
        store.setUiLock(false);
        resolve(String(payload ?? "bye"));
      });
      bus.emit("dialogue", {
        lines: [
          {
            speaker: "hugo",
            portrait: "hugo",
            text: store.data.lang === "es" ? "¿De qué quieres hablar?" : "What would you like to talk about?",
          },
        ],
        choices,
      });
    });
  }
}
