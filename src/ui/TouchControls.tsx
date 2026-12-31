import { useEffect, useRef, useState } from "react";
import { bus } from "../game/bus";
import { store } from "../state/store";
import { isPortraitMobile, isTouchUi, onPortraitChange } from "./isPortraitMobile";

const DEAD = 0.22;
const RUN_EDGE = 0.82;
/** Any of these on screen means the joystick and buttons must get out of the way. */
const BLOCKERS = [
  ".dialogue", ".overlay", ".gear-screen", ".pc-screen", ".item-menu", ".item-reveal",
  ".nyx-stage", ".story-eyelids", ".story-white", ".story-uninstall", ".uninstall-panel",
  ".story-pump", ".story-catharsis", ".story-polaroid", ".story-dinner", ".story-breath",
  ".nyx-ending", ".player-name", ".rescuer-name",
].join(",");

function snap8(x: number, y: number): { x: number; y: number } {
  const mag = Math.hypot(x, y);
  if (mag < DEAD) return { x: 0, y: 0 };
  const angle = Math.atan2(y, x);
  const step = Math.PI / 4;
  const snapped = Math.round(angle / step) * step;
  let sx = Math.cos(snapped);
  let sy = Math.sin(snapped);
  if (Math.abs(sx) < 0.01) sx = 0;
  if (Math.abs(sy) < 0.01) sy = 0;
  return { x: sx, y: sy };
}

export function TouchControls() {
  const [enabled, setEnabled] = useState(() => isTouchUi());
  const [portrait, setPortrait] = useState(() => isPortraitMobile());
  const [blocked, setBlocked] = useState(false);
  const [runToggle, setRunToggle] = useState(false);
  const [stick, setStick] = useState<{
    active: boolean;
    baseX: number;
    baseY: number;
    knobX: number;
    knobY: number;
  }>({ active: false, baseX: 0, baseY: 0, knobX: 0, knobY: 0 });

  const zoneRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const actionPointerId = useRef<number | null>(null);
  const actionPointerHandledAt = useRef(0);
  const gearPointerId = useRef<number | null>(null);
  const gearPointerHandledAt = useRef(0);
  const runToggleRef = useRef(false);
  runToggleRef.current = runToggle;
  const radius = portrait ? 56 : 48;

  useEffect(() => onPortraitChange(setPortrait), []);

  useEffect(() => {
    const sync = () => setEnabled(isTouchUi());
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  useEffect(() => {
    const root = document.querySelector(".app");
    let sceneHidden = false;
    const checkBlocked = () => {
      // The Nyx ending walk phase reuses this joystick; it manages its own lock, so don't hide it there.
      const nyxWalk = Boolean(root?.querySelector(".nyx-ending.walk-stick"));
      setBlocked(!nyxWalk && (sceneHidden || store.uiLock || Boolean(root?.querySelector(BLOCKERS))));
    };
    checkBlocked();
    const obs = new MutationObserver(checkBlocked);
    if (root) obs.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    const offHidden = bus.on("controls-hidden", (hidden) => {
      sceneHidden = Boolean(hidden);
      checkBlocked();
    });
    const offDialogue = bus.on("dialogue", () => setBlocked(true));
    const offDone = bus.on("dialogue:done", () => {
      window.setTimeout(checkBlocked, 0);
    });
    const recheck = window.setInterval(checkBlocked, 250);
    return () => {
      obs.disconnect();
      offHidden();
      offDialogue();
      offDone();
      window.clearInterval(recheck);
    };
  }, []);

  const emitMove = (x: number, y: number, run: boolean) => {
    bus.emit("touch", { x, y, run: run || runToggleRef.current });
  };

  const clearMove = () => {
    pointerId.current = null;
    setStick((s) => ({ ...s, active: false }));
    emitMove(0, 0, false);
  };

  // Stop cleanly if an overlay appears mid-drag, or the window loses focus.
  useEffect(() => {
    if (blocked) clearMove();
    window.addEventListener("blur", clearMove);
    return () => window.removeEventListener("blur", clearMove);
  }, [blocked]);

  const onZoneDown = (event: React.PointerEvent) => {
    // A second finger in the zone must not steal the stick.
    if (blocked || pointerId.current !== null) return;
    event.preventDefault();
    const zone = zoneRef.current;
    if (!zone) return;
    zone.setPointerCapture(event.pointerId);
    pointerId.current = event.pointerId;
    const rect = zone.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    setStick({ active: true, baseX: x, baseY: y, knobX: x, knobY: y });
    emitMove(0, 0, false);
  };

  const onZoneMove = (event: React.PointerEvent) => {
    if (pointerId.current !== event.pointerId || !stick.active) return;
    event.preventDefault();
    const zone = zoneRef.current;
    if (!zone) return;
    const rect = zone.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    let dx = x - stick.baseX;
    let dy = y - stick.baseY;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) {
      dx = (dx / dist) * radius;
      dy = (dy / dist) * radius;
    }
    const nx = dx / radius;
    const ny = dy / radius;
    const dir = snap8(nx, ny);
    const edgeRun = Math.hypot(nx, ny) >= RUN_EDGE;
    setStick((s) => ({ ...s, knobX: s.baseX + dx, knobY: s.baseY + dy }));
    emitMove(dir.x, dir.y, edgeRun);
  };

  const onZoneUp = (event: React.PointerEvent) => {
    if (pointerId.current !== event.pointerId) return;
    clearMove();
  };

  if (!enabled) return null;

  return (
    <div
      className={`touch${blocked ? " touch-blocked" : ""}${portrait ? " touch-portrait" : ""}`}
      data-testid="touch-controls"
      aria-hidden={blocked}
    >
      <div
        className="touch-move-zone"
        ref={zoneRef}
        data-testid="touch-joystick-zone"
        onPointerDown={onZoneDown}
        onPointerMove={onZoneMove}
        onPointerUp={onZoneUp}
        onPointerCancel={onZoneUp}
        onLostPointerCapture={onZoneUp}
      >
        {stick.active && (
          <div className="joystick" data-testid="touch-joystick" style={{ left: stick.baseX, top: stick.baseY }}>
            <div className="joystick-base" />
            <div
              className="joystick-knob"
              style={{
                left: stick.knobX - stick.baseX,
                top: stick.knobY - stick.baseY,
              }}
            />
          </div>
        )}
      </div>
      <div className="touch-actions">
        <button
          type="button"
          className={`touch-btn touch-run${runToggle ? " active" : ""}`}
          data-testid="touch-run"
          aria-pressed={runToggle}
          onPointerDown={(e) => {
            e.preventDefault();
            setRunToggle((v) => {
              const next = !v;
              bus.emit("touch", { x: 0, y: 0, run: next, runOnly: true });
              return next;
            });
          }}
        >
          Run
        </button>
        <button
          type="button"
          className="touch-btn touch-gear"
          data-testid="touch-gear"
          aria-label="Shigeru Gear"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            gearPointerId.current = e.pointerId;
          }}
          onPointerUp={(e) => {
            if (gearPointerId.current !== e.pointerId) return;
            e.preventDefault();
            e.stopPropagation();
            gearPointerId.current = null;
            gearPointerHandledAt.current = performance.now();
            bus.emit("gear", {});
          }}
          onPointerCancel={() => {
            gearPointerId.current = null;
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (performance.now() - gearPointerHandledAt.current < 400) return;
            bus.emit("gear", {});
          }}
        >
          <span aria-hidden="true">⚙</span>
          <span>Gear</span>
        </button>
        <button
          type="button"
          className="touch-btn touch-action"
          data-testid="touch-action"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            actionPointerId.current = e.pointerId;
          }}
          onPointerUp={(e) => {
            if (actionPointerId.current !== e.pointerId) return;
            e.preventDefault();
            e.stopPropagation();
            actionPointerId.current = null;
            actionPointerHandledAt.current = performance.now();
            bus.emit("touch", { x: 0, y: 0, action: true });
          }}
          onPointerCancel={() => {
            actionPointerId.current = null;
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (performance.now() - actionPointerHandledAt.current < 400) return;
            bus.emit("touch", { x: 0, y: 0, action: true });
          }}
        >
          E
        </button>
      </div>
    </div>
  );
}
