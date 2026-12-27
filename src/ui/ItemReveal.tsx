import { useEffect, useState } from "react";
import { bus } from "../game/bus";
import { t } from "../i18n/strings";
import { store } from "../state/store";
import type { ItemId } from "../state/store";

interface RevealPayload {
  id: ItemId;
  name: string;
}

export function ItemReveal() {
  const [item, setItem] = useState<RevealPayload | null>(null);

  useEffect(() => bus.on("item-reveal", (payload) => setItem(payload as RevealPayload)), []);

  useEffect(() => {
    if (!item) return;
    const close = () => {
      setItem(null);
      bus.emit("item-reveal:done");
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "e" || event.key === "E" || event.key === " " || event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item]);

  if (!item) return null;
  const lang = store.data.lang;

  return (
    <div
      className="item-reveal"
      onClick={() => {
        setItem(null);
        bus.emit("item-reveal:done");
      }}
    >
      <div className="item-reveal-card">
        <img src={`./game/icons/item_${item.id}.png`} alt="" />
        <strong>{item.name}</strong>
        <span>{t(lang, "toastItem")}</span>
      </div>
    </div>
  );
}
