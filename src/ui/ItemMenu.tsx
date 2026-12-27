import { useEffect, useState } from "react";
import { bus } from "../game/bus";
import { itemCopy, petCopy, t } from "../i18n/strings";
import { store } from "../state/store";
import type { ItemId, PetId } from "../state/store";

interface MenuPayload {
  pet: PetId;
  items: ItemId[];
}

export function ItemMenu() {
  const [menu, setMenu] = useState<MenuPayload | null>(null);

  useEffect(
    () =>
      bus.on("item-menu", (payload) => {
        const next = payload as MenuPayload;
        const owned = store.data.items;
        setMenu({
          pet: next.pet,
          items: next.items.filter((item, index, list) => owned.includes(item) && list.indexOf(item) === index),
        });
      }),
    [],
  );

  useEffect(() => {
    if (!menu) return;
    const finish = (choice: ItemId | null) => {
      setMenu(null);
      bus.emit("item-menu:done", choice);
    };
    const onKey = (event: KeyboardEvent) => {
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

  return (
    <div className="item-menu">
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
                className="item-menu-choice"
                onClick={() => {
                  setMenu(null);
                  bus.emit("item-menu:done", id);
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
          className="btn"
          onClick={() => {
            setMenu(null);
            bus.emit("item-menu:done", null);
          }}
        >
          {t(lang, "itemMenuCancel")}
        </button>
      </div>
    </div>
  );
}
