import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { bus } from "./game/bus";
import "./styles.css";

declare global {
  interface Window {
    __shigeruBus?: typeof bus;
  }
}
/** Test hook for automated dialogue/phone checks (Playwright). */
window.__shigeruBus = bus;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
