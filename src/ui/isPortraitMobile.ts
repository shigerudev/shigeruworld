/** Phone-sized portrait viewport. Keep in sync with the portrait media query in styles.css. */
export function isPortraitMobile(width = window.innerWidth, height = window.innerHeight): boolean {
  return height > width && width <= 640;
}

/** Touch hardware only: a narrow desktop window must not get touch controls. */
export function isTouchUi(): boolean {
  return window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0 || "ontouchstart" in window;
}

/** Subscribe to orientation / resize changes that affect portrait layout. */
export function onPortraitChange(handler: (portrait: boolean) => void): () => void {
  const emit = () => handler(isPortraitMobile());
  const mql = window.matchMedia("(orientation: portrait)");
  const onResize = () => emit();
  mql.addEventListener?.("change", onResize);
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);
  emit();
  return () => {
    mql.removeEventListener?.("change", onResize);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("orientationchange", onResize);
  };
}
