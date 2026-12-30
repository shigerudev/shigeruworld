/** Face anchors for the catharsis mental photograph (1280×800). */
export const CATHARSIS_PHOTO_SRC = "./__cursor/assets/catharsis_group_photo.webp";
export const CATHARSIS_PHOTO_W = 1280;
export const CATHARSIS_PHOTO_H = 800;
/** Bottom band reserved for the dialogue box (image pixels). */
export const CATHARSIS_DIALOGUE_SAFE_Y = 612;

export type CatharsisFaceId =
  | "orsy"
  | "neih"
  | "dash"
  | "paola"
  | "dax"
  | "saulo"
  | "mami"
  | "girl"
  | "amelia"
  | "hugo"
  | "player";

export type CatharsisFace = {
  id: CatharsisFaceId;
  faceCenter: { x: number; y: number };
  faceBox: { x: number; y: number; width: number; height: number };
};

export const CATHARSIS_FACES: Record<CatharsisFaceId, CatharsisFace> = {
  player: {
    id: "player",
    faceCenter: { x: 624, y: 268 },
    faceBox: { x: 536, y: 176, width: 176, height: 186 },
  },
  girl: {
    id: "girl",
    faceCenter: { x: 452, y: 292 },
    faceBox: { x: 352, y: 204, width: 188, height: 180 },
  },
  hugo: {
    id: "hugo",
    faceCenter: { x: 716, y: 74 },
    faceBox: { x: 640, y: 2, width: 152, height: 148 },
  },
  amelia: {
    id: "amelia",
    faceCenter: { x: 846, y: 92 },
    faceBox: { x: 776, y: 14, width: 140, height: 156 },
  },
  orsy: {
    id: "orsy",
    faceCenter: { x: 410, y: 80 },
    faceBox: { x: 346, y: 6, width: 136, height: 144 },
  },
  neih: {
    id: "neih",
    faceCenter: { x: 536, y: 104 },
    faceBox: { x: 468, y: 24, width: 144, height: 160 },
  },
  mami: {
    id: "mami",
    faceCenter: { x: 992, y: 124 },
    faceBox: { x: 922, y: 50, width: 146, height: 154 },
  },
  dax: {
    id: "dax",
    faceCenter: { x: 1132, y: 96 },
    faceBox: { x: 1052, y: 14, width: 166, height: 162 },
  },
  saulo: {
    id: "saulo",
    faceCenter: { x: 846, y: 322 },
    faceBox: { x: 770, y: 240, width: 152, height: 164 },
  },
  dash: {
    id: "dash",
    faceCenter: { x: 160, y: 82 },
    faceBox: { x: 88, y: 4, width: 138, height: 146 },
  },
  paola: {
    id: "paola",
    faceCenter: { x: 276, y: 112 },
    faceBox: { x: 206, y: 30, width: 146, height: 156 },
  },
};

/** Map dialogue speakers to photo face ids. */
export const CATHARSIS_SPEAKER_FACE: Record<string, CatharsisFaceId> = {
  orsy: "orsy",
  neih: "neih",
  dash: "dash",
  pao: "paola",
  dax: "dax",
  saulo: "saulo",
  mami: "mami",
  rescuer: "girl",
  amelia: "amelia",
  hugo: "hugo",
  player: "player",
};

let photoPreload: Promise<void> | null = null;

export function preloadCatharsisPhoto(): Promise<void> {
  if (photoPreload) return photoPreload;
  photoPreload = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = CATHARSIS_PHOTO_SRC;
  });
  return photoPreload;
}
