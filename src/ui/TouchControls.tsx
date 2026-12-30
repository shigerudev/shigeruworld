import { useEffect, useRef, useState } from "react";
import { bus } from "../game/bus";
import { isPortraitMobile, isTouchUi, onPortraitChange } from "./isPortraitMobile";

const DEAD = 0.22;
const RUN_EDGE = 0.82;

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
  if (sx !== 0 && sy !== 0) {
    sx *= 0.707;
    sy *= 0.707;
  }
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
    const checkBlocked = () => {
      const root = document.querySelector(".app");
      if (!root) {
        setBlocked(false);
        return;
      }
      const locked =
        Boolean(root.querySelector(".dialogue")) ||
        Boolean(root.querySelector(".overlay")) ||
        Boolean(root.querySelector(".gear-screen")) ||
        Boolean(root.querySelector(".pc-screen")) ||
        Boolean(root.querySelector(".item-menu")) ||
        Boolean(root.querySelector(".item-reveal")) ||
        Boolean(root.querySelector(".story-pump")) ||
        Boolean(root.querySelector(".story-catharsis")) ||
        Boolean(root.querySelector(".story-polaroid")) ||
        Boolean(root.querySelector(".story-dinner")) ||
        Boolean(root.querySelector(".story-breath")) ||
        Boolean(root.querySelector(".story-uninstall")) ||
        Boolean(root.querySelector(".nyx-ending")) ||
        Boolean(root.querySelector(".rescuer-name")) ||
        Boolean(root.querySelector(".player-name"));
      setBlocked(locked);
    };
    checkBlocked();
    const obs = new MutationObserver(checkBlocked);
    const root = document.querySelector(".app");
    if (root) obs.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    const offDialogue = bus.on("dialogue", () => setBlocked(true));
    const offDone = bus.on("dialogue:done", () => {
      window.setTimeout(checkBlocked, 0);
    });
    return () => {
      obs.disconnect();
      offDialogue();
      offDone();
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

  const onZoneDown = (event: React.PointerEvent) => {
    if (blocked) return;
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
          onPointerDown={(e) => {
            e.preventDefault();
            bus.emit("gear", {});
          }}
        >
          G
        </button>
        <button
          type="button"
          className="touch-btn touch-action"
          data-testid="touch-action"
          onPointerDown={(e) => {
            e.preventDefault();
            bus.emit("touch", { x: 0, y: 0, action: true });
          }}
        >
          E
        </button>
      </div>
    </div>
  );
}
