export interface CharSheet {
  file: string;
  frameWidth: number;
  frameHeight: number;
  cols: number;
  rows: number;
}

export interface GameManifest {
  chars: Record<string, CharSheet>;
  props: Record<string, string>;
  tiles: Record<string, string>;
  portraits: Record<string, string>;
  icons: Record<string, string>;
  ui: Record<string, string>;
}

export async function loadManifest(): Promise<GameManifest> {
  const response = await fetch("./game/manifest.json");
  if (!response.ok) throw new Error("Missing game manifest");
  return (await response.json()) as GameManifest;
}

export function assetUrl(path: string): string {
  return `./${path}`;
}
