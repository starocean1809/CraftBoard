import type { AppState } from "./types";

export const PALETTE: Record<string, string[]> = {
  transparent: ["transparent"],
  black: ["#1e1e1e"],
  white: ["#ffffff"],
  gray: ["#f8f9fa", "#e9ecef", "#ced4da", "#868e96", "#343a40"],
  red: ["#fff5f5", "#ffc9c9", "#ff8787", "#fa5252", "#e03131"],
  pink: ["#fff0f6", "#fcc2d7", "#f783ac", "#e64980", "#c2255c"],
  grape: ["#f8f0fc", "#eebefa", "#da77f2", "#be4bdb", "#9c36b5"],
  violet: ["#f3f0ff", "#d0bfff", "#9775fa", "#7950f2", "#6741d9"],
  blue: ["#e7f5ff", "#a5d8ff", "#4dabf7", "#228be6", "#1971c2"],
  cyan: ["#e3fafc", "#99e9f2", "#3bc9db", "#15aabf", "#0c8599"],
  teal: ["#e6fcf5", "#96f2d7", "#38d9a9", "#12b886", "#099268"],
  green: ["#ebfbee", "#b2f2bb", "#69db7c", "#40c057", "#2f9e44"],
  yellow: ["#fff9db", "#ffec99", "#ffd43b", "#fab005", "#f08c00"],
  orange: ["#fff4e6", "#ffd8a8", "#ffa94d", "#fd7e14", "#e8590c"],
  bronze: ["#f8f1ee", "#eaddd7", "#d2bab0", "#a18072", "#846358"],
};

export const STROKE_PICKS = ["#1e1e1e", "#e03131", "#2f9e44", "#1971c2", "#f08c00"];
export const BG_PICKS = ["transparent", "#ffc9c9", "#b2f2bb", "#a5d8ff", "#ffec99"];
export const CANVAS_BG_PICKS = ["#ffffff", "#f8f9fa", "#f5faff", "#fffce8", "#fdf8f6"];

export const FONT_FAMILIES: Record<number, { name: string; css: string }> = {
  1: { name: "Hand-drawn", css: "Excalifont, Xiaolai, Segoe UI Emoji" },
  2: { name: "Normal", css: "Nunito, Segoe UI Emoji" },
  3: { name: "Code", css: "'Comic Shanns', Segoe UI Emoji" },
  4: { name: "Assistant", css: "Assistant, system-ui, sans-serif" },
  5: { name: "Helvetica", css: "Helvetica, Arial, sans-serif" },
  6: { name: "Monospace", css: "Cascadia Code, Consolas, monospace" },
  7: { name: "Serif", css: "Georgia, 'Times New Roman', serif" },
};

export const FONT_SIZES = { S: 16, M: 20, L: 28, XL: 36 } as const;
export const LINE_HEIGHT = 1.25;
export const BOUND_TEXT_PADDING = 5;
export const GRID_SIZE = 20;
export const SELECTION_COLOR = "#6965db";
export const STICKY_COLOR = "#ffec99";

export const DEFAULT_APP_STATE: AppState = {
  tool: "selection",
  toolLocked: false,
  scrollX: 0,
  scrollY: 0,
  zoom: 1,
  selectedIds: {},
  editingGroupId: null,
  strokeColor: "#1e1e1e",
  backgroundColor: "transparent",
  fillStyle: "solid",
  strokeWidth: 2,
  strokeStyle: "solid",
  roughness: 1,
  roundness: true,
  opacity: 100,
  fontSize: 20,
  fontFamily: 1,
  textAlign: "left",
  startArrowhead: null,
  endArrowhead: "arrow",
  arrowType: "round",
  viewBackgroundColor: "#ffffff",
  theme: "light",
  gridMode: false,
  snapToGrid: true,
  zenMode: false,
  viewMode: false,
  arrowBinding: true,
  showStats: false,
  minimap: false,
  penMode: false,
};

export const PERSISTED_APP_KEYS: (keyof AppState)[] = [
  "scrollX",
  "scrollY",
  "zoom",
  "strokeColor",
  "backgroundColor",
  "fillStyle",
  "strokeWidth",
  "strokeStyle",
  "roughness",
  "roundness",
  "opacity",
  "fontSize",
  "fontFamily",
  "textAlign",
  "startArrowhead",
  "endArrowhead",
  "arrowType",
  "viewBackgroundColor",
  "gridMode",
  "snapToGrid",
  "arrowBinding",
];

export const randomId = () =>
  Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const randomSeed = () => Math.floor(Math.random() * 2 ** 31);
