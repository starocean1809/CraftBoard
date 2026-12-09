export type ElementType =
  | "rectangle"
  | "diamond"
  | "ellipse"
  | "arrow"
  | "line"
  | "freedraw"
  | "text"
  | "image"
  | "frame"
  | "embeddable";

export type ToolType =
  | "selection"
  | "lasso"
  | "hand"
  | "rectangle"
  | "diamond"
  | "ellipse"
  | "arrow"
  | "line"
  | "freedraw"
  | "text"
  | "image"
  | "eraser"
  | "frame"
  | "embeddable"
  | "laser"
  | "bucket"
  | "sticky";

export type FillStyle = "hachure" | "cross-hatch" | "solid" | "zigzag";
export type StrokeStyle = "solid" | "dashed" | "dotted";
export type Arrowhead = null | "arrow" | "triangle" | "triangle_outline" | "dot" | "circle_outline" | "bar" | "diamond" | "diamond_outline";
export type ArrowType = "sharp" | "round" | "elbow";
export type TextAlign = "left" | "center" | "right";
export type Point = [number, number];

export interface Binding {
  elementId: string;
  fx: number; // normalised position inside bound element (0..1)
  fy: number;
}

export interface El {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  strokeColor: string;
  backgroundColor: string;
  fillStyle: FillStyle;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  roughness: number;
  opacity: number;
  roundness: boolean;
  seed: number;
  version: number;
  isDeleted?: boolean;
  groupIds: string[];
  frameId: string | null;
  locked: boolean;
  link: string | null;
  // linear / freedraw
  points?: Point[];
  pressures?: number[];
  startArrowhead?: Arrowhead;
  endArrowhead?: Arrowhead;
  arrowType?: ArrowType;
  elbowAxis?: "x" | "y";
  startBinding?: Binding | null;
  endBinding?: Binding | null;
  // text
  text?: string;
  fontSize?: number;
  fontFamily?: number;
  textAlign?: TextAlign;
  containerId?: string | null;
  // container
  boundTextId?: string | null;
  // image
  fileId?: string;
  scaleX?: number;
  scaleY?: number;
  // frame
  name?: string;
}

export interface AppState {
  tool: ToolType;
  toolLocked: boolean;
  scrollX: number;
  scrollY: number;
  zoom: number;
  selectedIds: Record<string, true>;
  editingGroupId: string | null;
  // current item styles
  strokeColor: string;
  backgroundColor: string;
  fillStyle: FillStyle;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  roughness: number;
  roundness: boolean;
  opacity: number;
  fontSize: number;
  fontFamily: number;
  textAlign: TextAlign;
  startArrowhead: Arrowhead;
  endArrowhead: Arrowhead;
  arrowType: ArrowType;
  // view
  viewBackgroundColor: string;
  theme: "light" | "dark" | "system";
  gridMode: boolean;
  snapToGrid: boolean;
  zenMode: boolean;
  viewMode: boolean;
  arrowBinding: boolean;
  showStats: boolean;
  minimap: boolean;
  penMode: boolean;
}

export interface FileData {
  id: string;
  dataURL: string;
  mimeType: string;
}

export interface SceneData {
  type: "craftboard";
  version: 2;
  elements: El[];
  appState: Partial<AppState>;
  files: Record<string, FileData>;
}

export interface Workflow {
  id: string;
  name: string;
  elements: El[];
  appState: Partial<AppState>;
  files: Record<string, FileData>;
  thumbnail: string;
  createdAt: number;
  updatedAt: number;
}

export interface LibraryItem {
  id: string;
  elements: El[];
  created: number;
}
