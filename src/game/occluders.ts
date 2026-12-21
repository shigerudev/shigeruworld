import type { ZoneId } from "../state/store";

/** Map-pixel crop of a tall object. `baseY` is the ground contact used for Y-sorting. */
export interface OccluderDef {
  x: number;
  y: number;
  w: number;
  h: number;
  baseY: number;
}

const street: OccluderDef[] = [
  // Street lamps, including the sakura banner posts.
  { x: 52, y: 328, w: 40, h: 82, baseY: 408 },
  { x: 168, y: 368, w: 40, h: 82, baseY: 448 },
  { x: 398, y: 368, w: 40, h: 82, baseY: 448 },
  { x: 598, y: 370, w: 40, h: 82, baseY: 450 },
  { x: 758, y: 372, w: 40, h: 82, baseY: 452 },
  { x: 862, y: 374, w: 40, h: 82, baseY: 454 },
  { x: 1108, y: 376, w: 40, h: 82, baseY: 456 },
  { x: 1246, y: 382, w: 40, h: 92, baseY: 472 },
  { x: 1320, y: 378, w: 40, h: 82, baseY: 458 },
  { x: 1468, y: 360, w: 44, h: 92, baseY: 450 },
  { x: 28, y: 640, w: 42, h: 104, baseY: 742 },
  { x: 156, y: 650, w: 44, h: 112, baseY: 760 },
  { x: 406, y: 560, w: 44, h: 122, baseY: 680 },
  { x: 490, y: 540, w: 46, h: 112, baseY: 650 },
  { x: 596, y: 760, w: 44, h: 122, baseY: 880 },
  { x: 656, y: 800, w: 44, h: 124, baseY: 922 },
  { x: 786, y: 640, w: 44, h: 122, baseY: 760 },
  { x: 936, y: 640, w: 44, h: 122, baseY: 760 },
  { x: 1046, y: 636, w: 44, h: 130, baseY: 765 },
  { x: 1108, y: 640, w: 44, h: 122, baseY: 760 },
  { x: 294, y: 790, w: 44, h: 122, baseY: 910 },
  { x: 538, y: 860, w: 44, h: 122, baseY: 980 },
  { x: 758, y: 850, w: 44, h: 122, baseY: 970 },
  { x: 1258, y: 800, w: 44, h: 122, baseY: 920 },
  { x: 1458, y: 700, w: 44, h: 122, baseY: 820 },
  // Trees: canopy and upper trunk.
  { x: 48, y: 520, w: 120, h: 226, baseY: 742 },
  { x: 800, y: 540, w: 130, h: 214, baseY: 750 },
  { x: 1288, y: 530, w: 150, h: 230, baseY: 756 },
  { x: 0, y: 800, w: 180, h: 210, baseY: 1004 },
  { x: 1320, y: 800, w: 216, h: 220, baseY: 1010 },
  { x: 980, y: 560, w: 120, h: 120, baseY: 676 },
  // Playground, benches, bins, bushes, planters.
  { x: 230, y: 620, w: 190, h: 150, baseY: 768 },
  { x: 430, y: 640, w: 150, h: 110, baseY: 748 },
  { x: 620, y: 680, w: 150, h: 80, baseY: 758 },
  { x: 1040, y: 640, w: 150, h: 120, baseY: 758 },
  { x: 250, y: 840, w: 110, h: 50, baseY: 888 },
  { x: 1080, y: 840, w: 120, h: 56, baseY: 894 },
  { x: 860, y: 600, w: 90, h: 50, baseY: 648 },
  { x: 180, y: 850, w: 50, h: 46, baseY: 894 },
  { x: 1180, y: 850, w: 50, h: 50, baseY: 898 },
  { x: 140, y: 740, w: 70, h: 50, baseY: 788 },
  { x: 540, y: 760, w: 70, h: 46, baseY: 804 },
  { x: 980, y: 730, w: 56, h: 40, baseY: 768 },
  { x: 1280, y: 740, w: 70, h: 46, baseY: 784 },
  { x: 110, y: 340, w: 90, h: 40, baseY: 378 },
  { x: 260, y: 340, w: 90, h: 40, baseY: 378 },
  { x: 460, y: 344, w: 80, h: 40, baseY: 382 },
  { x: 630, y: 344, w: 80, h: 40, baseY: 382 },
  { x: 830, y: 348, w: 80, h: 40, baseY: 386 },
  { x: 1080, y: 348, w: 80, h: 40, baseY: 386 },
  { x: 1190, y: 350, w: 80, h: 40, baseY: 388 },
  { x: 1420, y: 350, w: 80, h: 40, baseY: 388 },
];

const apartment: OccluderDef[] = [
  { x: 214, y: 300, w: 90, h: 210, baseY: 528 },
  { x: 48, y: 200, w: 180, h: 300, baseY: 530 },
  { x: 300, y: 200, w: 310, h: 150, baseY: 368 },
  { x: 400, y: 340, w: 110, h: 110, baseY: 456 },
  { x: 600, y: 150, w: 130, h: 230, baseY: 384 },
  { x: 1090, y: 250, w: 290, h: 160, baseY: 412 },
  { x: 1260, y: 440, w: 230, h: 250, baseY: 720 },
  { x: 1100, y: 490, w: 190, h: 160, baseY: 668 },
  { x: 54, y: 500, w: 120, h: 140, baseY: 650 },
  { x: 1370, y: 300, w: 120, h: 130, baseY: 424 },
  { x: 1390, y: 730, w: 110, h: 130, baseY: 864 },
];

const mami: OccluderDef[] = [
  { x: 1160, y: 150, w: 160, h: 250, baseY: 400 },
  { x: 1288, y: 360, w: 70, h: 90, baseY: 448 },
  { x: 1380, y: 390, w: 120, h: 250, baseY: 638 },
  { x: 490, y: 470, w: 370, h: 180, baseY: 720 },
  { x: 430, y: 530, w: 80, h: 160, baseY: 700 },
  { x: 830, y: 530, w: 90, h: 160, baseY: 700 },
  { x: 60, y: 150, w: 200, h: 250, baseY: 400 },
  { x: 250, y: 180, w: 220, h: 220, baseY: 400 },
  { x: 990, y: 150, w: 180, h: 250, baseY: 400 },
  { x: 1000, y: 480, w: 160, h: 120, baseY: 590 },
  { x: 1150, y: 480, w: 250, h: 170, baseY: 640 },
  { x: 1110, y: 620, w: 190, h: 110, baseY: 720 },
  { x: 60, y: 530, w: 200, h: 270, baseY: 808 },
];

const brossnet: OccluderDef[] = [
  { x: 50, y: 80, w: 90, h: 260, baseY: 336 },
  { x: 140, y: 150, w: 620, h: 200, baseY: 358 },
  { x: 760, y: 150, w: 440, h: 200, baseY: 348 },
  { x: 1310, y: 110, w: 180, h: 280, baseY: 396 },
  { x: 80, y: 540, w: 300, h: 170, baseY: 706 },
  { x: 550, y: 490, w: 300, h: 160, baseY: 648 },
  { x: 1030, y: 600, w: 220, h: 140, baseY: 736 },
  { x: 1230, y: 580, w: 220, h: 180, baseY: 766 },
  { x: 1390, y: 540, w: 70, h: 120, baseY: 656 },
];

const capitol: OccluderDef[] = [
  { x: 50, y: 70, w: 140, h: 220, baseY: 286 },
  { x: 240, y: 130, w: 210, h: 170, baseY: 296 },
  { x: 630, y: 80, w: 280, h: 250, baseY: 340 },
  { x: 1070, y: 130, w: 220, h: 170, baseY: 296 },
  { x: 40, y: 290, w: 110, h: 300, baseY: 586 },
  { x: 1390, y: 290, w: 110, h: 300, baseY: 586 },
  { x: 80, y: 660, w: 180, h: 200, baseY: 856 },
  { x: 240, y: 620, w: 200, h: 140, baseY: 756 },
  { x: 1140, y: 600, w: 330, h: 250, baseY: 856 },
  { x: 60, y: 840, w: 100, h: 110, baseY: 946 },
];

const dream: OccluderDef[] = [
  { x: 628, y: 788, w: 86, h: 132, baseY: 916 },
  { x: 838, y: 788, w: 86, h: 132, baseY: 916 },
  { x: 700, y: 786, w: 150, h: 78, baseY: 862 },
  { x: 700, y: 848, w: 140, h: 54, baseY: 902 },
  { x: 330, y: 270, w: 130, h: 150, baseY: 418 },
  { x: 140, y: 250, w: 160, h: 180, baseY: 430 },
  { x: 1080, y: 250, w: 180, h: 180, baseY: 430 },
  { x: 1040, y: 300, w: 160, h: 140, baseY: 430 },
  { x: 600, y: 430, w: 90, h: 90, baseY: 518 },
  { x: 850, y: 430, w: 90, h: 90, baseY: 518 },
  { x: 590, y: 540, w: 90, h: 90, baseY: 628 },
  { x: 850, y: 540, w: 90, h: 90, baseY: 628 },
  { x: 40, y: 240, w: 180, h: 200, baseY: 430 },
  { x: 1280, y: 240, w: 220, h: 210, baseY: 440 },
  { x: 200, y: 470, w: 80, h: 70, baseY: 536 },
  { x: 1240, y: 470, w: 90, h: 70, baseY: 536 },
  { x: 680, y: 140, w: 180, h: 90, baseY: 228 },
  { x: 430, y: 140, w: 140, h: 80, baseY: 216 },
  { x: 980, y: 140, w: 140, h: 80, baseY: 216 },
];

const rave: OccluderDef[] = [
  { x: 628, y: 788, w: 86, h: 132, baseY: 916 },
  { x: 838, y: 788, w: 86, h: 132, baseY: 916 },
  { x: 700, y: 786, w: 150, h: 78, baseY: 862 },
  { x: 700, y: 848, w: 140, h: 54, baseY: 902 },
  { x: 520, y: 80, w: 500, h: 180, baseY: 258 },
  { x: 500, y: 140, w: 140, h: 140, baseY: 276 },
  { x: 900, y: 140, w: 140, h: 140, baseY: 276 },
  { x: 140, y: 200, w: 280, h: 120, baseY: 316 },
  { x: 1160, y: 200, w: 260, h: 160, baseY: 356 },
  { x: 140, y: 430, w: 280, h: 120, baseY: 546 },
  { x: 1040, y: 460, w: 400, h: 90, baseY: 546 },
  { x: 140, y: 640, w: 220, h: 140, baseY: 776 },
  { x: 1140, y: 660, w: 220, h: 120, baseY: 776 },
  { x: 40, y: 180, w: 160, h: 160, baseY: 330 },
  { x: 1280, y: 160, w: 220, h: 180, baseY: 330 },
];

export function occludersFor(zone: ZoneId, raveMode: boolean): OccluderDef[] {
  if (zone === "dream" && raveMode) return rave;
  if (zone === "street") return street;
  if (zone === "apartment") return apartment;
  if (zone === "mami") return mami;
  if (zone === "brossnet") return brossnet;
  if (zone === "capitol") return capitol;
  if (zone === "dream") return dream;
  return [];
}
