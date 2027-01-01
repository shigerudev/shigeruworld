/**
 * Standard Gamepad API support (Steam Deck / Xbox / PlayStation style pads).
 * Translates controller input into the game's existing keyboard, touch and click
 * paths, so keyboard and touch behavior stay exactly as they were.
 */
import { bus } from "../game/bus";
import { store } from "../state/store";

const DEADZONE = 0.25;
const PRESS = 0.5;
const REPEAT_DELAY = 380;
const REPEAT_RATE = 150;
const SCROLL_SPEED = 900; // px per second at full tilt

const BTN = {
  A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7,
  SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15,
} as const;

type Dir = "up" | "down" | "left" | "right";

interface KeySpec { key: string; code: string; keyCode: number }
const KEYS: Record<string, KeySpec> = {
  e: { key: "e", code: "KeyE", keyCode: 69 },
  enter: { key: "Enter", code: "Enter", keyCode: 13 },
  escape: { key: "Escape", code: "Escape", keyCode: 27 },
  g: { key: "g", code: "KeyG", keyCode: 71 },
  m: { key: "m", code: "KeyM", keyCode: 77 },
  arrowup: { key: "ArrowUp", code: "ArrowUp", keyCode: 38 },
  arrowdown: { key: "ArrowDown", code: "ArrowDown", keyCode: 40 },
  arrowleft: { key: "ArrowLeft", code: "ArrowLeft", keyCode: 37 },
  arrowright: { key: "ArrowRight", code: "ArrowRight", keyCode: 39 },
};

function makeKey(type: "keydown" | "keyup", spec: KeySpec, repeat = false): KeyboardEvent {
  const ev = new KeyboardEvent(type, { key: spec.key, code: spec.code, bubbles: true, cancelable: true, repeat });
  // Phaser reads the legacy keyCode, which the constructor cannot set.
  try {
    Object.defineProperty(ev, "keyCode", { get: () => spec.keyCode });
    Object.defineProperty(ev, "which", { get: () => spec.keyCode });
  } catch { /* ignore */ }
  return ev;
}

function tapKey(name: keyof typeof KEYS): void {
  const spec = KEYS[name];
  const target = document.activeElement instanceof HTMLElement ? document.activeElement : window;
  target.dispatchEvent(makeKey("keydown", spec));
  target.dispatchEvent(makeKey("keyup", spec));
}

/** Held movement keys for DOM scenes that read key state (Nyx ending walk). */
const heldKeys = new Set<keyof typeof KEYS>();
function setHeld(name: keyof typeof KEYS, down: boolean): void {
  if (down && !heldKeys.has(name)) {
    heldKeys.add(name);
    window.dispatchEvent(makeKey("keydown", KEYS[name]));
  } else if (!down && heldKeys.has(name)) {
    heldKeys.delete(name);
    window.dispatchEvent(makeKey("keyup", KEYS[name]));
  }
}

export interface GamepadUiState {
  connected: boolean;
  active: boolean;
  legend: boolean;
}
let uiState: GamepadUiState = { connected: false, active: false, legend: false };
const listeners = new Set<() => void>();
function setUi(patch: Partial<GamepadUiState>): void {
  const next = { ...uiState, ...patch };
  if (next.connected === uiState.connected && next.active === uiState.active && next.legend === uiState.legend) return;
  const activeChanged = next.active !== uiState.active;
  uiState = next;
  document.documentElement.classList.toggle("gamepad-active", next.active);
  listeners.forEach((fn) => fn());
  if (activeChanged) bus.emit("gamepad-mode", next.active);
}
export const gamepadUi = {
  get: (): GamepadUiState => uiState,
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  setLegend(open: boolean): void {
    setUi({ legend: open });
  },
};

function visible(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  if (el.closest('[aria-hidden="true"]')) return false;
  if (typeof el.checkVisibility === "function") {
    return el.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true });
  }
  const st = getComputedStyle(el);
  return st.visibility !== "hidden" && st.display !== "none";
}

function q(selector: string): HTMLElement | null {
  const list = Array.from(document.querySelectorAll(selector));
  for (let i = list.length - 1; i >= 0; i--) if (visible(list[i])) return list[i] as HTMLElement;
  return null;
}

/** Topmost UI layer that should receive menu-style navigation, or null in free movement. */
function uiLayer(): HTMLElement | null {
  const priority = [
    ".memory-diary-overlay",
    ".memory-popup.is-open",
    ".sw-survey-panel",
    ".gear-screen",
    ".pc-screen",
    ".item-menu",
    ".item-reveal",
    ".finale-card",
    ".player-name",
    ".rescuer-name",
    ".dialogue",
    ".nyx-stage",
    ".prologue",
    ".title-screen",
    ".haunt-menu",
    ".haunted-title",
    ".redemption-ending",
    ".happy-apartment",
    ".story-polaroid",
    ".story-dinner",
    ".story-white",
    ".uninstall-panel",
    ".pump-result",
    ".rave-note",
    ".agent-popup",
  ];
  const haunted = q('[data-testid="haunted-title"]');
  for (const sel of priority) {
    const el = q(sel);
    if (!el) continue;
    if (haunted && el.closest(".haunt-normal")) continue;
    return el;
  }
  if (haunted && haunted.dataset.shown === "haunt") return haunted;
  const nyx = q(".nyx-ending");
  if (nyx && !nyx.classList.contains("walk-stick")) return nyx;
  // Generic overlay with buttons not covered above.
  const overlays = Array.from(document.querySelectorAll<HTMLElement>(".overlay"));
  for (let i = overlays.length - 1; i >= 0; i--) {
    if (visible(overlays[i]) && overlays[i].querySelector("button")) return overlays[i];
  }
  return null;
}

function inNyxWalk(): boolean {
  return Boolean(q(".nyx-ending.walk-stick"));
}

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([type="hidden"]), textarea, select, [tabindex]:not([tabindex="-1"])';

function focusables(layer: HTMLElement): HTMLElement[] {
  const scope: ParentNode = layer.classList.contains("gear-screen") ? layer.closest(".gear") ?? layer : layer;
  return Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (!visible(el)) return false;
    if (el.closest(".touch, .gamepad-legend, .gamepad-toast, .gamepad-controls-entry")) return false;
    if (el.getAttribute("aria-hidden") === "true") return false;
    const st = getComputedStyle(el);
    return st.pointerEvents !== "none" || el.matches("input, textarea");
  });
}

let focused: HTMLElement | null = null;
function setFocus(el: HTMLElement | null): void {
  if (focused && focused !== el) focused.classList.remove("gamepad-focus");
  focused = el;
  if (el) {
    el.classList.add("gamepad-focus");
    try { el.focus({ preventScroll: true }); } catch { /* ignore */ }
    el.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
}

function center(el: HTMLElement): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function initialFocus(layer: HTMLElement, items: HTMLElement[]): HTMLElement {
  const scope = layer.classList.contains("title-screen") ? layer.querySelector<HTMLElement>(".title-menu") : null;
  const pool = scope ? items.filter((el) => scope.contains(el)) : items;
  return pool.find((el) => el.matches(".primary, .btn.primary")) ?? pool[0] ?? items[0];
}

function moveFocus(layer: HTMLElement, dir: Dir): void {
  const items = focusables(layer);
  if (!items.length) return;
  const current = focused && items.includes(focused) ? focused : null;
  if (!current) {
    setFocus(initialFocus(layer, items));
    return;
  }
  const c = center(current);
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === current) continue;
    const p = center(el);
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    let primary = 0;
    let secondary = 0;
    if (dir === "up") { primary = -dy; secondary = Math.abs(dx); }
    if (dir === "down") { primary = dy; secondary = Math.abs(dx); }
    if (dir === "left") { primary = -dx; secondary = Math.abs(dy); }
    if (dir === "right") { primary = dx; secondary = Math.abs(dy); }
    if (primary <= 4) continue;
    const score = primary + secondary * 2.5;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) {
    setFocus(best);
    return;
  }
  // Nothing in that direction: wrap linearly through the list.
  const index = items.indexOf(current);
  const forward = dir === "down" || dir === "right";
  setFocus(items[(index + (forward ? 1 : -1) + items.length) % items.length]);
}

function isEditable(el: Element | null): boolean {
  return el instanceof HTMLElement && (el.matches("input, textarea, select") || el.isContentEditable);
}

function scrollables(): HTMLElement[] {
  const out: HTMLElement[] = [];
  const all = document.querySelectorAll<HTMLElement>("body *");
  for (const el of Array.from(all)) {
    if (el.scrollHeight <= el.clientHeight + 2 && el.scrollWidth <= el.clientWidth + 2) continue;
    const st = getComputedStyle(el);
    const oy = /(auto|scroll)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 2;
    const ox = /(auto|scroll)/.test(st.overflowX) && el.scrollWidth > el.clientWidth + 2;
    if ((oy || ox) && visible(el)) out.push(el);
  }
  return out;
}

function applyDeadzone(x: number, y: number): { x: number; y: number } {
  const mag = Math.hypot(x, y);
  if (mag < DEADZONE) return { x: 0, y: 0 };
  const scaled = Math.min(1, (mag - DEADZONE) / (1 - DEADZONE));
  return { x: (x / mag) * scaled, y: (y / mag) * scaled };
}

interface PadSnapshot { buttons: boolean[]; axes: number[] }

export function startGamepad(): () => void {
  let raf = 0;
  let prev: PadSnapshot = { buttons: [], axes: [] };
  let lastTime = performance.now();
  let seenPad = false;
  let moveSent = { x: 0, y: 0, run: false };
  let navDir: Dir | null = null;
  let navNext = 0;
  let layerSeen: HTMLElement | null = null;
  let legendTimer = 0;

  const markActive = () => {
    if (!uiState.active) setUi({ active: true });
  };

  const onConnected = () => {
    seenPad = true;
    setUi({ connected: true, legend: true });
    bus.emit("gamepad-toast", { connected: true });
    window.clearTimeout(legendTimer);
    legendTimer = window.setTimeout(() => setUi({ legend: false }), 7000);
  };
  const onDisconnected = () => {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
    if (pads.some((p) => p && p.connected)) return;
    setUi({ connected: false, active: false, legend: false });
    bus.emit("gamepad-toast", { connected: false });
    releaseMovement();
  };
  const onTouch = (event: PointerEvent) => {
    if (event.pointerType === "touch" && uiState.active) setUi({ active: false });
  };
  window.addEventListener("gamepadconnected", onConnected);
  window.addEventListener("gamepaddisconnected", onDisconnected);
  window.addEventListener("pointerdown", onTouch, true);

  function releaseMovement(): void {
    if (moveSent.x !== 0 || moveSent.y !== 0 || moveSent.run) {
      moveSent = { x: 0, y: 0, run: false };
      bus.emit("touch", { x: 0, y: 0, run: false });
    }
    setHeld("arrowleft", false);
    setHeld("arrowright", false);
    setHeld("arrowup", false);
    setHeld("arrowdown", false);
  }

  function pickPad(): Gamepad | null {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
    const live = pads.filter((p): p is Gamepad => Boolean(p && p.connected));
    if (!live.length) return null;
    return live.find((p) => p.mapping === "standard") ?? live[0];
  }

  function pressA(layer: HTMLElement | null): void {
    if (uiState.legend) {
      setUi({ legend: false });
      return;
    }
    const active = document.activeElement;
    if (isEditable(active)) {
      // Typing with the Steam on-screen keyboard: leave it alone.
      return;
    }
    if (layer) {
      const input = Array.from(layer.querySelectorAll<HTMLElement>("input, textarea")).find((el) => visible(el));
      if (input && (!focused || focused === input || !layer.contains(focused))) {
        setFocus(input);
        return;
      }
      const isDialogue = layer.classList.contains("dialogue") || layer.classList.contains("nyx-stage");
      if (isDialogue) {
        const choices = Array.from(layer.querySelectorAll<HTMLElement>(".choices button")).filter((el) => visible(el));
        if (choices.length) {
          const pick = focused && choices.includes(focused) ? focused : choices[0];
          pick.click();
          setFocus(null);
          return;
        }
        tapKey("e");
        return;
      }
      if (focused && focused.isConnected && (layer.contains(focused) || focused.closest(".gear, .pc, .overlay")) && visible(focused)) {
        focused.click();
        return;
      }
      if (layer.classList.contains("title-screen")) {
        const menu = layer.querySelector<HTMLElement>(".title-menu");
        if (!menu) {
          tapKey("enter");
          return;
        }
        const first = focusables(menu)[0];
        if (first) { setFocus(first); first.click(); }
        return;
      }
      if (layer.matches('[data-testid="haunted-title"]')) {
        const first = focusables(layer)[0];
        if (first) setFocus(first);
        return;
      }
      // Nothing focused yet: same as E / Enter / Space, which these screens already handle.
      tapKey("e");
      tapKey("enter");
      return;
    }
    // Small memory notice: A opens the full memory card.
    const teaser = q(".memory-popup:not(.is-open) .memory-popup-trigger");
    if (teaser) {
      teaser.click();
      return;
    }
    // Overworld: same as the touch action button / E.
    bus.emit("touch", { action: true });
  }

  function pressB(layer: HTMLElement | null): void {
    if (uiState.legend) {
      setUi({ legend: false });
      return;
    }
    if (isEditable(document.activeElement)) (document.activeElement as HTMLElement).blur();
    const openMemory = q(".memory-popup.is-open, .memory-diary-overlay");
    if (openMemory) {
      const close = openMemory.querySelector<HTMLElement>(".memory-popup-close");
      if (close) { close.click(); return; }
    }
    const teaser = q(".memory-popup:not(.is-open)");
    if (teaser && !layer) {
      tapKey("escape");
      return;
    }
    if (layer && (layer.classList.contains("item-menu") || layer.classList.contains("sw-survey-panel"))) {
      if (layer.classList.contains("sw-survey-panel")) {
        layer.querySelector<HTMLElement>(".sw-survey-close")?.click();
        return;
      }
      tapKey("escape");
      return;
    }
    if (layer && (layer.classList.contains("gear-screen") || layer.classList.contains("pc-screen"))) {
      tapKey("escape");
      return;
    }
    if (layer && layer.classList.contains("agent-popup")) return; // it dismisses itself
    if (layer && layer.classList.contains("rave-note")) {
      layer.querySelector<HTMLElement>(".rave-note-close")?.click();
      return;
    }
    tapKey("escape");
  }

  function pressStart(): void {
    if (uiState.legend) setUi({ legend: false });
    const gearOrPc = q(".gear-screen, .pc-screen");
    if (gearOrPc) {
      tapKey("escape");
      return;
    }
    if (!q(".game-host")) return; // title / prologue: no menu
    tapKey("g");
  }

  function pressSelect(): void {
    if (!q(".game-host")) return;
    if (q(".gear-screen")) { tapKey("escape"); return; }
    tapKey("g");
  }

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const pad = pickPad();
    if (!pad) {
      if (seenPad && uiState.connected) onDisconnected();
      prev = { buttons: [], axes: [] };
      return;
    }
    if (!uiState.connected) {
      // Some browsers expose a pad only after a button press, without the event.
      onConnected();
    }
    const buttons = pad.buttons.map((b) => b.pressed || b.value > PRESS);
    const axes = Array.from(pad.axes);
    const was = (i: number) => Boolean(prev.buttons[i]);
    const down = (i: number) => Boolean(buttons[i]);
    const pressed = (i: number) => down(i) && !was(i);

    const anyButton = buttons.some(Boolean);
    const lx = axes[0] ?? 0;
    const ly = axes[1] ?? 0;
    const rx = axes[2] ?? 0;
    const ry = axes[3] ?? 0;
    if (anyButton || Math.hypot(lx, ly) > DEADZONE || Math.hypot(rx, ry) > DEADZONE) markActive();

    const layer = uiLayer();
    if (layer !== layerSeen) {
      layerSeen = layer;
      if (focused) setFocus(null);
      if (layer) {
        const choices = Array.from(layer.querySelectorAll<HTMLElement>(".choices button")).filter((el) => visible(el));
        if (choices.length) setFocus(choices[0]);
      }
    } else if (layer && focused && !focused.isConnected) {
      setFocus(null);
      const choices = Array.from(layer.querySelectorAll<HTMLElement>(".choices button")).filter((el) => visible(el));
      if (choices.length) setFocus(choices[0]);
    }
    // Dialogue choices can appear after the typewriter finishes on the same layer.
    if (layer && !focused && (layer.classList.contains("dialogue") || layer.classList.contains("nyx-stage"))) {
      const choices = Array.from(layer.querySelectorAll<HTMLElement>(".choices button")).filter((el) => visible(el));
      if (choices.length) setFocus(choices[0]);
    }

    // Direction from D-pad or left stick.
    let dir: Dir | null = null;
    if (down(BTN.UP)) dir = "up";
    else if (down(BTN.DOWN)) dir = "down";
    else if (down(BTN.LEFT)) dir = "left";
    else if (down(BTN.RIGHT)) dir = "right";
    else if (Math.hypot(lx, ly) > 0.5) dir = Math.abs(lx) > Math.abs(ly) ? (lx < 0 ? "left" : "right") : (ly < 0 ? "up" : "down");

    const pump = q(".story-pump");
    const walk = inNyxWalk();
    const navMode = Boolean(layer) && !walk && !pump;

    if (navMode && layer) {
      if (dir) {
        if (dir !== navDir) {
          navDir = dir;
          navNext = now + REPEAT_DELAY;
          moveFocus(layer, dir);
        } else if (now >= navNext) {
          navNext = now + REPEAT_RATE;
          moveFocus(layer, dir);
        }
      } else {
        navDir = null;
      }
      releaseMovement();
    } else {
      navDir = null;
      // Movement: left stick (analog) or D-pad (digital), 8-direction like the touch stick.
      let mx = 0;
      let my = 0;
      const stick = applyDeadzone(lx, ly);
      if (stick.x !== 0 || stick.y !== 0) {
        mx = stick.x;
        my = stick.y;
      }
      let dx = (down(BTN.RIGHT) ? 1 : 0) - (down(BTN.LEFT) ? 1 : 0);
      let dy = (down(BTN.DOWN) ? 1 : 0) - (down(BTN.UP) ? 1 : 0);
      if (dx !== 0 && dy !== 0) { dx *= 0.707; dy *= 0.707; }
      if (dx !== 0 || dy !== 0) { mx = dx; my = dy; }
      const run = down(BTN.RB) || down(BTN.RT) || Math.hypot(lx, ly) > 0.95;
      if (pump) {
        releaseMovement();
      } else if (walk) {
        // Nyx ending walk reads arrow keys and the touch bus.
        if (mx !== moveSent.x || my !== moveSent.y) {
          moveSent = { x: mx, y: my, run: false };
          bus.emit("touch", { x: mx, y: my });
        }
      } else if (mx !== moveSent.x || my !== moveSent.y || run !== moveSent.run) {
        moveSent = { x: mx, y: my, run };
        bus.emit("touch", { x: mx, y: my, run });
      }
    }

    if (pressed(BTN.A)) pressA(layer);
    if (pressed(BTN.B)) pressB(layer);
    if (pressed(BTN.START)) pressStart();
    if (pressed(BTN.SELECT)) pressSelect();
    if (pressed(BTN.Y)) {
      // Y: same as M (mute toggle) while playing.
      if (q(".game-host")) tapKey("m");
    }

    // Right stick scroll.
    const sx = Math.abs(rx) > DEADZONE ? rx : 0;
    const sy = Math.abs(ry) > DEADZONE ? ry : 0;
    if (sx !== 0 || sy !== 0) {
      const targets = scrollables();
      const layerTargets = layer ? targets.filter((el) => layer.contains(el) || el.contains(layer) || el === layer) : [];
      const list = layerTargets.length ? layerTargets : targets;
      const target = list.find((el) => focused && el.contains(focused)) ?? list[list.length - 1];
      if (target) {
        const curve = (v: number) => Math.sign(v) * Math.pow(Math.min(1, (Math.abs(v) - DEADZONE) / (1 - DEADZONE)), 1.6);
        if (sy !== 0) target.scrollTop += curve(sy) * SCROLL_SPEED * dt;
        if (sx !== 0) target.scrollLeft += curve(sx) * SCROLL_SPEED * dt;
      }
    }

    prev = { buttons, axes };
  };
  raf = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(raf);
    window.clearTimeout(legendTimer);
    window.removeEventListener("gamepadconnected", onConnected);
    window.removeEventListener("gamepaddisconnected", onDisconnected);
    window.removeEventListener("pointerdown", onTouch, true);
    releaseMovement();
  };
}

export function gamepadLang(): "es" | "en" {
  return store.data.lang;
}
