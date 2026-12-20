import Phaser from "phaser";
import { bus } from "../bus";
import { choiceLabels, dialogues, type DialogueLine } from "../../i18n/dialogue";
import { itemCopy, petCopy, t } from "../../i18n/strings";
import {
  RAVE_CAST,
  RAVE_PROPS,
  TILE,
  ZONES,
  type Rect,
  type ZoneMap,
} from "../maps";
import { store, type ItemId, type MemoryId, type PetId, type ZoneId } from "../../state/store";

type Dir = "down" | "left" | "right" | "up";

interface Actor {
  id: string;
  sprite: Phaser.GameObjects.Sprite;
  kind: "npc" | "pet";
  homeX: number;
  homeY: number;
  wander: number;
}

interface Pickup {
  id: ItemId;
  sprite: Phaser.GameObjects.Image;
}

const DIRS: Dir[] = ["down", "left", "right", "up"];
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

export class WorldScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private facing: Dir = "down";
  private zone!: ZoneMap;
  private solids: Rect[] = [];
  private actors: Actor[] = [];
  private pickups: Pickup[] = [];
  private prompt!: Phaser.GameObjects.Text;
  private bgm?: Phaser.Sound.BaseSound;
  private transitioning = false;
  private stepTimer = 0;
  private rave = false;
  private touch = { x: 0, y: 0, action: false };
  private suppressInteract = false;
  private unsubscribers: Array<() => void> = [];

  constructor() {
    super("world");
  }

  create(): void {
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = this.input.keyboard!.addKeys("W,A,S,D,E,SPACE,ENTER,G,TAB,M") as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;

    this.prompt = this.add
      .text(0, 0, "[E]", {
        fontFamily: "Orbitron, sans-serif",
        fontSize: "10px",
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

    const speed = 92;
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
      this.player.anims.play(`${this.player.texture.key}-${this.facing}`, true);
      this.player.anims.stop();
      this.player.setFrame(DIRS.indexOf(this.facing) * 3);
    }

    this.player.setDepth(this.player.y);
    this.actors.forEach((actor) => this.wander(actor, dt));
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
    this.zone = ZONES[id];
    this.actors = [];
    this.pickups = [];
    this.children.removeAll(true);
    this.solids = [...this.zone.solids];

    const width = this.zone.cols * TILE;
    const height = this.zone.rows * TILE;
    this.cameras.main.setBounds(0, 0, width, height);
    this.physics.world.setBounds(0, 0, width, height);
    this.cameras.main.setBackgroundColor(this.zone.outdoor ? "#0B0F14" : "#141A21");

    this.paintFloor();
    const props = this.rave ? RAVE_PROPS : this.zone.props;
    props.forEach((prop) => this.placeProp(prop.key, prop.x, prop.y, prop.scale ?? 0.4, prop.solid));
    if (this.zone.id === "dream") this.pulseReturnRug();

    this.player = this.add.sprite(x, y, "player", 0).setScale(0.24).setDepth(y);
    this.ensureAnims("player");
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.setZoom(2);

    const npcs = this.rave ? RAVE_CAST : this.zone.npcs;
    npcs.forEach((npc) => this.spawnActor(npc.id, npc.char, npc.x, npc.y, npc.scale ?? 0.36, "npc", 0));

    if (!this.rave) {
      this.zone.pets.forEach((pet) => {
        if (!store.data.pets.includes(pet.id)) {
          this.spawnActor(pet.id, pet.id, pet.x, pet.y, pet.scale ?? 0.26, "pet", 10);
        }
      });
      this.zone.items.forEach((item) => this.spawnPickup(item.id, item.x, item.y));
    } else {
      store.data.pets.forEach((pet, index) => {
        const px = 180 + (index % 5) * 140;
        const py = 470 + Math.floor(index / 5) * 50;
        this.spawnActor(pet, pet, px, py, 0.24, "pet", 6);
      });
      this.spawnRaveFx();
    }

    this.prompt = this.add
      .text(0, 0, "[E]", {
        fontFamily: "Orbitron, sans-serif",
        fontSize: "10px",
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

  private paintFloor(): void {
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
          Phaser.Math.Between(8, this.zone.cols * TILE - 8),
          Phaser.Math.Between(8, this.zone.rows * TILE - 8),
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

  private pulseReturnRug(): void {
    const rug = this.children.list.find(
      (child) => child instanceof Phaser.GameObjects.Image && child.texture.key === "prop_apt_eye_rug",
    ) as Phaser.GameObjects.Image | undefined;
    if (!rug) return;
    rug.setDepth(2);
    this.tweens.add({
      targets: rug,
      alpha: 0.55,
      scale: rug.scale * 1.06,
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
    scale: number,
    kind: "npc" | "pet",
    wander: number,
  ): void {
    const sprite = this.add.sprite(x, y, char, 0).setScale(scale).setDepth(y);
    this.ensureAnims(char);
    sprite.anims.play(`${char}-down`, true);
    this.actors.push({ id, sprite, kind, homeX: x, homeY: y, wander });
  }

  private spawnPickup(id: ItemId, x: number, y: number): void {
    if (store.hasItem(id)) return;
    const sprite = this.add.image(x, y, `item_${id}`).setScale(0.12).setDepth(y);
    this.tweens.add({ targets: sprite, y: y - 4, duration: 700, yoyo: true, repeat: -1 });
    this.pickups.push({ id, sprite });
  }

  private spawnRaveFx(): void {
    const keys = ["fx_confetti", "fx_note", "fx_hearts", "fx_stars", "fx_spark", "fx_balloon"];
    keys.forEach((key, index) => {
      const fx = this.add.image(140 + index * 130, 120 + (index % 2) * 40, `prop_${key}`).setScale(0.18).setDepth(20);
      this.tweens.add({
        targets: fx,
        y: fx.y - 16,
        alpha: 0.35,
        duration: 900 + index * 80,
        yoyo: true,
        repeat: -1,
      });
    });
  }

  private ensureAnims(char: string): void {
    DIRS.forEach((dir, row) => {
      const key = `${char}-${dir}`;
      if (this.anims.exists(key)) return;
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(char, { start: row * 3, end: row * 3 + 2 }),
        frameRate: 6,
        repeat: -1,
      });
    });
  }

  private tryMove(dx: number, dy: number): void {
    const nextX = this.player.x + dx;
    const nextY = this.player.y + dy;
    if (!this.hits(nextX, this.player.y)) this.player.x = nextX;
    if (!this.hits(this.player.x, nextY)) this.player.y = nextY;
  }

  private hits(x: number, y: number): boolean {
    const body = { x: x - 7, y: y - 4, w: 14, h: 10 };
    return this.solids.some(
      (solid) => body.x < solid.x + solid.w && body.x + body.w > solid.x && body.y < solid.y + solid.h && body.y + body.h > solid.y,
    );
  }

  private wander(actor: Actor, dt: number): void {
    if (actor.wander <= 0) {
      actor.sprite.setDepth(actor.sprite.y);
      return;
    }
    const t = this.time.now / 700 + actor.homeX;
    actor.sprite.x = actor.homeX + Math.sin(t) * actor.wander;
    actor.sprite.y = actor.homeY + Math.cos(t * 0.8) * (actor.wander * 0.4);
    actor.sprite.setDepth(actor.sprite.y);
    void dt;
  }

  private nearest(): { kind: string; id: string; x: number; y: number } | null {
    const points: Array<{ kind: string; id: string; x: number; y: number }> = [];
    this.actors.forEach((actor) => points.push({ kind: actor.kind, id: actor.id, x: actor.sprite.x, y: actor.sprite.y }));
    this.pickups.forEach((pickup) => points.push({ kind: "item", id: pickup.id, x: pickup.sprite.x, y: pickup.sprite.y }));
    this.zone.spots.forEach((spot) => points.push({ kind: "spot", id: spot.id, x: spot.x, y: spot.y }));
    let best: { kind: string; id: string; x: number; y: number } | null = null;
    let bestDist = 62;
    points.forEach((point) => {
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, point.x, point.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = point;
      }
    });
    return best;
  }

  private updatePrompt(): void {
    const target = this.nearest();
    if (!target || store.uiLock) {
      this.prompt.setVisible(false);
      return;
    }
    this.prompt.setVisible(true);
    this.prompt.setPosition(target.x - 8, target.y - 36);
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
      await this.tryRescue(target.id as PetId);
      return;
    }
    if (target.kind === "spot") {
      await this.useSpot(target.id);
      return;
    }
    await this.talk(target.id);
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
      this.changeZone("dream", ZONES.dream.spawn.x, ZONES.dream.spawn.y);
      return;
    }
    if (id === "returnRug") {
      this.playSfx("sfx_portal", 0.7);
      this.changeZone("apartment", 352, 390);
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
    this.changeZone("dream", 480, 520);
    window.setTimeout(() => {
      void this.say(dialogues.finaleHugo[store.data.lang]).then(() => bus.emit("finale"));
    }, 500);
  }

  private playBgm(key: string): void {
    if (this.bgm?.key === key && this.bgm.isPlaying) {
      this.applyMute();
      return;
    }
    this.bgm?.stop();
    this.bgm = this.sound.add(key, { loop: true, volume: 0.38 });
    if (!store.data.muted) this.bgm.play();
  }

  private playSfx(key: string, volume: number): void {
    if (store.data.muted) return;
    this.sound.play(key, { volume });
  }

  private applyMute(): void {
    this.sound.mute = store.data.muted;
    if (!store.data.muted && this.bgm && !this.bgm.isPlaying) this.bgm.play();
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
