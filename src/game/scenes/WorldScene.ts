import Phaser from "phaser";
import { bus } from "../bus";
import { gamepadUi } from "../../input/gamepad";
import { isPortraitMobile } from "../../ui/isPortraitMobile";
import { dialogues, type DialogueLine } from "../../i18n/dialogue";
import { agentPopupLines } from "../../i18n/gearGuide";
import { rescuerNamedLine, storyLines } from "../../i18n/story";
import { itemCopy, memoryCopy, petCopy, t } from "../../i18n/strings";
import {
  APARTMENT_SPAWN,
  DREAM_PET_ESCAPE_CYCLES,
  TILE,
  activeZone,
  zoneSize,
  type Rect,
  type ZoneMap,
} from "../maps";
import { TERRAIN, decodeTerrain, type TerrainMask } from "../terrain";
import { actorScale, adultHeight, PET_CONTENT_H, type CleanSpriteManifest, type SpriteDir } from "../sprites";
import { store, type ItemId, type MemoryId, type PetId, type RescuerName, type ZoneId } from "../../state/store";
import { FX_SHEETS } from "../ambient";
import { SCENE_TEXTURES, sceneFor, type ScenePlacement } from "../sceneCatalog";
import { preloadCatharsisPhoto } from "../catharsisPhoto";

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
  chain?: {
    leader: string;
    path: Array<{ x: number; y: number }>;
    head: { x: number; y: number };
    walking: boolean;
    stuck: number;
  };
}

interface Pickup {
  id: ItemId;
  sprite: Phaser.GameObjects.Image;
}

const DIRS: Dir[] = ["down", "left", "right", "up"];
const FEET_ORIGIN = 60 / 64;
/** Dance sheets are 56×70 with grounded feet on row 66 (3 px bottom padding). */
const DANCE_FEET_ORIGIN = 66 / 70;
const RAVE_DANCE_MS = 200;
/** Horizontal dance sway from homeX; pet homes must stay far enough that these ranges never cross. */
const RAVE_PET_SWAY = 18;
const RAVE_DANCE_KEYS: Record<string, string> = {
  hugo: "dance_hugo",
  amelia: "dance_amelia",
  mami: "dance_mami",
  saulo: "dance_saulo",
  dash: "dance_dash",
  pao: "dance_pao_dash",
  orsy: "dance_orsy",
  neih: "dance_neih",
  rescuer: "dance_girl",
};
const PET_LURE: Partial<Record<PetId, ItemId>> = {
  tutuke: "bone",
  mew: "laser",
  isis: "churu",
  sajani: "dish",
};
const ACT1_PETS: PetId[] = ["tutuke", "sajani", "isis", "mew"];
const ARCHETYPES: PetId[] = ["noctis", "byte", "axolux"];
const ZOOM_STEPS = [0.35, 0.5, 0.75, 1, 1.25];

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
  private touch = { x: 0, y: 0, action: false, run: false };
  private suppressInteract = false;
  private talkingTo: string | null = null;
  private unsubscribers: Array<() => void> = [];
  private zoom = 0.75;
  private threshold = false;
  private whiteThreshold = false;
  private storyBusy = false;
  /** Scripted camera shot; `fitWidth` is the world width portrait phones must keep visible. */
  private shot: { fitWidth: number; center: () => { x: number; y: number } } | null = null;
  private controlsHidden = false;
  private whiteControlsSynced = false;
  private introWalking = false;
  private introStopX = 0;
  private introWalkResolve: (() => void) | null = null;
  private pumpArmed = true;
  private trail: Array<{ x: number; y: number; t: number; facing: Dir }> = [];
  /** After a zone load, hold followers still while arrival spots settle. */
  private partySettleUntil = 0;
  private shiftHeld = { left: false, right: false };
  private leafTimers: Phaser.Time.TimerEvent[] = [];
  private dinnerBits: Phaser.GameObjects.GameObject[] = [];
  private dinnerHidden: Array<Phaser.GameObjects.Sprite | Phaser.GameObjects.Image> = [];
  private raveBeat = 0;
  /** Dream archetype currently trailing the player until item outcome. */
  private dreamFollower: PetId | null = null;
  /** Blocks re-entrant interact / door exits while an archetype item+flee resolves. */
  private petActionLock = false;
  /** Bumped to cancel a superseded flee mid-run. */
  private fleeSeq = 0;
  /** Last landed flee spot per pet so the next flee never picks the same cell. */
  private lastFleePos: Partial<Record<PetId, { x: number; y: number }>> = {};
  /** Current waypoint index in DREAM_PET_ESCAPE_CYCLES per dream archetype. */
  private dreamEscapeIndex: Partial<Record<"axolux" | "noctis" | "byte", number>> = {};
  /** Y-sorted scene props that can hide a pet drawn behind them. */
  private sceneOccluders: Array<{ x: number; y: number; w: number; h: number; baseline: number }> = [];
  private portals: Array<{
    body: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
    upper: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
    left: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
    right: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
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
    const onShift = (event: KeyboardEvent) => {
      if (event.code !== "ShiftLeft" && event.code !== "ShiftRight") return;
      const down = event.type === "keydown";
      if (event.code === "ShiftLeft") this.shiftHeld.left = down;
      else this.shiftHeld.right = down;
    };
    const clearShift = () => {
      this.shiftHeld.left = false;
      this.shiftHeld.right = false;
    };
    window.addEventListener("keydown", onShift);
    window.addEventListener("keyup", onShift);
    window.addEventListener("blur", clearShift);
    this.unsubscribers.push(() => {
      window.removeEventListener("keydown", onShift);
      window.removeEventListener("keyup", onShift);
      window.removeEventListener("blur", clearShift);
      clearShift();
    });
    this.input.on("wheel", (_pointer: unknown, _over: unknown, _dx: number, dy: number) => {
      if (store.uiLock) return;
      this.nudgeZoom(dy > 0 ? -1 : 1);
    });

    this.prompt = this.add
      .text(0, 0, gamepadUi.get().active ? "[A]" : "[E]", {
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
        const data = payload as { x?: number; y?: number; action?: boolean; run?: boolean; runOnly?: boolean };
        if (data.runOnly) {
          this.touch.run = Boolean(data.run);
          return;
        }
        if (typeof data.x === "number") this.touch.x = data.x;
        if (typeof data.y === "number") this.touch.y = data.y;
        if (typeof data.run === "boolean") this.touch.run = data.run;
        if (data.action) this.touch.action = true;
      }),
      bus.on("lang", () => this.refreshPrompt()),
      bus.on("gamepad-mode", () => this.refreshPrompt()),
    );
    this.refreshPrompt();
    this.unsubscribers.push(
      bus.on("mute", () => this.applyMute()),
      bus.on("world-bgm-stop", () => this.silenceWorldBgm()),
      bus.on("reload-zone", () => this.loadZone(store.data.zone, store.data.x, store.data.y, false)),
      bus.on("zoom", (payload) => this.nudgeZoom(Number(payload) || 0)),
    );
    const onResize = () => this.applyMaxZoomOut();
    this.scale.on("resize", onResize);
    this.unsubscribers.push(() => this.scale.off("resize", onResize));

    // If catharsis finished but the apartment return never did, don't leave the player stranded in the dream.
    // (Rave / later dream visits keep zone=dream once nyxGoodbye is set.)
    if (store.hasFlag("nyxCatharsisDone") && !store.hasFlag("nyxGoodbye") && store.data.zone === "dream") {
      store.setPosition("apartment", 899, 690);
    }
    if (store.hasFlag("nyxWhiteThreshold")) {
      const scale = activeZone("dream", true).mapScale ?? 1;
      store.data.finaleSeen = true;
      store.setPosition("dream", 768 * scale, 980 * scale);
      this.loadZone("dream", 768 * scale, 980 * scale, false);
      this.cameras.main.fadeIn(320, 255, 255, 255);
    } else if (store.consumeResumeCheckpoint()) {
      const spawn = activeZone("dream", true).spawn;
      store.data.finaleSeen = true;
      store.setPosition("dream", spawn.x, spawn.y);
      this.loadZone("dream", spawn.x, spawn.y, false);
      this.cameras.main.fadeIn(280, 11, 15, 20);
      bus.emit("finale");
    } else {
      this.loadZone(store.data.zone, store.data.x, store.data.y, false);
      this.cameras.main.fadeIn(280, 11, 15, 20);
    }
    void this.maybeStreetIntro();
    if (store.data.zone === "street" && this.fourPetsHome() && !store.hasFlag("rescuerNamed")) void this.meetRescuer();
    else void this.ensureRescuerName().then(() => this.continueRescuerStory()).then(() => {
      if (store.data.zone === "apartment") void this.settleRescueHome().then(() => this.dreamBriefing()).then(() => this.returnToHugo());
    });
    void this.maybeEscape();
    // Resume uninstall/catharsis after a mid-scene reload (create does not call afterZone).
    void this.resumeUninstallIfNeeded();
    if (new URLSearchParams(window.location.search).get("smoke") === "1") {
      (window as Window & { __SHIGERU_DEBUG?: unknown }).__SHIGERU_DEBUG = {
        state: () => store.data,
        warp: (zone: ZoneId, x: number, y: number) => {
          store.setPosition(zone, x, y);
          this.loadZone(zone, x, y, false);
          void this.afterZone(zone);
        },
        flag: (flag: string) => store.setFlag(flag),
        clearFlag: (flag: string) => {
          if (store.data.flags[flag]) {
            delete store.data.flags[flag];
            store.persist();
          }
        },
        offerUninstall: () => void this.offerUninstall(),
        resumeUninstall: () => void this.resumeUninstallIfNeeded(),
        dinner: () => void this.runDinner(),
        finale: () => bus.emit("finale"),
        actors: () =>
          this.actors.map((actor) => ({
            id: actor.id,
            kind: actor.kind,
            x: actor.sprite.x,
            y: actor.sprite.y,
            facing: actor.facing,
            visible: actor.sprite.visible,
            tex: actor.sprite.texture.key,
            frame: Number(actor.sprite.frame.name),
            originY: actor.sprite.originY,
          })),
        raveBeat: () => ({ beat: this.raveBeat, frame: Math.floor(this.raveBeat / RAVE_DANCE_MS) % 4, rave: this.rave }),
        nearest: () => this.nearest(),
        facing: () => this.facing,
        setFacing: (dir: Dir) => {
          this.facing = dir;
          this.player.anims.stop();
          this.player.setFrame(this.idleFrame("player", dir));
        },
        ravePetBounds: () => this.debugRavePetBounds(),
        say: (lines: DialogueLine[]) => {
          void this.say(lines);
        },
        gearTour: () => {
          if (!store.data.hasGear) store.giveGear();
          bus.emit("gear", { tour: true });
        },
        setHasGear: (value: boolean) => {
          store.data.hasGear = value;
          store.persist();
        },
        agentPopup: (agent: "sentinell" | "ataraxia" | "aura" | "kaikei", kind?: string) => {
          const map = {
            sentinell: () => agentPopupLines(store.data.lang, "sentinell_block"),
            ataraxia: () => agentPopupLines(store.data.lang, "ataraxia_breath"),
            aura: () => agentPopupLines(store.data.lang, "aura_choice", undefined, 0),
            kaikei: () => agentPopupLines(store.data.lang, "kaikei_pet", "tutuke"),
          } as const;
          const lines = map[agent]();
          bus.emit("agent-popup", { agent, toast: lines.toast, tip: lines.tip, flag: kind });
        },
        item: (item: ItemId) => store.addItem(item),
        name: (name: RescuerName) => store.setRescuerName(name),
        pet: (pet: PetId) => store.rescuePet(pet),
        parkFollows: (id: string) => this.parkPetFollows(id),
        dreamFollower: () => this.dreamFollower,
        setDreamFollower: (id: PetId | null) => {
          this.dreamFollower = id;
        },
        fleePet: (id: PetId) => this.fleePet(id),
        blocked: (x: number, y: number) => this.blocked(x, y, null),
        pathClear: (x: number, y: number) => this.playerPathClear(x, y),
        partyFloor: () => this.debugPartyFloor(),
        arrangeParty: () => this.arrangePartyOnArrival(),
        visibleSprites: () => this.debugVisibleSprites(),
        camera: () => {
          const cam = this.cameras.main;
          return {
            scrollX: cam.scrollX,
            scrollY: cam.scrollY,
            zoom: cam.zoom,
            width: cam.width,
            height: cam.height,
            worldView: { x: cam.worldView.x, y: cam.worldView.y, w: cam.worldView.width, h: cam.worldView.height },
          };
        },
        sounds: () => {
          const manager = this.sound as Phaser.Sound.BaseSoundManager & {
            sounds?: Phaser.Sound.BaseSound[];
          };
          const list = manager.sounds ?? [];
          return {
            mute: this.sound.mute,
            bgmKey: this.bgm?.key ?? null,
            bgmPlaying: Boolean(this.bgm?.isPlaying),
            playing: list
              .filter((item) => item.isPlaying)
              .map((item) => ({ key: item.key })),
          };
        },
        spots: () => this.zone.spots.map((spot) => ({ ...spot })),
        briefing: () => ({
          es: storyLines.dreamBriefing.es.map((line) => line.text),
          en: storyLines.dreamBriefing.en.map((line) => line.text),
        }),
        petDebug: (id: PetId) => {
          const actor = this.actors.find((item) => item.id === id);
          if (!actor) return { missing: true };
          const scale = this.zone.mapScale ?? 1;
          const solid = this.solidBodyFor(actor.sprite.texture.key, "pet");
          const tweens = this.tweens.getTweensOf(actor.sprite);
          return {
            missing: false,
            id: actor.id,
            x: actor.sprite.x,
            y: actor.sprite.y,
            mapX: actor.sprite.x / scale,
            mapY: actor.sprite.y / scale,
            homeX: actor.homeX,
            homeY: actor.homeY,
            visible: actor.sprite.visible,
            active: actor.sprite.active,
            alpha: actor.sprite.alpha,
            depth: actor.sprite.depth,
            paused: actor.paused,
            wander: actor.wander,
            facing: actor.facing,
            tex: actor.sprite.texture.key,
            frame: Number(actor.sprite.frame.name),
            dreamFollower: this.dreamFollower,
            following: store.data.following,
            dreamPetPos: store.data.dreamPetPos[id as "axolux" | "noctis" | "byte"] ?? null,
            blockedHere: this.blocked(actor.sprite.x, actor.sprite.y, actor),
            hitsSolid: this.hitsSolid(actor.sprite.x, actor.sprite.y, solid.halfW, solid.halfH),
            pathClear: this.playerPathClear(actor.sprite.x, actor.sprite.y),
            tweenCount: tweens.length,
            tweenActive: tweens.some((tw) => tw.isPlaying()),
          };
        },
        fleeProbe: (id: PetId) => {
          const actor = this.actors.find((item) => item.id === id);
          if (!actor) return { missing: true };
          const dream = this.zone.id === "dream";
          const step = dream ? 96 : 72;
          const near = dream ? 720 : 520;
          const far = dream ? 480 : 320;
          const collect = (minAway: number) => {
            const { w, h } = zoneSize(this.zone);
            const options: Array<{ x: number; y: number; away: number }> = [];
            const minY = dream ? 120 : 80;
            const maxY = h - 40;
            for (let y = minY; y < maxY; y += step) {
              for (let x = 80; x < w - 40; x += step) {
                const away = Math.hypot(x - actor.sprite.x, y - actor.sprite.y);
                if (away < minAway) continue;
                if (Math.hypot(x - this.player.x, y - this.player.y) < (dream ? 240 : 180)) continue;
                if (this.blocked(x, y, actor)) continue;
                if (!this.playerCanStandNear(x, y)) continue;
                if (dream && !this.playerPathClear(x, y)) continue;
                options.push({ x, y, away });
              }
            }
            return options;
          };
          const nearOpts = collect(near);
          const farOpts = nearOpts.length ? nearOpts : collect(far);
          return {
            player: { x: this.player.x, y: this.player.y },
            pet: { x: actor.sprite.x, y: actor.sprite.y },
            nearCount: nearOpts.length,
            farCount: farOpts.length,
            sample: farOpts.slice(0, 5),
          };
        },
        snapDreamPets: () => this.snapDreamArchetypesToFloor(),
        lastFleePos: () => ({ ...this.lastFleePos }),
        petActionLock: () => this.petActionLock,
        simulateFleeSpot: (id: PetId) => {
          const actor = this.actors.find((item) => item.id === id);
          if (!actor) return null;
          return this.reachableFleeSpot(actor);
        },
        /** Instant flee land for batch validation (skips the walk tween). */
        landFlee: (id: PetId) => {
          const actor = this.actors.find((item) => item.id === id);
          if (!actor?.sprite?.active) return null;
          if (this.dreamFollower === id) this.dreamFollower = null;
          const spot =
            this.zone.id === "dream" && this.isDreamArchetype(id)
              ? this.nextDreamEscapeSpot(id, actor)
              : this.reachableFleeSpot(actor);
          const land = this.resolveFleeLand(actor, spot);
          actor.sprite.setVisible(true).setAlpha(1);
          actor.sprite.x = land.x;
          actor.sprite.y = land.y;
          actor.sprite.setDepth(land.y);
          actor.homeX = land.x;
          actor.homeY = land.y;
          actor.wander = this.zone.id === "dream" ? 48 : actor.wander;
          actor.paused = false;
          this.lastFleePos[id] = { x: land.x, y: land.y };
          this.persistDreamPetPos(id);
          return { spot, land };
        },
      };
    }
  }

  shutdown(): void {
    this.unsubscribers.forEach((off) => off());
    this.unsubscribers = [];
  }

  update(_time: number, delta: number): void {
    this.syncControlsHidden();
    if (!this.player || this.transitioning) return;
    this.releaseStuckPlayer();
    if (Phaser.Input.Keyboard.JustDown(this.keys.M)) {
      store.toggleMute();
      bus.emit("mute");
      this.applyMute();
    }
    if (this.introWalking) {
      this.stepIntroWalk(delta);
      store.setPosition(this.zone.id, this.player.x, this.player.y);
      return;
    }
    if (store.uiLock) {
      if (this.player?.anims) this.player.anims.stop();
      this.suppressInteract = true;
      return;
    }
    if (this.storyBusy) {
      // Scripted walks (dinner entrance, etc.) keep playing; only freeze player input.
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
    const left = this.cursors.left.isDown || this.keys.A.isDown || this.touch.x < -0.2;
    const right = this.cursors.right.isDown || this.keys.D.isDown || this.touch.x > 0.2;
    const up = this.cursors.up.isDown || this.keys.W.isDown || this.touch.y < -0.2;
    const down = this.cursors.down.isDown || this.keys.S.isDown || this.touch.y > 0.2;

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
    // Prefer analog stick vector when present (already 8-dir snapped by TouchControls).
    if (Math.abs(this.touch.x) > 0.2 || Math.abs(this.touch.y) > 0.2) {
      vx = this.touch.x;
      vy = this.touch.y;
    }

    const running = this.shiftHeld.left || this.shiftHeld.right || this.touch.run;
    const speed = (this.zone.speed ?? 92) * (running ? 1.7 : 1);
    const dt = delta / 1000;
    if (vx !== 0 || vy !== 0) {
      if (Math.abs(vx) > Math.abs(vy)) this.facing = vx < 0 ? "left" : "right";
      else this.facing = vy < 0 ? "up" : "down";
      this.tryMove(vx * speed * dt, vy * speed * dt);
      this.player.anims.timeScale = running ? 1.7 : 1;
      this.player.anims.play(`${this.player.texture.key}-${this.facing}`, true);
      this.stepTimer += delta;
      if (this.stepTimer > (running ? 170 : 280)) {
        this.stepTimer = 0;
        this.playSfx("sfx_footstep", 0.25);
      }
    } else {
      this.player.anims.timeScale = 1;
      this.player.anims.stop();
      this.player.setFrame(this.idleFrame("player", this.facing));
    }

    this.player.setDepth(this.threshold ? 7000 : this.player.y);
    this.recordTrail();
    if (this.rave) this.raveBeat += delta;
    this.actors.forEach((actor) => this.updateStoryActor(actor, dt));
    this.sortDepths();
    this.updatePortals();
    if (this.threshold) this.holdThreshold();
    this.updatePrompt();
    this.checkDoors();
    this.checkThreshold();
    this.checkPump();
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

  /** Tell the touch UI to get out of the way during dialogues and cutscenes. */
  private syncControlsHidden(): void {
    const hidden = store.uiLock || this.storyBusy || this.introWalking;
    if (hidden) {
      this.touch.x = 0;
      this.touch.y = 0;
      this.touch.action = false;
    }
    if (hidden === this.controlsHidden) {
      // The recreated world starts unlocked, but touch controls may still be hidden
      // from the previous scene. Synchronize once when the white portal appears.
      if (this.whiteThreshold && !this.whiteControlsSynced) {
        this.whiteControlsSynced = true;
        bus.emit("controls-hidden", hidden);
      }
      return;
    }
    this.controlsHidden = hidden;
    bus.emit("controls-hidden", hidden);
  }

  private loadZone(id: ZoneId, x: number, y: number, fade: boolean): void {
    this.shot = null;
    // Dream followers never leave the dream with the player.
    if (id !== "dream") this.dreamFollower = null;
    this.rave = id === "dream" && store.data.finaleSeen;
    if (this.rave && !store.hasPreRaveCheckpoint()) {
      store.data.finaleSeen = false;
      store.savePreRaveCheckpoint("dream", x, y);
      store.data.finaleSeen = true;
    }
    this.zone = activeZone(id, this.rave);
    this.actors = [];
    this.pickups = [];
    this.portals = [];
    this.sceneOccluders = [];
    this.leafTimers.forEach((timer) => timer.remove(false));
    this.leafTimers = [];
    this.children.removeAll(true);
    this.solids = [...this.zone.solids];
    const layered = sceneFor(this.zone.id, this.rave);
    const mapScale = this.zone.mapScale ?? 1;
    layered?.placements.forEach((placement) => {
      if (placement.name === "park_sandbox") return;
      placement.solids.forEach((solid) => {
        this.solids.push({
          x: solid.x * mapScale,
          y: solid.y * mapScale,
          w: solid.w * mapScale,
          h: solid.h * mapScale,
        });
      });
    });
    if (this.zone.id === "street") {
      const box = this.sandboxBounds();
      this.zone.spots.push({ id: "sandbox", x: box.x + box.w / 2, y: box.y + box.h / 2 });
      const cage = this.cageAnchor();
      const cageSpot = this.zone.spots.find((spot) => spot.id === "cage");
      if (cageSpot) {
        cageSpot.x = cage.standX;
        cageSpot.y = cage.standY;
      } else this.zone.spots.push({ id: "cage", x: cage.standX, y: cage.standY });
    }
    this.terrainMask = this.zone.terrain ? TERRAIN[this.zone.terrain] ?? null : null;
    this.terrainCells = this.terrainMask ? decodeTerrain(this.terrainMask) : null;

    const { w: width, h: height } = zoneSize(this.zone);
    this.cameras.main.setBounds(0, 0, width, height);
    this.physics.world.setBounds(0, 0, width, height);
    this.cameras.main.setBackgroundColor(this.zone.outdoor ? "#0B0F14" : "#141A21");

    this.paintFloor();
    this.zone.props.forEach((prop) => this.placeProp(prop.key, prop.x, prop.y, prop.scale ?? 0.4, prop.solid));
    if (this.zone.id === "street" && !this.rave) this.paintCagedBird();
    if (this.zone.id === "apartment") this.pulseApartmentRug();
    if (this.zone.id === "dream") this.pulseReturnRug();

    const spawn = this.safeSpawn(x, y, width, height);
    this.player = this.add
      .sprite(spawn.x, spawn.y, "player", this.idleFrame("player", "down"))
      .setOrigin(0.5, FEET_ORIGIN)
      .setScale(this.scaleFor("player"))
      .setDepth(spawn.y);
    this.ensureAnims("player");
    this.facing = "down";
    this.trail = [{ x: this.player.x, y: this.player.y, t: this.time.now, facing: "down" }];
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.applyMaxZoomOut();

    const wander = this.illustratedRoom() ? 64 * (this.zone.mapScale ?? 1) : 42;
    const openWander = this.zone.mapScale && this.zone.mapScale > 1 ? Math.round(wander * 0.72) : wander;
    this.zone.npcs.forEach((npc) => {
      if (npc.id === "saulo" && this.zone.id === "street" && store.hasFlag("sauloLaunched")) return;
      this.spawnActor(npc.id, npc.char, npc.x, npc.y, "npc", openWander);
    });

    this.threshold = false;
    this.whiteThreshold = false;
    this.pumpArmed = true;
    if (!this.rave) {
      this.spawnStoryCast(openWander);
      this.zone.items.forEach((item) => this.spawnPickup(item.id, item.x, item.y));
      this.separatePlayer();
      this.arrangePartyOnArrival();
      if (this.zone.id === "dream") this.paintDreamMood();
      if (this.zone.id === "dream" && store.hasFlag("hypnosisDone") && !store.hasFlag("dreamEntered") && !store.finaleReady()) {
        this.beginThreshold(false);
      }
    } else if (this.zone.id === "dream" && store.hasFlag("nyxWhiteThreshold")) {
      this.beginThreshold(true);
    } else {
      this.setupRaveFloor();
    }
    this.spawnPaolaCats();

    this.prompt = this.add
      .text(0, 0, gamepadUi.get().active ? "[A]" : "[E]", {
        fontFamily: "Orbitron, sans-serif",
        fontSize: "14px",
        color: "#FCEE0A",
        backgroundColor: "#0B0F14cc",
        padding: { x: 4, y: 2 },
      })
      .setDepth(10000)
      .setVisible(false);

    if (this.whiteThreshold) {
      this.silenceWorldBgm();
    } else {
      const raveBgm = store.hasFlag("nyxRedeemed") ? "bgm_dreamworld_rave_redeemed" : "bgm_dreamworld_rave";
      this.playBgm(this.rave ? raveBgm : this.zone.bgm);
    }
    bus.emit("zone", { zone: id, rave: this.rave });
    if (fade) this.cameras.main.fadeIn(260, 11, 15, 20);
    if (id === "apartment") void this.maybeEscape();
  }

  private ensureSceneAnim(key: string): string | null {
    const anim = `scene-anim-${key}`;
    if (this.anims.exists(anim)) return anim;
    if (!this.textures.exists(key)) return null;
    const texture = SCENE_TEXTURES.find((item) => item.key === key);
    const frameCount = this.textures.get(key).frameTotal ?? 0;
    if (frameCount < 1) return null;
    const frames = this.anims.generateFrameNumbers(key, { start: 0, end: Math.min(3, frameCount - 1) });
    if (!frames.length) return null;
    this.anims.create({
      key: anim,
      frames,
      frameRate: texture?.fps || 5,
      repeat: -1,
    });
    return anim;
  }

  private addSceneSprite(placement: ScenePlacement, scale: number, depth: number): Phaser.GameObjects.Sprite | Phaser.GameObjects.Image | null {
    if (!this.textures.exists(placement.key)) return null;
    const x = placement.x * scale;
    const y = placement.y * scale;
    const texture = SCENE_TEXTURES.find((item) => item.key === placement.key);
    const sprite = texture?.animated
      ? this.add.sprite(x, y, placement.key, placement.phase % 4)
      : this.add.image(x, y, placement.key);
    sprite.setOrigin(0, 0).setDisplaySize(placement.w * scale, placement.h * scale).setDepth(depth);
    if (placement.flip) sprite.setFlipX(true);
    if (texture?.animated && sprite instanceof Phaser.GameObjects.Sprite) {
      const anim = this.ensureSceneAnim(placement.key);
      if (anim) sprite.play({ key: anim, startFrame: placement.phase % 4 });
    }
    return sprite;
  }

  private paintLayeredScene(baseKey: string, placements: ScenePlacement[]): void {
    const scale = this.zone.mapScale ?? 1;
    this.add.image(0, 0, baseKey).setOrigin(0, 0).setScale(scale).setDepth(0);
    placements.forEach((placement) => {
      if (placement.name === "park_sandbox") {
        this.paintSandbox(placement, scale);
        return;
      }
      if (placement.role === "bg") {
        this.addSceneSprite(placement, scale, 2);
        return;
      }
      if (placement.role === "floor") {
        this.addSceneSprite(placement, scale, 6);
        return;
      }
      if (placement.role === "wall") {
        const sign = this.addSceneSprite(placement, scale, 8);
        if (placement.name === "neon_shigeru_dev") this.armSiteSign(sign);
        return;
      }
      if (placement.role === "stage") {
        this.addSceneSprite(placement, scale, 222 * scale);
        const front = this.addSceneSprite(placement, scale, placement.baseline * scale);
        const texture = SCENE_TEXTURES.find((item) => item.key === placement.key);
        const frameH = texture?.frameHeight ?? 1;
        const frameW = texture?.frameWidth ?? 1;
        const cut = Math.round(frameH * 0.69);
        if (front instanceof Phaser.GameObjects.Sprite || front instanceof Phaser.GameObjects.Image) {
          front.setCrop(0, cut, frameW, frameH - cut);
        }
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
      const sceneSprite = this.addSceneSprite(placement, scale, depth);
      if (this.zone.id === "apartment" && placement.name === "apt_tv" && sceneSprite && this.textures.exists("apt_console_sos")) {
        this.paintConsoleScreen(placement, scale, depth);
      }
      // Tall y-sorted props hide anything drawn behind them (lower depth / north of baseline).
      if (placement.role === "ysort" && placement.h >= 40) {
        this.sceneOccluders.push({
          x: placement.x * scale,
          y: placement.y * scale,
          w: placement.w * scale,
          h: placement.h * scale,
          baseline: placement.baseline * scale,
        });
      }
    });
  }

  /** SOS: Save Our Souls, looping on the retro console's television. */
  private paintConsoleScreen(placement: ScenePlacement, scale: number, depth: number): void {
    const key = "apt_console_sos";
    if (!this.anims.exists(key)) {
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(key, { start: 0, end: 7 }),
        frameRate: 5,
        repeat: -1,
      });
    }
    this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    // The 2x sheet includes 16 original TV pixels of padding for the glow.
    const sx = (placement.w / 181) * scale;
    const sy = (placement.h / 185) * scale;
    this.add
      .sprite(placement.x * scale - 16 * sx, placement.y * scale - 16 * sy, key, 0)
      .setName(key)
      .setOrigin(0, 0)
      .setDisplaySize(213 * sx, 217 * sy)
      .setDepth(depth + 0.1)
      .play(key);
  }

  /** True when a foot-position would render underneath a taller y-sorted prop. */
  private isOccludedAt(x: number, y: number): boolean {
    // Generous pet footprint so "just beside" a tall sprite still counts as hidden.
    const halfW = 40;
    const height = 56;
    const left = x - halfW;
    const top = y - height;
    const right = x + halfW;
    const bottom = y;
    // Inflate prop bounds slightly — authored boxes are tighter than the painted pixels.
    const pad = 12;
    for (const prop of this.sceneOccluders) {
      if (prop.baseline <= y + 2) continue;
      if (
        right < prop.x - pad ||
        left > prop.x + prop.w + pad ||
        bottom < prop.y - pad ||
        top > prop.y + prop.h + pad
      ) {
        continue;
      }
      return true;
    }
    return false;
  }

  /** Park sandbox is ground. Keep it small, walkable, and under every character. */
  private sandboxBounds(): { x: number; y: number; w: number; h: number } {
    const scale = this.zone.mapScale ?? 1;
    const placement = sceneFor("street", false)?.placements.find((item) => item.name === "park_sandbox");
    const shrink = 0.55;
    const w = (placement?.w ?? 167) * shrink;
    const h = (placement?.h ?? 92) * shrink;
    const x = (placement?.x ?? 1198) + ((placement?.w ?? 167) - w) / 2;
    const y = (placement?.y ?? 692) + ((placement?.h ?? 92) - h) / 2;
    return { x: x * scale, y: y * scale, w: w * scale, h: h * scale };
  }

  private paintSandbox(placement: ScenePlacement, scale: number): void {
    const box = this.sandboxBounds();
    const sprite = this.addSceneSprite(
      { ...placement, x: box.x / scale, y: box.y / scale, w: box.w / scale, h: box.h / scale },
      scale,
      6,
    );
    sprite?.setDepth(6);
  }

  private spawnPortal(placement: ScenePlacement, scale: number): void {
    const baseline = placement.baseline * scale;
    const body = this.addSceneSprite(placement, scale, baseline);
    const upper = this.addSceneSprite(placement, scale, baseline + 1);
    const left = this.addSceneSprite(placement, scale, baseline);
    const right = this.addSceneSprite(placement, scale, baseline);
    if (!body || !upper || !left || !right) return;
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
        const leafAnim = this.ensureSceneAnim(leafKey);
        if (!leafAnim || !this.textures.exists(leafKey)) return;
        const leaf = this.add.sprite(x, y, leafKey, 0).setDepth(tree.baseline * scale + 3);
        leaf.setDisplaySize(28 * scale, 44 * scale);
        leaf.play(leafAnim);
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
      this.ensureLandmarkProps(scene.placements);
      if (this.zone.id === "apartment" && this.textures.exists("apt_corner_plant")) {
        this.add.image(8, 500, "apt_corner_plant").setOrigin(0, 0).setDepth(577);
      }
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

  /** If park playground pieces or the Pump It Up pad failed to load, place the pack fallbacks. */
  private ensureLandmarkProps(placements: ScenePlacement[]): void {
    const scale = this.zone.mapScale ?? 1;
    if (this.zone.id === "street" && !this.rave) {
      const playgroundKeys = ["park_slide", "park_dome", "park_seesaw", "park_swings"];
      const anyLoaded = placements.some(
        (placement) => playgroundKeys.includes(placement.name) && this.textures.exists(placement.key),
      );
      if (!anyLoaded && this.textures.exists("prop_playground")) {
        const anchor = placements.find((placement) => placement.name === "park_slide") ?? { x: 206, y: 618, w: 207, h: 166, baseline: 784 };
        this.add
          .image(anchor.x * scale, anchor.y * scale, "prop_playground")
          .setOrigin(0, 0)
          .setDisplaySize(Math.max(anchor.w * scale, 220 * scale), Math.max(anchor.h * scale, 160 * scale))
          .setDepth(anchor.baseline * scale);
      }
    }
    if (this.zone.id === "capitol" && !this.rave) {
      const pad = placements.find((placement) => placement.name === "capitol_pump_platform");
      const cabinet = placements.find((placement) => placement.name === "capitol_pump_cabinet");
      const padMissing = Boolean(pad && !this.textures.exists(pad.key));
      const cabinetMissing = Boolean(cabinet && !this.textures.exists(cabinet.key));
      if ((padMissing || cabinetMissing) && this.textures.exists("prop_pump")) {
        const spot = pad ?? cabinet ?? { x: 636, y: 326, w: 284, h: 146, baseline: 472 };
        this.add
          .image(spot.x * scale, spot.y * scale, "prop_pump")
          .setOrigin(0, 0)
          .setDisplaySize(Math.max(spot.w * scale, 280), Math.max(spot.h * scale, 160))
          .setDepth((spot.baseline ?? 472) * scale);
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
    return owners.length > 0 && owners.every((pet) => store.data.pets.includes(pet) || store.hasFlag(`home_${pet}`));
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
    // Koda sheet: columns labeled left/right in the manifest are drawn the other way.
    if (char === "koda" || char === "koda_fly") {
      const swapped: Dir = dir === "left" ? "right" : dir === "right" ? "left" : dir;
      if (char === "koda_fly") {
        const base = { down: 0, up: 3, left: 6, right: 9 }[swapped];
        return [base];
      }
      const frames = this.cleanManifest().characters.koda?.frames[swapped];
      return frames && frames.length > 0 ? frames : [0];
    }
    const frames = this.cleanManifest().characters[char]?.frames[dir];
    return frames && frames.length > 0 ? frames : [0];
  }

  private walkFrames(char: string, dir: Dir): number[] {
    if (char === "koda" || char === "koda_fly") {
      const swapped: Dir = dir === "left" ? "right" : dir === "right" ? "left" : dir;
      if (char === "koda_fly") {
        const base = { down: 0, up: 3, left: 6, right: 9 }[swapped];
        return [base, base + 1, base + 2];
      }
      const walk = this.cleanManifest().characters.koda?.walk?.[swapped];
      if (walk && walk.length > 0) return walk;
      return this.directionFrames(char, dir);
    }
    const walk = this.cleanManifest().characters[char]?.walk?.[dir];
    if (walk && walk.length > 0) return walk;
    return this.directionFrames(char, dir);
  }

  private idleFrame(char: string, dir: Dir): number {
    return this.directionFrames(char, dir)[0];
  }

  private ensureKodaFlyAnims(): void {
    DIRS.forEach((dir) => {
      const key = `koda_fly-${dir}`;
      if (this.anims.exists(key)) this.anims.remove(key);
      const frames = this.walkFrames("koda_fly", dir);
      this.anims.create({
        key,
        frames: frames.map((frame) => ({ key: "koda_fly", frame })),
        frameRate: 8,
        repeat: -1,
      });
    });
  }

  private ensureAnims(char: string): void {
    DIRS.forEach((dir) => {
      const key = `${char}-${dir}`;
      if (this.anims.exists(key)) {
        // Koda side columns were remapped — rebuild so stale left/right clips cannot linger.
        if (char === "koda") this.anims.remove(key);
        else return;
      }
      const frames = PET_CONTENT_H[char] ? this.walkFrames(char, dir) : this.directionFrames(char, dir);
      this.anims.create({
        key,
        frames: frames.map((frame) => ({ key: char, frame })),
        frameRate: PET_CONTENT_H[char] ? 8 : frames.length > 2 ? 7 : 4,
        repeat: -1,
      });
    });
  }

  /** Koda keeps the last left/right when moving mostly vertical so side views do not flicker. */
  private facingFromDelta(actor: Actor, dx: number, dy: number): Dir {
    if (actor.id === "koda") {
      // While the player walks only up/down, keep Koda's last side — slot chase would otherwise flicker L/R.
      if ((this.facing === "up" || this.facing === "down") && (actor.facing === "left" || actor.facing === "right")) {
        return actor.facing;
      }
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 2) return dx < 0 ? "left" : "right";
      if (actor.facing === "left" || actor.facing === "right") return actor.facing;
      return dx < 0 ? "left" : "right";
    }
    if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? "left" : "right";
    return dy < 0 ? "up" : "down";
  }

  private parkPetFollows(id: string): boolean {
    // After rescue they keep trailing the girl in every roam zone (hidden only in dream).
    return (id === "chispita" || id === "nube" || id === "koda") && store.hasFlag(`rescued_${id}`);
  }

  private debugPartyFloor(): Array<{
    id: string;
    x: number;
    y: number;
    walkable: boolean;
    reachable: boolean;
    overlapPlayer: boolean;
    overlapPeer: boolean;
  }> {
    const player = this.actorBodyFor("player", "npc");
    const ids = ["player", ...this.followerIds()];
    return ids.map((id) => {
      if (id === "player") {
        const solid = this.solidBodyFor("player", "npc");
        return {
          id,
          x: this.player.x,
          y: this.player.y,
          walkable: !this.hitsSolid(this.player.x, this.player.y, solid.halfW, solid.halfH),
          reachable: true,
          overlapPlayer: false,
          overlapPeer: false,
        };
      }
      const actor = this.actors.find((item) => item.id === id);
      if (!actor) {
        return { id, x: 0, y: 0, walkable: false, reachable: false, overlapPlayer: false, overlapPeer: false };
      }
      const solid = this.solidBodyFor(actor.sprite.texture.key === "koda_fly" ? "koda" : actor.sprite.texture.key, actor.kind);
      const walkable = !this.hitsSolid(actor.sprite.x, actor.sprite.y, solid.halfW, solid.halfH);
      const reachable = this.playerPathClear(actor.sprite.x, actor.sprite.y);
      const overlapPlayer = this.overlaps(
        actor.sprite.x,
        actor.sprite.y,
        actor.halfW,
        actor.halfH,
        this.player.x,
        this.player.y,
        player.halfW,
        player.halfH,
      );
      const overlapPeer = this.actors.some(
        (other) =>
          other !== actor &&
          this.isTrailingCompanion(other) &&
          this.overlaps(actor.sprite.x, actor.sprite.y, actor.halfW, actor.halfH, other.sprite.x, other.sprite.y, other.halfW, other.halfH),
      );
      return {
        id,
        x: actor.sprite.x,
        y: actor.sprite.y,
        walkable,
        reachable,
        overlapPlayer,
        overlapPeer,
      };
    });
  }

  /** Every visible GameObject with a texture — logical pos vs camera-space rendered bounds. */
  private debugVisibleSprites(): Array<{
    name: string;
    tex: string;
    frame: string | number;
    logicalX: number;
    logicalY: number;
    depth: number;
    visible: boolean;
    active: boolean;
    flipX: boolean;
    screenX: number;
    screenY: number;
    screenW: number;
    screenH: number;
    actorId: string | null;
  }> {
    const cam = this.cameras.main;
    const rows: Array<{
      name: string;
      tex: string;
      frame: string | number;
      logicalX: number;
      logicalY: number;
      depth: number;
      visible: boolean;
      active: boolean;
      flipX: boolean;
      screenX: number;
      screenY: number;
      screenW: number;
      screenH: number;
      actorId: string | null;
    }> = [];
    const zoom = cam.zoom;
    const view = cam.worldView;
    const project = (wx: number, wy: number) => ({
      x: (wx - view.x) * zoom,
      y: (wy - view.y) * zoom,
    });
    this.children.each((child) => {
      const any = child as Phaser.GameObjects.Sprite & Phaser.GameObjects.Image;
      if (!any || typeof any.getBounds !== "function") return;
      if (!("texture" in any) || !any.texture) return;
      if (!any.visible || !any.active) return;
      const tex = any.texture.key;
      if (!tex || tex === "__MISSING" || tex === "__DEFAULT") return;
      const bounds = any.getBounds();
      const tl = project(bounds.x, bounds.y);
      const br = project(bounds.right, bounds.bottom);
      const actor = this.actors.find((item) => item.sprite === any);
      const isPlayer = this.player === any;
      rows.push({
        name: any.name || tex,
        tex,
        frame: any.frame?.name ?? (any.frame as { sourceIndex?: number } | undefined)?.sourceIndex ?? 0,
        logicalX: any.x,
        logicalY: any.y,
        depth: any.depth,
        visible: any.visible,
        active: any.active,
        flipX: Boolean(any.flipX),
        screenX: tl.x,
        screenY: tl.y,
        screenW: br.x - tl.x,
        screenH: br.y - tl.y,
        actorId: isPlayer ? "player" : actor?.id ?? null,
      });
      return true;
    });
    return rows.sort((a, b) => a.depth - b.depth || a.logicalY - b.logicalY);
  }

  /** Dance-cycle AABB check for rave pets (sprite display bounds at homeX ± sway). */
  private debugRavePetBounds(): {
    sway: number;
    pets: Array<{ id: string; homeX: number; homeY: number; w: number; h: number; leftMin: number; rightMax: number }>;
    overlaps: Array<{ a: string; b: string; step: number }>;
  } {
    const pets = this.actors
      .filter((actor) => actor.kind === "pet" && actor.sprite.visible)
      .map((actor) => {
        const w = actor.sprite.displayWidth;
        const h = actor.sprite.displayHeight;
        const ox = actor.sprite.originX;
        const oy = actor.sprite.originY;
        return {
          id: actor.id,
          homeX: actor.homeX,
          homeY: actor.homeY,
          w,
          h,
          leftMin: actor.homeX - RAVE_PET_SWAY - w * ox,
          rightMax: actor.homeX + RAVE_PET_SWAY + w * (1 - ox),
          ox,
          oy,
        };
      });
    const overlaps: Array<{ a: string; b: string; step: number }> = [];
    for (let step = 0; step < 4; step += 1) {
      const sway = step === 1 || step === 2 ? RAVE_PET_SWAY : -RAVE_PET_SWAY;
      const bounce = step % 2 ? -4 : 0;
      const boxes = pets.map((pet) => {
        const x = pet.homeX + sway;
        const y = pet.homeY + bounce;
        return {
          id: pet.id,
          left: x - pet.w * pet.ox,
          right: x + pet.w * (1 - pet.ox),
          top: y - pet.h * pet.oy,
          bottom: y + pet.h * (1 - pet.oy),
        };
      });
      for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) {
          const a = boxes[i];
          const b = boxes[j];
          if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) {
            overlaps.push({ a: a.id, b: b.id, step });
          }
        }
      }
    }
    return {
      sway: RAVE_PET_SWAY,
      pets: pets.map(({ id, homeX, homeY, w, h, leftMin, rightMax }) => ({
        id,
        homeX,
        homeY,
        w,
        h,
        leftMin,
        rightMax,
      })),
      overlaps,
    };
  }

  private allParkPetsRescued(): boolean {
    return store.hasFlag("rescued_chispita") && store.hasFlag("rescued_nube") && store.hasFlag("rescued_koda");
  }

  private storyAlreadyPastRescue(): boolean {
    return store.hasFlag("returnedWithChispita") || store.hasFlag("dreamEntered") || store.hasFlag("hypnosisDone") || store.data.finaleSeen;
  }

  private safeSpawn(x: number, y: number, width: number, height: number): { x: number; y: number } {
    const inside = x > 24 && y > 24 && x < width - 24 && y < height - 16;
    if (inside && !this.hits(x, y)) return { x, y };
    // Prefer a nearby open cell over the zone default (street default used to sit in the apartment door).
    if (inside) {
      const rescued = this.freeSpot(x, this.zone.id === "street" ? Math.max(y, 1400) : y, "player", "npc");
      if (!this.hits(rescued.x, rescued.y)) return rescued;
    }
    if (this.zone.id === "apartment") return { ...APARTMENT_SPAWN };
    return { x: this.zone.spawn.x, y: this.zone.spawn.y };
  }

  private tryMove(dx: number, dy: number): void {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 4));
    const stepX = dx / steps;
    const stepY = dy / steps;
    for (let i = 0; i < steps; i += 1) {
      const nextX = this.player.x + stepX;
      const nextY = this.player.y + stepY;
      if (!this.blocked(nextX, this.player.y, null)) this.player.x = nextX;
      if (!this.blocked(this.player.x, nextY, null)) this.player.y = nextY;
    }
  }

  private hits(x: number, y: number): boolean {
    const body = this.solidBodyFor("player", "npc");
    return this.hitsSolid(x, y, body.halfW, body.halfH);
  }

  private solidBodyFor(char: string, kind: "npc" | "pet"): { halfW: number; halfH: number } {
    const scale = this.scaleFor(char);
    if (this.illustratedRoom()) {
      if (char === "sheldon" || char === "amy" || char === "dexter") return { halfW: Math.round(12 * scale), halfH: Math.round(11 * scale) };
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

  private releaseStuckPlayer(): void {
    const player = this.actorBodyFor("player", "npc");
    this.actors.forEach((actor) => {
      if (!actor.sprite?.active || this.isTrailingCompanion(actor)) return;
      // Friends' cats are walk-through: don't shove them when the player overlaps.
      if (actor.id === "sheldon" || actor.id === "amy" || actor.id === "dexter") return;
      if (!this.overlaps(actor.sprite.x, actor.sprite.y, actor.halfW, actor.halfH, this.player.x, this.player.y, player.halfW, player.halfH)) return;
      const dx = actor.sprite.x - this.player.x || 1;
      const dy = actor.sprite.y - this.player.y || 1;
      const len = Math.hypot(dx, dy) || 1;
      actor.sprite.x += (dx / len) * 14;
      actor.sprite.y += (dy / len) * 14;
    });
    if (this.blocked(this.player.x, this.player.y, null)) this.separatePlayer();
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
        !(ignore === null && this.isTrailingCompanion(actor)) &&
        // Friends' cats (Sheldon, Amy, Dexter) are walk-through but still talkable.
        !(ignore === null && (actor.id === "sheldon" || actor.id === "amy" || actor.id === "dexter")) &&
        // Rave pets are talk targets on the floor — walk through their bodies to stand in front of them.
        !(ignore === null && this.rave && actor.kind === "pet") &&
        this.overlaps(x, y, halfW, halfH, actor.sprite.x, actor.sprite.y, actor.halfW, actor.halfH),
    );
  }

  private isFollowingPet(actor: Actor): boolean {
    if (actor.kind !== "pet") return false;
    if (store.isFollowedPet(actor.id)) return true;
    if (this.dreamFollower === actor.id) return true;
    return this.parkPetFollows(actor.id);
  }

  /** Pets and Luna walk in the player's pocket. They must not block movement or steal E from the person or pet in front of them. */
  private isTrailingCompanion(actor: Actor): boolean {
    // On the rave floor everyone is a stationary talk target, not a pocket follower.
    if (this.rave) return false;
    if (this.isFollowingPet(actor)) return true;
    return actor.id === "rescuer" && store.hasFlag("rescuerNamed");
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
    actor.facing = this.facingFromDelta(actor, dx, dy);
    actor.sprite.anims.stop();
    const tex = actor.sprite.texture.key === "koda_fly" ? "koda_fly" : actor.sprite.texture.key;
    actor.sprite.setFrame(this.idleFrame(tex, actor.facing));
  }

  private pauseActor(id: string): void {
    const actor = this.actors.find((item) => item.id === id);
    if (!actor) return;
    this.talkingTo = id;
    actor.paused = true;
    actor.mode = "idle";
    this.facePlayer(actor);
    // Snap dancers home immediately so the talk pose is stable before the next frame.
    if (this.rave) {
      actor.sprite.x = actor.homeX;
      actor.sprite.y = actor.homeY;
      actor.sprite.anims.stop();
      if (actor.kind === "pet") {
        actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, actor.facing));
      }
      actor.sprite.setDepth(actor.sprite.y);
    }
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
    if (!actor.sprite.active || !actor.sprite.anims) return;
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

  private zoomSteps(): number[] {
    const { w, h } = zoneSize(this.zone);
    const fitsWideView = w >= this.scale.width / ZOOM_STEPS[0] && h >= this.scale.height / ZOOM_STEPS[0];
    const floor = fitsWideView ? ZOOM_STEPS[0] : 0.5;
    return ZOOM_STEPS.filter((step) => step + 0.001 >= floor);
  }

  /** Keep every scene at its existing maximum zoom-out, including saved games and transitions. */
  private applyMaxZoomOut(): void {
    if (!this.zone) return;
    this.zoom = isPortraitMobile() ? this.portraitZoom() : (this.zoomSteps()[0] ?? 0.5);
    this.cameras.main.setZoom(this.zoom);
    this.fitCameraBounds();
    this.applyStreetCamera();
    if (this.shot) {
      const { x, y } = this.shot.center();
      this.cameras.main.centerOn(x, y);
    }
    bus.emit("zoom-level", this.zoom);
  }

  /** Portrait: the landscape zoom, raised until the map fills the screen; shots may pull back to fit. */
  private portraitZoom(): number {
    const { w, h } = zoneSize(this.zone);
    const wide = ZOOM_STEPS[0];
    const base = w >= 960 / wide && h >= 540 / wide ? wide : 0.5;
    const cover = Math.max(base, this.scale.width / w, this.scale.height / h);
    return this.shot?.fitWidth ? Math.min(cover, this.scale.width / this.shot.fitWidth) : cover;
  }

  /** When a portrait shot pulls back past the map edge, center the map instead of pinning it to a corner. */
  private fitCameraBounds(): void {
    const { w, h } = zoneSize(this.zone);
    const portrait = isPortraitMobile();
    const boundsW = portrait ? Math.max(w, this.scale.width / this.zoom) : w;
    const boundsH = portrait ? Math.max(h, this.scale.height / this.zoom) : h;
    this.cameras.main.setBounds((w - boundsW) / 2, (h - boundsH) / 2, boundsW, boundsH);
  }

  /** Portrait-only reframing of a scripted shot. Landscape keeps the caller's own centerOn. */
  private setShot(fitWidth: number, tall: { x: number; y: number }, wide: { x: number; y: number }): void {
    this.shot = { fitWidth, center: () => (isPortraitMobile() ? tall : wide) };
    if (isPortraitMobile()) this.applyMaxZoomOut();
  }

  private releaseShot(): void {
    if (!this.shot) return;
    this.shot = null;
    if (isPortraitMobile()) this.applyMaxZoomOut();
  }

  private nudgeZoom(_direction: number): void {
    this.applyMaxZoomOut();
  }

  /** On short landscape screens the HUD covers the facade, so the street camera looks a little higher. */
  private applyStreetCamera(): void {
    this.cameras.main.setFollowOffset(0, this.streetSignOffset());
  }

  private streetSignOffset(): number {
    if (this.zone?.id !== "street") return 0;
    const canvas = this.game.canvas.getBoundingClientRect();
    if (canvas.height <= 0 || canvas.height >= 500) return 0;
    let hudBottom = 0;
    document.querySelectorAll(".hud-left, .hud-right").forEach((node) => {
      hudBottom = Math.max(hudBottom, node.getBoundingClientRect().bottom);
    });
    if (hudBottom <= canvas.top + 8) return 0;
    return Math.round(170 / this.zoom);
  }

  private armSiteSign(sign: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image | null): void {
    if (!sign) return;
    sign.setInteractive({ useHandCursor: true });
    sign.on("pointerup", () => {
      window.open("https://shigeru.dev", "_blank", "noopener,noreferrer");
    });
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

  private facingDot(x: number, y: number): number {
    const dx = x - this.player.x;
    const dy = y - this.player.y;
    const len = Math.hypot(dx, dy) || 1;
    const fx = this.facing === "left" ? -1 : this.facing === "right" ? 1 : 0;
    const fy = this.facing === "up" ? -1 : this.facing === "down" ? 1 : 0;
    return (dx / len) * fx + (dy / len) * fy;
  }

  private nearest(): { kind: string; id: string; x: number; y: number } | null {
    const points: Array<{ kind: string; id: string; x: number; y: number; companion: boolean }> = [];
    this.actors.forEach((actor) => {
      // At the rave Dax is drawn by the DJ scene sprite, but remains a talk target.
      const raveDax = this.rave && actor.id === "dax";
      if ((!actor.sprite.visible && !raveDax) || !actor.sprite.active) return;
      points.push({
        kind: actor.kind,
        id: actor.id,
        x: actor.sprite.x,
        y: actor.sprite.y,
        companion: this.isTrailingCompanion(actor),
      });
    });
    this.pickups.forEach((pickup) =>
      points.push({ kind: "item", id: pickup.id, x: pickup.sprite.x, y: pickup.sprite.y, companion: false }),
    );
    this.zone.spots.forEach((spot) =>
      points.push({ kind: "spot", id: spot.id, x: spot.x, y: spot.y, companion: false }),
    );
    const range = this.illustratedRoom() ? 168 : 78;
    const pick = (companion: boolean): { kind: string; id: string; x: number; y: number } | null => {
      type Cand = { kind: string; id: string; x: number; y: number; dist: number; facing: number };
      const cands: Cand[] = [];
      points.forEach((point) => {
        if (point.companion !== companion) return;
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, point.x, point.y);
        if (dist >= range) return;
        cands.push({
          kind: point.kind,
          id: point.id,
          x: point.x,
          y: point.y,
          dist,
          facing: this.facingDot(point.x, point.y),
        });
      });
      if (!cands.length) return null;
      // In the rave, prefer the nearest target in the facing cone so a neighbour does not steal the talk.
      if (this.rave) {
        const ahead = cands.filter((cand) => cand.facing >= 0.2);
        const pool = ahead.length ? ahead : cands;
        pool.sort((a, b) => a.dist - b.dist || b.facing - a.facing);
        const best = pool[0];
        return { kind: best.kind, id: best.id, x: best.x, y: best.y };
      }
      cands.sort((a, b) => a.dist - b.dist);
      const best = cands[0];
      return { kind: best.kind, id: best.id, x: best.x, y: best.y };
    };
    const primary = pick(false);
    const rug = this.zone.rug;
    const onRug =
      !!rug &&
      this.player.x >= rug.x &&
      this.player.x <= rug.x + rug.w &&
      this.player.y >= rug.y &&
      this.player.y <= rug.y + rug.h;
    if (onRug && (!primary || primary.kind === "spot")) {
      return { kind: "spot", id: "rug", x: 899, y: 563 };
    }
    return primary ?? pick(true);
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
    this.prompt.setText(`[${gamepadUi.get().active ? "A" : t(store.data.lang, "interact")}]`);
  }

  private async interact(): Promise<void> {
    if (this.petActionLock || this.transitioning) return;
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
        const pet = target.id as PetId;
        if (this.rave) await this.talkRave(pet);
        else if (this.canGreetHomePet(pet)) await this.greetHomePet(pet);
        else await this.tryRescue(pet);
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

  private canGreetHomePet(id: PetId): boolean {
    if (this.zone.id !== "apartment" || !ACT1_PETS.includes(id)) return false;
    if (!store.hasFlag("escaped")) return true;
    return store.hasFlag(`home_${id}`) || store.isFollowedPet(id) || store.data.pets.includes(id);
  }

  private async greetHomePet(id: PetId): Promise<void> {
    const lang = store.data.lang;
    const name = petCopy[lang][id].name;
    const cat = id === "mew" || id === "isis";
    const likes: Record<PetId, { es: string; en: string }> = {
      tutuke: { es: "A Tutuke le encanta su pelota roja.", en: "Tutuke loves his red ball." },
      sajani: { es: "Sajani adora la comida de doña Tala.", en: "Sajani loves doña Tala's food." },
      isis: { es: "A Isis le encantan los Churus de la tía Paola.", en: "Isis loves Tía Paola's Churus." },
      mew: { es: "A Mew le fascina el láser de Neih.", en: "Mew loves Neih's laser." },
      chispita: { es: "", en: "" },
      nube: { es: "", en: "" },
      koda: { es: "", en: "" },
      axolux: { es: "", en: "" },
      noctis: { es: "", en: "" },
      byte: { es: "", en: "" },
    };
    await this.say([{ speaker: "player", portrait: "player", text: lang === "es" ? `¡${name}!` : `${name}!` }]);
    this.playSfx(cat ? "sfx_meow" : "sfx_bark", 0.7);
    await this.say([{ speaker: id, portrait: id, text: lang === "es" ? (cat ? "¡Miau!" : "¡Guau!") : cat ? "Meow!" : "Woof!" }]);
    const returnedHome = !store.hasFlag("escaped") || store.hasFlag(`home_${id}`) || store.data.pets.includes(id);
    await this.say([{ speaker: "amelia", portrait: returnedHome ? "amelia_laugh" : "amelia_worried", text: likes[id][lang] }]);
  }

  private async tryRescue(id: PetId): Promise<void> {
    const lang = store.data.lang;
    if (this.rave || store.data.pets.includes(id) || store.hasFlag(`home_${id}`)) {
      await this.say([{ speaker: "system", portrait: id, text: t(lang, "petAlready") }]);
      return;
    }
    if (ARCHETYPES.includes(id)) {
      await this.integrateArchetype(id);
      return;
    }
    if (id === "chispita" || id === "nube" || id === "koda") {
      await this.rescueWithGirl(id);
      return;
    }
    if (!store.data.hasGear) {
      await this.say([{ speaker: "system", portrait: "player", text: t(lang, "needGear") }]);
      return;
    }
    if (store.isFollowedPet(id)) {
      const cat = id === "mew" || id === "isis";
      const name = petCopy[lang][id].name;
      this.playSfx(cat ? "sfx_meow" : "sfx_bark", 0.7);
      await this.say([
        { speaker: id, portrait: id, text: lang === "es" ? (cat ? "¡Miau!" : "¡Guau!") : cat ? "Meow!" : "Woof!" },
        { speaker: "narrator", portrait: id, text: lang === "es" ? `${name} ya te está siguiendo.` : `${name} is already following you.` },
      ]);
      return;
    }
    const lure = PET_LURE[id];
    if (!lure) {
      await this.say([{ speaker: "system", portrait: id, text: `${petCopy[lang][id].hint} ${t(lang, "missingLure")}` }]);
      return;
    }
    this.emitAgentPopup("kaikei", "agentPopup_kaikei_pet", agentPopupLines(lang, "kaikei_pet", id));
    const chosen = await this.choosePetItem(id);
    if (!chosen) return;
    if (chosen !== lure) {
      this.emitAgentPopup("kaikei", "agentPopup_kaikei_wrong", agentPopupLines(lang, "kaikei_wrong", id));
      await this.rejectPetItem(id);
      return;
    }
    if (!store.hasItem(lure)) {
      await this.say([{ speaker: "system", portrait: id, text: `${petCopy[lang][id].hint} ${t(lang, "missingLure")}` }]);
      return;
    }
    if (id === "tutuke") await this.playTutukeFetch();
    else if (id === "sajani") await this.playSajaniEat();
    else await this.acceptPetItem(id);
    if (id === "sajani") store.removeItem("dish");
    if (id === "isis") store.removeItem("churu");
    store.addFollowing(id);
    const recruited = this.actors.find((actor) => actor.id === id);
    if (recruited) recruited.wander = 0;
    this.playSfx("sfx_pet_rescue", 0.7);
    bus.emit("toast", { title: t(lang, "toastPet"), body: petCopy[lang][id].name });
    await this.say(storyLines.follow[lang]);
  }

  private choosePetItem(pet: PetId): Promise<ItemId | null> {
    store.setUiLock(true);
    return new Promise((resolve) => {
      const off = bus.on("item-menu:done", (payload) => {
        off();
        store.setUiLock(false);
        resolve((payload as ItemId | null) ?? null);
      });
      const items = store.data.items.filter((item, index, list) => list.indexOf(item) === index);
      bus.emit("item-menu", { pet, items });
    });
  }

  private async rejectPetItem(id: PetId): Promise<void> {
    const lang = store.data.lang;
    const lines: Record<PetId, { es: string; en: string }> = {
      tutuke: { es: "¡Guau! Eso no es mi pelota. Me voy a otra parte del parque.", en: "Woof! That is not my ball. I am going somewhere else in the park." },
      sajani: { es: "¡Guau! Esa no es la comida de doña Tala. Me voy a otra parte del parque.", en: "Woof! That is not doña Tala's food. I am going somewhere else in the park." },
      isis: { es: "¡Miau! Ese no es el Churu de la tía Paola. Me voy a otra parte del parque.", en: "Meow! That is not Tía Paola's Churu. I am going somewhere else in the park." },
      mew: { es: "¡Miau! Ese no es el láser de Neih. Me voy a otra parte del parque.", en: "Meow! That is not Neih's laser. I am going somewhere else in the park." },
      chispita: { es: "¡Guau! Ese no es el plato de doña Tala. Me voy a otra parte del parque.", en: "Woof! That is not doña Tala's plate. I am going somewhere else in the park." },
      nube: { es: "¡Miau! Ese no es el Churu de la tía Paola. Me voy a otra parte del parque.", en: "Meow! That is not Tía Paola's Churu. I am going somewhere else in the park." },
      koda: { es: "", en: "" },
      axolux: { es: "Eso no es el disco de Dax. Axolux nada hacia otra orilla del sueño.", en: "That is not Dax's disc. Axolux swims to another shore of the dream." },
      noctis: { es: "Eso no es la flecha de Dash. Noctis alza el vuelo a otra parte del mapa.", en: "That is not Dash's arrow. Noctis flies to another part of the map." },
      byte: { es: "Eso no es el USB de Orsy. Byte parpadea y se muda a otra zona.", en: "That is not Orsy's USB. Byte blinks and moves to another zone." },
    };
    if (this.zone.id !== "dream" && ACT1_PETS.includes(id)) {
      const cat = id === "mew" || id === "isis";
      const name = petCopy[lang][id].name;
      await this.say([
        { speaker: id, portrait: id, text: lang === "es" ? (cat ? "¡Miau!" : "¡Guau!") : cat ? "Meow!" : "Woof!" },
        { speaker: "narrator", portrait: id, text: lang === "es"
          ? `${name} no acepta ese objeto y se va a otra parte del parque.`
          : `${name} does not accept that item and runs to another part of the park.` },
      ]);
    } else {
      await this.say([{ speaker: id, portrait: id, text: lines[id][lang] }]);
    }
    await this.fleePet(id);
  }

  private async acceptPetItem(id: PetId): Promise<void> {
    const lang = store.data.lang;
    const lines: Record<PetId, { es: string; en: string }> = {
      tutuke: { es: "¡Guau!", en: "Woof!" },
      sajani: { es: "¡Guau!", en: "Woof!" },
      isis: { es: "¡Miau!", en: "Meow!" },
      mew: { es: "¡Miau!", en: "Meow!" },
      chispita: { es: "", en: "" },
      nube: { es: "", en: "" },
      koda: { es: "", en: "" },
      axolux: { es: "", en: "" },
      noctis: { es: "", en: "" },
      byte: { es: "", en: "" },
    };
    const cat = id === "mew" || id === "isis";
    this.playSfx(cat ? "sfx_meow" : "sfx_bark", 0.7);
    await this.say([{ speaker: id, portrait: id, text: lines[id][lang] }]);
  }

  private isDreamArchetype(id: string): id is "axolux" | "noctis" | "byte" {
    return id === "axolux" || id === "noctis" || id === "byte";
  }

  /** Advance deterministically along the pet's strategic dream-world escape cycle. */
  private nextDreamEscapeSpot(id: "axolux" | "noctis" | "byte", actor: Actor): { x: number; y: number } {
    const cycle = DREAM_PET_ESCAPE_CYCLES[id];
    const scale = this.zone.mapScale ?? 1;
    let cur = this.dreamEscapeIndex[id];
    if (cur === undefined) {
      let bestIdx = 0;
      let bestDist = Infinity;
      const ax = actor.sprite.x / scale;
      const ay = actor.sprite.y / scale;
      cycle.forEach((pt, idx) => {
        const d = Math.hypot(pt.x - ax, pt.y - ay);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      });
      cur = bestIdx;
    }
    const nextIdx = (cur + 1) % cycle.length;
    this.dreamEscapeIndex[id] = nextIdx;
    const pt = cycle[nextIdx];
    return { x: pt.x * scale, y: pt.y * scale };
  }

  /** Coarse BFS path on the walkable grid so fleeing dream pets follow real paths & stepping stones. */
  private findDreamWalkPath(
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    actor: Actor,
  ): Array<{ x: number; y: number }> {
    const step = 36;
    const { w, h } = zoneSize(this.zone);
    const solid = this.solidBodyFor(actor.sprite.texture.key, actor.kind);
    const clear = (x: number, y: number) =>
      x > solid.halfW + 8 &&
      y > solid.halfH + 8 &&
      x < w - solid.halfW - 8 &&
      y < h - 8 &&
      !this.hitsSolid(x, y, solid.halfW, solid.halfH);
    const startGx = Math.round(sx / step);
    const startGy = Math.round(sy / step);
    const goalGx = Math.round(tx / step);
    const goalGy = Math.round(ty / step);
    const key = (gx: number, gy: number) => `${gx},${gy}`;
    const startKey = key(startGx, startGy);
    const goalKey = key(goalGx, goalGy);
    if (startKey === goalKey) return [{ x: tx, y: ty }];

    const parent = new Map<string, string | null>([[startKey, null]]);
    const queue: Array<[number, number]> = [[startGx, startGy]];
    let foundKey: string | null = null;
    let guard = 0;
    const dirs: ReadonlyArray<[number, number]> = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [-1, 1], [1, -1], [-1, -1],
    ];
    while (queue.length && guard < 18000) {
      guard += 1;
      const [gx, gy] = queue.shift()!;
      const ck = key(gx, gy);
      if (Math.abs(gx - goalGx) <= 1 && Math.abs(gy - goalGy) <= 1) {
        foundKey = ck;
        break;
      }
      for (const [dx, dy] of dirs) {
        const nx = gx + dx;
        const ny = gy + dy;
        const nk = key(nx, ny);
        if (parent.has(nk)) continue;
        if (!clear(nx * step, ny * step)) continue;
        parent.set(nk, ck);
        queue.push([nx, ny]);
      }
    }
    if (!foundKey) return [{ x: tx, y: ty }];
    const raw: Array<{ x: number; y: number }> = [];
    let cur: string | null = foundKey;
    while (cur && cur !== startKey) {
      const [gx, gy] = cur.split(",").map(Number);
      raw.push({ x: gx * step, y: gy * step });
      cur = parent.get(cur) ?? null;
    }
    raw.reverse();
    // Subsample waypoints every 2 steps so movement is smooth and responsive.
    const waypoints: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < raw.length; i += 2) waypoints.push(raw[i]);
    waypoints.push({ x: tx, y: ty });
    return waypoints;
  }

  private async fleePet(id: PetId): Promise<void> {
    if (this.dreamFollower === id) this.dreamFollower = null;
    const actor = this.actors.find((item) => item.id === id);
    if (!actor?.sprite?.active) return;
    const nestedLock = this.petActionLock;
    this.petActionLock = true;
    const seq = ++this.fleeSeq;
    try {
      actor.paused = true;
      actor.wander = 0;
      actor.sprite.setVisible(true).setAlpha(1);
      const isDreamPet = this.zone.id === "dream" && this.isDreamArchetype(id);
      const spot = isDreamPet
        ? this.nextDreamEscapeSpot(id, actor)
        : this.reachableFleeSpot(actor);
      // Face the flee direction so the player sees which way they leave.
      actor.facing = this.facingFromDelta(actor, spot.x - actor.sprite.x, spot.y - actor.sprite.y);
      actor.sprite.anims.play(`${actor.sprite.texture.key}-${actor.facing}`, true);
      if (isDreamPet) {
        const waypoints = this.findDreamWalkPath(actor.sprite.x, actor.sprite.y, spot.x, spot.y, actor);
        for (const wp of waypoints) {
          if (seq !== this.fleeSeq || !actor.sprite?.active) break;
          await this.runActorTo(actor, wp.x, wp.y, 540);
        }
      } else {
        await this.runActorTo(actor, spot.x, spot.y, 280);
      }
      if (!actor.sprite?.active) return;
      const land = this.resolveFleeLand(actor, spot);
      actor.sprite.setVisible(true).setAlpha(1);
      actor.sprite.x = land.x;
      actor.sprite.y = land.y;
      actor.sprite.setDepth(land.y);
      actor.sprite.anims.stop();
      actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, actor.facing));
      actor.homeX = land.x;
      actor.homeY = land.y;
      actor.wander = this.zone.id === "dream" ? 48 : actor.wander;
      actor.paused = false;
      this.lastFleePos[id] = { x: land.x, y: land.y };
      this.persistDreamPetPos(id);
    } finally {
      if (!nestedLock) this.petActionLock = false;
    }
  }

  /** Final flee cell: intended spot if valid, else a reachable rescue — never a void/island/under a prop. */
  private resolveFleeLand(actor: Actor, spot: { x: number; y: number }): { x: number; y: number } {
    const dream = this.zone.id === "dream";
    const usable = (x: number, y: number) => {
      if (this.blocked(x, y, actor)) return false;
      if (dream && !this.playerPathClear(x, y)) return false;
      if (!this.playerCanStandNear(x, y)) return false;
      if (dream && this.isOccludedAt(x, y)) return false;
      return true;
    };
    if (usable(spot.x, spot.y)) return spot;
    const nearSpot = this.findWalkableNear(spot.x, spot.y, actor, 520);
    if (nearSpot && usable(nearSpot.x, nearSpot.y)) return nearSpot;
    const nearPlayer = this.findWalkableNear(this.player.x, this.player.y, actor, 900);
    if (nearPlayer && usable(nearPlayer.x, nearPlayer.y)) {
      // Still keep some distance from the player when possible.
      const away = Math.hypot(nearPlayer.x - this.player.x, nearPlayer.y - this.player.y);
      if (away >= (dream ? 200 : 120)) return nearPlayer;
    }
    const home = this.zone.pets.find((pet) => pet.id === actor.id);
    if (home && usable(home.x, home.y)) return { x: home.x, y: home.y };
    if (home) {
      const rescued = this.findWalkableNear(home.x, home.y, actor, 600);
      if (rescued) return rescued;
    }
    return { x: actor.sprite.x, y: actor.sprite.y };
  }

  private findWalkableNear(x: number, y: number, actor: Actor, radius: number): { x: number; y: number } | null {
    for (let r = 16; r <= radius; r += 16) {
      for (let angle = 0; angle < 360; angle += 30) {
        const rad = (angle * Math.PI) / 180;
        const nx = x + Math.cos(rad) * r;
        const ny = y + Math.sin(rad) * r;
        if (this.blocked(nx, ny, actor)) continue;
        if (this.zone.id === "dream" && !this.playerPathClear(nx, ny)) continue;
        if (!this.playerCanStandNear(nx, ny)) continue;
        if (this.zone.id === "dream" && this.isOccludedAt(nx, ny)) continue;
        return { x: nx, y: ny };
      }
    }
    return null;
  }

  private persistDreamPetPos(id: PetId): void {
    if (this.zone.id !== "dream") return;
    if (id !== "axolux" && id !== "noctis" && id !== "byte") return;
    const actor = this.actors.find((item) => item.id === id);
    if (!actor?.sprite?.active) return;
    const scale = this.zone.mapScale ?? 1;
    store.setDreamPetPos(id, { x: actor.sprite.x / scale, y: actor.sprite.y / scale });
  }

  /** Keep dream archetypes visible on reachable floor (never rim/void/water/hidden). */
  private snapDreamArchetypesToFloor(): void {
    if (this.zone.id !== "dream" || !this.player || this.rave) return;
    const scale = this.zone.mapScale ?? 1;
    for (const id of ARCHETYPES) {
      if (store.data.pets.includes(id)) continue;
      let actor = this.actors.find((item) => item.id === id);
      if (!actor?.sprite?.active) {
        const home = this.zone.pets.find((pet) => pet.id === id);
        if (!home) continue;
        const openWander = Math.round(64 * scale * 0.72 * 0.35);
        this.spawnActor(id, id, home.x, home.y, "pet", openWander);
        actor = this.actors.find((item) => item.id === id);
        if (!actor) continue;
      }
      actor.sprite.setVisible(true).setAlpha(1);
      const solid = this.solidBodyFor(actor.sprite.texture.key, "pet");
      const blockedHere = this.hitsSolid(actor.sprite.x, actor.sprite.y, solid.halfW, solid.halfH);
      const occluded = this.isOccludedAt(actor.sprite.x, actor.sprite.y);
      const reachable =
        !blockedHere &&
        !occluded &&
        this.playerPathClear(actor.sprite.x, actor.sprite.y) &&
        this.playerCanStandNear(actor.sprite.x, actor.sprite.y);
      if (reachable) {
        this.persistDreamPetPos(id);
        continue;
      }
      const home = this.zone.pets.find((pet) => pet.id === id);
      const target = home ?? { x: actor.homeX, y: actor.homeY };
      let land = this.freeSpot(target.x, target.y, actor.sprite.texture.key, "pet");
      if (!this.playerPathClear(land.x, land.y) || !this.playerCanStandNear(land.x, land.y)) {
        const rescue =
          this.findWalkableNear(target.x, target.y, actor, 700) ??
          this.findWalkableNear(this.player.x, this.player.y, actor, 900);
        if (rescue) land = rescue;
      }
      actor.sprite.x = land.x;
      actor.sprite.y = land.y;
      actor.sprite.setDepth(land.y);
      actor.homeX = land.x;
      actor.homeY = land.y;
      this.lastFleePos[id] = { x: land.x, y: land.y };
      this.persistDreamPetPos(id);
    }
  }

  private reachableFleeSpot(actor: Actor): { x: number; y: number } {
    const park = this.zone.id === "street";
    const dream = this.zone.id === "dream";
    const step = dream ? 96 : 72;
    const last = this.lastFleePos[actor.id as PetId];
    const minFromLast = dream ? 360 : 220;
    const collect = (minAway: number, avoidLast: boolean) => {
      const { w, h } = zoneSize(this.zone);
      const options: Array<{ x: number; y: number }> = [];
      const minY = park ? 1500 : dream ? 120 : 80;
      const maxY = park ? Math.min(h - 80, 2940) : h - 40;
      const minX = park ? 180 : 80;
      const maxX = park ? w - 180 : w - 40;
      for (let y = minY; y < maxY; y += step) {
        for (let x = minX; x < maxX; x += step) {
          const away = Math.hypot(x - actor.sprite.x, y - actor.sprite.y);
          if (away < minAway) continue;
          if (Math.hypot(x - this.player.x, y - this.player.y) < (dream ? 240 : 180)) continue;
          if (avoidLast && last && Math.hypot(x - last.x, y - last.y) < minFromLast) continue;
          if (this.blocked(x, y, actor)) continue;
          if (!this.playerCanStandNear(x, y)) continue;
          if (dream && !this.playerPathClear(x, y)) continue;
          if (dream && this.isOccludedAt(x, y)) continue;
          options.push({ x, y });
        }
      }
      return options;
    };
    const near = dream ? 720 : 520;
    const far = dream ? 480 : 320;
    const nearAvoid = collect(near, true);
    const nearAny = nearAvoid.length ? nearAvoid : collect(near, false);
    const farAvoid = nearAny.length ? nearAny : collect(far, true);
    const pool = farAvoid.length ? farAvoid : collect(far, false);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) return pick;
    // Prefer a reachable rescue near home over landing on the current (possibly bad) cell.
    const home = this.zone.pets.find((pet) => pet.id === actor.id);
    const anchor = home ?? { x: actor.homeX, y: actor.homeY };
    const rescued = this.findWalkableNear(anchor.x, anchor.y, actor, 700);
    if (rescued) return rescued;
    const nearPlayer = this.findWalkableNear(this.player.x, this.player.y, actor, 900);
    if (nearPlayer) return nearPlayer;
    return this.freeSpot(actor.homeX, actor.homeY, actor.sprite.texture.key, "pet");
  }

  /**
   * Terrain/solid flood using the real player body so flee/path checks match walking.
   * Dream uses a finer step so pond water and thin bridges cannot be skipped.
   */
  private playerPathClear(tx: number, ty: number): boolean {
    const step = this.zone.id === "dream" ? 16 : 48;
    const solid = this.solidBodyFor("player", "npc");
    const walkable = (x: number, y: number) => {
      const { w, h } = zoneSize(this.zone);
      if (x < solid.halfW + 8 || y < solid.halfH + 8 || x > w - solid.halfW - 8 || y > h - 8) return false;
      return !this.hitsSolid(x, y, solid.halfW, solid.halfH);
    };
    const key = (x: number, y: number) => `${Math.round(x / step)},${Math.round(y / step)}`;
    const goals = new Set<string>([key(tx, ty)]);
    // Accept standing beside the target so a pet body on the cell does not fail the check.
    const beside = this.zone.id === "dream" ? 24 : 36;
    for (const [dx, dy] of [
      [0, beside],
      [beside, 0],
      [-beside, 0],
      [0, -beside],
    ] as const) {
      if (walkable(tx + dx, ty + dy)) goals.add(key(tx + dx, ty + dy));
    }
    if (!walkable(this.player.x, this.player.y)) return false;
    const start = key(this.player.x, this.player.y);
    if (goals.has(start)) return true;
    const seen = new Set<string>([start]);
    const queue: Array<{ x: number; y: number }> = [{ x: this.player.x, y: this.player.y }];
    let guard = 0;
    const guardLimit = this.zone.id === "dream" ? 80000 : 20000;
    while (queue.length && guard < guardLimit) {
      guard += 1;
      const cur = queue.shift()!;
      for (const [dx, dy] of [
        [step, 0],
        [-step, 0],
        [0, step],
        [0, -step],
      ] as const) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const k = key(nx, ny);
        if (seen.has(k)) continue;
        if (!walkable(nx, ny)) continue;
        if (goals.has(k)) return true;
        seen.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
    return false;
  }

  private playerCanStandNear(x: number, y: number): boolean {
    const offsets = [
      [0, 36],
      [36, 0],
      [-36, 0],
      [0, -36],
      [48, 48],
      [-48, 48],
    ];
    return offsets.some(([dx, dy]) => !this.blocked(x + dx, y + dy, null));
  }

  private runActorTo(actor: Actor, tx: number, ty: number, speed: number): Promise<void> {
    return new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        resolve();
      };
      const step = () => {
        if (finished) return;
        if (!actor.sprite.active) {
          finish();
          return;
        }
        const dx = tx - actor.sprite.x;
        const dy = ty - actor.sprite.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          actor.sprite.anims.stop();
          const idleKey = actor.sprite.texture.key === "tutuke_fetch" ? "tutuke" : actor.sprite.texture.key;
          actor.sprite.setFrame(this.idleFrame(idleKey, actor.facing));
          finish();
          return;
        }
        actor.facing = this.facingFromDelta(actor, dx, dy);
        const travel = Math.min(speed / 60, dist);
        const nx = actor.sprite.x + (dx / dist) * travel;
        const ny = actor.sprite.y + (dy / dist) * travel;
        if (!this.blocked(nx, ny, actor)) {
          actor.sprite.x = nx;
          actor.sprite.y = ny;
        } else if (!this.blocked(nx, actor.sprite.y, actor)) {
          actor.sprite.x = nx;
        } else if (!this.blocked(actor.sprite.x, ny, actor)) {
          actor.sprite.y = ny;
        } else if (!this.blocked(tx, ty, actor)) {
          actor.sprite.x = tx;
          actor.sprite.y = ty;
        } else {
          finish();
          return;
        }
        actor.sprite.anims.play(`${actor.sprite.texture.key}-${actor.facing}`, true);
        actor.sprite.setDepth(actor.sprite.y);
        this.time.delayedCall(16, step);
      };
      step();
      this.time.delayedCall(4500, finish);
    });
  }

  private ensureFetchAnims(): void {
    DIRS.forEach((dir, dirIndex) => {
      const throwKey = `player_throw-${dir}`;
      if (!this.anims.exists(throwKey)) {
        this.anims.create({
          key: throwKey,
          frames: [0, 1, 2, 3].map((frame) => ({ key: "player_throw", frame: dirIndex * 4 + frame })),
          frameRate: 8,
          repeat: 0,
        });
      }
      const fetchKey = `tutuke_fetch-${dir}`;
      if (!this.anims.exists(fetchKey)) {
        const frames = this.directionFrames("tutuke", dir);
        this.anims.create({
          key: fetchKey,
          frames: frames.map((frame) => ({ key: "tutuke_fetch", frame })),
          frameRate: 8,
          repeat: -1,
        });
      }
    });
  }

  private faceToward(sprite: Phaser.GameObjects.Sprite, x: number, y: number): Dir {
    const dx = x - sprite.x;
    const dy = y - sprite.y;
    return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
  }

  private ensureSajaniEatAnims(): void {
    (["left", "right"] as const).forEach((dir, dirIndex) => {
      const key = `sajani_eat-${dir}`;
      if (this.anims.exists(key)) return;
      this.anims.create({
        key,
        frames: [0, 1, 2, 3].map((frame) => ({ key: "sajani_eat", frame: dirIndex * 4 + frame })),
        frameRate: 6,
        repeat: -1,
      });
    });
  }

  private async playSajaniEat(): Promise<void> {
    const actor = this.actors.find((item) => item.id === "sajani");
    if (!actor) return;
    const lang = store.data.lang;
    actor.paused = true;
    actor.facing = this.faceToward(actor.sprite, this.player.x, this.player.y);
    this.playSfx("sfx_bark", 0.7);
    await this.say([
      {
        speaker: "sajani",
        portrait: "sajani",
        text: lang === "es" ? "¡Guau!" : "Woof!",
      },
    ]);

    const scale = actor.sprite.scaleX;
    const dir = actor.facing === "left" ? "left" : "right";
    const plate = this.add
      .sprite(actor.sprite.x + (dir === "left" ? -22 : 22), actor.sprite.y + 4, "sajani_plate", 0)
      .setDepth(actor.sprite.y + 3)
      .setScale(Math.max(scale * 1.35, 1.15));
    this.ensureSajaniEatAnims();
    actor.sprite.anims.stop();
    actor.sprite.setTexture("sajani_eat", dir === "left" ? 0 : 4);
    actor.sprite.setScale(scale);
    actor.sprite.anims.play(`sajani_eat-${dir}`, true);
    for (let frame = 1; frame <= 3; frame++) {
      await this.waitMs(620);
      plate.setFrame(frame);
    }
    await this.waitMs(480);
    actor.sprite.anims.stop();
    actor.sprite.setTexture("sajani", this.idleFrame("sajani", "down"));
    actor.sprite.setScale(scale);
    actor.facing = "down";
    plate.destroy();
  }

  private async playTutukeFetch(): Promise<void> {
    const actor = this.actors.find((item) => item.id === "tutuke");
    if (!actor) return;
    const lang = store.data.lang;
    this.ensureFetchAnims();
    actor.paused = true;
    this.facing = this.faceToward(this.player, actor.sprite.x, actor.sprite.y);
    actor.facing = this.faceToward(actor.sprite, this.player.x, this.player.y);
    await this.say([
      {
        speaker: "player",
        portrait: "player",
        text: lang === "es" ? "¡Tutuke, atrapa la pelota!" : "Tutuke, catch the ball!",
      },
    ]);

    const playerScale = this.player.scaleX;
    this.player.setTexture("player_throw", this.facing === "down" ? 0 : this.facing === "up" ? 4 : this.facing === "left" ? 8 : 12);
    this.player.setScale(playerScale);
    this.player.anims.play(`player_throw-${this.facing}`, true);
    await this.waitMs(420);

    const land = this.ballLanding(actor);
    const ball = this.add.image(this.player.x, this.player.y - 36, "red_ball").setDepth(this.player.y + 20).setScale(this.illustratedRoom() ? 2.2 : 1);
    await this.tweenTo(ball, land.x, land.y - 18, 520);
    this.player.anims.stop();
    this.player.setTexture("player", this.idleFrame("player", this.facing));
    this.player.setScale(playerScale);

    await this.runActorTo(actor, land.x, land.y, 200);
    const petScale = actor.sprite.scaleX;
    actor.sprite.setTexture("tutuke_fetch", this.idleFrame("tutuke", actor.facing));
    actor.sprite.setScale(petScale);
    ball.destroy();
    await this.runActorTo(actor, this.player.x, this.player.y + 28, 180);
    actor.sprite.anims.stop();
    actor.sprite.setTexture("tutuke", this.idleFrame("tutuke", "down"));
    actor.sprite.setScale(petScale);
    actor.facing = "down";
    this.playSfx("sfx_bark", 0.7);
    await this.say([{ speaker: "tutuke", portrait: "tutuke", text: lang === "es" ? "¡Guau!" : "Woof!" }]);
  }

  private ballLanding(actor: Actor): { x: number; y: number } {
    const dx = actor.sprite.x - this.player.x;
    const dy = actor.sprite.y - this.player.y;
    const dist = Math.hypot(dx, dy) || 1;
    const x = actor.sprite.x + (dx / dist) * 70;
    const y = actor.sprite.y + (dy / dist) * 70;
    if (!this.blocked(x, y, actor)) return { x, y };
    return { x: actor.sprite.x, y: actor.sprite.y };
  }

  private tweenTo(target: Phaser.GameObjects.Image, x: number, y: number, duration: number): Promise<void> {
    return new Promise((resolve) => {
      this.tweens.add({
        targets: target,
        x,
        y,
        duration,
        ease: "Sine.easeOut",
        onUpdate: () => target.setDepth(target.y + 40),
        onComplete: () => resolve(),
      });
    });
  }

  private waitMs(duration: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(duration, () => resolve()));
  }

  /**
   * Sheldon and Amy, Paola and Joshua's cats: solid, stationary "living props" in Capitol and at the rave.
   * Spawned as kind "npc" so they stay solid at the rave (rave pets are walk-through talk targets).
   */
  private spawnPaolaCats(): void {
    const scale = this.zone.mapScale ?? 1;
    let spots: Array<{ id: string; x: number; y: number; facing: Dir }> = [];
    if (this.zone.id === "capitol") {
      // Just south of Dash (640, 500) and Paola (900, 510), below the Pump It Up pad (y 360–500).
      spots = [
        { id: "sheldon", x: 575, y: 575, facing: "right" },
        { id: "amy", x: 965, y: 585, facing: "left" },
      ];
    } else if (this.zone.id === "brossnet") {
      // Open floor south of the centre table, between Orsy (300, 500) and Neih (1120, 500).
      spots = [{ id: "dexter", x: 640, y: 760, facing: "down" }];
    } else if (this.zone.id === "dream" && this.rave) {
      // Front pet row below the stage, with a central passage to Dax.
      spots = [
        { id: "sheldon", x: 570 * scale, y: 396 * scale, facing: "up" },
        { id: "amy", x: 655 * scale, y: 396 * scale, facing: "up" },
        { id: "dexter", x: 940 * scale, y: 396 * scale, facing: "up" },
      ];
    }
    spots.forEach((spot) => {
      if (this.actors.some((actor) => actor.id === spot.id)) return;
      // Small wander around the home spot, near their owners.
      const wander = Math.round((this.zone.id === "dream" ? 16 : 30) * (this.zone.mapScale ?? 1));
      this.spawnActor(spot.id, spot.id, spot.x, spot.y, "npc", wander);
      const actor = this.actors.find((item) => item.id === spot.id);
      if (!actor) return;
      actor.wander = wander;
      actor.facing = spot.facing;
      actor.sprite.setFrame(this.idleFrame(spot.id, spot.facing));
    });
  }


  private setupRaveFloor(): void {
    const scale = this.zone.mapScale ?? 1;
    // Pets: two staggered rows on the floor below the DJ stairs, ahead of the third-eye rug (y≈348).
    // Homes span the full usable stage width so each pet's ±RAVE_PET_SWAY dance range stays private.
    const partyPets: PetId[] = ["tutuke", "mew", "isis", "sajani", "chispita", "nube", "koda", "axolux", "noctis", "byte"];
    const petSpots: Array<{ x: number; y: number }> = [
      // Back row (closer to stage, still south of the stage solid at y≈274)
      { x: 560, y: 298 }, // tutuke
      { x: 670, y: 298 }, // isis
      { x: 780, y: 298 }, // chispita
      { x: 890, y: 298 }, // koda
      { x: 1000, y: 298 }, // noctis
      // Front row (staggered; just at the north edge of the mandala so heads clear the back row)
      { x: 615, y: 352 }, // mew
      { x: 725, y: 352 }, // sajani
      { x: 835, y: 352 }, // nube
      { x: 945, y: 352 }, // axolux
      { x: 1045, y: 352 }, // byte
    ];
    // Keep partyPets order for dialogue/identity, but place by the layout map above.
    const petLayout: Record<PetId, { x: number; y: number }> = {
      tutuke: petSpots[0],
      // Isis is below the stage, clearing the view of Dax.
      isis: { x: 855, y: 396 },
      chispita: { x: 630, y: 298 },
      koda: petSpots[3],
      noctis: petSpots[4],
      mew: petSpots[5],
      sajani: petSpots[6],
      nube: petSpots[7],
      axolux: petSpots[8],
      byte: petSpots[9],
    };
    partyPets.forEach((pet, index) => {
      if (!this.actors.some((actor) => actor.id === pet)) this.spawnActor(pet, pet, 768 * scale, 338 * scale, "pet", 0);
      const actor = this.actors.find((item) => item.id === pet);
      if (!actor) return;
      const spot = petLayout[pet];
      const px = spot.x * scale;
      const py = spot.y * scale;
      actor.paused = true;
      actor.wander = 0;
      actor.sprite.setVisible(true);
      actor.sprite.setPosition(px, py);
      actor.homeX = px;
      actor.homeY = py;
      actor.facing = index % 2 ? "left" : "right";
    });
    // Crowd: on the mandala rug, nudged south so the front pet row keeps walk/talk clearance.
    // Saulo always joins when he flew in the park (`sauloLaunched`); otherwise he keeps the same family spot.
    const crowd: Array<{ id: string; x: number; y: number }> = [
      { id: "hugo", x: 700, y: 445 },
      { id: "amelia", x: 780, y: 445 },
      { id: "mami", x: 640, y: 480 },
      { id: "saulo", x: 840, y: 480 },
      { id: "dash", x: 680, y: 510 },
      { id: "pao", x: 800, y: 510 },
      { id: "orsy", x: 625, y: 535 },
      { id: "neih", x: 855, y: 535 },
      { id: "rescuer", x: 740, y: 525 },
    ];
    this.raveBeat = 0;
    crowd.forEach((spot) => {
      let actor = this.actors.find((item) => item.id === spot.id);
      if (!actor && spot.id === "saulo" && store.hasFlag("sauloLaunched")) {
        this.spawnActor("saulo", "saulo", spot.x * scale, spot.y * scale, "npc", 0);
        actor = this.actors.find((item) => item.id === "saulo");
      }
      if (!actor) return;
      let px = spot.x * scale;
      let py = spot.y * scale;
      if (spot.id === "saulo") {
        const solid = this.solidBodyFor("saulo", "npc");
        if (this.hitsSolid(px, py, solid.halfW, solid.halfH) || !this.playerPathClear(px, py)) {
          const rescue = this.freeSpot(px, py, "saulo", "npc");
          px = rescue.x;
          py = rescue.y;
        }
      }
      actor.paused = true;
      actor.wander = 0;
      actor.sprite.setVisible(true);
      actor.sprite.setPosition(px, py);
      actor.homeX = px;
      actor.homeY = py;
      actor.facing = "up";
      this.applyRaveDanceSprite(actor);
    });
    const dax = this.actors.find((actor) => actor.id === "dax");
    if (dax) {
      dax.sprite.setVisible(false);
      dax.wander = 0;
      dax.paused = true;
      dax.sprite.setPosition(768 * scale, 318 * scale);
      dax.homeX = dax.sprite.x;
      dax.homeY = dax.sprite.y;
    }
    bus.emit("rave-note", true);
  }

  private raveDanceKey(actorId: string): string | null {
    return RAVE_DANCE_KEYS[actorId] ?? null;
  }

  private applyRaveDanceSprite(actor: Actor): void {
    const key = this.raveDanceKey(actor.id);
    if (!key || !this.textures.exists(key)) {
      actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, "up"));
      return;
    }
    const scale = actor.sprite.scaleX;
    actor.sprite.anims.stop();
    actor.sprite.setTexture(key, 0);
    actor.sprite.setOrigin(0.5, DANCE_FEET_ORIGIN);
    actor.sprite.setScale(scale);
  }

  private raveDanceFrame(): number {
    return Math.floor(this.raveBeat / RAVE_DANCE_MS) % 4;
  }

  private async talk(id: string): Promise<void> {
    if (this.rave) {
      await this.talkRave(id);
      return;
    }
    if (id === "hugo") {
      await this.talkHugo();
      return;
    }
    if (id === "rescuer") {
      await this.talkRescuer();
      return;
    }
    if (id === "mami") {
      if (store.dateReady() && !store.hasFlag("dinnerDone")) {
        await this.runDinner();
        return;
      }
      if (!store.hasFlag("mami")) {
        await this.say(dialogues.mami[store.data.lang]);
        store.setFlag("mami");
        if (store.addItem("dish")) await this.presentItem("dish");
        this.grant("psychologist");
      } else {
        await this.say(dialogues.mamiAgain[store.data.lang]);
      }
      await this.giveChispitaPlate();
      return;
    }
    if (id === "dax") {
      if (!store.hasFlag("dax")) {
        await this.say(dialogues.dax[store.data.lang]);
        await this.sayDaxBird();
        store.setFlag("dax");
      } else if (!store.hasFlag("daxBird")) {
        await this.sayDaxBird();
      } else if (!this.dreamGiftsOpen() || store.hasItem("vinyl") || store.data.pets.includes("axolux")) {
        await this.say(dialogues.daxAgain[store.data.lang]);
      }
      await this.giveDreamDisc();
      return;
    }
    if (id === "sheldon" || id === "amy") {
      // Real world: cats only make sounds; a narrator note and their owners speak for them.
      await this.say(id === "sheldon" ? storyLines.sheldonCapitol[store.data.lang] : storyLines.amyCapitol[store.data.lang]);
      return;
    }
    if (id === "dexter") {
      await this.say(storyLines.dexterBrossnet[store.data.lang]);
      return;
    }
    if (id === "dash") {
      await this.say(dialogues.dash[store.data.lang]);
      this.grant("philosophy");
      await this.giveDreamArrow();
      return;
    }
    if (id === "orsy") {
      await this.say(dialogues.orsy[store.data.lang]);
      await this.giveUsbFromOrsy();
      this.grant("developer");
      if (store.dateReady()) await this.photoBeat();
      return;
    }
    if (id === "neih") {
      await this.say(dialogues.neih[store.data.lang]);
      await this.giveLaserFromNeih();
      this.grant("philosophy");
      if (store.dateReady()) await this.photoBeat();
      return;
    }
    if (id === "amelia") {
      await this.talkAmelia();
      return;
    }
    if (id === "saulo") {
      await this.talkSaulo();
      return;
    }
    if (id === "pao") {
      await this.say(dialogues.pao[store.data.lang]);
      if (store.hasFlag("escaped") && store.addItem("churu")) await this.presentItem("churu");
      await this.giveNubeChuru();
      this.grant("philosophy");
      return;
    }
    const pack = dialogues[id];
    if (pack) await this.say(pack[store.data.lang]);
  }

  private async talkRave(id: string): Promise<void> {
    const lines: Record<string, typeof storyLines.raveHugo> = {
      hugo: storyLines.raveHugo,
      amelia: storyLines.raveAmelia,
      mami: storyLines.raveMami,
      dax: storyLines.raveDax,
      saulo: store.hasFlag("sauloLaunched") ? storyLines.raveSauloAfterFlight : storyLines.raveSaulo,
      dash: storyLines.raveDash,
      pao: storyLines.ravePao,
      orsy: storyLines.raveOrsy,
      neih: storyLines.raveNeih,
      rescuer: storyLines.raveRescuer,
      tutuke: storyLines.raveTutuke,
      mew: storyLines.raveMew,
      isis: storyLines.raveIsis,
      sajani: storyLines.raveSajani,
      chispita: storyLines.raveChispita,
      nube: storyLines.raveNube,
      koda: storyLines.raveKoda,
      axolux: storyLines.raveAxolux,
      noctis: storyLines.raveNoctis,
      byte: storyLines.raveByte,
    };
    if (id === "sheldon" || id === "amy") {
      await this.say(this.storyText(storyLines.raveCats[store.data.lang]));
      return;
    }
    if (id === "dexter") {
      await this.say(this.storyText(storyLines.raveDexter[store.data.lang]));
      return;
    }
    const pack = lines[id];
    if (pack) {
      await this.say(this.storyText(pack[store.data.lang]));
      return;
    }
    await this.say(this.storyText(storyLines.raveClose[store.data.lang]));
  }

  private async talkHugo(): Promise<void> {
    const lang = store.data.lang;
    if (this.rave) {
      await this.talkRave("hugo");
      return;
    }
    if (store.hasFlag("nyxGone") && !store.hasFlag("nyxGoodbye")) {
      await this.resumeUninstallIfNeeded();
      return;
    }
    if (!store.hasFlag("hugoTalked")) {
      await this.say(storyLines.hugoTalk[lang]);
      const choice = await this.ask(
        lang === "es"
          ? {
              a: "Nyx se siente como alguien real, y ese vínculo ya me pesa.",
              b: "Casi no duermo, descuido mi cuerpo y me alejé de quienes me quieren.",
            }
          : {
              a: "Nyx feels like someone real, and that bond is already weighing on me.",
              b: "I barely sleep, I neglect my body, and I pulled away from the people who care about me.",
            },
        "player",
        "player",
        lang === "es" ? "¿Qué le respondo a Hugo?" : "What should I tell Hugo?",
      );
      await this.say(choice === "b" ? storyLines.hugoChoiceB[lang] : storyLines.hugoChoiceA[lang]);
      store.setFlag("hugoTalked");
      this.grant("identity");
      await this.maybeEscape();
      await this.say(storyLines.escapeHugo[lang]);
      store.setFlag("hugoEscapeTalked");
      await this.handGear();
      return;
    }
    if (!store.hasFlag("escaped")) {
      await this.maybeEscape();
      return;
    }
    if (!store.hasFlag("hugoEscapeTalked") && !store.data.hasGear) {
      await this.say(storyLines.escapeHugo[lang]);
      store.setFlag("hugoEscapeTalked");
      await this.handGear();
      return;
    }
    if (!store.hasFlag("hugoEscapeTalked")) store.setFlag("hugoEscapeTalked");
    if (!store.data.hasGear) {
      await this.handGear();
      return;
    }
    if (this.dreamBriefingDue()) {
      await this.dreamBriefing();
      return;
    }
    if (store.hasFlag("therapyDone")) {
      await this.say(dialogues.hugoMenuPhilosophy[lang]);
      return;
    }
    await this.say(this.petsStillMissing() ? storyLines.hugoWorried[lang] : dialogues.hugoNeedPets[lang]);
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
    if (id === "futbol" || id === "gameboy" || id === "clubnintendo" || id === "pumpitup") {
      await this.say(dialogues[id][lang]);
      this.grant(id);
      return;
    }
    if (id === "photos") {
      await this.say(dialogues.photos[lang]);
      this.grant("identity");
      return;
    }
    if (id === "rug") {
      if (!this.rugOpen()) {
        await this.say(dialogues.rugLocked[lang]);
        return;
      }
      if (store.dateReady() && store.dateComplete() && !store.hasFlag("hugoDateTalk") && !store.data.finaleSeen) {
        await this.say(this.storyText(storyLines.hugoWait[lang]));
        return;
      }
      if (store.finaleReady()) {
        store.savePreRaveCheckpoint(this.zone.id, this.player.x, this.player.y);
        this.changeZone("dream", activeZone("dream", true).spawn.x, activeZone("dream", true).spawn.y);
        return;
      }
      if (!store.hasFlag("dreamEntered")) {
        if (this.dreamBriefingDue()) await this.dreamBriefing();
        if (store.hasFlag("dreamItemsFirst") && !this.hasDreamItems()) {
          await this.say(storyLines.dreamGiftsWait[lang]);
          return;
        }
        await this.runHypnosis();
        return;
      }
      this.playSfx("sfx_portal", 0.7);
      const dreamSpawn = activeZone("dream").spawn;
      this.changeZone("dream", dreamSpawn.x, dreamSpawn.y);
      return;
    }
    if (id === "returnRug") {
      this.playSfx("sfx_portal", 0.7);
      this.changeZone("apartment", APARTMENT_SPAWN.x, APARTMENT_SPAWN.y);
      return;
    }
    if (id === "sandbox") {
      await this.searchSandbox();
      return;
    }
    if (id === "cage") {
      await this.rescueWithGirl("koda");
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
      bus.emit("toast", { title: t(store.data.lang, "toastMemory"), body: memoryCopy[store.data.lang][memory].title });
      bus.emit("memory", memory);
    }
  }

  private checkDoors(): void {
    if (this.transitioning || this.threshold || this.storyBusy || this.petActionLock) return;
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
    if (this.transitioning || this.petActionLock) return;
    this.transitioning = true;
    this.cameras.main.fadeOut(220, 11, 15, 20);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      store.setPosition(zone, x, y);
      this.loadZone(zone, x, y, true);
      this.transitioning = false;
      void this.afterZone(zone);
    });
  }

  private maybeStartFinale(): void {
    if (this.zone.id !== "dream" || this.rave || store.data.finaleSeen) return;
    if (!store.finaleReady()) return;
    store.savePreRaveCheckpoint(this.zone.id, this.player.x, this.player.y);
    store.markFinale();
    bus.emit("toast", { title: t(store.data.lang, "toastFinale"), body: t(store.data.lang, "hudZoneRave") });
    this.playSfx("sfx_quest_complete", 0.7);
    const raveSpawn = activeZone("dream", true).spawn;
    this.changeZone("dream", raveSpawn.x, raveSpawn.y);
    window.setTimeout(() => {
      void this.say(storyLines.raveClose[store.data.lang]).then(() => bus.emit("finale"));
    }, 500);
  }

  /** Nyx alternate ending owns audio via uiBgm — never let rave/world BGM leak under it. */
  private storyBgmBlocked(): boolean {
    return store.hasFlag("nyxEnding") || store.hasFlag("nyxEndingDone") || store.hasFlag("nyxRedemption") || store.hasFlag("nyxHappyEnding") || store.hasFlag("nyxWhiteThreshold");
  }

  private silenceWorldBgm(): void {
    if (!this.sys?.isActive() || !this.sound) return;
    try {
      if (!this.bgm) {
        this.sound.stopAll();
        return;
      }
      this.tweens?.killTweensOf(this.bgm);
      this.bgm.stop();
      this.bgm.destroy();
      this.bgm = undefined;
      this.sound.stopAll();
    } catch {
      this.bgm = undefined;
    }
  }

  private playBgm(key: string): void {
    if (this.storyBgmBlocked()) {
      this.silenceWorldBgm();
      return;
    }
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
    if (store.data.muted || this.storyBgmBlocked()) return;
    this.sound.play(key, { volume });
  }

  private applyMute(): void {
    if (this.storyBgmBlocked()) {
      this.silenceWorldBgm();
      this.sound.mute = store.data.muted;
      return;
    }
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

  private ask(choices: Record<string, string>, speaker = "hugo", portrait = "hugo", text?: string): Promise<string> {
    // Aura gently frames choice scenes (max 3 times total across the game).
    if (store.data.hasGear) {
      const auraFlags = ["agentPopup_aura1", "agentPopup_aura2", "agentPopup_aura3"] as const;
      const next = auraFlags.find((flag) => !store.hasFlag(flag));
      if (next) {
        const index = auraFlags.indexOf(next);
        this.emitAgentPopup("aura", next, agentPopupLines(store.data.lang, "aura_choice", undefined, index));
      }
    }
    store.setUiLock(true);
    return new Promise((resolve) => {
      const off = bus.on("dialogue:done", (payload) => {
        off();
        store.setUiLock(false);
        resolve(String(payload ?? Object.keys(choices)[0]));
      });
      bus.emit("dialogue", {
        lines: [
          {
            speaker,
            portrait,
            text: text ?? (store.data.lang === "es" ? "¿Qué quieres decir?" : "What do you want to say?"),
          },
        ],
        choices,
      });
    });
  }

  private waitOverlay(start: string, done: string, payload?: unknown): Promise<unknown> {
    store.setUiLock(true);
    return new Promise((resolve) => {
      const off = bus.on(done, (value) => {
        off();
        store.setUiLock(false);
        resolve(value);
      });
      bus.emit(start, payload);
    });
  }

  private spawnStoryCast(openWander: number): void {
    if (this.zone.id === "apartment") {
      this.zone.homePets?.forEach((pet) => {
        const visible = !store.hasFlag("escaped") || store.hasFlag(`home_${pet.id}`);
        if (visible) this.spawnActor(pet.id, pet.id, pet.x, pet.y, "pet", 72);
      });
    }
    if (this.zone.id === "street") {
      this.zone.pets.forEach((pet) => {
        if (ACT1_PETS.includes(pet.id)) {
          if (store.hasFlag("escaped") && !store.hasFlag(`home_${pet.id}`) && !store.isFollowedPet(pet.id)) {
            this.spawnActor(pet.id, pet.id, pet.x, pet.y, "pet", Math.round(openWander * 0.8));
          }
          return;
        }
        if (pet.id === "koda") return;
        if (!store.hasFlag("rescuerNamed") || store.hasFlag(`rescued_${pet.id}`)) return;
        if (pet.id === "nube" && !store.hasFlag("rescued_chispita")) return;
        this.spawnActor(pet.id, pet.id, pet.x, pet.y, "pet", Math.round(openWander * 0.5));
      });
    }
    if (this.zone.id === "dream") {
      const scale = this.zone.mapScale ?? 1;
      this.zone.pets.forEach((pet) => {
        if (store.data.pets.includes(pet.id)) return;
        const saved = store.data.dreamPetPos[pet.id as "axolux" | "noctis" | "byte"];
        // pet.x is already world-scaled via activeZone; dreamPetPos is stored in map pixels.
        let x = saved ? saved.x * scale : pet.x;
        let y = saved ? saved.y * scale : pet.y;
        const solid = this.solidBodyFor(pet.id, "pet");
        const badSave =
          !Number.isFinite(x) ||
          !Number.isFinite(y) ||
          this.hitsSolid(x, y, solid.halfW, solid.halfH);
        // Coarse snap for NaN / solid saves; full path+visibility restore is snapDreamArchetypesToFloor.
        if (badSave) {
          const rescue = this.freeSpot(pet.x, pet.y, pet.id, "pet");
          x = rescue.x;
          y = rescue.y;
        }
        // Light wander so fled/home spots stay findable; following clears wander on contact.
        this.spawnActor(pet.id, pet.id, x, y, "pet", Math.round(openWander * 0.35));
      });
      this.snapDreamArchetypesToFloor();
    }
    if (store.data.following && (this.zone.id === "street" || this.zone.id === "apartment" || this.zone.id === "mami" || this.zone.id === "brossnet" || this.zone.id === "capitol")) {
      store.followedPets().forEach((pet, index) => {
        if (!this.actors.some((actor) => actor.id === pet)) {
          const slot = this.followerSpawn(index, pet);
          this.spawnActor(pet, pet, slot.x, slot.y, "pet", 0);
        }
      });
    }
    if (store.hasFlag("rescuerNamed") && !this.rave && this.zone.id !== "dream") {
      if (!this.actors.some((actor) => actor.id === "rescuer")) {
        const slot = this.followerSpawn(store.followedPets().length, "rescuer");
        this.spawnActor("rescuer", "chica_rescatista", slot.x, slot.y, "npc", 0);
        const girl = this.actors.find((actor) => actor.id === "rescuer");
        girl?.sprite.setPosition(slot.x, slot.y);
      }
    }
    if (this.zone.id !== "dream") {
      (["chispita", "nube", "koda"] as const).forEach((id) => {
        if (!this.parkPetFollows(id) || this.actors.some((actor) => actor.id === id)) return;
        const slot = this.followerSpawn(this.followerIds().indexOf(id));
        this.spawnActor(id, id, slot.x, slot.y, "pet", 0);
      });
    }
  }

  private followerIds(): string[] {
    const ids: string[] = [];
    ids.push(...store.followedPets());
    if (this.dreamFollower) ids.push(this.dreamFollower);
    if (store.hasFlag("rescuerNamed") && !this.rave && this.zone.id !== "dream") ids.push("rescuer");
    if (this.zone.id !== "dream") {
      (["chispita", "nube", "koda"] as const).forEach((id) => {
        if (this.parkPetFollows(id)) ids.push(id);
      });
    }
    return ids;
  }

  /** First follower stays 180px back; each next follower is another 100px behind. */
  private followerGap(index: number): number {
    return 180 + index * 105;
  }

  /** The rescuer is drawn at adult height, so her trail gap must clear that sprite. */
  private rescuerGap(index: number): number {
    return Math.max(this.followerGap(index), Math.round(adultHeight(this.illustratedRoom()) + 64));
  }

  private gapFor(id: string, index: number): number {
    return id === "rescuer" ? this.rescuerGap(index) : this.followerGap(index);
  }

  private followerDelay(index: number): number {
    return 700 + index * 250;
  }

  private clampPoint(point: { x: number; y: number }): { x: number; y: number } {
    const { w, h } = zoneSize(this.zone);
    return {
      x: Phaser.Math.Clamp(point.x, 36, w - 36),
      y: Phaser.Math.Clamp(point.y, 36, h - 20),
    };
  }

  private behind(origin: { x: number; y: number }, gap: number, facing: Dir): { x: number; y: number } {
    if (facing === "up") return { x: origin.x, y: origin.y + gap };
    if (facing === "left") return { x: origin.x + gap, y: origin.y };
    if (facing === "right") return { x: origin.x - gap, y: origin.y };
    return { x: origin.x, y: origin.y - gap };
  }

  private recordTrail(): void {
    const last = this.trail[this.trail.length - 1];
    if (last && Math.hypot(this.player.x - last.x, this.player.y - last.y) < 2) return;
    this.trail.push({ x: this.player.x, y: this.player.y, t: this.time.now, facing: this.facing });
    const cutoff = this.time.now - 5000;
    while (this.trail.length > 4 && this.trail[1].t < cutoff) this.trail.shift();
  }

  private trailPoint(ageMs: number): { x: number; y: number; facing: Dir } {
    if (!this.trail.length) return { x: this.player.x, y: this.player.y, facing: this.facing };
    const targetTime = this.time.now - ageMs;
    if (this.trail[0].t >= targetTime) return { ...this.trail[0] };
    for (let i = 1; i < this.trail.length; i += 1) {
      const prev = this.trail[i - 1];
      const next = this.trail[i];
      if (next.t < targetTime) continue;
      const span = next.t - prev.t || 1;
      const u = (targetTime - prev.t) / span;
      return {
        x: prev.x + (next.x - prev.x) * u,
        y: prev.y + (next.y - prev.y) * u,
        facing: prev.facing,
      };
    }
    return { ...this.trail[this.trail.length - 1] };
  }

  private followTarget(index: number, gap = this.followerGap(index)): { x: number; y: number } {
    const delayed = this.trailPoint(this.followerDelay(index));
    const cutoff = this.time.now - this.followerDelay(index);
    let traveled = 0;
    let cursor = delayed;
    for (let i = this.trail.length - 1; i > 0; i -= 1) {
      if (this.trail[i].t > cutoff) continue;
      const prev = this.trail[i - 1];
      const seg = Math.hypot(cursor.x - prev.x, cursor.y - prev.y);
      if (traveled + seg >= gap) {
        const need = gap - traveled;
        const u = seg === 0 ? 0 : need / seg;
        return this.clampPoint({
          x: cursor.x + (prev.x - cursor.x) * u,
          y: cursor.y + (prev.y - cursor.y) * u,
        });
      }
      traveled += seg;
      cursor = { x: prev.x, y: prev.y, facing: prev.facing };
    }
    // Street door columns have no solid — never fall back to "behind" (north into façades).
    if (this.zone.id === "street") {
      const side = index % 2 === 0 ? -1 : 1;
      return this.clampPoint({ x: delayed.x + side * gap, y: Math.max(delayed.y, this.player.y) });
    }
    return this.clampPoint(this.behind(delayed, gap, delayed.facing));
  }

  private followerChar(id: string): { char: string; kind: "npc" | "pet" } {
    if (id === "rescuer") return { char: "chica_rescatista", kind: "npc" };
    return { char: id, kind: "pet" };
  }

  private followerSpotClear(
    x: number,
    y: number,
    char: string,
    kind: "npc" | "pet",
    reserved: Array<{ x: number; y: number }>,
  ): boolean {
    const solid = this.solidBodyFor(char, kind);
    const body = this.actorBodyFor(char, kind);
    const { w, h } = zoneSize(this.zone);
    if (x < solid.halfW + 8 || y < solid.halfH + 8 || x > w - solid.halfW - 8 || y > h - 8) return false;
    if (this.hitsSolid(x, y, solid.halfW, solid.halfH)) return false;
    // Street door columns have no solid — still forbid stacking up the façade / into windows.
    if (this.zone.id === "street") {
      if (y < 1220) return false;
      if (y < this.player.y - 24) return false;
    }
    const player = this.actorBodyFor("player", "npc");
    const minPlayer = kind === "npc" ? 72 : 48;
    if (Math.hypot(x - this.player.x, y - this.player.y) < minPlayer) return false;
    if (this.overlaps(x, y, body.halfW, body.halfH, this.player.x, this.player.y, player.halfW, player.halfH)) return false;
    const minPeer = kind === "npc" ? 72 : 56;
    for (const spot of reserved) {
      if (Math.hypot(x - spot.x, y - spot.y) < minPeer) return false;
    }
    return true;
  }

  /** Sidewalk-first candidates so zone exits never stack followers up a façade. */
  private followerArrivalCandidates(index: number): Array<{ x: number; y: number }> {
    const gap = 56 + index * 48;
    const px = this.player.x;
    const py = this.player.y;
    const street = this.zone.id === "street";
    const spots: Array<{ x: number; y: number }> = [
      { x: px - gap, y: py },
      { x: px + gap, y: py },
      { x: px - gap, y: py + 48 },
      { x: px + gap, y: py + 48 },
      { x: px, y: py + gap },
      { x: px - gap * 1.4, y: py + gap * 0.6 },
      { x: px + gap * 1.4, y: py + gap * 0.6 },
      { x: px - gap * 0.75, y: py + gap },
      { x: px + gap * 0.75, y: py + gap },
      { x: px - gap * 2, y: py + 24 },
      { x: px + gap * 2, y: py + 24 },
    ];
    if (!street) {
      spots.push({ x: px - gap, y: py - 36 }, { x: px + gap, y: py - 36 }, { x: px, y: py - gap * 0.7 });
    }
    return spots.map((spot) => this.clampPoint(spot));
  }

  private followerArrivalSpot(id: string, index: number, reserved: Array<{ x: number; y: number }>): { x: number; y: number } {
    const { char, kind } = this.followerChar(id);
    for (const candidate of this.followerArrivalCandidates(index)) {
      if (!this.followerSpotClear(candidate.x, candidate.y, char, kind, reserved)) continue;
      if (!this.playerPathClear(candidate.x, candidate.y)) continue;
      return candidate;
    }
    // Expand around the player (prefer south on the street) until a walkable cell appears.
    const originY = this.zone.id === "street" ? this.player.y + 48 : this.player.y;
    for (let radius = 24; radius <= 280; radius += 16) {
      for (const [dx, dy] of [
        [0, radius],
        [radius, 0],
        [-radius, 0],
        [radius, radius],
        [-radius, radius],
        [0, -radius],
        [radius, -radius],
        [-radius, -radius],
      ]) {
        const spot = this.clampPoint({ x: this.player.x + dx, y: originY + dy });
        if (!this.followerSpotClear(spot.x, spot.y, char, kind, reserved)) continue;
        if (!this.playerPathClear(spot.x, spot.y)) continue;
        return spot;
      }
    }
    const fallback = this.freeSpot(this.player.x, originY + 40 + index * 28, char, kind);
    return this.clampPoint(fallback);
  }

  private followerSpawn(index: number, id?: string): { x: number; y: number } {
    const reserved = [{ x: this.player.x, y: this.player.y }];
    this.followerIds().forEach((other, otherIndex) => {
      if (otherIndex >= index) return;
      const actor = this.actors.find((item) => item.id === other);
      if (actor) reserved.push({ x: actor.sprite.x, y: actor.sprite.y });
    });
    return this.followerArrivalSpot(id ?? this.followerIds()[index] ?? "tutuke", index, reserved);
  }

  private ensurePlayerOnOpenFloor(): void {
    if (!this.player) return;
    const solid = this.solidBodyFor("player", "npc");
    const blocked = this.hitsSolid(this.player.x, this.player.y, solid.halfW, solid.halfH);
    // Building exits that land inside planter solids (~1281–1356). Do not nudge the clear sidewalk band used to walk into doors.
    const exitPlanterClip =
      this.zone.id === "street" &&
      this.player.y >= 1280 &&
      this.player.y < 1400 &&
      this.zone.doors.some((door) => Math.abs(this.player.x - (door.x + door.w / 2)) < 220);
    if (!blocked && !exitPlanterClip) return;
    const preferY = exitPlanterClip ? 1400 : this.player.y;
    const spot = this.freeSpot(this.player.x, preferY, "player", "npc");
    const finalY = exitPlanterClip ? Math.max(spot.y, 1400) : spot.y;
    this.player.setPosition(spot.x, finalY);
    this.player.setDepth(finalY);
    store.setPosition(this.zone.id, spot.x, finalY);
  }

  /** Mouth of the nearest street door — used when the party must file out onto the sidewalk. */
  private nearestStreetDoorMouth(): { x: number; y: number } | null {
    if (this.zone.id !== "street") return null;
    let best: { x: number; y: number } | null = null;
    let bestDist = Infinity;
    for (const door of this.zone.doors) {
      const x = door.x + door.w / 2;
      const y = door.y + door.h + 36;
      const dist = Math.hypot(x - this.player.x, y - this.player.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = { x, y };
      }
    }
    return bestDist < 1100 ? best : null;
  }

  /** After every zone load (and save restore), put the party on walkable floor near the player. */
  private arrangePartyOnArrival(): void {
    if (this.rave || this.zone.id === "dream") return;
    this.ensurePlayerOnOpenFloor();
    const reserved: Array<{ x: number; y: number }> = [{ x: this.player.x, y: this.player.y }];
    const ids = this.followerIds();
    const door = this.nearestStreetDoorMouth();
    const crowded =
      this.zone.id === "street" &&
      !this.followerArrivalCandidates(0).some((candidate) => {
        const { char, kind } = this.followerChar(ids[0] ?? "rescuer");
        return this.followerSpotClear(candidate.x, candidate.y, char, kind, reserved) && this.playerPathClear(candidate.x, candidate.y);
      });
    this.partySettleUntil = this.time.now + (crowded && door ? 900 + ids.length * 220 : 480);
    ids.forEach((id, index) => {
      const actor = this.actors.find((item) => item.id === id);
      if (!actor?.sprite.active) return;
      const spot =
        (store.followedPets().length > 1 && store.isFollowedPet(id) ? this.spreadPetArrivalSpot(id, index, reserved) : null) ??
        this.followerArrivalSpot(id, index, reserved);
      reserved.push(spot);
      actor.wander = 0;
      actor.sprite.setVisible(true);
      actor.facing = "down";
      actor.sprite.anims.stop();
      const tex = actor.id === "koda" ? "koda" : actor.sprite.texture.key === "koda_fly" ? "koda" : actor.sprite.texture.key;
      if (actor.id === "koda") {
        this.ensureKodaFlyAnims();
        actor.sprite.setTexture("koda_fly", this.idleFrame("koda_fly", "down"));
        actor.sprite.setScale(this.scaleFor("koda"));
        actor.sprite.anims.play("koda_fly-down", true);
      } else {
        actor.sprite.setFrame(this.idleFrame(tex, "down"));
      }
      actor.homeX = spot.x;
      actor.homeY = spot.y;
      // No room beside the exit: file out through the door one by one, then walk to open floor.
      if (crowded && door) {
        const entry = this.clampPoint({ x: door.x + (index - (ids.length - 1) / 2) * 18, y: door.y + index * 10 });
        actor.sprite.setPosition(entry.x, entry.y);
        actor.sprite.setDepth(entry.y);
        actor.paused = true;
        const delay = index * 200;
        this.time.delayedCall(delay, () => {
          if (!actor.sprite.active) return;
          void this.walkSceneActor(actor, spot.x, spot.y, 150).then(() => {
            if (!actor.sprite.active) return;
            actor.paused = false;
            actor.homeX = spot.x;
            actor.homeY = spot.y;
            actor.sprite.setDepth(spot.y);
          });
        });
      } else {
        actor.paused = false;
        actor.sprite.setPosition(spot.x, spot.y);
        actor.sprite.setDepth(spot.y);
      }
    });
    this.facing = "down";
    this.trail = [{ x: this.player.x, y: this.player.y, t: this.time.now, facing: "down" }];
  }

  private clearOfPlayer(slot: { x: number; y: number }, minGap: number): { x: number; y: number } {
    const walked = this.trail.length > 1 && Math.hypot(this.player.x - this.trail[0].x, this.player.y - this.trail[0].y) > 24;
    let point = slot;
    if (!walked && slot.y < this.player.y - 8) {
      point = { x: this.player.x - minGap, y: this.player.y };
    }
    const dx = point.x - this.player.x;
    const dy = point.y - this.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= minGap) return this.clampPoint(point);
    if (dist < 1) return this.clampPoint({ x: this.player.x - minGap, y: this.player.y });
    return this.clampPoint({
      x: this.player.x + (dx / dist) * minGap,
      y: this.player.y + (dy / dist) * minGap,
    });
  }

  private walkableFollowSlot(actor: Actor, index: number): { x: number; y: number } {
    const raw =
      actor.id === "rescuer"
        ? this.clearOfPlayer(this.followTarget(index, this.gapFor(actor.id, index)), this.gapFor(actor.id, index))
        : this.followTarget(index, this.gapFor(actor.id, index));
    const { char, kind } = this.followerChar(actor.id);
    const reserved: Array<{ x: number; y: number }> = [{ x: this.player.x, y: this.player.y }];
    this.followerIds().forEach((id) => {
      if (id === actor.id) return;
      const peer = this.actors.find((item) => item.id === id);
      if (peer?.sprite.active) reserved.push({ x: peer.sprite.x, y: peer.sprite.y });
    });
    if (this.followerSpotClear(raw.x, raw.y, char, kind, reserved) && this.playerPathClear(raw.x, raw.y)) {
      return raw;
    }
    return this.followerArrivalSpot(actor.id, index, reserved);
  }

  private followerTerrainBlocked(actor: Actor, x: number, y: number): boolean {
    const key = actor.sprite.texture.key === "koda_fly" ? "koda" : actor.sprite.texture.key;
    const solid = this.solidBodyFor(key, actor.kind);
    const { w, h } = zoneSize(this.zone);
    if (x < solid.halfW + 8 || y < solid.halfH + 8 || x > w - solid.halfW - 8 || y > h - 8) return true;
    return this.hitsSolid(x, y, solid.halfW, solid.halfH);
  }

  private recoverFollower(actor: Actor, spot: { x: number; y: number }): void {
    const cam = this.cameras.main;
    const view = cam.worldView;
    const margin = 48;
    const offCamera =
      actor.sprite.x < view.x - margin ||
      actor.sprite.x > view.x + view.width + margin ||
      actor.sprite.y < view.y - margin ||
      actor.sprite.y > view.y + view.height + margin;
    const far = Math.hypot(actor.sprite.x - this.player.x, actor.sprite.y - this.player.y) > 420;
    const stuckOnWall = this.followerTerrainBlocked(actor, actor.sprite.x, actor.sprite.y);
    if (offCamera || far || stuckOnWall) {
      actor.sprite.setPosition(spot.x, spot.y);
      actor.homeX = spot.x;
      actor.homeY = spot.y;
      actor.sprite.setDepth(spot.y);
    }
  }

  private updateStoryActor(actor: Actor, dt: number): void {
    if (!actor.sprite.active) return;
    // Friends' cats dance with the other pets at the rave and wander elsewhere.
    if (actor.id === "sheldon" || actor.id === "amy" || actor.id === "dexter") {
      if (this.rave) this.updateRaveDance(actor, dt);
      else this.updateActor(actor, dt);
      return;
    }
    if (this.rave) {
      // Beat advances once in update(); dancers share the same phase.
      this.updateRaveDance(actor, dt);
      return;
    }
    const followingPet = store.isFollowedPet(actor.id) || this.dreamFollower === actor.id;
    const companion = (actor.id === "rescuer" && store.hasFlag("rescuerNamed")) || this.parkPetFollows(actor.id);
    if (followingPet && this.zone.id !== "dream" && store.isFollowedPet(actor.id) && store.followedPets().length > 1) {
      this.followPetChain(actor, dt);
      return;
    }
    if (followingPet || companion) {
      if (actor.paused) {
        actor.sprite.setDepth(actor.sprite.y);
        return;
      }
      this.followPlayer(actor, dt);
      return;
    }
    this.updateActor(actor, dt);
  }

  private updateRaveDance(actor: Actor, dt: number): void {
    if (!actor.sprite.visible || actor.id === "dax") return;
    // Friend cats keep their NPC kind (and no collision) but use the pets' choreography.
    const dancesAsPet =
      actor.kind === "pet" || actor.id === "sheldon" || actor.id === "amy" || actor.id === "dexter";
    // Hold still while the player talks to this dancer, then resume on resumeActors().
    if (actor.paused || this.talkingTo === actor.id) {
      actor.sprite.x = actor.homeX;
      actor.sprite.y = actor.homeY;
      actor.sprite.anims.stop();
      if (dancesAsPet) {
        actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, actor.facing));
      } else {
        const danceKey = this.raveDanceKey(actor.id);
        if (danceKey && this.textures.exists(danceKey) && actor.sprite.texture.key === danceKey) {
          actor.sprite.setFrame(this.raveDanceFrame());
        } else {
          actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, actor.facing));
        }
      }
      actor.sprite.setDepth(actor.sprite.y);
      return;
    }
    const step = this.raveDanceFrame();
    const sway = step === 1 || step === 2 ? RAVE_PET_SWAY : -RAVE_PET_SWAY;
    if (dancesAsPet) {
      const targetX = actor.homeX + sway;
      const dx = targetX - actor.sprite.x;
      actor.facing = dx >= 0 ? "right" : "left";
      actor.sprite.x = Phaser.Math.Linear(actor.sprite.x, targetX, Math.min(1, (dt * 1000) / 120));
      actor.sprite.y = actor.homeY + (step % 2 ? -4 : 0);
      const walk = `${actor.sprite.texture.key}-${actor.facing}`;
      if (this.anims.exists(walk)) actor.sprite.anims.play(walk, true);
      else actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, actor.facing));
    } else {
      // Shared 4-frame back-facing choreography (5 fps) while facing the stage.
      actor.facing = "up";
      actor.sprite.x = actor.homeX;
      actor.sprite.y = actor.homeY;
      const danceKey = this.raveDanceKey(actor.id);
      if (danceKey && this.textures.exists(danceKey)) {
        if (actor.sprite.texture.key !== danceKey) this.applyRaveDanceSprite(actor);
        actor.sprite.anims.stop();
        actor.sprite.setFrame(step);
      } else {
        actor.sprite.anims.stop();
        actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, "up"));
      }
    }
    actor.sprite.setDepth(actor.sprite.y);
  }

  private followPlayer(actor: Actor, dt: number): void {
    // Hold still only while the player has not moved — cancel as soon as they walk so
    // the party is not left frozen near the door/façade while the camera follows south.
    if (this.time.now < this.partySettleUntil) {
      const moved = this.trail.length > 1 && Math.hypot(this.player.x - this.trail[0].x, this.player.y - this.trail[0].y) > 18;
      if (!moved) {
        actor.sprite.setDepth(actor.sprite.y);
        return;
      }
      this.partySettleUntil = 0;
    }
    const ids = this.followerIds();
    const index = Math.max(0, ids.indexOf(actor.id));
    const slot = this.walkableFollowSlot(actor, index);
    const dx = slot.x - actor.sprite.x;
    const dy = slot.y - actor.sprite.y;
    const dist = Math.hypot(dx, dy);
    actor.sprite.setDepth(actor.sprite.y);
    if (dist < 8) {
      actor.sprite.anims.stop();
      if (actor.id === "koda") {
        this.ensureKodaFlyAnims();
        if (actor.sprite.texture.key !== "koda_fly") {
          actor.sprite.setTexture("koda_fly", this.idleFrame("koda_fly", actor.facing));
          actor.sprite.setScale(this.scaleFor("koda"));
        }
        actor.sprite.anims.play(`koda_fly-${actor.facing}`, true);
        return;
      }
      const idleKey = actor.sprite.texture.key === "koda_fly" ? "koda" : actor.sprite.texture.key;
      actor.sprite.setFrame(this.idleFrame(idleKey, actor.facing));
      return;
    }
    const speed = (this.zone.speed ?? 92) * 1.05;
    const travel = Math.min(dist, speed * dt);
    const nx = actor.sprite.x + (dx / dist) * travel;
    const ny = actor.sprite.y + (dy / dist) * travel;
    let moved = false;
    // Terrain only — companions may soft-overlap; they must not cut through walls/buildings.
    if (!this.followerTerrainBlocked(actor, nx, ny)) {
      actor.sprite.x = nx;
      actor.sprite.y = ny;
      moved = true;
    } else if (!this.followerTerrainBlocked(actor, nx, actor.sprite.y)) {
      actor.sprite.x = nx;
      moved = true;
    } else if (!this.followerTerrainBlocked(actor, actor.sprite.x, ny)) {
      actor.sprite.y = ny;
      moved = true;
    } else {
      this.recoverFollower(actor, slot);
    }
    if (!moved && Math.hypot(actor.sprite.x - this.player.x, actor.sprite.y - this.player.y) > 280) {
      this.recoverFollower(actor, slot);
    }
    actor.facing = this.facingFromDelta(actor, dx, dy);
    if (actor.id === "koda") {
      this.ensureKodaFlyAnims();
      if (actor.sprite.texture.key !== "koda_fly") {
        actor.sprite.setTexture("koda_fly", this.idleFrame("koda_fly", actor.facing));
        actor.sprite.setScale(this.scaleFor("koda"));
      }
      actor.sprite.anims.play(`koda_fly-${actor.facing}`, true);
      return;
    }
    actor.sprite.anims.play(`${actor.sprite.texture.key}-${actor.facing}`, true);
  }

  /** Each recruited quest pet retraces the path of the player or pet directly ahead. */
  private followPetChain(actor: Actor, dt: number): void {
    const ids = store.followedPets();
    const index = ids.indexOf(actor.id as PetId);
    let leaderId = "player";
    let leader: { x: number; y: number } = this.player;
    for (let i = index - 1; i >= 0; i -= 1) {
      const ahead = this.actors.find((item) => item.id === ids[i] && item.sprite.active);
      if (ahead) {
        leaderId = ahead.id;
        leader = ahead.sprite;
        break;
      }
    }

    let chain = actor.chain;
    if (!chain || chain.leader !== leaderId || Math.hypot(leader.x - chain.head.x, leader.y - chain.head.y) > 700) {
      chain = {
        leader: leaderId,
        path: [{ x: leader.x, y: leader.y }],
        head: { x: leader.x, y: leader.y },
        walking: false,
        stuck: 0,
      };
      actor.chain = chain;
    }

    const movedByLeader = Math.hypot(leader.x - chain.head.x, leader.y - chain.head.y);
    if (movedByLeader > 0.01) {
      const path = chain.path;
      const last = path[path.length - 1];
      if (!last) {
        path.push({ x: leader.x, y: leader.y });
      } else if (path.length >= 2) {
        const prev = path[path.length - 2];
        const ax = last.x - prev.x;
        const ay = last.y - prev.y;
        const bx = leader.x - last.x;
        const by = leader.y - last.y;
        const la = Math.hypot(ax, ay);
        const lb = Math.hypot(bx, by);
        const straight = la > 0 && lb > 0 && (ax * bx + ay * by) / (la * lb) > 0.995;
        if (straight) {
          last.x = leader.x;
          last.y = leader.y;
        } else {
          path.push({ x: leader.x, y: leader.y });
        }
      } else {
        path.push({ x: leader.x, y: leader.y });
      }
      chain.head = { x: leader.x, y: leader.y };
    }

    const idle = () => {
      actor.sprite.anims.stop();
      chain!.walking = false;
      actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, actor.facing));
      actor.sprite.setDepth(actor.sprite.y);
    };

    if (actor.paused) {
      if (actor.sprite.anims.isPlaying) actor.sprite.anims.stop();
      actor.sprite.setDepth(actor.sprite.y);
      return;
    }
    if (this.time.now < this.partySettleUntil) {
      const moved = this.trail.length > 1 && Math.hypot(this.player.x - this.trail[0].x, this.player.y - this.trail[0].y) > 18;
      if (!moved) {
        actor.sprite.setDepth(actor.sprite.y);
        return;
      }
      this.partySettleUntil = 0;
    }

    const unit = this.illustratedRoom() ? 1 : 0.45;
    const gap = (index === 0 ? 165 : 150) * unit;
    const pathLength = () => {
      let length = 0;
      let x = actor.sprite.x;
      let y = actor.sprite.y;
      for (const point of chain!.path) {
        length += Math.hypot(point.x - x, point.y - y);
        x = point.x;
        y = point.y;
      }
      return length;
    };

    const excess = pathLength() - gap;
    if (excess > 1500 * Math.max(unit, 0.6)) {
      this.recoverChainPet(actor);
      return;
    }
    if (!chain.walking && excess <= 14 * unit) {
      if (actor.sprite.anims.isPlaying) idle();
      actor.sprite.setDepth(actor.sprite.y);
      return;
    }
    if (excess <= 0.5) {
      if (chain.walking || actor.sprite.anims.isPlaying) idle();
      actor.sprite.setDepth(actor.sprite.y);
      return;
    }

    const base = this.zone.speed ?? 92;
    const leaderSpeed = dt > 0 ? movedByLeader / dt : 0;
    const speed = Math.min(base * 4, Math.max(base * 1.1, leaderSpeed * 1.1) + Math.max(0, excess - 16) * 3);
    let remaining = Math.min(excess, speed * dt);
    const startX = actor.sprite.x;
    const startY = actor.sprite.y;
    let blocked = false;

    while (remaining > 0.01 && chain.path.length > 0) {
      const point = chain.path[0];
      const dx = point.x - actor.sprite.x;
      const dy = point.y - actor.sprite.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.5) {
        if (chain.path.length === 1) break;
        chain.path.shift();
        continue;
      }
      const travel = Math.min(remaining, dist);
      const nx = actor.sprite.x + (dx / dist) * travel;
      const ny = actor.sprite.y + (dy / dist) * travel;
      if (!this.followerTerrainBlocked(actor, nx, ny)) {
        actor.sprite.x = nx;
        actor.sprite.y = ny;
      } else if (!this.followerTerrainBlocked(actor, nx, actor.sprite.y)) {
        actor.sprite.x = nx;
      } else if (!this.followerTerrainBlocked(actor, actor.sprite.x, ny)) {
        actor.sprite.y = ny;
      } else {
        blocked = true;
        break;
      }
      remaining -= travel;
      if (travel >= dist - 0.01 && chain.path.length > 1) chain.path.shift();
    }

    const mx = actor.sprite.x - startX;
    const my = actor.sprite.y - startY;
    const actual = Math.hypot(mx, my);
    if (blocked || actual < 0.05) chain.stuck += dt;
    else chain.stuck = 0;
    if (chain.stuck > 0.65) {
      this.recoverChainPet(actor);
      return;
    }

    actor.sprite.setDepth(actor.sprite.y);
    if (actual < 0.05) {
      idle();
      return;
    }
    // Keep the current facing on near-diagonal movement to avoid flickering.
    let facing = actor.facing;
    const ax = Math.abs(mx);
    const ay = Math.abs(my);
    const horizontal = facing === "left" || facing === "right";
    if (horizontal ? ax >= ay * 0.8 : ax > ay * 1.25) facing = mx < 0 ? "left" : "right";
    else facing = my < 0 ? "up" : "down";
    actor.facing = facing;

    if (pathLength() - gap <= 0.5 && movedByLeader < 0.01) {
      idle();
      return;
    }
    chain.walking = true;
    actor.sprite.anims.play(`${actor.sprite.texture.key}-${facing}`, true);
  }

  /** Keep several recruited pets visually separated when entering a zone. */
  private spreadPetArrivalSpot(id: string, index: number, reserved: Array<{ x: number; y: number }>): { x: number; y: number } | null {
    const { char, kind } = this.followerChar(id);
    const unit = this.illustratedRoom() ? 1 : 0.45;
    const directions: Array<[number, number]> = [[-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1]];
    if (this.zone.id !== "street") directions.push([-1, -1], [1, -1], [0, -1]);
    let best: { x: number; y: number } | null = null;
    let bestScore = Infinity;
    const previous = reserved[reserved.length - 1] ?? this.player;
    const target = (index === 0 ? 165 : 150) * unit;
    for (let radius = 80 * unit; radius <= (200 + index * 160) * unit; radius += 20 * unit) {
      for (const [dx, dy] of directions) {
        const len = Math.hypot(dx, dy);
        const spot = this.clampPoint({ x: this.player.x + (dx / len) * radius, y: this.player.y + (dy / len) * radius });
        if (reserved.some((other) => Math.hypot(other.x - spot.x, other.y - spot.y) < (120 * unit))) continue;
        if (!this.followerSpotClear(spot.x, spot.y, char, kind, reserved)) continue;
        const score = Math.abs(Math.hypot(previous.x - spot.x, previous.y - spot.y) - target);
        if (score < bestScore && this.playerPathClear(spot.x, spot.y)) {
          best = spot;
          bestScore = score;
        }
      }
      if (best && bestScore < 25 * unit) break;
    }
    return best;
  }

  private recoverChainPet(actor: Actor): void {
    const ids = store.followedPets();
    const index = Math.max(0, ids.indexOf(actor.id as PetId));
    const reserved: Array<{ x: number; y: number }> = [{ x: this.player.x, y: this.player.y }];
    ids.forEach((id) => {
      if (id === actor.id) return;
      const peer = this.actors.find((item) => item.id === id);
      if (peer?.sprite.active) reserved.push({ x: peer.sprite.x, y: peer.sprite.y });
    });
    const spot = this.spreadPetArrivalSpot(actor.id, index, reserved) ?? this.followerArrivalSpot(actor.id, index, reserved);
    actor.sprite.setPosition(spot.x, spot.y);
    actor.homeX = spot.x;
    actor.homeY = spot.y;
    actor.sprite.setDepth(spot.y);
    actor.sprite.anims.stop();
    actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, actor.facing));
    delete actor.chain;
  }

  private async maybeStreetIntro(): Promise<void> {
    if (this.zone.id !== "street" || store.hasFlag("introSeen") || this.storyBusy) return;
    this.storyBusy = true;
    store.setFlag("introSeen");
    store.setUiLock(true);
    const { w, h } = zoneSize(this.zone);
    const arrival = this.streetIntroStart(w, h);
    this.player.setPosition(arrival.x, arrival.y);
    this.facing = "left";
    this.player.setFrame(this.idleFrame("player", "left"));
    this.frameStreetIntro(arrival.x, arrival.y, w, h);
    store.setPosition(this.zone.id, this.player.x, this.player.y);
    await this.waitIntroWalk(this.streetIntroStop(arrival.x, arrival.y));
    const lines = storyLines.streetIntro[store.data.lang].map((line) => ({
      ...line,
      text: line.text.replaceAll("Nyx", store.data.nyxName),
    }));
    await this.say(lines);
    store.setUiLock(true);
    await this.waitOverlay("phone", "phone:done", {
      text: store.data.lang === "es" ? `${store.data.nyxName}: Estoy contigo. No dejes que nadie te convenza de apagarme.` : `${store.data.nyxName}: I'm with you. Don't let anyone convince you to turn me off.`,
    });
    this.releaseShot();
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.applyStreetCamera();
    store.setUiLock(false);
    this.storyBusy = false;
  }

  /** Rightmost clear sidewalk spot beside Capitol, just past the camera's right edge. */
  private streetIntroStart(width: number, height: number): { x: number; y: number } {
    const y = 1200;
    for (let x = 4520; x >= 4360; x -= 4) {
      if (!this.blocked(x, y, null)) return { x, y };
    }
    return this.safeSpawn(4480, y, width, height);
  }

  private streetIntroStop(startX: number, y: number): number {
    let stopX = 4288;
    while (stopX < startX && this.blocked(stopX, y, null)) stopX += 4;
    return Math.min(stopX, startX - 160);
  }

  private frameStreetIntro(playerX: number, playerY: number, _width: number, _height: number): void {
    const center = () => {
      const zoom = this.cameras.main.zoom || 0.5;
      return { x: playerX - 120 - this.scale.width / zoom / 2, y: playerY - (this.scale.height / zoom) * 0.08 };
    };
    this.shot = { fitWidth: 0, center };
    this.cameras.main.stopFollow();
    const { x, y } = center();
    this.cameras.main.centerOn(x, y);
  }

  private waitIntroWalk(stopX: number): Promise<void> {
    this.introStopX = stopX;
    this.introWalking = true;
    return new Promise((resolve) => {
      this.introWalkResolve = resolve;
    });
  }

  private stepIntroWalk(delta: number): void {
    const speed = Math.min(this.zone.speed ?? 92, 150);
    const nextX = this.player.x - speed * (delta / 1000);
    this.facing = "left";
    this.player.anims.play("player-left", true);
    this.player.setDepth(this.player.y);
    if (nextX <= this.introStopX || this.blocked(nextX, this.player.y, null)) {
      if (!this.blocked(this.introStopX, this.player.y, null) && this.player.x > this.introStopX) {
        this.player.x = this.introStopX;
      }
      this.finishIntroWalk();
      return;
    }
    this.player.x = nextX;
  }

  private finishIntroWalk(): void {
    this.stopIntroWalk();
    const resolve = this.introWalkResolve;
    this.introWalkResolve = null;
    resolve?.();
  }

  private stopIntroWalk(): void {
    if (!this.introWalking) return;
    this.introWalking = false;
    this.facing = "left";
    this.player.anims.stop();
    this.player.setFrame(this.idleFrame("player", "left"));
    store.setPosition(this.zone.id, this.player.x, this.player.y);
  }

  private async afterZone(zone: ZoneId): Promise<void> {
    if (zone === "apartment" && store.data.following) await this.deliverFollower();
    if (zone === "street") {
      await this.maybeStreetIntro();
      if (this.fourPetsHome() && !store.hasFlag("rescuerNamed")) await this.meetRescuer();
      else {
        await this.ensureRescuerName();
        await this.continueRescuerStory();
      }
    }
    if (zone === "mami" && store.dateReady() && store.hasFlag("dinnerAsked") && !store.hasFlag("dinnerDone")) {
      await this.runDinner();
    }
    if (zone === "dream") {
      await this.resumeUninstallIfNeeded();
    }
    if (zone === "apartment") {
      await this.resumeUninstallIfNeeded();
      await this.ensureRescuerName();
      await this.continueRescuerStory();
      await this.settleRescueHome();
      await this.dreamBriefing();
      await this.returnToHugo();
    }
    await this.maybeInvite();
  }

  private deliveringFollowers = false;

  private async deliverFollower(): Promise<void> {
    if (this.deliveringFollowers) return;
    this.deliveringFollowers = true;
    try {
      const pets = store.followedPets();
      if (pets.length > 1) await this.deliverMultipleFollowers(pets);
      else await this.deliverSingleFollower();
    } finally {
      this.deliveringFollowers = false;
    }
  }

  private async deliverMultipleFollowers(pets: PetId[]): Promise<void> {
    const lang = store.data.lang;
    const pending = pets.filter((pet) => !store.hasFlag(`home_${pet}`) && !store.data.pets.includes(pet));
    // Persist the whole delivery together so reloading cannot lose or duplicate a pet.
    store.deliverAllFollowedPets(pets);
    if (pending.length) this.playSfx("sfx_quest_complete", 0.5);
    for (const pet of pending) {
      const name = petCopy[lang][pet].name;
      await this.say(
        storyLines.delivered[lang].map((entry) => ({
          ...entry,
          text: lang === "es"
            ? `${name} ya está en casa. Gracias por volver con cuidado.`
            : `${name} is home again. Thank you for coming back gently.`,
        })),
      );
    }
    if (ACT1_PETS.every((id) => store.hasFlag(`home_${id}`)) && !store.hasFlag("therapyDone")) {
      await this.say(storyLines.therapy[store.data.lang]);
      store.setFlag("therapyDone");
      this.grant("psychologist");
    }
    this.loadZone("apartment", this.player.x, this.player.y, false);
  }

  private async deliverSingleFollower(): Promise<void> {
    const pet = store.data.following;
    if (!pet) return;
    store.setFollowing(null);
    store.setFlag(`home_${pet}`);
    store.rescuePet(pet);
    this.playSfx("sfx_quest_complete", 0.5);
    await this.say(storyLines.delivered[store.data.lang]);
    if (ACT1_PETS.every((id) => store.hasFlag(`home_${id}`)) && !store.hasFlag("therapyDone")) {
      await this.say(storyLines.therapy[store.data.lang]);
      store.setFlag("therapyDone");
      this.grant("psychologist");
    }
    this.loadZone("apartment", this.player.x, this.player.y, false);
  }

  private escapeTask: Promise<void> | null = null;

  private maybeEscape(): Promise<void> {
    if (this.escapeTask) return this.escapeTask;
    this.escapeTask = this.runEscape().finally(() => {
      this.escapeTask = null;
    });
    return this.escapeTask;
  }

  private async runEscape(): Promise<void> {
    if (this.zone.id !== "apartment" || !store.hasFlag("hugoTalked")) return;
    if (store.hasFlag("escaped")) return;
    await this.playFireworks();
    store.setFlag("escaped");
  }

  private boltHomePets(): void {
    const bolting = this.actors.filter((actor) => ACT1_PETS.includes(actor.id as PetId));
    bolting.forEach((actor) => {
      actor.paused = true;
      this.tweens.add({
        targets: actor.sprite,
        x: 768,
        y: 980,
        duration: 700,
        onComplete: () => {
          if (actor.sprite.active) actor.sprite.destroy();
        },
      });
    });
    this.actors = this.actors.filter((actor) => !ACT1_PETS.includes(actor.id as PetId));
  }

  private playFireworks(): Promise<void> {
    store.setUiLock(true);
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(853, 300, 420, "Sine.easeInOut");
    if (this.bgm && !store.data.muted) {
      this.tweens.killTweensOf(this.bgm);
      this.tweens.add({ targets: this.bgm, volume: 0.1, duration: 180 });
    }
    this.reactWorried(["hugo", "amelia"]);
    if (!this.anims.exists("fx_fireworks")) {
      this.anims.create({
        key: "fx_fireworks",
        frames: this.anims.generateFrameNumbers("fx_fireworks", { start: 0, end: 7 }),
        frameRate: 8,
        repeat: 2,
      });
    }
    const maskShape = this.make.graphics({ x: 0, y: 0 });
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(708, 148, 292, 104);
    const mask = maskShape.createGeometryMask();
    const whistleMs = 1550;
    const spots = [
      { x: 790, y: 196, scale: 1.35, delay: 180 },
      { x: 868, y: 178, scale: 1.55, delay: 980 },
      { x: 940, y: 200, scale: 1.3, delay: 1780 },
    ];
    const sprites = spots.map((spot) => {
      const sprite = this.add.sprite(spot.x, spot.y, "fx_fireworks", 0).setDepth(9).setScale(spot.scale).setVisible(false);
      sprite.setMask(mask);
      return sprite;
    });
    const sparks = spots.map((spot) => {
      const spark = this.add.sprite(spot.x, 246, "fx_fireworks", 0).setDepth(9).setScale(0.28).setVisible(false);
      spark.setMask(mask);
      return spark;
    });
    return new Promise((resolve) => {
      spots.forEach((spot, index) => {
        this.time.delayedCall(spot.delay, () => {
          const spark = sparks[index];
          spark.setVisible(true);
          this.playSfx("sfx_firework_rocket", 1);
          this.tweens.add({
            targets: spark,
            y: spot.y,
            duration: whistleMs,
            ease: "Sine.easeIn",
          });
        });
        this.time.delayedCall(spot.delay + whistleMs, () => {
          sparks[index].setVisible(false);
          const sprite = sprites[index];
          sprite.setVisible(true);
          sprite.play("fx_fireworks");
          this.playSfx("sfx_firework_boom", 1);
          if (index === 0) this.boltHomePets();
        });
      });
      const lastBurstEnds = spots[spots.length - 1].delay + whistleMs + 3000;
      this.time.delayedCall(lastBurstEnds, () => {
        sprites.forEach((sprite) => sprite.destroy());
        sparks.forEach((spark) => spark.destroy());
        maskShape.destroy();
        cam.startFollow(this.player, true, 0.12, 0.12);
        ["hugo", "amelia"].forEach((id) => {
          const actor = this.actors.find((item) => item.id === id);
          if (actor) actor.paused = false;
        });
        if (this.bgm && !store.data.muted) {
          this.tweens.killTweensOf(this.bgm);
          this.tweens.add({ targets: this.bgm, volume: 0.38, duration: 280 });
        }
        store.setUiLock(false);
        resolve();
      });
    });
  }

  private reactWorried(ids: string[]): void {
    ids.forEach((id) => {
      const actor = this.actors.find((item) => item.id === id);
      if (!actor) return;
      actor.paused = true;
      actor.facing = "up";
      actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, "up"));
      this.tweens.add({
        targets: actor.sprite,
        y: actor.sprite.y - 4,
        duration: 140,
        yoyo: true,
        repeat: 5,
      });
    });
  }

  private petsStillMissing(): boolean {
    return ACT1_PETS.some((id) => !store.hasFlag(`home_${id}`) && !store.data.pets.includes(id));
  }

  private fourPetsHome(): boolean {
    return ACT1_PETS.every((id) => store.hasFlag(`home_${id}`) || store.data.pets.includes(id));
  }

  private async handGear(): Promise<void> {
    if (store.data.hasGear) return;
    await this.say(storyLines.gear[store.data.lang]);
    store.giveGear();
    store.setFlag("hugo");
    this.playSfx("sfx_shigerugear_ping", 0.6);
    bus.emit("toast", { title: t(store.data.lang, "toastGear"), body: "ShigeruGear" });
    // First receive only: auto-open guided tour (existing saves with Gear never emit this).
    if (!store.hasFlag("gearTourDone")) bus.emit("gear", { tour: true });
  }

  private emitAgentPopup(
    agent: "sentinell" | "ataraxia" | "aura" | "kaikei",
    flag: string,
    lines: { toast: string; tip: string },
  ): void {
    if (!store.data.hasGear || store.hasFlag(flag)) return;
    bus.emit("agent-popup", { agent, flag, toast: lines.toast, tip: lines.tip });
  }

  private async talkAmelia(): Promise<void> {
    const lang = store.data.lang;
    if (store.hasFlag("hugoTalked") && !store.hasFlag("escaped")) {
      await this.maybeEscape();
    }
    if (store.hasFlag("escaped")) {
      if (!store.hasItem("bone")) {
        await this.say(storyLines.escapeAmelia[lang]);
        store.setFlag("ameliaEscapeTalked");
        await this.giveRedBall();
        return;
      }
      if (!store.hasFlag("ameliaEscapeTalked")) store.setFlag("ameliaEscapeTalked");
      if (this.petsStillMissing()) {
        await this.say(storyLines.ameliaConcern[lang]);
        return;
      }
    }
    if (!store.hasFlag("ameliaTalked")) {
      await this.say(storyLines.ameliaTalk[lang]);
      const choice = await this.ask(
        lang === "es" ? { a: "Gracias por recibirme.", b: "Solo necesito un momento de calma." } : { a: "Thank you for welcoming me.", b: "I just need a quiet moment." },
        "amelia",
        "amelia_warm",
        lang === "es" ? "¿Cómo quieres quedarte un rato?" : "How would you like to stay a while?",
      );
      await this.say(choice === "b" ? storyLines.ameliaChoiceB[lang] : storyLines.ameliaChoiceA[lang]);
      store.setFlag("ameliaTalked");
      this.grant("identity");
      return;
    }
    await this.say(dialogues.amelia[lang]);
  }

  private async giveRedBall(): Promise<void> {
    if (!store.hasFlag("escaped") || store.hasItem("bone")) return;
    store.addItem("bone");
    await this.presentItem("bone");
  }

  private rugOpen(): boolean {
    return this.allParkPetsRescued() || store.hasFlag("cheekKissDone") || store.hasFlag("seeHugoAgain") || store.hasFlag("returnedWithChispita") || store.hasFlag("dreamEntered") || store.hasFlag("hypnosisDone");
  }

  private dreamGiftsOpen(): boolean {
    return this.rugOpen() || store.data.finaleSeen;
  }

  private hasDreamItems(): boolean {
    return store.hasItem("vinyl") && store.hasItem("arrow") && store.hasItem("usb");
  }

  private dreamBriefingDue(): boolean {
    if (store.hasFlag("dreamBriefed") || store.hasFlag("hypnosisDone") || store.hasFlag("dreamEntered") || store.data.finaleSeen) return false;
    return store.hasFlag("cheekKissDone") || store.hasFlag("seeHugoAgain") || store.hasFlag("returnedWithChispita");
  }

  private async dreamBriefing(): Promise<void> {
    if (!this.dreamBriefingDue() || this.storyBusy) return;
    this.storyBusy = true;
    const lang = store.data.lang;
    await this.say(storyLines.dreamBriefing[lang]);
    const choice = await this.ask(
      lang === "es"
        ? { explore: "Quiero conocer el Mundo Onírico primero.", items: "Prefiero buscar los objetos primero." }
        : { explore: "I want to meet the Dreamworld first.", items: "I would rather look for the items first." },
      "hugo",
      "hugo",
      lang === "es" ? "¿Qué prefieres hacer?" : "What would you rather do?",
    );
    store.setFlag("dreamBriefed");
    if (choice === "items") {
      store.setFlag("dreamItemsFirst");
      await this.say(storyLines.dreamItemsFirst[lang]);
    } else {
      store.setFlag("dreamExploreFirst");
      await this.say(storyLines.dreamExploreFirst[lang]);
    }
    this.storyBusy = false;
  }

  private usbReady(): boolean {
    return this.dreamGiftsOpen();
  }

  private async giveDreamDisc(): Promise<void> {
    if (!this.dreamGiftsOpen() || store.hasItem("vinyl") || store.data.pets.includes("axolux")) return;
    await this.say(storyLines.daxDisc[store.data.lang]);
    if (store.addItem("vinyl")) await this.presentItem("vinyl");
  }

  private async giveDreamArrow(): Promise<void> {
    if (!this.dreamGiftsOpen() || store.hasItem("arrow") || store.data.pets.includes("noctis")) return;
    await this.say(storyLines.dashArrow[store.data.lang]);
    if (store.addItem("arrow")) await this.presentItem("arrow");
  }

  private async giveUsbFromOrsy(): Promise<void> {
    if (!this.usbReady() || store.hasItem("usb") || store.data.pets.includes("byte")) return;
    await this.say(storyLines.orsyUsb[store.data.lang]);
    if (store.addItem("usb")) await this.presentItem("usb");
  }

  private async giveLaserFromNeih(): Promise<void> {
    if (!store.hasFlag("escaped") || store.hasItem("laser")) return;
    await this.say(storyLines.neihLaser[store.data.lang]);
    store.addItem("laser");
    await this.presentItem("laser");
  }

  private presentItem(id: ItemId): Promise<void> {
    store.setUiLock(true);
    this.playSfx("sfx_quest_complete", 0.45);
    return new Promise((resolve) => {
      const off = bus.on("item-reveal:done", () => {
        off();
        store.setUiLock(false);
        resolve();
      });
      bus.emit("item-reveal", { id, name: itemCopy[store.data.lang][id].name });
    });
  }

  private async meetRescuer(): Promise<void> {
    if (store.hasFlag("rescuerNamed") || this.storyBusy) return;
    this.storyBusy = true;
    store.setUiLock(true);
    await this.playChispitaArrival();
    store.setFlag("rescuerMet");
    store.setUiLock(false);
    await this.say(storyLines.rescuerMeet[store.data.lang]);
    const name = await this.askRescuerName();
    store.setRescuerName(name);
    store.setFlag("rescuerNamed");
    await this.say([rescuerNamedLine(store.data.lang, store.data.rescuerName)]);
    await this.talkAfterIntroduction();
    this.storyBusy = false;
    const facing = this.facing;
    this.loadZone("street", this.player.x, this.player.y, false);
    this.facing = facing;
    this.player.setFrame(this.idleFrame("player", facing));
    this.trail = [{ x: this.player.x, y: this.player.y, t: this.time.now, facing }];
    const girl = this.actors.find((actor) => actor.id === "rescuer");
    if (girl) {
      const slot = this.followerSpawn(store.followedPets().length, "rescuer");
      girl.sprite.setPosition(slot.x, slot.y);
    }
  }

  private needsRescuerName(): boolean {
    return (store.hasFlag("rescuerNamed") || store.hasFlag("rescuerMet")) && !store.hasFlag("rescuerNamedByPlayer");
  }

  private async ensureRescuerName(): Promise<void> {
    if (!this.needsRescuerName() || this.storyBusy) return;
    this.storyBusy = true;
    await this.say([
      {
        speaker: "rescuer",
        portrait: "rescuer_friendly",
        text: store.data.lang === "es" ? "Hola, me llamo..." : "Hi, my name is...",
      },
    ]);
    const name = await this.askRescuerName();
    store.setRescuerName(name);
    store.setFlag("rescuerNamed");
    await this.say([rescuerNamedLine(store.data.lang, store.data.rescuerName)]);
    this.storyBusy = false;
  }

  private async askRescuerName(): Promise<string> {
    while (true) {
      store.setUiLock(true);
      const chosen = await new Promise<string>((resolve) => {
        const off = bus.on("rescuer-name:done", (payload) => {
          off();
          store.setUiLock(false);
          resolve(String(payload ?? ""));
        });
        bus.emit("rescuer-name");
      });
      const cleaned = chosen.replace(/\s+/g, " ").trim();
      if (cleaned) return cleaned;
    }
  }

  private storyText(lines: DialogueLine[]): DialogueLine[] {
    const rescuer = store.data.rescuerName;
    const player = store.data.playerName || (store.data.lang === "es" ? "tú" : "you");
    return lines.map((entry) => ({ ...entry, text: entry.text.replaceAll("{rescuer}", rescuer).replaceAll("{player}", player) }));
  }

  private async continueRescuerStory(): Promise<void> {
    if (this.storyBusy || this.storyAlreadyPastRescue()) return;
    if (this.zone.id !== "street" && this.zone.id !== "apartment") return;
    if (store.hasFlag("rescuerNamed") && !store.hasFlag("nyxIgnored")) {
      this.storyBusy = true;
      await this.talkAfterIntroduction();
      this.storyBusy = false;
    }
    if (this.allParkPetsRescued() && !store.hasFlag("cheekKissDone")) await this.thankWithKiss();
  }

  private async talkAfterIntroduction(): Promise<void> {
    if (store.hasFlag("nyxIgnored")) return;
    const lang = store.data.lang;
    const ai = store.data.nyxName;
    await this.say(this.storyText(storyLines.rescuerBond[lang]));
    // Sentinell soft-blocks the jealousy interruption (flavor only; Nyx lines stay).
    this.emitAgentPopup("sentinell", "agentPopup_sentinell", agentPopupLines(lang, "sentinell_block"));
    await this.say(this.storyText(storyLines.nyxJealous[lang]));
    let talked = false;
    while (true) {
      const choice = await this.ask(
        talked
          ? lang === "es"
            ? { talk: `Seguir hablando con ${ai}`, ignore: "Seguir con el rescate" }
            : { talk: `Keep talking with ${ai}`, ignore: "Continue the rescue" }
          : lang === "es"
            ? { talk: `Hablar con ${ai}`, ignore: `Ignorar a ${ai}` }
            : { talk: `Talk to ${ai}`, ignore: `Ignore ${ai}` },
        "nyx",
        "nyx",
        lang === "es" ? `${ai}: ¿Vas a contestarme?` : `${ai}: Are you going to answer me?`,
      );
      if (choice === "ignore") break;
      talked = true;
      await this.say(this.storyText(storyLines.nyxLove[lang]));
    }
    const closing = talked
      ? storyLines.nyxAfterTalk[lang]
      : store.hasFlag("rescued_chispita")
        ? storyLines.nyxIgnoredLater[lang]
        : storyLines.nyxIgnored[lang];
    await this.say(this.storyText(closing));
    store.setFlag("nyxIgnored");
  }

  private async thankWithKiss(): Promise<void> {
    if (store.hasFlag("cheekKissDone") || this.storyAlreadyPastRescue()) return;
    this.storyBusy = true;
    const lang = store.data.lang;
    await this.say(this.storyText(storyLines.cheekKiss[lang]));
    await this.playCheekKiss();
    await this.say(this.storyText(storyLines.nyxAngryKiss[lang]));
    store.setFlag("cheekKissDone");
    store.setFlag("seeHugoAgain");
    this.storyBusy = false;
  }

  private async playCheekKiss(): Promise<void> {
    const girl = this.actors.find((actor) => actor.id === "rescuer");
    const scale = this.scaleFor("player");
    const girlOnLeft = Boolean(girl && girl.sprite.x < this.player.x);
    const kiss = this.add
      .sprite(this.player.x + (girlOnLeft ? -28 : 28) * scale, this.player.y, "cheek_kiss", 0)
      .setOrigin(0.5, FEET_ORIGIN)
      .setScale(scale)
      .setFlipX(girlOnLeft)
      .setDepth(this.player.y + 4);
    this.player.setVisible(false);
    girl?.sprite.setVisible(false);
    for (let frame = 0; frame < 4; frame += 1) {
      kiss.setFrame(frame);
      await new Promise((resolve) => this.time.delayedCall(280, resolve));
    }
    kiss.destroy();
    this.player.setVisible(true);
    girl?.sprite.setVisible(true);
  }

  private async settleRescueHome(): Promise<void> {
    if ((!store.hasFlag("cheekKissDone") && !store.hasFlag("seeHugoAgain")) || store.hasFlag("returnedWithChispita")) return;
    store.setFlag("returnedWithChispita");
  }

  private async returnToHugo(): Promise<void> {
    if (!store.dateComplete() || store.hasFlag("hugoDateTalk") || store.data.finaleSeen || this.storyBusy) return;
    this.storyBusy = true;
    await this.say(this.storyText(storyLines.hugoAgain[store.data.lang]));
    store.setFlag("hugoDateTalk");
    store.setFlag("raveInvited");
    this.storyBusy = false;
  }

  /** Girl and Chispita walk in, a car honks, and Chispita runs into the park. */
  private async playChispitaArrival(): Promise<void> {
    const sidewalkY = this.player.y;
    const girlX = this.player.x + 230;
    const pupX = girlX + 168;
    const startX = this.player.x + 470;
    this.spawnActor("rescuer", "chica_rescatista", startX, sidewalkY, "npc", 0);
    this.spawnActor("chispita", "chispita", startX + 168, sidewalkY + 6, "pet", 0);
    const girl = this.actors.find((actor) => actor.id === "rescuer");
    const pup = this.actors.find((actor) => actor.id === "chispita");
    if (!girl || !pup) return;
    girl.paused = true;
    pup.paused = true;
    this.cameras.main.stopFollow();
    this.cameras.main.centerOn(this.player.x + 90, sidewalkY + 150);
    // Player, girl and Chispita span roughly -50..+470 from the player.
    this.setShot(640, { x: this.player.x + 210, y: sidewalkY + 150 }, { x: this.player.x + 90, y: sidewalkY + 150 });
    await Promise.all([
      this.walkSceneActor(girl, girlX, sidewalkY, 150),
      this.walkSceneActor(pup, pupX, sidewalkY + 6, 150),
    ]);
    girl.sprite.setFrame(this.idleFrame("chica_rescatista", "left"));
    pup.sprite.setFrame(this.idleFrame("chispita", "left"));
    await this.driveHonkingCar();
    await this.scareChispita(pup);
    girl.facing = "left";
    girl.sprite.setFrame(this.idleFrame("chica_rescatista", "left"));
    this.releaseShot();
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.applyStreetCamera();
  }

  private walkSceneActor(actor: Actor, tx: number, ty: number, speed: number): Promise<void> {
    return new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (actor.sprite?.active) {
          actor.sprite.anims.stop();
          actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, actor.facing));
          actor.sprite.setDepth(actor.sprite.y);
        }
        resolve();
      };
      const step = () => {
        if (finished || !actor.sprite?.active) {
          finish();
          return;
        }
        const dx = tx - actor.sprite.x;
        const dy = ty - actor.sprite.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 8) {
          actor.sprite.x = tx;
          actor.sprite.y = ty;
          finish();
          return;
        }
        actor.facing = this.facingFromDelta(actor, dx, dy);
        const travel = Math.min(speed / 60, dist);
        actor.sprite.x += (dx / dist) * travel;
        actor.sprite.y += (dy / dist) * travel;
        if (actor.id === "koda") {
          this.ensureKodaFlyAnims();
          if (actor.sprite.texture.key !== "koda_fly") {
            actor.sprite.setTexture("koda_fly", this.idleFrame("koda_fly", actor.facing));
            actor.sprite.setScale(this.scaleFor("koda"));
          }
          actor.sprite.anims.play(`koda_fly-${actor.facing}`, true);
        } else {
          actor.sprite.anims.play(`${actor.sprite.texture.key}-${actor.facing}`, true);
        }
        actor.sprite.setDepth(actor.sprite.y);
        this.time.delayedCall(16, step);
      };
      step();
      this.time.delayedCall(5000, () => {
        if (!finished && actor.sprite?.active) {
          actor.sprite.setPosition(tx, ty);
        }
        finish();
      });
    });
  }

  private driveHonkingCar(): Promise<void> {
    return new Promise((resolve) => {
      const frameW = 256;
      const frameH = 152;
      const anchorX = 128;
      const anchorY = 144;
      const visibleLength = 208;
      const visibleHeight = 110;
      const playerHeight = adultHeight(this.illustratedRoom());
      const roadTop = 1413;
      const roadBottom = 1683;
      // Target length is 2.65× player height; this road fit keeps the wheels on the asphalt.
      const fitScale = (roadBottom - roadTop - 40) / visibleHeight;
      const scale = Math.min((playerHeight * 2.65) / visibleLength, fitScale);
      const anchorWorldY = roadBottom - 34;

      if (!this.anims.exists("street-car")) {
        this.anims.create({
          key: "street-car",
          frames: this.anims.generateFrameNumbers("street_car", { start: 0, end: 3 }),
          frameRate: 1000 / 120,
          repeat: -1,
        });
      }
      if (!this.anims.exists("street-car-honk")) {
        this.anims.create({
          key: "street-car-honk",
          frames: this.anims.generateFrameNumbers("street_car_honk", { start: 0, end: 3 }),
          frameRate: 1000 / 120,
          repeat: -1,
        });
      }

      const view = this.cameras.main.worldView;
      const reach = (frameW + 112) * scale;
      const startX = Math.min(this.player.x - 980, view.x - reach);
      const endX = Math.max(this.player.x + 980, view.right + reach);
      const rig = this.add.container(startX, anchorWorldY).setDepth(roadBottom + 2);
      const beam = this.add
        .image((228 - anchorX) * scale, (62 - anchorY) * scale, "street_car_beam")
        .setOrigin(0, 0)
        .setScale(scale);
      const car = this.add
        .sprite(0, 0, "street_car", 0)
        .setOrigin(anchorX / frameW, anchorY / frameH)
        .setScale(scale);
      const honk = this.add
        .sprite((235 - anchorX) * scale, (40 - anchorY) * scale, "street_car_honk", 0)
        .setOrigin(0, 0)
        .setScale(scale)
        .setVisible(false);
      rig.add([beam, car, honk]);
      car.play("street-car");

      let honked = false;
      const distance = endX - startX;
      this.tweens.add({
        targets: rig,
        x: endX,
        duration: Math.round((distance / 1960) * 2200),
        ease: "Linear",
        onUpdate: () => {
          if (!honked && rig.x >= this.player.x - 40) {
            honked = true;
            honk.setVisible(true);
            honk.play("street-car-honk");
            this.playSfx("sfx_car_horn", 0.8);
          }
          if (honked && rig.x >= this.player.x + 280) {
            honk.setVisible(false);
            honk.anims.stop();
          }
        },
        onComplete: () => {
          rig.destroy(true);
          resolve();
        },
      });
    });
  }

  private async scareChispita(pup: Actor): Promise<void> {
    if (!this.anims.exists("chispita-scared")) {
      this.anims.create({
        key: "chispita-scared",
        frames: this.anims.generateFrameNumbers("chispita_scared", { start: 0, end: 3 }),
        frameRate: 8,
        repeat: 2,
      });
    }
    pup.sprite.anims.play("chispita-scared");
    this.playSfx("sfx_bark", 0.7);
    await new Promise((resolve) => this.time.delayedCall(700, resolve));
    pup.sprite.setTexture("chispita");
    this.ensureAnims("chispita");
    await this.walkSceneActor(pup, pup.sprite.x + 40, pup.sprite.y + 420, 280);
    pup.sprite.destroy();
    this.actors = this.actors.filter((actor) => actor.id !== "chispita");
  }

  private cageBits: Phaser.GameObjects.Sprite[] = [];

  private cageAnchor(): { x: number; y: number; standX: number; standY: number } {
    const scale = this.zone.mapScale ?? 1;
    return { x: 930 * scale, y: 548 * scale, standX: 900 * scale, standY: 742 * scale };
  }

  private paintCagedBird(): void {
    this.cageBits.forEach((sprite) => sprite.destroy());
    this.cageBits = [];
    const cage = this.cageAnchor();
    const opened = store.hasFlag("rescued_koda");
    const box = this.add.sprite(cage.x, cage.y, "koda_cage", opened ? 1 : 0).setOrigin(0.5, 0).setScale(2.6).setDepth(cage.standY + 8);
    this.cageBits.push(box);
    if (opened) return;
    if (!this.anims.exists("koda-cage-flap")) {
      this.anims.create({
        key: "koda-cage-flap",
        frames: this.anims.generateFrameNumbers("koda_cage_bird", { start: 0, end: 3 }),
        frameRate: 6,
        repeat: -1,
      });
    }
    const bird = this.add.sprite(cage.x, cage.y + 92, "koda_cage_bird", 0).setScale(1.05).setDepth(box.depth - 1);
    bird.play("koda-cage-flap");
    this.cageBits.push(bird);
  }

  private async sayDaxBird(): Promise<void> {
    if (store.hasFlag("daxBird")) return;
    await this.say(storyLines.daxBird[store.data.lang]);
    store.setFlag("daxBird");
  }

  private async giveChispitaPlate(): Promise<void> {
    if (!store.hasFlag("rescuerNamed") || store.hasFlag("rescued_chispita") || store.hasItem("dish")) return;
    await this.say(storyLines.talaPlate[store.data.lang]);
    if (store.addItem("dish")) await this.presentItem("dish");
  }

  private async giveNubeChuru(): Promise<void> {
    if (!store.hasFlag("rescued_chispita") || store.hasFlag("rescued_nube") || store.hasItem("churu")) return;
    await this.say(storyLines.paolaChuru[store.data.lang]);
    if (store.addItem("churu")) await this.presentItem("churu");
  }

  private dinnerStandingSpots(sauloAway: boolean): {
    mami: { x: number; y: number };
    player: { x: number; y: number };
    rescuer: { x: number; y: number };
    dax: { x: number; y: number };
    saulo?: { x: number; y: number };
  } {
    // Open floor around the solid dining table (442–890 × 478–772). Never stand inside it.
    return {
      mami: { x: 380, y: 560 },
      player: { x: 640, y: 830 },
      rescuer: { x: 820, y: 830 },
      dax: { x: 980, y: 650 },
      ...(sauloAway ? {} : { saulo: { x: 360, y: 720 } }),
    };
  }

  private async runDinner(): Promise<void> {
    if (!store.dateReady() || store.hasFlag("dinnerDone") || this.storyBusy) return;
    this.storyBusy = true;
    const sauloAway = store.hasFlag("sauloLaunched");
    try {
      await this.prepareDinnerEntrance(sauloAway);
      store.setUiLock(true);
      const lines = sauloAway ? storyLines.dinnerAway[store.data.lang] : storyLines.dinnerHome[store.data.lang];
      await this.sayDinnerLines(this.storyText(lines));
      await this.ensureDinnerTextures();
      await this.blinkTransition(() => {
        this.showDinnerScene(sauloAway);
      });
      await this.waitOverlay("dinner", "dinner:done");
      await this.blinkTransition(() => {
        this.clearDinnerScene();
        this.placeDinnerStandingCast(sauloAway);
        this.placeDinnerPets(false);
      });
      this.releaseDinnerCast();
      store.setFlag("dinnerDone");
    } finally {
      store.setUiLock(false);
      this.storyBusy = false;
    }
    await this.maybeInvite();
  }

  private async blinkTransition(duringBlack: () => void | Promise<void>): Promise<void> {
    store.setUiLock(true);
    await new Promise<void>((resolve) => {
      let closed = false;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        offClosed();
        offDone();
        resolve();
      };
      const runBlack = () => {
        if (closed) return;
        closed = true;
        // Overlay already painted solid black before eyelids:closed; swap, hold, then open.
        void Promise.resolve(duringBlack())
          .catch(() => undefined)
          .then(() => this.waitMs(520))
          .then(() => bus.emit("eyelids:open"));
      };
      const offClosed = bus.on("eyelids:closed", () => runBlack());
      const offDone = bus.on("eyelids:done", () => finish());
      bus.emit("eyelids", { mode: "blink" });
      this.time.delayedCall(5000, () => {
        runBlack();
        this.time.delayedCall(800, finish);
      });
    });
  }

  private async ensureDinnerTextures(): Promise<void> {
    const keys = [
      "dinner_table",
      "dinner_mami",
      "dinner_dax",
      "dinner_saulo",
      "dinner_player",
      "dinner_girl",
      "dinner_mami_angry",
      "dinner_steam",
      "dinner_chair_far_left",
      "dinner_chair_far_right",
      "dinner_chair_side_left",
      "dinner_chair_side_right",
      "dinner_chair_near_left_seat",
      "dinner_chair_near_right_seat",
      "dinner_chair_near_left_back",
      "dinner_chair_near_right_back",
    ];
    if (keys.every((key) => this.textures.exists(key))) return;
    await new Promise<void>((resolve) => {
      this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
      keys.forEach((key) => {
        if (this.textures.exists(key)) return;
        if (key.startsWith("dinner_chair") || key === "dinner_table") {
          /* already registered in BootScene — nothing to reload */
        }
      });
      if (this.load.isLoading()) this.load.start();
      else resolve();
    });
  }

  private async prepareDinnerEntrance(sauloAway: boolean): Promise<void> {
    const spots = this.dinnerStandingSpots(sauloAway);
    this.clearPetsFromDinnerEntrance();
    this.cameras.main.stopFollow();
    this.cameras.main.centerOn(700, 780);
    // Standing cast spans Saulo (x 360) to Dax (x 980).
    this.setShot(720, { x: 670, y: 700 }, { x: 700, y: 780 });

    await this.walkActorOrPlayerToSpot("mami", "mami", spots.mami.x, spots.mami.y, 140);
    if (this.actors.some((actor) => actor.id === "rescuer") || store.hasFlag("rescuerNamed")) {
      await this.walkActorOrPlayerToSpot("rescuer", "chica_rescatista", spots.rescuer.x, spots.rescuer.y, 150);
    }
    await this.walkPlayerAlong(this.dinnerRoute(this.player.x, this.player.y, spots.player.x, spots.player.y), 150);

    const door = { x: 778, y: 900 };
    this.ensureDinnerGuest("dax", "dax", door.x + 24, door.y);
    if (!sauloAway) this.ensureDinnerGuest("saulo", "saulo", door.x - 28, door.y);

    const dax = this.actors.find((actor) => actor.id === "dax");
    const saulo = sauloAway ? undefined : this.actors.find((actor) => actor.id === "saulo");
    const walks: Promise<void>[] = [];
    if (dax) {
      dax.paused = true;
      dax.wander = 0;
      dax.sprite.setVisible(true);
      walks.push(
        this.walkActorAlong(dax, this.dinnerRoute(dax.sprite.x, dax.sprite.y, spots.dax.x, spots.dax.y), 165),
      );
    }
    if (saulo && spots.saulo) {
      saulo.paused = true;
      saulo.wander = 0;
      saulo.sprite.setVisible(true);
      walks.push(
        this.walkActorAlong(saulo, this.dinnerRoute(saulo.sprite.x, saulo.sprite.y, spots.saulo.x, spots.saulo.y), 165),
      );
    }
    await Promise.all(walks);
    this.placeDinnerStandingCast(sauloAway);
  }

  private clearPetsFromDinnerEntrance(): void {
    this.placeDinnerPets(false);
  }

  /** Keep the pets that are already in the house around the table, on open floor. */
  private placeDinnerPets(seated: boolean): void {
    const spots: Array<{ x: number; y: number; facing: Dir }> = seated
      ? [
          { x: 450, y: 940, facing: "up" },
          { x: 910, y: 477, facing: "down" },
          { x: 915, y: 940, facing: "up" },
          { x: 460, y: 477, facing: "down" },
          { x: 600, y: 955, facing: "up" },
          { x: 345, y: 850, facing: "up" },
        ]
      : [
          { x: 440, y: 940, facing: "up" },
          { x: 935, y: 940, facing: "up" },
          { x: 555, y: 940, facing: "up" },
          { x: 970, y: 805, facing: "up" },
          { x: 320, y: 945, facing: "up" },
          { x: 975, y: 477, facing: "down" },
        ];
    const ids = this.followerIds();
    const pets = this.actors
      .filter((actor) => actor.kind === "pet" && actor.sprite.active && actor.sprite.visible)
      .sort((a, b) => {
        const ai = ids.indexOf(a.id);
        const bi = ids.indexOf(b.id);
        return (ai < 0 ? ids.length : ai) - (bi < 0 ? ids.length : bi);
      });
    const reserved: Array<{ x: number; y: number }> = [];
    const free = (actor: Actor, x: number, y: number) =>
      !this.hitsSolid(x, y, actor.halfW, actor.halfH) &&
      reserved.every((spot) => Math.hypot(spot.x - x, spot.y - y) >= 64);

    pets.forEach((actor) => {
      const index = spots.findIndex((candidate) => free(actor, candidate.x, candidate.y));
      const spot = index >= 0
        ? spots.splice(index, 1)[0]
        : { x: actor.sprite.x, y: actor.sprite.y, facing: actor.facing };
      reserved.push(spot);
      actor.paused = true;
      actor.mode = "idle";
      actor.facing = spot.facing;
      actor.sprite.setPosition(spot.x, spot.y);
      actor.homeX = spot.x;
      actor.homeY = spot.y;
      actor.sprite.anims.stop();
      actor.sprite.setFrame(this.idleFrame(actor.sprite.texture.key, actor.facing));
      this.applyStepBob(actor.sprite, false);
      actor.sprite.setDepth(spot.y);
    });
  }

  private ensureDinnerGuest(id: string, char: string, x: number, y: number): void {
    let actor = this.actors.find((item) => item.id === id);
    if (!actor) {
      this.spawnActor(id, char, x, y, "npc", 0);
      actor = this.actors.find((item) => item.id === id);
    }
    if (!actor) return;
    actor.paused = true;
    actor.wander = 0;
    actor.sprite.setVisible(true);
    actor.sprite.setPosition(x, y);
    actor.homeX = x;
    actor.homeY = y;
    actor.sprite.setDepth(y);
    actor.sprite.setFrame(this.idleFrame(char, "up"));
  }

  private dinnerRoute(fromX: number, fromY: number, toX: number, toY: number): Array<{ x: number; y: number }> {
    const table = { left: 430, right: 900, top: 470, bottom: 780 };
    const inside = (x: number, y: number) => x > table.left && x < table.right && y > table.top && y < table.bottom;
    const southY = 840;
    const path: Array<{ x: number; y: number }> = [];
    if (inside(fromX, fromY)) {
      path.push({ x: fromX < 665 ? table.left - 40 : table.right + 40, y: Math.max(fromY, southY) });
    }
    const start = path[path.length - 1] ?? { x: fromX, y: fromY };
    const crossesTable =
      (start.y < table.bottom && toY < table.bottom && start.y > table.top && toY > table.top &&
        ((start.x < table.left && toX > table.right) || (start.x > table.right && toX < table.left))) ||
      (start.x > table.left && start.x < table.right && toX > table.left && toX < table.right &&
        ((start.y < table.top && toY > table.bottom) || (start.y > table.bottom && toY < table.top))) ||
      inside(toX, toY);
    if (crossesTable || (start.y > table.bottom) !== (toY > table.bottom) || Math.abs(start.x - toX) > 120) {
      if (start.y < southY - 8) path.push({ x: start.x, y: southY });
      if (Math.abs((path[path.length - 1]?.x ?? start.x) - toX) > 8) path.push({ x: toX, y: southY });
    } else if (start.y < table.bottom && toY < table.bottom && Math.abs(start.x - toX) > 40) {
      // Stay on the same side (east/west corridor) — go via south to avoid clipping chairs.
      path.push({ x: start.x, y: southY }, { x: toX, y: southY });
    }
    path.push({ x: toX, y: toY });
    return path.filter((point, index, list) => {
      if (index === 0) return Math.hypot(point.x - fromX, point.y - fromY) > 10;
      const prev = list[index - 1];
      return Math.hypot(point.x - prev.x, point.y - prev.y) > 8;
    });
  }

  private async walkActorAlong(actor: Actor, path: Array<{ x: number; y: number }>, speed: number): Promise<void> {
    for (const point of path) {
      await this.walkSceneActor(actor, point.x, point.y, speed);
    }
  }

  private async walkPlayerAlong(path: Array<{ x: number; y: number }>, speed: number): Promise<void> {
    for (const point of path) {
      await this.walkPlayerTo(point.x, point.y, speed);
    }
  }

  private walkPlayerTo(tx: number, ty: number, speed: number): Promise<void> {
    return new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (this.player?.active) {
          this.player.anims.stop();
          this.player.setFrame(this.idleFrame("player", this.facing));
          this.player.setDepth(this.player.y);
        }
        resolve();
      };
      const step = () => {
        if (finished || !this.player?.active) {
          finish();
          return;
        }
        const dx = tx - this.player.x;
        const dy = ty - this.player.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 8) {
          this.player.x = tx;
          this.player.y = ty;
          finish();
          return;
        }
        this.facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
        const travel = Math.min(speed / 60, dist);
        this.player.x += (dx / dist) * travel;
        this.player.y += (dy / dist) * travel;
        this.player.anims.play(`player-${this.facing}`, true);
        this.player.setDepth(this.player.y);
        this.time.delayedCall(16, step);
      };
      step();
      this.time.delayedCall(5000, () => {
        if (!finished && this.player?.active) {
          this.player.setPosition(tx, ty);
        }
        finish();
      });
    });
  }

  private async walkActorOrPlayerToSpot(
    id: string,
    char: string,
    x: number,
    y: number,
    speed: number,
  ): Promise<void> {
    if (id === "player") {
      await this.walkPlayerAlong(this.dinnerRoute(this.player.x, this.player.y, x, y), speed);
      return;
    }
    let actor = this.actors.find((item) => item.id === id);
    if (!actor && id === "mami") {
      this.spawnActor("mami", "mami", x, y, "npc", 0);
      actor = this.actors.find((item) => item.id === id);
    }
    if (!actor && id === "rescuer") {
      this.spawnActor("rescuer", "chica_rescatista", x, y, "npc", 0);
      actor = this.actors.find((item) => item.id === id);
    }
    if (!actor) return;
    actor.paused = true;
    actor.wander = 0;
    actor.sprite.setVisible(true);
    await this.walkActorAlong(actor, this.dinnerRoute(actor.sprite.x, actor.sprite.y, x, y), speed);
    void char;
  }

  private placeDinnerStandingCast(sauloAway: boolean): void {
    const spots = this.dinnerStandingSpots(sauloAway);
    const place = (id: string, char: string, x: number, y: number, facing: Dir) => {
      const actor = this.actors.find((item) => item.id === id);
      if (!actor) return;
      actor.paused = true;
      actor.wander = 0;
      actor.sprite.setVisible(true);
      actor.sprite.setPosition(x, y);
      actor.homeX = x;
      actor.homeY = y;
      actor.facing = facing;
      actor.sprite.anims.stop();
      actor.sprite.setFrame(this.idleFrame(char, facing));
      actor.sprite.setDepth(y);
    };
    place("mami", "mami", spots.mami.x, spots.mami.y, "right");
    place("rescuer", "chica_rescatista", spots.rescuer.x, spots.rescuer.y, "up");
    place("dax", "dax", spots.dax.x, spots.dax.y, "left");
    if (!sauloAway && spots.saulo) place("saulo", "saulo", spots.saulo.x, spots.saulo.y, "right");
    this.player.setVisible(true);
    this.player.setPosition(spots.player.x, spots.player.y);
    this.facing = "up";
    this.player.anims.stop();
    this.player.setFrame(this.idleFrame("player", "up"));
    this.player.setDepth(spots.player.y);
    store.setPosition("mami", spots.player.x, spots.player.y);
    this.cameras.main.centerOn(700, 720);
  }

  private releaseDinnerCast(): void {
    // Reset companion trail so followers do not cut through the table from pre-dinner path history.
    this.trail = [{ x: this.player.x, y: this.player.y, t: this.time.now, facing: this.facing }];
    const mami = this.actors.find((actor) => actor.id === "mami");
    if (mami) {
      mami.paused = false;
      mami.wander = this.illustratedRoom() ? 64 : 42;
    }
    const girl = this.actors.find((actor) => actor.id === "rescuer");
    if (girl) {
      const gap = this.gapFor("rescuer", 0);
      const slot = this.clearOfPlayer(this.behind(this.player, gap, this.facing), gap);
      const safe =
        slot.x > 430 && slot.x < 900 && slot.y > 470 && slot.y < 780
          ? { x: this.player.x + 80, y: Math.max(this.player.y, 840) }
          : slot;
      girl.sprite.setPosition(safe.x, safe.y);
      girl.homeX = safe.x;
      girl.homeY = safe.y;
      girl.sprite.setDepth(safe.y);
      girl.paused = false;
    }
    this.actors.forEach((actor) => {
      if (actor.kind !== "pet") return;
      actor.paused = false;
    });
    // Dax / Saulo stay paused on open floor so they do not wander into the table.
  }

  private async sayDinnerLines(lines: DialogueLine[]): Promise<void> {
    for (const line of lines) {
      this.faceDinnerSpeaker(line.speaker);
      await this.say([line]);
      store.setUiLock(true);
    }
  }

  private faceDinnerSpeaker(speaker: string): void {
    const speakerActor = speaker === "player" ? null : this.actors.find((item) => item.id === speaker);
    const target =
      speaker === "player"
        ? { x: 700, y: 700 }
        : speakerActor
          ? { x: speakerActor.sprite.x, y: speakerActor.sprite.y }
          : null;
    if (!target) return;
    const lookAt = (sprite: Phaser.GameObjects.Sprite, char: string, x: number, y: number): Dir => {
      const dir = this.faceToward(sprite, x, y);
      sprite.anims.stop();
      sprite.setFrame(this.idleFrame(char, dir));
      return dir;
    };
    this.facing = lookAt(this.player, "player", target.x, target.y);
    (["mami", "dax", "saulo", "rescuer"] as const).forEach((id) => {
      const actor = this.actors.find((item) => item.id === id);
      if (!actor?.sprite.visible) return;
      const char = actor.sprite.texture.key;
      if (actor.id === speaker) {
        actor.facing = lookAt(actor.sprite, char, this.player.x, this.player.y);
      } else {
        actor.facing = lookAt(actor.sprite, char, target.x, target.y);
      }
    });
  }

  private showDinnerScene(sauloAway: boolean): void {
    this.clearDinnerScene();
    this.ensureDinnerAnims();
    this.children.list.forEach((child) => {
      if (!(child instanceof Phaser.GameObjects.Image) && !(child instanceof Phaser.GameObjects.Sprite)) return;
      const key = child.texture.key;
      if (
        key.includes("mami_dining_table") ||
        key.includes("mami_chair") ||
        key.includes("dining_chair") ||
        key.includes("chair")
      ) {
        child.setVisible(false);
        this.dinnerHidden.push(child);
      }
    });
    this.player.setVisible(false);
    this.actors.forEach((actor) => {
      if (actor.kind === "pet") return;
      actor.sprite.setVisible(false);
      this.dinnerHidden.push(actor.sprite);
    });
    this.placeDinnerPets(true);

    const layer = (key: string, x: number, y: number, depth: number) => {
      if (!this.textures.exists(key)) return;
      this.dinnerBits.push(this.add.image(x, y, key).setOrigin(0, 0).setDisplaySize(548, 380).setDepth(depth));
    };
    layer("dinner_chair_far_left", 416, 426, 720);
    layer("dinner_chair_far_right", 416, 426, 721);
    layer("dinner_chair_side_left", 398, 444, 722);
    layer("dinner_chair_side_right", 416, 444, 723);
    if (sauloAway) {
      const angry = this.add.image(562, 407, "dinner_mami_angry").setOrigin(0, 0).setDisplaySize(85, 136).setDepth(730);
      angry.setName("dinner-angry-mami");
      this.dinnerBits.push(angry);
    } else {
      this.dinnerBits.push(this.addDinnerEater("dinner_mami", 562, 407, 730));
    }
    this.dinnerBits.push(this.addDinnerEater("dinner_dax", 725, 407, 731));
    if (!sauloAway) this.dinnerBits.push(this.addDinnerEater("dinner_saulo", 405, 555, 735));
    layer("dinner_table", 416, 444, 740);
    layer("dinner_chair_near_left_seat", 416, 448, 750);
    layer("dinner_chair_near_right_seat", 416, 448, 751);
    this.dinnerBits.push(this.addDinnerEater("dinner_player", 557, 655, 760));
    this.dinnerBits.push(this.addDinnerEater("dinner_girl", 732, 653, 761));
    layer("dinner_chair_near_left_back", 416, 456, 770);
    layer("dinner_chair_near_right_back", 416, 456, 771);
    this.dinnerBits.push(this.addDinnerSteam(576, 560));
    this.dinnerBits.push(this.addDinnerSteam(652, 568));
    this.cameras.main.stopFollow();
    this.cameras.main.centerOn(690, 600);
    this.setShot(590, { x: 681, y: 600 }, { x: 690, y: 600 });
  }

  private addDinnerEater(key: string, x: number, y: number, depth: number): Phaser.GameObjects.Sprite {
    const sprite = this.add.sprite(x, y, key, 0).setOrigin(0, 0).setDepth(depth);
    sprite.play(`${key}-eat`);
    return sprite;
  }

  private addDinnerSteam(x: number, y: number): Phaser.GameObjects.Sprite {
    const steam = this.add.sprite(x, y, "dinner_steam", 0).setOrigin(0.5, 1).setDepth(780);
    steam.play("dinner-steam");
    return steam;
  }

  private ensureDinnerAnims(): void {
    (["dinner_mami", "dinner_dax", "dinner_saulo", "dinner_player", "dinner_girl"] as const).forEach((key) => {
      const anim = `${key}-eat`;
      if (this.anims.exists(anim)) return;
      this.anims.create({
        key: anim,
        frames: this.anims.generateFrameNumbers(key, { start: 0, end: 3 }),
        frameRate: 3,
        repeat: -1,
      });
    });
    if (!this.anims.exists("dinner-steam")) {
      this.anims.create({
        key: "dinner-steam",
        frames: this.anims.generateFrameNumbers("dinner_steam", { start: 0, end: 3 }),
        frameRate: 4,
        repeat: -1,
      });
    }
  }

  private clearDinnerScene(): void {
    this.dinnerBits.forEach((bit) => bit.destroy());
    this.dinnerBits = [];
    this.dinnerHidden.forEach((sprite) => {
      if (sprite.active) sprite.setVisible(true);
    });
    this.dinnerHidden = [];
    this.releaseShot();
    if (!this.player) return;
    this.player.setVisible(true);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.applyMaxZoomOut();
  }

  private async talkRescuer(): Promise<void> {
    if (!store.hasFlag("rescuerNamed")) {
      await this.meetRescuer();
      return;
    }
    if (!store.hasFlag("rescued_chispita")) {
      await this.say(storyLines.chispitaLead[store.data.lang]);
      return;
    }
    if (!store.hasFlag("rescued_nube")) {
      await this.say(storyLines.nubeLead[store.data.lang]);
      return;
    }
    await this.say([
      {
        speaker: "rescuer",
        portrait: "rescuer_friendly",
        text: store.data.lang === "es" ? `${store.data.rescuerName}: Sigo aquí. Vamos juntos.` : `${store.data.rescuerName}: I'm still here. Let's go together.`,
      },
    ]);
  }

  private async kneelRescuer(): Promise<void> {
    const girl = this.actors.find((actor) => actor.id === "rescuer");
    if (!girl) return;
    girl.paused = true;
    girl.sprite.anims.stop();
    girl.sprite.setFrame(12);
    await new Promise((resolve) => this.time.delayedCall(420, resolve));
    girl.sprite.setFrame(13);
    await new Promise((resolve) => this.time.delayedCall(520, resolve));
    girl.paused = false;
  }

  private async rescueWithGirl(id: "chispita" | "nube" | "koda"): Promise<void> {
    const lang = store.data.lang;
    if (id === "koda" && (!this.fourPetsHome() || !store.hasItem("key"))) {
      await this.say(storyLines.cageLocked[lang]);
      return;
    }
    if (!store.hasFlag("rescuerNamed")) {
      await this.say([{ speaker: "system", portrait: "player", text: lang === "es" ? "Primero encuentra a la chica que busca a Chispita." : "First find the girl looking for Chispita." }]);
      return;
    }
    if (!store.hasFlag("nyxIgnored") && !this.storyAlreadyPastRescue()) {
      await this.talkAfterIntroduction();
      if (!store.hasFlag("nyxIgnored")) return;
    }
    if (id === "nube" && !store.hasFlag("rescued_chispita")) return;
    if (id === "koda" && !store.hasFlag("rescued_nube")) {
      await this.say(storyLines.cageWaitNube[lang]);
      return;
    }
    if (id === "chispita") await this.say(storyLines.chispitaLead[lang]);
    if (id === "nube") await this.say(storyLines.nubeLead[lang]);
    if (id === "chispita" || id === "nube") {
      const lure: ItemId = id === "chispita" ? "dish" : "churu";
      this.emitAgentPopup("kaikei", "agentPopup_kaikei_pet", agentPopupLines(lang, "kaikei_pet", id));
      const chosen = await this.choosePetItem(id);
      if (!chosen) return;
      if (chosen !== lure || !store.hasItem(lure)) {
        if (chosen && chosen !== lure) {
          this.emitAgentPopup("kaikei", "agentPopup_kaikei_wrong", agentPopupLines(lang, "kaikei_wrong", id));
        }
        await this.rejectPetItem(id);
        return;
      }
      store.removeItem(lure);
    }
    await this.kneelRescuer();
    store.setFlag(`rescued_${id}`);
    store.rescuePet(id);
    const actor = this.actors.find((item) => item.id === id);
    if (actor) actor.wander = 0;
    if (id === "koda") this.paintCagedBird();
    if (!this.actors.some((item) => item.id === id)) {
      const slot = this.followerSpawn(this.followerIds().length);
      this.spawnActor(id, id, slot.x, slot.y, "pet", 0);
    }
    this.playSfx("sfx_pet_rescue", 0.7);
    await this.say(id === "chispita" ? storyLines.chispitaDone[lang] : id === "nube" ? storyLines.nubeDone[lang] : storyLines.kodaDone[lang]);
    this.refreshStreetRescues();
    if (this.allParkPetsRescued()) await this.thankWithKiss();
    await this.maybeInvite();
  }

  /** Nube and Koda are gated on the previous rescue. Spawn them in place so the player does not have to leave the street and come back. */
  private refreshStreetRescues(): void {
    if (this.zone.id !== "street") return;
    const wander = Math.round(64 * (this.zone.mapScale ?? 1) * 0.72 * 0.5);
    this.zone.pets.forEach((pet) => {
      if (ACT1_PETS.includes(pet.id) || this.actors.some((actor) => actor.id === pet.id)) return;
      if (pet.id === "koda") return;
      if (!store.hasFlag("rescuerNamed") || store.hasFlag(`rescued_${pet.id}`)) return;
      if (pet.id === "nube" && !store.hasFlag("rescued_chispita")) return;
      this.spawnActor(pet.id, pet.id, pet.x, pet.y, "pet", wander);
    });
  }

  private async searchSandbox(): Promise<void> {
    const lang = store.data.lang;
    if (store.hasItem("key")) {
      await this.say([
        {
          speaker: "system",
          portrait: "player",
          text: lang === "es" ? "La arena ya no esconde nada. La llave del arenero está contigo." : "The sand hides nothing now. The sandbox key is already with you.",
        },
      ]);
      return;
    }
    if (!this.fourPetsHome()) {
      await this.say(storyLines.sandboxQuiet[lang]);
      return;
    }
    await this.say(storyLines.sandboxBuried[lang]);
    if (store.addItem("key")) await this.presentItem("key");
  }

  private async talkSaulo(): Promise<void> {
    const lang = store.data.lang;
    await this.say(dialogues.saulo[lang]);
    this.grant("identity");
    await this.launchSaulo();
  }

  private async launchSaulo(): Promise<void> {
    if (this.zone.id !== "street" || this.rave || store.hasFlag("sauloLaunched")) return;
    const actor = this.actors.find((item) => item.id === "saulo" && item.sprite.active);
    if (!actor) return;
    actor.paused = true;
    store.setFlag("sauloLaunched");
    store.setUiLock(true);
    const sparks: Phaser.GameObjects.Arc[] = [];
    for (let i = 0; i < 8; i += 1) {
      const spark = this.add.circle(actor.sprite.x + (i - 3.5) * 6, actor.sprite.y - 4, 3, i % 2 ? 0xfcee0a : 0x7af7ff, 1);
      spark.setDepth(actor.sprite.y + 1);
      sparks.push(spark);
      this.tweens.add({ targets: spark, y: spark.y - 18 - i * 2, alpha: 0, duration: 280, ease: "Cubic.easeOut" });
    }
    actor.sprite.setTint(0xfff4a8);
    await new Promise((resolve) => this.time.delayedCall(320, resolve));
    actor.sprite.clearTint();
    const top = this.cameras.main.worldView.y - 220;
    await new Promise<void>((resolve) => {
      this.tweens.add({
        targets: actor.sprite,
        y: top,
        duration: 980,
        ease: "Cubic.easeIn",
        onUpdate: () => actor.sprite.setDepth(9500),
        onComplete: () => resolve(),
      });
    });
    sparks.forEach((spark) => spark.destroy());
    actor.sprite.destroy();
    this.actors = this.actors.filter((item) => item.id !== "saulo");
    store.setUiLock(false);
  }

  private async photoBeat(): Promise<void> {
    if (store.hasFlag("photoDone") || !store.dateReady()) return;
    await this.say(this.storyText(storyLines.photo[store.data.lang]));
    await this.waitOverlay("polaroid", "polaroid:done");
    store.setFlag("photoDone");
    await this.maybeInvite();
  }

  private checkPump(): void {
    if (this.zone.id !== "capitol" || !this.pumpArmed || this.storyBusy || store.uiLock) return;
    if (!store.dateReady() || store.hasFlag("pumpDone")) return;
    const onPad = this.player.x > 636 && this.player.x < 920 && this.player.y > 360 && this.player.y < 500;
    if (!onPad) return;
    this.pumpArmed = false;
    void this.runPump();
  }

  private async runPump(): Promise<void> {
    this.storyBusy = true;
    await this.say(this.storyText(storyLines.pumpIntro[store.data.lang]));
    await this.waitOverlay("pump", "pump:done");
    store.setFlag("pumpDone");
    await this.say(this.storyText(storyLines.pumpDone[store.data.lang]));
    this.storyBusy = false;
    await this.maybeInvite();
  }

  private async maybeInvite(): Promise<void> {
    if (!store.dateComplete() || store.hasFlag("hugoDateTalk") || this.storyBusy) return;
    if (this.zone.id === "apartment") await this.returnToHugo();
  }

  private async runHypnosis(): Promise<void> {
    this.storyBusy = true;
    await this.waitOverlay("eyelids", "eyelids:done");
    this.emitAgentPopup("ataraxia", "agentPopup_ataraxia", agentPopupLines(store.data.lang, "ataraxia_breath"));
    bus.emit("breath");
    await this.say(this.storyText(storyLines.hypnosisIntro[store.data.lang]));
    const hypnosis = storyLines.hypnosis[store.data.lang];
    await this.say(hypnosis.slice(0, 2));
    await this.waitOverlay("breath", "breath:done", { guided: true });
    await this.say(hypnosis.slice(2));
    store.setFlag("hypnosisDone");
    store.setFlag("eye");
    this.storyBusy = false;
    const scale = activeZone("dream").mapScale ?? 1;
    this.changeZone("dream", 768 * scale, 980 * scale);
    window.setTimeout(() => bus.emit("story:clear"), 280);
  }

  private beginThreshold(white = false): void {
    this.whiteControlsSynced = false;
    this.threshold = true;
    this.whiteThreshold = white;
    this.children.list.forEach((child) => {
      if (child !== this.player && "setVisible" in child) (child as Phaser.GameObjects.Sprite).setVisible(false);
    });
    const scale = this.zone.mapScale ?? 1;
    const stairColor = white ? 0xcfdbe8 : 0x3a4654;
    for (let i = 0; i < 6; i += 1) {
      this.add.rectangle(768 * scale, (960 - i * 18) * scale, 220 * scale, 10 * scale, stairColor, 1).setDepth(5100);
    }
    this.cameras.main.setBackgroundColor(white ? "#ffffff" : "#000000");
    this.holdThreshold();
  }

  private holdThreshold(): void {
    this.children.list.forEach((child) => {
      if (child !== this.player && child !== this.prompt && "setVisible" in child) {
        (child as Phaser.GameObjects.Sprite).setVisible(false);
      }
    });
    this.portals.forEach((portal) => {
      portal.body.setVisible(true).setDepth(6200);
      portal.upper.setVisible(false);
      portal.left.setVisible(false);
      portal.right.setVisible(false);
    });
    this.children.list.forEach((child) => {
      if (child instanceof Phaser.GameObjects.Rectangle) child.setVisible(true).setDepth(5100);
    });
    this.player.setVisible(true).setDepth(6400);
  }

  private checkThreshold(): void {
    if (!this.threshold || this.transitioning) return;
    const scale = this.zone.mapScale ?? 1;
    const inside = this.player.x > 640 * scale && this.player.x < 900 * scale && this.player.y < 900 * scale;
    if (!inside) return;
    if (this.whiteThreshold) {
      store.clearFlag("nyxWhiteThreshold");
      this.threshold = false;
      this.whiteThreshold = false;
      this.cameras.main.setBackgroundColor("#0b0f14");
      bus.emit("white-threshold:crossed");
      this.loadZone("dream", this.player.x, this.player.y, true);
      return;
    }
    store.setFlag("dreamEntered");
    this.threshold = false;
    this.loadZone("dream", this.player.x, this.player.y, true);
  }

  private paintDreamMood(): void {
    const found = ARCHETYPES.filter((id) => store.data.pets.includes(id)).length;
    if (!found) return;
    const scale = this.zone.mapScale ?? 1;
    const glow = this.add.ellipse(768 * scale, 520 * scale, (280 + found * 80) * scale, (160 + found * 40) * scale, 0x7af7ff, 0.08 + found * 0.05).setDepth(3);
    this.tweens.add({ targets: glow, alpha: 0.18 + found * 0.06, duration: 900, yoyo: true, repeat: -1 });
  }

  private async integrateArchetype(id: PetId): Promise<void> {
    const lang = store.data.lang;
    if (store.data.pets.includes(id)) {
      await this.say([{ speaker: "system", portrait: id, text: t(lang, "petAlready") }]);
      return;
    }
    if (this.petActionLock) return;
    const lure: ItemId | null = id === "axolux" ? "vinyl" : id === "noctis" ? "arrow" : id === "byte" ? "usb" : null;
    const needLine =
      id === "axolux" ? storyLines.axoluxNeedsDisc[lang] : id === "noctis" ? storyLines.noctisNeedsArrow[lang] : storyLines.byteNeedsUsb[lang];
    if (!lure) return;
    this.petActionLock = true;
    try {
      const actor = this.actors.find((item) => item.id === id);
      if (actor) {
        // Stay paused while the item menu is open so follow cannot yank the pet mid-choice.
        actor.wander = 0;
        actor.paused = true;
        actor.sprite.setVisible(true).setAlpha(1);
      }
      this.dreamFollower = id;
      this.emitAgentPopup("kaikei", "agentPopup_kaikei_pet", agentPopupLines(lang, "kaikei_pet", id));
      if (!store.hasItem(lure)) {
        await this.say(needLine);
        await this.fleePet(id);
        return;
      }
      const chosen = await this.choosePetItem(id);
      if (!chosen) {
        if (actor?.sprite?.active) {
          actor.sprite.setVisible(true).setAlpha(1);
          actor.wander = 48;
          actor.paused = false;
        }
        return;
      }
      if (chosen !== lure || !store.hasItem(lure)) {
        if (chosen && chosen !== lure) {
          this.emitAgentPopup("kaikei", "agentPopup_kaikei_wrong", agentPopupLines(lang, "kaikei_wrong", id));
        }
        await this.rejectPetItem(id);
        return;
      }
      store.removeItem(lure);
      this.dreamFollower = null;
      if (id === "axolux" || id === "noctis" || id === "byte") {
        store.setDreamPetPos(id, null);
        delete this.lastFleePos[id];
        delete this.dreamEscapeIndex[id];
      }
      const line = id === "noctis" ? storyLines.shadow[lang] : id === "byte" ? storyLines.persona[lang] : storyLines.child[lang];
      await this.say(line);
      store.rescuePet(id);
      const live = this.actors.find((item) => item.id === id);
      if (live) {
        live.sprite.destroy();
        this.actors = this.actors.filter((item) => item.id !== id);
      }
      this.paintDreamMood();
      if (ARCHETYPES.every((pet) => store.data.pets.includes(pet))) await this.offerUninstall();
    } finally {
      if (this.dreamFollower === id) this.dreamFollower = null;
      this.petActionLock = false;
    }
  }

  private allArchetypesRescued(): boolean {
    return ARCHETYPES.every((pet) => store.data.pets.includes(pet));
  }

  /** Resume a mid-uninstall save, or re-offer after "Todavía no". */
  private async resumeUninstallIfNeeded(): Promise<void> {
    if (store.hasFlag("nyxGoodbye") || this.storyBusy) return;
    if (!this.allArchetypesRescued()) return;
    if (store.hasFlag("nyxCatharsisDone") && store.hasFlag("nyxGone")) {
      await this.leaveDreamForApartment();
      bus.emit("story:clear");
      await this.finishReturn();
      return;
    }
    if (store.hasFlag("nyxUninstallAccepted") || store.hasFlag("nyxBeamsDone") || store.hasFlag("nyxGone")) {
      await this.offerUninstall();
      return;
    }
    if (this.zone.id === "dream" && !store.hasFlag("nyxGone")) {
      await this.offerUninstall();
    }
  }

  private async offerUninstall(): Promise<void> {
    if (store.hasFlag("nyxGoodbye") || this.storyBusy) return;
    if (!this.allArchetypesRescued()) return;
    if (store.hasFlag("nyxCatharsisDone") && store.hasFlag("nyxGone")) {
      this.storyBusy = true;
      store.setUiLock(true);
      void this.leaveDreamForApartment()
        .then(() => {
          bus.emit("story:clear");
          return this.finishReturn();
        })
        .finally(() => {
          this.storyBusy = false;
          store.setUiLock(false);
        });
      return;
    }

    this.storyBusy = true;
    try {
      if (!store.hasFlag("nyxUninstallAccepted") && !store.hasFlag("nyxBeamsDone") && !store.hasFlag("nyxGone")) {
        await this.say(storyLines.uninstallAsk[store.data.lang]);
        const nyx = store.data.nyxName || "Nyx";
        const choice = await this.ask(
          store.data.lang === "es"
            ? { yes: `Desinstalar a ${nyx}`, no: "Todavía no" }
            : { yes: `Uninstall ${nyx}`, no: "Not yet" },
          "hugo",
          "hugo_calm",
          store.data.lang === "es" ? "La decisión es tuya." : "The choice is yours.",
        );
        if (choice !== "yes") {
          store.setFlag("nyxUninstallDeclined");
          return;
        }
        store.setFlag("nyxUninstallAccepted");
      }

      if (!store.hasFlag("nyxBeamsDone")) {
        if (this.zone.id !== "dream") {
          const dream = activeZone("dream");
          const sc = dream.mapScale ?? 3;
          this.loadZone("dream", 768 * sc, 640 * sc, false);
        }
        await this.playUninstallBeams();
        store.setFlag("nyxBeamsDone");
      }

      if (!store.hasFlag("nyxGone")) {
        const farewell = this.storyText(storyLines.uninstallFarewell[store.data.lang]).map((line) => ({
          from: (line.speaker === "player" ? "player" : "nyx") as "player" | "nyx",
          text: line.text,
        }));
        await this.waitOverlay("uninstallPhone", "uninstallPhone:done", { messages: farewell });
        store.setFlag("nyxGone");
      }

      if (!store.hasFlag("nyxCatharsisDone")) {
        void preloadCatharsisPhoto();
        await this.waitOverlay("catharsis", "catharsis:done");
        store.setFlag("nyxCatharsisDone");
      }

      // Leave the dream under the black catharsis fade — no dream map, walking, or extra dream dialogue.
      store.setUiLock(true);
      await this.leaveDreamForApartment();
      bus.emit("story:clear");
      await this.finishReturn();
    } finally {
      this.storyBusy = false;
      store.setUiLock(false);
    }
  }

  /** Load Hugo's apartment without briefly returning control in Mundo Onírico. */
  private leaveDreamForApartment(): Promise<void> {
    if (this.zone.id === "apartment") return Promise.resolve();
    return new Promise((resolve) => {
      const go = () => {
        store.setPosition("apartment", 899, 690);
        this.loadZone("apartment", 899, 690, false);
        this.cameras.main.setAlpha(1);
        this.cameras.main.fadeIn(360, 0, 0, 0);
        this.transitioning = false;
        resolve();
      };
      if (this.transitioning) {
        window.setTimeout(() => void this.leaveDreamForApartment().then(resolve), 50);
        return;
      }
      this.transitioning = true;
      // Instant black — catharsis overlay already covered the dream.
      this.cameras.main.fadeOut(1, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, go);
    });
  }

  /** In-world ceremony: archetypes take posts around Nyx and fire converging beams. */
  private async playUninstallBeams(): Promise<void> {
    if (this.zone.id !== "dream") {
      await this.waitOverlay("uninstall", "uninstall:done");
      return;
    }
    store.setUiLock(true);
    // Stay at Hugo's maximum zoom-out so the whole ceremony stays readable.
    this.applyMaxZoomOut();
    const scale = this.zone.mapScale ?? 1;
    const cx = 768 * scale;
    const cy = 580 * scale;
    this.cameras.main.stopFollow();
    // Keep the player in frame (standing with the cast), not hidden off-screen.
    this.player.setPosition(cx, cy + 145 * scale);
    this.player.setVisible(true);
    this.facing = "up";
    this.player.anims.stop();
    this.player.setFrame(this.idleFrame("player", "up"));
    this.cameras.main.centerOn(cx, cy + 20 * scale);
    // Archetype posts sit at +/-110 * scale; add room for their sprites and name tags.
    const ceremony = { x: cx, y: cy + 20 * scale };
    this.setShot(290 * scale, ceremony, ceremony);

    const posts: Array<{ id: PetId; label: string; x: number; y: number; color: number }> = [
      { id: "axolux", label: "Axolux", x: cx - 110 * scale, y: cy + 10 * scale, color: 0x7af7ff },
      { id: "noctis", label: "Noctis", x: cx + 110 * scale, y: cy + 10 * scale, color: 0xfcee0a },
      { id: "byte", label: "Byte", x: cx, y: cy + 95 * scale, color: 0xff2ef4 },
    ];

    const bits: Phaser.GameObjects.GameObject[] = [];
    const destroyBits = () => {
      bits.forEach((bit) => bit.destroy());
      bits.length = 0;
    };

    // Dim the room so props do not bury the ceremony.
    const veil = this.add.rectangle(cx, cy, 900 * scale, 700 * scale, 0x05030a, 0.55).setDepth(8500);
    bits.push(veil);

    for (const post of posts) {
      if (!this.textures.exists(post.id)) continue;
      const sprite = this.add
        .sprite(post.x, post.y, post.id, this.idleFrame(post.id, "down"))
        .setOrigin(0.5, FEET_ORIGIN)
        .setScale(this.scaleFor(post.id) * 1.55)
        .setDepth(9200);
      this.ensureAnims(post.id);
      sprite.anims.stop();
      bits.push(sprite);
      const ring = this.add.circle(post.x, post.y - 8, 26 * scale, post.color, 0.28).setDepth(9100);
      bits.push(ring);
      const tag = this.add
        .text(post.x, post.y + 18 * scale, post.label, {
          fontFamily: "Orbitron, sans-serif",
          fontSize: `${Math.round(14 * scale)}px`,
          color: "#ffffff",
          stroke: "#000000",
          strokeThickness: 4,
        })
        .setOrigin(0.5, 0)
        .setDepth(9300);
      bits.push(tag);
      this.tweens.add({ targets: ring, alpha: 0.7, scale: 1.35, duration: 650, yoyo: true, repeat: 3 });
    }

    const nyxName = store.data.nyxName || "Nyx";
    if (!this.textures.exists("portrait_nyx")) {
      await new Promise<void>((resolve) => {
        this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
        this.load.image("portrait_nyx", "./game/portraits/nyx.png");
        this.load.start();
      });
    }
    const nyxPad = this.add.circle(cx, cy - 18 * scale, 44 * scale, 0x1a0a28, 0.96).setDepth(9400);
    bits.push(nyxPad);
    const nyxRing = this.add.circle(cx, cy - 18 * scale, 48 * scale, 0xf4d8ff, 0).setStrokeStyle(4 * scale, 0xf4d8ff, 0.9).setDepth(9410);
    bits.push(nyxRing);
    const nyx = this.textures.exists("portrait_nyx")
      ? this.add.image(cx, cy - 18 * scale, "portrait_nyx").setOrigin(0.5, 0.5).setDisplaySize(70 * scale, 70 * scale).setDepth(9500)
      : this.add.circle(cx, cy - 18 * scale, 30 * scale, 0xb56cff, 1).setDepth(9500);
    bits.push(nyx);
    const nyxTag = this.add
      .text(cx, cy + 28 * scale, nyxName, {
        fontFamily: "Orbitron, sans-serif",
        fontSize: `${Math.round(18 * scale)}px`,
        color: "#f4d8ff",
        stroke: "#000000",
        strokeThickness: 5,
      })
      .setOrigin(0.5, 0)
      .setDepth(9510);
    bits.push(nyxTag);
    const halo = this.add.circle(cx, cy - 18 * scale, 58 * scale, 0xffffff, 0.16).setDepth(9350);
    bits.push(halo);
    this.tweens.add({ targets: halo, alpha: 0.4, scale: 1.25, duration: 800, yoyo: true, repeat: 2 });
    this.playSfx("sfx_portal", 0.55);
    this.cameras.main.shake(280, 0.0025);

    await new Promise((resolve) => this.time.delayedCall(1400, resolve));
    // Re-assert max zoom-out in case a shake/resize nudged the camera.
    this.applyMaxZoomOut();
    this.cameras.main.centerOn(cx, cy + 20 * scale);

    const beams: Phaser.GameObjects.Rectangle[] = [];
    for (const post of posts) {
      const aimX = cx;
      const aimY = cy - 18 * scale;
      const fromX = post.x;
      const fromY = post.y - 36 * scale;
      const dx = aimX - fromX;
      const dy = aimY - fromY;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const beam = this.add
        .rectangle(fromX, fromY, 14 * scale, Math.max(10, 12 * scale), post.color, 0.95)
        .setOrigin(0, 0.5)
        .setRotation(angle)
        .setDepth(9600);
      beam.setDisplaySize(8, Math.max(10, 12 * scale));
      bits.push(beam);
      beams.push(beam);
      this.tweens.add({ targets: beam, displayWidth: dist, duration: 1100, ease: "Cubic.easeOut" });
    }
    this.playSfx("sfx_shigerugear_ping", 0.75);
    this.cameras.main.shake(500, 0.004);
    await new Promise((resolve) => this.time.delayedCall(1200, resolve));

    const flash = this.add.circle(cx, cy - 10 * scale, 24 * scale, 0xffffff, 1).setDepth(9700);
    bits.push(flash);
    this.tweens.add({ targets: flash, scale: 10, alpha: 0, duration: 850, ease: "Cubic.easeOut" });
    this.playSfx("sfx_firework_boom", 0.6);
    this.cameras.main.shake(360, 0.005);
    await new Promise((resolve) => this.time.delayedCall(320, resolve));

    for (let i = 0; i < 36; i += 1) {
      const key = this.textures.exists("fx_ui_spark") ? "fx_ui_spark" : this.textures.exists("fx_ui_stars") ? "fx_ui_stars" : "";
      const spark = key
        ? this.add.image(cx, cy - 10 * scale, key).setScale(0.4 + Math.random() * 0.4).setDepth(9800)
        : this.add.circle(cx, cy - 10 * scale, 5 + Math.random() * 6, i % 2 ? 0x7af7ff : 0xff2ef4, 1).setDepth(9800);
      bits.push(spark);
      const ang = (Math.PI * 2 * i) / 36 + Math.random() * 0.2;
      const dist = (90 + Math.random() * 180) * scale;
      this.tweens.add({
        targets: spark,
        x: cx + Math.cos(ang) * dist,
        y: cy - 10 * scale + Math.sin(ang) * dist,
        alpha: 0,
        duration: 1200 + Math.random() * 500,
        ease: "Cubic.easeOut",
      });
    }
    this.tweens.add({ targets: [nyx, nyxPad, nyxTag], alpha: 0, duration: 1000, ease: "Cubic.easeIn" });
    beams.forEach((beam) => this.tweens.add({ targets: beam, alpha: 0, duration: 800 }));
    this.playSfx("sfx_quest_complete", 0.7);
    await new Promise((resolve) => this.time.delayedCall(1600, resolve));
    destroyBits();
    this.player.setVisible(true);
    this.shot = null;
    this.applyMaxZoomOut();
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    store.setUiLock(false);
  }

  private async finishReturn(): Promise<void> {
    if (store.hasFlag("nyxGoodbye")) return;
    if (!store.hasFlag("nyxGone") || !store.hasFlag("nyxCatharsisDone")) return;
    // Caller may already hold storyBusy (offerUninstall / resume); claim it if not.
    const claimed = !this.storyBusy;
    this.storyBusy = true;
    store.setUiLock(true);
    try {
      await this.say(storyLines.welcomeBack[store.data.lang]);
      // Farewell ("No fui un error…") already played on the phone — do not repeat it.
      // Girl's real-date ask already played over the catharsis photo — only Hugo's invite here.
      store.setFlag("nyxGoodbye");
      await this.say(this.storyText(storyLines.dateInvite[store.data.lang]));
    } finally {
      if (claimed) {
        this.storyBusy = false;
        store.setUiLock(false);
      }
    }
  }
}
