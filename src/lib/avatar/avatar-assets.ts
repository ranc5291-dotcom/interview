import type { AvatarPoseId, VisemeId } from "./visemes";

export interface AvatarPoint {
  x: number;
  y: number;
}

export interface AvatarMouthAnchor {
  cx: number;
  cy: number;
  width: number;
}

export interface AvatarPoseAsset {
  id: AvatarPoseId;
  src: string;
  label: string;
  mouth: AvatarMouthAnchor;
  /** Eye centres measured on the cleaned 640x640 pose, used for blinking. */
  eyes: [AvatarPoint, AvatarPoint];
}

export const AVATAR_POSE_ASSETS: Record<AvatarPoseId, AvatarPoseAsset> = {
  greet: {
    id: "greet",
    src: "/avatar/poses/greet.jpg",
    label: "Greeting you warmly",
    mouth: { cx: 323.5, cy: 155.5, width: 47 },
    eyes: [
      { x: 285, y: 80.5 },
      { x: 362, y: 80.5 },
    ],
  },
  explain: {
    id: "explain",
    src: "/avatar/poses/explain.jpg",
    label: "Explaining with open hands",
    mouth: { cx: 321.2, cy: 177.5, width: 43.5 },
    eyes: [
      { x: 284, y: 94 },
      { x: 360.5, y: 94 },
    ],
  },
  ask: {
    id: "ask",
    src: "/avatar/poses/ask.jpg",
    label: "Asking a question",
    mouth: { cx: 313.9, cy: 150.5, width: 47.8 },
    eyes: [
      { x: 283, y: 75 },
      { x: 358, y: 79.5 },
    ],
  },
  emphasis: {
    id: "emphasis",
    src: "/avatar/poses/emphasis.jpg",
    label: "Emphasising the key point",
    mouth: { cx: 320, cy: 147, width: 46 },
    eyes: [
      { x: 286, y: 74 },
      { x: 360.5, y: 77 },
    ],
  },
  settle: {
    id: "settle",
    src: "/avatar/poses/settle.jpg",
    label: "Wrapping up calmly",
    mouth: { cx: 320.5, cy: 169, width: 47 },
    eyes: [
      { x: 279.5, y: 91 },
      { x: 361.5, y: 89.5 },
    ],
  },
};

export const AVATAR_MOUTH_SPRITES: Record<VisemeId, string> = {
  rest: "/avatar/mouth/rest.png",
  M: "/avatar/mouth/M.png",
  AA: "/avatar/mouth/AA.png",
  EH: "/avatar/mouth/EH.png",
  IH: "/avatar/mouth/IH.png",
  OH: "/avatar/mouth/OH.png",
  UW: "/avatar/mouth/UW.png",
  FV: "/avatar/mouth/FV.png",
  TH: "/avatar/mouth/TH.png",
  S: "/avatar/mouth/S.png",
  D: "/avatar/mouth/D.png",
};

export const AVATAR_STATIC_IMAGES = {
  idle: "/interviewer-zennat-poster.jpg",
  listening: "/interviewer-zennat-listening.jpg",
  thinking: "/interviewer-zennat-thinking.jpg",
} as const;

export const AVATAR_IMAGE_SIZE = 640;
export const MOUTH_SPRITE_WIDTH = 256;
export const MOUTH_SPRITE_HEIGHT = 192;
export const MOUTH_SPRITE_REFERENCE_WIDTH = 128;
