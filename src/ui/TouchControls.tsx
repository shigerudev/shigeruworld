import { bus } from "../game/bus";

export function TouchControls() {
  const setMove = (x: number, y: number) => bus.emit("touch", { x, y });
  const clear = () => bus.emit("touch", { x: 0, y: 0 });

  return (
    <div className="touch">
      <div className="dpad">
        <button onPointerDown={() => setMove(0, -1)} onPointerUp={clear} onPointerLeave={clear}>
          ▲
        </button>
        <div>
          <button onPointerDown={() => setMove(-1, 0)} onPointerUp={clear} onPointerLeave={clear}>
            ◀
          </button>
          <button onPointerDown={() => setMove(1, 0)} onPointerUp={clear} onPointerLeave={clear}>
            ▶
          </button>
        </div>
        <button onPointerDown={() => setMove(0, 1)} onPointerUp={clear} onPointerLeave={clear}>
          ▼
        </button>
      </div>
      <button className="action" onPointerDown={() => bus.emit("touch", { x: 0, y: 0, action: true })}>
        E
      </button>
    </div>
  );
}
