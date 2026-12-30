/** Phone-sized portrait viewport (not tablets in landscape, not desktop). */
export function isPortraitMobile(width = window.innerWidth, height = window.innerHeight): boolean {
  return height >= width && width <= 900;
}

export function isTouchUi(): boolean {
  return window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(max-width: 900px)").matches;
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
