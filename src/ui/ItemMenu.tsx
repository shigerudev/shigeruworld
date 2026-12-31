import { useEffect, useRef, useState } from "react";
import { bus } from "../game/bus";
import { itemCopy, petCopy, t } from "../i18n/strings";
import { store } from "../state/store";
import type { ItemId, PetId } from "../state/store";

interface MenuPayload {
  pet: PetId;
  items: ItemId[];
}

/** Guard against tap-through / ghost clicks from the touch Action button that just opened the menu. */
const TOUCH_GUARD_MS = 280;

export function ItemMenu() {
  const [menu, setMenu] = useState<MenuPayload | null>(null);
  const openedAtRef = useRef(0);

  useEffect(
    () =>
      bus.on("item-menu", (payload) => {
        const next = payload as MenuPayload;
        const owned = store.data.items;
        openedAtRef.current = performance.now();
        setMenu({
          pet: next.pet,
          items: next.items.filter((item, index, list) => owned.includes(item) && list.indexOf(item) === index),
        });
      }),
    [],
  );

  const finish = (choice: ItemId | null) => {
    setMenu(null);
    bus.emit("item-menu:done", choice);
  };

  useEffect(() => {
    if (!menu) return;
    const onKey = (event: KeyboardEvent) => {
      if (performance.now() - openedAtRef.current < 180) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        finish(null);
        return;
      }
      const index = Number(event.key) - 1;
      if (index >= 0 && index < menu.items.length) {
        event.preventDefault();
        event.stopPropagation();
        finish(menu.items[index]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  if (!menu) return null;
  const lang = store.data.lang;
  const petName = petCopy[lang][menu.pet].name;
  const guardActive = () => performance.now() - openedAtRef.current < TOUCH_GUARD_MS;

  return (
    <div
      className="item-menu"
      data-testid="item-menu"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="item-menu-card" role="dialog" aria-label={t(lang, "itemMenuTitle")}>
        <strong>
          {t(lang, "itemMenuTitle")} {petName}
        </strong>
        {menu.items.length === 0 ? (
          <p>{t(lang, "itemMenuEmpty")}</p>
        ) : (
          <div className="item-menu-grid">
            {menu.items.map((id, index) => (
              <button
                key={id}
                type="button"
                className="item-menu-choice"
                data-testid={`item-menu-choice-${id}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (guardActive()) return;
                  finish(id);
                }}
              >
                <img src={`./game/icons/item_${id}.png`} alt="" />
                <span>
                  {index + 1}. {itemCopy[lang][id].name}
                </span>
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className="btn"
          data-testid="item-menu-cancel"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (guardActive()) return;
            finish(null);
          }}
        >
          {t(lang, "itemMenuCancel")}
        </button>
      </div>
    </div>
  );
}
