import type { ZoneId } from "../state/store";

export interface AmbientDef {
  key: string;
  anim: string;
  x: number;
  y: number;
  scale?: number;
  depth?: number;
  drift?: boolean;
}

export const FX_SHEETS: Array<{ key: string; file: string; frameWidth: number; frameHeight: number; frames: number; rate: number }> = [
  { key: "fx_steam", file: "steam.png", frameWidth: 14, frameHeight: 22, frames: 8, rate: 8 },
  { key: "fx_fire", file: "fire.png", frameWidth: 18, frameHeight: 16, frames: 6, rate: 10 },
  { key: "fx_halo", file: "lamp_halo.png", frameWidth: 28, frameHeight: 28, frames: 6, rate: 6 },
  { key: "fx_moth", file: "moth.png", frameWidth: 10, frameHeight: 8, frames: 4, rate: 8 },
  { key: "fx_ripple", file: "ripple.png", frameWidth: 36, frameHeight: 16, frames: 6, rate: 7 },
  { key: "fx_led", file: "led.png", frameWidth: 8, frameHeight: 8, frames: 8, rate: 8 },
  { key: "fx_code", file: "screen_code.png", frameWidth: 32, frameHeight: 24, frames: 6, rate: 6 },
  { key: "fx_design", file: "screen_design.png", frameWidth: 32, frameHeight: 24, frames: 6, rate: 5 },
  { key: "fx_arcade", file: "screen_arcade.png", frameWidth: 32, frameHeight: 24, frames: 6, rate: 7 },
  { key: "fx_tv", file: "screen_tv.png", frameWidth: 32, frameHeight: 24, frames: 6, rate: 8 },
  { key: "fx_gb", file: "screen_gb.png", frameWidth: 32, frameHeight: 24, frames: 6, rate: 6 },
  { key: "fx_arrow", file: "arrow.png", frameWidth: 16, frameHeight: 16, frames: 4, rate: 6 },
  { key: "fx_city", file: "city.png", frameWidth: 260, frameHeight: 150, frames: 6, rate: 4 },
  { key: "fx_spark", file: "spark.png", frameWidth: 8, frameHeight: 8, frames: 4, rate: 8 },
];

const streetLamps: Array<[number, number, number]> = [
  [72, 352, 408],
  [188, 398, 448],
  [418, 398, 448],
  [618, 400, 450],
  [778, 402, 452],
  [882, 404, 454],
  [1128, 406, 456],
  [1266, 412, 472],
  [1340, 408, 458],
  [1488, 400, 450],
  [48, 690, 742],
  [178, 700, 760],
  [428, 620, 680],
  [512, 590, 650],
  [618, 820, 880],
  [678, 858, 922],
  [808, 700, 760],
  [958, 700, 760],
  [1068, 696, 765],
  [1130, 700, 760],
  [316, 841, 910],
  [560, 920, 980],
  [780, 910, 970],
  [1280, 860, 920],
  [1480, 760, 820],
];

function lampFx(): AmbientDef[] {
  return streetLamps.flatMap(([x, y, base]) => [
    { key: "fx_halo", anim: "fx_halo", x, y, scale: 1.15, depth: base + 1 },
    { key: "fx_moth", anim: "fx_moth", x: x - 10, y: y + 6, scale: 1, depth: base + 2, drift: true },
    { key: "fx_moth", anim: "fx_moth", x: x + 12, y: y - 4, scale: 0.9, depth: base + 2, drift: true },
  ]);
}

const apartment: AmbientDef[] = [
  { key: "fx_city", anim: "fx_city", x: 848, y: 168, scale: 1.05, depth: 2 },
  { key: "fx_steam", anim: "fx_steam", x: 316, y: 268, scale: 1.15, depth: 340 },
  { key: "fx_code", anim: "fx_code", x: 392, y: 236, scale: 3.4, depth: 360 },
  { key: "fx_code", anim: "fx_code", x: 512, y: 236, scale: 3.4, depth: 360 },
  { key: "fx_tv", anim: "fx_tv", x: 1198, y: 292, scale: 2.6, depth: 412 },
  { key: "fx_gb", anim: "fx_gb", x: 1072, y: 338, scale: 0.85, depth: 380 },
  { key: "fx_led", anim: "fx_led", x: 1094, y: 352, scale: 0.7, depth: 381 },
  { key: "fx_led", anim: "fx_led", x: 1168, y: 356, scale: 0.8, depth: 400 },
  { key: "fx_halo", anim: "fx_halo", x: 248, y: 360, scale: 1.6, depth: 528 },
  { key: "fx_steam", anim: "fx_steam", x: 1188, y: 548, scale: 1.1, depth: 670 },
];

const mami: AmbientDef[] = [
  { key: "fx_steam", anim: "fx_steam", x: 368, y: 214, scale: 1.3, depth: 330 },
  { key: "fx_steam", anim: "fx_steam", x: 430, y: 214, scale: 1.2, depth: 330 },
  { key: "fx_fire", anim: "fx_fire", x: 548, y: 338, scale: 1.7, depth: 368 },
  { key: "fx_fire", anim: "fx_fire", x: 572, y: 332, scale: 1.3, depth: 366 },
  { key: "fx_steam", anim: "fx_steam", x: 568, y: 292, scale: 1.2, depth: 350 },
  { key: "fx_steam", anim: "fx_steam", x: 668, y: 548, scale: 1.35, depth: 640 },
  { key: "fx_steam", anim: "fx_steam", x: 792, y: 548, scale: 1.2, depth: 640 },
  { key: "fx_halo", anim: "fx_halo", x: 1368, y: 430, scale: 1.5, depth: 520 },
];

const brossnet: AmbientDef[] = [
  { key: "fx_led", anim: "fx_led", x: 118, y: 250, scale: 1.4, depth: 340 },
  { key: "fx_led", anim: "fx_led", x: 118, y: 286, scale: 1.4, depth: 340 },
  { key: "fx_led", anim: "fx_led", x: 118, y: 322, scale: 1.4, depth: 340 },
  { key: "fx_code", anim: "fx_code", x: 292, y: 292, scale: 3.2, depth: 360 },
  { key: "fx_code", anim: "fx_code", x: 430, y: 292, scale: 3.2, depth: 360 },
  { key: "fx_steam", anim: "fx_steam", x: 196, y: 328, scale: 1.05, depth: 370 },
  { key: "fx_led", anim: "fx_led", x: 500, y: 356, scale: 1.1, depth: 380 },
  { key: "fx_design", anim: "fx_design", x: 980, y: 250, scale: 4.2, depth: 350 },
  { key: "fx_design", anim: "fx_design", x: 980, y: 328, scale: 2.4, depth: 360 },
  { key: "fx_led", anim: "fx_led", x: 1048, y: 250, scale: 1, depth: 350 },
  { key: "fx_steam", anim: "fx_steam", x: 668, y: 548, scale: 1.05, depth: 640 },
];

const capitol: AmbientDef[] = [
  { key: "fx_arcade", anim: "fx_arcade", x: 128, y: 176, scale: 2.2, depth: 286 },
  { key: "fx_arcade", anim: "fx_arcade", x: 312, y: 236, scale: 2.1, depth: 296 },
  { key: "fx_arcade", anim: "fx_arcade", x: 404, y: 236, scale: 2.1, depth: 296 },
  { key: "fx_code", anim: "fx_code", x: 768, y: 214, scale: 4.4, depth: 330 },
  { key: "fx_arrow", anim: "fx_arrow", x: 768, y: 214, scale: 2.2, depth: 331 },
  { key: "fx_arrow", anim: "fx_arrow", x: 700, y: 360, scale: 1.6, depth: 380 },
  { key: "fx_arrow", anim: "fx_arrow", x: 768, y: 360, scale: 1.6, depth: 380 },
  { key: "fx_arrow", anim: "fx_arrow", x: 836, y: 360, scale: 1.6, depth: 380 },
  { key: "fx_led", anim: "fx_led", x: 690, y: 150, scale: 1.2, depth: 330 },
  { key: "fx_led", anim: "fx_led", x: 846, y: 150, scale: 1.2, depth: 330 },
  { key: "fx_arcade", anim: "fx_arcade", x: 1148, y: 236, scale: 2.1, depth: 296 },
  { key: "fx_arcade", anim: "fx_arcade", x: 1240, y: 236, scale: 2.1, depth: 296 },
  { key: "fx_arcade", anim: "fx_arcade", x: 96, y: 360, scale: 1.8, depth: 420 },
  { key: "fx_arcade", anim: "fx_arcade", x: 96, y: 460, scale: 1.8, depth: 520 },
  { key: "fx_arcade", anim: "fx_arcade", x: 96, y: 560, scale: 1.8, depth: 600 },
  { key: "fx_arcade", anim: "fx_arcade", x: 1440, y: 360, scale: 1.8, depth: 420 },
  { key: "fx_arcade", anim: "fx_arcade", x: 1440, y: 480, scale: 1.8, depth: 540 },
  { key: "fx_arcade", anim: "fx_arcade", x: 1440, y: 580, scale: 1.8, depth: 620 },
  { key: "fx_steam", anim: "fx_steam", x: 292, y: 748, scale: 1.15, depth: 820 },
  { key: "fx_halo", anim: "fx_halo", x: 168, y: 700, scale: 1.4, depth: 780 },
];

const dream: AmbientDef[] = [
  { key: "fx_ripple", anim: "fx_ripple", x: 768, y: 568, scale: 2.2, depth: 590 },
  { key: "fx_ripple", anim: "fx_ripple", x: 300, y: 560, scale: 2, depth: 590 },
  { key: "fx_ripple", anim: "fx_ripple", x: 1220, y: 560, scale: 2, depth: 590 },
  { key: "fx_spark", anim: "fx_spark", x: 390, y: 340, scale: 2.2, depth: 420, drift: true },
  { key: "fx_spark", anim: "fx_spark", x: 768, y: 860, scale: 2.4, depth: 920, drift: true },
  { key: "fx_spark", anim: "fx_spark", x: 220, y: 480, scale: 1.6, depth: 520, drift: true },
  { key: "fx_spark", anim: "fx_spark", x: 1180, y: 420, scale: 1.6, depth: 500, drift: true },
  { key: "fx_spark", anim: "fx_spark", x: 640, y: 500, scale: 1.4, depth: 540, drift: true },
  { key: "fx_spark", anim: "fx_spark", x: 900, y: 620, scale: 1.4, depth: 660, drift: true },
  { key: "fx_halo", anim: "fx_halo", x: 648, y: 500, scale: 1.1, depth: 530 },
  { key: "fx_halo", anim: "fx_halo", x: 888, y: 500, scale: 1.1, depth: 530 },
];

const rave: AmbientDef[] = [
  { key: "fx_spark", anim: "fx_spark", x: 768, y: 520, scale: 2.4, depth: 560, drift: true },
  { key: "fx_spark", anim: "fx_spark", x: 700, y: 560, scale: 2, depth: 590, drift: true },
  { key: "fx_spark", anim: "fx_spark", x: 840, y: 500, scale: 2, depth: 540, drift: true },
  { key: "fx_led", anim: "fx_led", x: 768, y: 180, scale: 2, depth: 260 },
  { key: "fx_arcade", anim: "fx_arcade", x: 768, y: 200, scale: 3, depth: 250 },
  { key: "fx_spark", anim: "fx_spark", x: 560, y: 200, scale: 2, depth: 270, drift: true },
  { key: "fx_spark", anim: "fx_spark", x: 980, y: 200, scale: 2, depth: 270, drift: true },
  { key: "fx_ripple", anim: "fx_ripple", x: 300, y: 620, scale: 1.6, depth: 660 },
];

export function ambientFor(zone: ZoneId, raveMode: boolean): AmbientDef[] {
  if (zone === "street") {
    return [
      ...lampFx(),
      { key: "fx_ripple", anim: "fx_ripple", x: 768, y: 820, scale: 2.4, depth: 860 },
      { key: "fx_spark", anim: "fx_spark", x: 360, y: 700, scale: 1.3, depth: 740, drift: true },
      { key: "fx_spark", anim: "fx_spark", x: 980, y: 760, scale: 1.3, depth: 800, drift: true },
      { key: "fx_spark", anim: "fx_spark", x: 640, y: 900, scale: 1.3, depth: 940, drift: true },
      { key: "fx_spark", anim: "fx_spark", x: 1200, y: 820, scale: 1.3, depth: 860, drift: true },
    ];
  }
  if (zone === "apartment") return apartment;
  if (zone === "mami") return mami;
  if (zone === "brossnet") return brossnet;
  if (zone === "capitol") return capitol;
  if (zone === "dream") return raveMode ? rave : dream;
  return [];
}
