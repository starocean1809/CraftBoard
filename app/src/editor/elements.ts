import type { AppState, El, ElementType, Point } from "./types";
import {
  BOUND_TEXT_PADDING,
  FONT_FAMILIES,
  LINE_HEIGHT,
  randomId,
  randomSeed,
} from "./constants";

export type Bounds = [number, number, number, number]; // x1 y1 x2 y2

export function newElement(type: ElementType, x: number, y: number, s: AppState, extra: Partial<El> = {}): El {
  const el: El = {
    id: randomId(),
    type,
    x,
    y,
    width: 0,
    height: 0,
    angle: 0,
    strokeColor: s.strokeColor,
    backgroundColor: type === "text" || type === "arrow" || type === "line" || type === "freedraw" ? "transparent" : s.backgroundColor,
    fillStyle: s.fillStyle,
    strokeWidth: s.strokeWidth,
    strokeStyle: s.strokeStyle,
    roughness: s.roughness,
    opacity: s.opacity,
    roundness: type === "rectangle" || type === "diamond" || type === "embeddable" ? s.roundness : type === "line" || type === "arrow" ? s.arrowType === "round" : false,
    seed: randomSeed(),
    version: 1,
    groupIds: [],
    frameId: null,
    locked: false,
    link: null,
    ...extra,
  };
  if (type === "arrow" || type === "line") {
    el.points = [[0, 0]];
    el.startArrowhead = type === "arrow" ? s.startArrowhead : null;
    el.endArrowhead = type === "arrow" ? s.endArrowhead : null;
    el.arrowType = type === "arrow" ? s.arrowType : s.roundness ? "round" : "sharp";
    if (type === "line") el.arrowType = "sharp";
    el.startBinding = null;
    el.endBinding = null;
  }
  if (type === "freedraw") {
    el.points = [[0, 0]];
    el.pressures = [];
  }
  if (type === "text") {
    el.text = "";
    el.fontSize = s.fontSize;
    el.fontFamily = s.fontFamily;
    el.textAlign = s.textAlign;
    el.containerId = null;
  }
  if (type === "frame") {
    el.name = "Frame";
    el.backgroundColor = "transparent";
    el.strokeColor = "#bbb";
    el.roughness = 0;
    el.strokeWidth = 2;
  }
  return Object.assign(el, extra);
}

// ---------- text ----------
let measureCtx: CanvasRenderingContext2D | null = null;
function ctx2d() {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d")!;
  return measureCtx;
}
export const fontString = (el: { fontSize?: number; fontFamily?: number }) =>
  `${el.fontSize || 20}px ${FONT_FAMILIES[el.fontFamily || 1]?.css || FONT_FAMILIES[1].css}`;

export function measureText(text: string, font: string, lineHeightPx: number) {
  const c = ctx2d();
  c.font = font;
  const lines = text.split("\n");
  let w = 0;
  for (const l of lines) w = Math.max(w, c.measureText(l).width);
  return { width: Math.ceil(w), height: Math.ceil(lines.length * lineHeightPx) };
}

export function wrapText(text: string, font: string, maxWidth: number) {
  const c = ctx2d();
  c.font = font;
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/(\s+)/);
    let line = "";
    for (const w of words) {
      const test = line + w;
      if (c.measureText(test).width > maxWidth && line.trim() !== "") {
        out.push(line.trimEnd());
        line = w.trimStart();
        // break very long words
        while (c.measureText(line).width > maxWidth && line.length > 1) {
          let i = line.length;
          while (i > 1 && c.measureText(line.slice(0, i)).width > maxWidth) i--;
          out.push(line.slice(0, i));
          line = line.slice(i);
        }
      } else line = test;
    }
    out.push(line);
  }
  return out.join("\n");
}

export function textLines(el: El, container?: El | null) {
  if (!el.text) return [""];
  if (container) {
    const maxW = Math.max(10, containerInnerWidth(container));
    return wrapText(el.text, fontString(el), maxW).split("\n");
  }
  return el.text.split("\n");
}

export function containerInnerWidth(c: El) {
  let w = c.width;
  if (c.type === "ellipse") w = c.width * Math.SQRT1_2;
  else if (c.type === "diamond") w = c.width / 2;
  else if (c.type === "arrow" || c.type === "line") w = Math.max(120, c.width * 0.5);
  return Math.max(10, w - BOUND_TEXT_PADDING * 2);
}

export function refreshTextDims(el: El, container?: El | null): El {
  const lh = (el.fontSize || 20) * LINE_HEIGHT;
  const lines = textLines(el, container);
  const m = measureText(lines.join("\n"), fontString(el), lh);
  const res = { ...el, width: Math.max(m.width, 1), height: m.height };
  if (container) return positionBoundText(res, container);
  return res;
}

export function positionBoundText(t: El, c: El): El {
  if (c.type === "arrow" || c.type === "line") {
    const mid = linearMidpoint(c);
    return { ...t, x: mid[0] - t.width / 2, y: mid[1] - t.height / 2, angle: 0 };
  }
  const cx = c.x + c.width / 2;
  const cy = c.y + c.height / 2;
  let x = cx - t.width / 2;
  if (t.textAlign === "left") x = c.x + (c.width - containerInnerWidth(c)) / 2;
  if (t.textAlign === "right") x = c.x + (c.width + containerInnerWidth(c)) / 2 - t.width;
  return { ...t, x, y: cy - t.height / 2, angle: c.angle };
}

export function linearMidpoint(el: El): Point {
  const pts = el.points || [[0, 0]];
  // midpoint along polyline length
  let total = 0;
  const segs: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    segs.push(d);
    total += d;
  }
  let half = total / 2;
  for (let i = 1; i < pts.length; i++) {
    if (half <= segs[i - 1]) {
      const t = segs[i - 1] ? half / segs[i - 1] : 0;
      return [el.x + pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, el.y + pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
    }
    half -= segs[i - 1];
  }
  return [el.x + pts[0][0], el.y + pts[0][1]];
}

// ---------- geometry ----------
export function rotatePoint(px: number, py: number, cx: number, cy: number, a: number): Point {
  const c = Math.cos(a), s = Math.sin(a);
  return [(px - cx) * c - (py - cy) * s + cx, (px - cx) * s + (py - cy) * c + cy];
}

export function normalizeLinear(el: El): El {
  const pts = el.points!;
  if (!pts.length) return el;
  const minX = Math.min(...pts.map((p) => p[0]));
  const minY = Math.min(...pts.map((p) => p[1]));
  const maxX = Math.max(...pts.map((p) => p[0]));
  const maxY = Math.max(...pts.map((p) => p[1]));
  const shifted: Point[] = pts.map((p) => [p[0] - minX, p[1] - minY]);
  // keep points relative to first point being at local origin offset
  return { ...el, x: el.x + minX, y: el.y + minY, points: shifted, width: maxX - minX, height: maxY - minY };
}

export function elementCorners(el: El): Point[] {
  const cx = el.x + el.width / 2, cy = el.y + el.height / 2;
  const pts: Point[] =
    (el.type === "arrow" || el.type === "line" || el.type === "freedraw") && el.points
      ? el.points.map((p) => [el.x + p[0], el.y + p[1]] as Point)
      : [
          [el.x, el.y],
          [el.x + el.width, el.y],
          [el.x + el.width, el.y + el.height],
          [el.x, el.y + el.height],
        ];
  if (!el.angle) return pts;
  return pts.map((p) => rotatePoint(p[0], p[1], cx, cy, el.angle));
}

export function getElementBounds(el: El): Bounds {
  const pts = elementCorners(el);
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const [x, y] of pts) {
    x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y);
  }
  if (!isFinite(x1)) return [el.x, el.y, el.x + el.width, el.y + el.height];
  return [x1, y1, x2, y2];
}

export function getCommonBounds(els: El[]): Bounds {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const el of els) {
    const b = getElementBounds(el);
    x1 = Math.min(x1, b[0]); y1 = Math.min(y1, b[1]); x2 = Math.max(x2, b[2]); y2 = Math.max(y2, b[3]);
  }
  if (!isFinite(x1)) return [0, 0, 0, 0];
  return [x1, y1, x2, y2];
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const len = dx * dx + dy * dy;
  let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function pointInPolygon(x: number, y: number, poly: Point[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi) inside = !inside;
  }
  return inside;
}

export function curvePoints(el: El): Point[] {
  const pts = (el.points || []).map((p) => [el.x + p[0], el.y + p[1]] as Point);
  if (el.arrowType === "elbow") return elbowPoints(pts, el.elbowAxis);
  if (el.type === "freedraw" || el.arrowType !== "round" || pts.length < 3) return pts;
  // catmull-rom sampling
  const out: Point[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    for (let t = 0; t < 1; t += 0.1) {
      const t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function elbowPoints(pts: Point[], axis?: "x" | "y"): Point[] {
  if (pts.length < 2) return pts;
  const a = pts[0], b = pts[pts.length - 1];
  const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]);
  if (axis ? axis === "x" : dx >= dy) {
    const mx = (a[0] + b[0]) / 2;
    return [a, [mx, a[1]], [mx, b[1]], b];
  }
  const my = (a[1] + b[1]) / 2;
  return [a, [a[0], my], [b[0], my], b];
}

export function hitTest(el: El, x: number, y: number, tol: number, boundText?: El | null): boolean {
  // un-rotate point
  const cx = el.x + el.width / 2, cy = el.y + el.height / 2;
  const [px, py] = el.angle && el.type !== "arrow" && el.type !== "line" && el.type !== "freedraw" ? rotatePoint(x, y, cx, cy, -el.angle) : [x, y];
  const filled = el.backgroundColor !== "transparent";
  const sw = el.strokeWidth / 2 + tol;
  switch (el.type) {
    case "rectangle":
    case "embeddable":
    case "image":
    case "text": {
      const inside = px >= el.x - tol && px <= el.x + el.width + tol && py >= el.y - tol && py <= el.y + el.height + tol;
      if (el.type === "text" || el.type === "image" || el.type === "embeddable") return inside;
      if (filled || (boundText && inside && pointInBox(px, py, boundText))) return inside;
      const d = Math.min(
        distToSegment(px, py, el.x, el.y, el.x + el.width, el.y),
        distToSegment(px, py, el.x + el.width, el.y, el.x + el.width, el.y + el.height),
        distToSegment(px, py, el.x + el.width, el.y + el.height, el.x, el.y + el.height),
        distToSegment(px, py, el.x, el.y + el.height, el.x, el.y),
      );
      return d <= sw;
    }
    case "frame": {
      const onLabel = px >= el.x && px <= el.x + Math.max(60, el.width * 0.6) && py >= el.y - 24 && py <= el.y;
      const d = Math.min(
        distToSegment(px, py, el.x, el.y, el.x + el.width, el.y),
        distToSegment(px, py, el.x + el.width, el.y, el.x + el.width, el.y + el.height),
        distToSegment(px, py, el.x + el.width, el.y + el.height, el.x, el.y + el.height),
        distToSegment(px, py, el.x, el.y + el.height, el.x, el.y),
      );
      return onLabel || d <= sw;
    }
    case "ellipse": {
      const rx = el.width / 2, ry = el.height / 2;
      if (rx < 1 || ry < 1) return false;
      const nx = (px - cx) / rx, ny = (py - cy) / ry;
      const r = Math.hypot(nx, ny);
      if (filled || (boundText && r <= 1)) return r <= 1 + tol / Math.min(rx, ry);
      return Math.abs(r - 1) * Math.min(rx, ry) <= sw;
    }
    case "diamond": {
      const poly: Point[] = [
        [cx, el.y],
        [el.x + el.width, cy],
        [cx, el.y + el.height],
        [el.x, cy],
      ];
      if (filled || boundText) {
        if (pointInPolygon(px, py, poly)) return true;
      }
      let d = Infinity;
      for (let i = 0; i < 4; i++) {
        const a = poly[i], b = poly[(i + 1) % 4];
        d = Math.min(d, distToSegment(px, py, a[0], a[1], b[0], b[1]));
      }
      return d <= sw;
    }
    case "arrow":
    case "line":
    case "freedraw": {
      const pts = curvePoints(el).map((p) => (el.angle ? rotatePoint(p[0], p[1], cx, cy, el.angle) : p));
      if (pts.length === 1) return Math.hypot(x - pts[0][0], y - pts[0][1]) <= sw + 4;
      for (let i = 1; i < pts.length; i++) {
        if (distToSegment(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= sw + (el.type === "freedraw" ? el.strokeWidth : 0)) return true;
      }
      // closed filled line
      if (el.type === "line" && filled && pts.length > 2 && pointInPolygon(x, y, pts)) return true;
      return false;
    }
  }
  return false;
}

function pointInBox(x: number, y: number, t: El) {
  return x >= t.x && x <= t.x + t.width && y >= t.y && y <= t.y + t.height;
}

export const isLinear = (el: El) => el.type === "arrow" || el.type === "line";
export const isBindable = (el: El) => ["rectangle", "diamond", "ellipse", "image", "text", "frame", "embeddable"].includes(el.type) && !el.containerId;
export const isContainer = (el: El) => ["rectangle", "diamond", "ellipse"].includes(el.type) || el.type === "arrow";

export function boundsIntersect(a: Bounds, b: Bounds) {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}
export function boundsInside(inner: Bounds, outer: Bounds) {
  return inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3];
}

export function cloneElement(el: El, dx = 0, dy = 0, idMap?: Map<string, string>): El {
  const id = idMap?.get(el.id) || randomId();
  return {
    ...el,
    id,
    x: el.x + dx,
    y: el.y + dy,
    seed: randomSeed(),
    version: 1,
    points: el.points ? el.points.map((p) => [p[0], p[1]] as Point) : undefined,
    groupIds: [...el.groupIds],
  };
}
