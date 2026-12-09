import rough from "roughjs";
import { getStroke } from "perfect-freehand";
import type { AppState, El, FileData, Point } from "./types";
import {
  curvePoints,
  elbowPoints,
  fontString,
  getCommonBounds,
  getElementBounds,
  rotatePoint,
  textLines,
  type Bounds,
} from "./elements";
import { FONT_FAMILIES, GRID_SIZE, LINE_HEIGHT, SELECTION_COLOR } from "./constants";

const generator = rough.generator();
type Drawable = ReturnType<typeof generator.rectangle>;
const shapeCache = new WeakMap<El, Drawable[]>();
const freedrawCache = new WeakMap<El, string>();
const imageCache = new Map<string, HTMLImageElement>();

export let onImageLoaded: () => void = () => {};
export function setImageLoadedCallback(cb: () => void) {
  onImageLoaded = cb;
}

export function getImage(file: FileData | undefined): HTMLImageElement | null {
  if (!file) return null;
  let img = imageCache.get(file.id);
  if (!img) {
    img = new Image();
    img.onload = () => onImageLoaded();
    img.src = file.dataURL;
    imageCache.set(file.id, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

export function cornerRadius(x: number) {
  return x <= 128 ? x * 0.25 : 32;
}

function roughOptions(el: El, overrides: any = {}) {
  const o: any = {
    seed: el.seed,
    roughness: el.roughness,
    stroke: el.strokeColor,
    strokeWidth: el.strokeWidth,
    fillWeight: el.strokeWidth / 2,
    hachureGap: el.strokeWidth * 4,
    disableMultiStroke: el.strokeStyle !== "solid",
    preserveVertices: el.roughness < 2,
  };
  if (el.strokeStyle === "dashed") o.strokeLineDash = [8, 8 + el.strokeWidth];
  if (el.strokeStyle === "dotted") o.strokeLineDash = [1.5, 6 + el.strokeWidth];
  if (el.backgroundColor && el.backgroundColor !== "transparent") {
    o.fill = el.backgroundColor;
    o.fillStyle = el.fillStyle;
  }
  return { ...o, ...overrides };
}

function arrowheadShapes(el: El, pts: Point[], position: "start" | "end", head: string): Drawable[] {
  if (pts.length < 2) return [];
  const tip = position === "end" ? pts[pts.length - 1] : pts[0];
  // find a point some distance back along the polyline
  let prev = position === "end" ? pts[pts.length - 2] : pts[1];
  const seq = position === "end" ? [...pts].reverse() : pts;
  let acc = 0;
  for (let i = 1; i < seq.length; i++) {
    acc += Math.hypot(seq[i][0] - seq[i - 1][0], seq[i][1] - seq[i - 1][1]);
    prev = seq[i];
    if (acc > 20) break;
  }
  const dx = tip[0] - prev[0], dy = tip[1] - prev[1];
  const segLen = Math.hypot(dx, dy) || 1;
  const totalLen = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
  const size = Math.min(head === "arrow" ? 25 : 15, totalLen * 0.4) + el.strokeWidth;
  const ux = dx / segLen, uy = dy / segLen;
  const opts = roughOptions(el, { fill: undefined, strokeLineDash: undefined, disableMultiStroke: true });
  const solid = { ...opts, fill: el.strokeColor, fillStyle: "solid" };
  const outline = { ...opts, fill: el.backgroundColor !== "transparent" ? el.backgroundColor : "#ffffff00", fillStyle: "solid" };
  const back = (d: number, side: number, ang: number) => {
    const a = Math.atan2(uy, ux) + Math.PI + side * ang;
    return [tip[0] + Math.cos(a) * d, tip[1] + Math.sin(a) * d] as Point;
  };
  switch (head) {
    case "arrow": {
      const a = back(size, 1, (20 * Math.PI) / 180), b = back(size, -1, (20 * Math.PI) / 180);
      return [generator.line(a[0], a[1], tip[0], tip[1], opts), generator.line(b[0], b[1], tip[0], tip[1], opts)];
    }
    case "triangle":
    case "triangle_outline": {
      const a = back(size, 1, (25 * Math.PI) / 180), b = back(size, -1, (25 * Math.PI) / 180);
      return [generator.polygon([tip, a, b], head === "triangle" ? solid : outline)];
    }
    case "dot":
    case "circle_outline": {
      const d = Math.max(8, size * 0.6);
      return [generator.circle(tip[0] - ux * d * 0.5, tip[1] - uy * d * 0.5, d, head === "dot" ? solid : outline)];
    }
    case "bar": {
      const a = back(size * 0.5, 1, Math.PI / 2), b = back(size * 0.5, -1, Math.PI / 2);
      return [generator.line(a[0], a[1], b[0], b[1], opts)];
    }
    case "diamond":
    case "diamond_outline": {
      const l = size * 0.9;
      const m: Point = [tip[0] - ux * l * 0.5, tip[1] - uy * l * 0.5];
      const tail: Point = [tip[0] - ux * l, tip[1] - uy * l];
      const s1: Point = [m[0] - uy * l * 0.3, m[1] + ux * l * 0.3];
      const s2: Point = [m[0] + uy * l * 0.3, m[1] - ux * l * 0.3];
      return [generator.polygon([tip, s1, tail, s2], head === "diamond" ? solid : outline)];
    }
  }
  return [];
}

export function generateShapes(el: El): Drawable[] {
  const cached = shapeCache.get(el);
  if (cached) return cached;
  const w = el.width, h = el.height;
  let shapes: Drawable[] = [];
  const o = roughOptions(el);
  switch (el.type) {
    case "rectangle":
    case "embeddable": {
      if (el.roundness) {
        const r = cornerRadius(Math.min(Math.abs(w), Math.abs(h)));
        shapes = [
          generator.path(
            `M ${r} 0 L ${w - r} 0 Q ${w} 0, ${w} ${r} L ${w} ${h - r} Q ${w} ${h}, ${w - r} ${h} L ${r} ${h} Q 0 ${h}, 0 ${h - r} L 0 ${r} Q 0 0, ${r} 0`,
            o,
          ),
        ];
      } else shapes = [generator.rectangle(0, 0, w, h, o)];
      break;
    }
    case "diamond": {
      const t: Point = [w / 2, 0], r: Point = [w, h / 2], b: Point = [w / 2, h], l: Point = [0, h / 2];
      if (el.roundness) {
        const vr = cornerRadius(Math.abs(w / 2)) * 0.5, hr = cornerRadius(Math.abs(h / 2)) * 0.5;
        shapes = [
          generator.path(
            `M ${t[0] + vr} ${t[1] + hr} L ${r[0] - vr} ${r[1] - hr} C ${r[0]} ${r[1]}, ${r[0]} ${r[1]}, ${r[0] - vr} ${r[1] + hr} L ${b[0] + vr} ${b[1] - hr} C ${b[0]} ${b[1]}, ${b[0]} ${b[1]}, ${b[0] - vr} ${b[1] - hr} L ${l[0] + vr} ${l[1] + hr} C ${l[0]} ${l[1]}, ${l[0]} ${l[1]}, ${l[0] + vr} ${l[1] - hr} L ${t[0] - vr} ${t[1] + hr} C ${t[0]} ${t[1]}, ${t[0]} ${t[1]}, ${t[0] + vr} ${t[1] + hr}`,
            o,
          ),
        ];
      } else shapes = [generator.polygon([t, r, b, l], o)];
      break;
    }
    case "ellipse":
      shapes = [generator.ellipse(w / 2, h / 2, w, h, o)];
      break;
    case "arrow":
    case "line": {
      let pts = (el.points || []).map((p) => [p[0], p[1]] as Point);
      if (pts.length < 2) pts = [pts[0] || [0, 0], pts[0] || [0, 0]];
      const lineOpts = { ...o };
      const closed = el.type === "line" && pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1;
      if (!closed) delete lineOpts.fill;
      if (el.arrowType === "elbow") pts = elbowPoints(pts, el.elbowAxis);
      if (closed) shapes = [el.arrowType === "round" ? generator.curve(pts, lineOpts) : generator.polygon(pts, lineOpts)];
      else if (el.arrowType === "round" && pts.length > 2) shapes = [generator.curve(pts, lineOpts)];
      else shapes = [generator.linearPath(pts, lineOpts)];
      if (el.type === "arrow") {
        const sampled = el.arrowType === "round" && pts.length > 2 ? curvePoints({ ...el, x: 0, y: 0 }) : pts;
        if (el.startArrowhead) shapes.push(...arrowheadShapes(el, sampled, "start", el.startArrowhead));
        if (el.endArrowhead) shapes.push(...arrowheadShapes(el, sampled, "end", el.endArrowhead));
      }
      break;
    }
  }
  shapeCache.set(el, shapes);
  return shapes;
}

function getSvgPathFromStroke(points: number[][]) {
  if (!points.length) return "";
  const max = points.length - 1;
  return points
    .reduce(
      (acc, point, i, arr) => {
        if (i === max) acc.push(point, [(point[0] + arr[0][0]) / 2, (point[1] + arr[0][1]) / 2], "L", arr[0], "Z");
        else acc.push(point, [(point[0] + arr[i + 1][0]) / 2, (point[1] + arr[i + 1][1]) / 2]);
        return acc;
      },
      ["M", points[0], "Q"] as any[],
    )
    .join(" ")
    .replace(/(\s?[A-Z]?,?-?[0-9]*\.?[0-9]+),?/g, "$1 ");
}

export function freedrawPath(el: El): string {
  const c = freedrawCache.get(el);
  if (c) return c;
  const pts = el.points || [];
  const hasPressure = el.pressures && el.pressures.length === pts.length && el.pressures.some((p) => p !== 0.5);
  const input = pts.map((p, i) => [p[0], p[1], hasPressure ? el.pressures![i] : 0.5]);
  const stroke = getStroke(input, {
    size: el.strokeWidth * 4.25,
    thinning: 0.6,
    smoothing: 0.5,
    streamline: 0.5,
    easing: (t) => Math.sin((t * Math.PI) / 2),
    simulatePressure: !hasPressure,
    last: true,
  });
  const d = getSvgPathFromStroke(stroke);
  freedrawCache.set(el, d);
  return d;
}

export interface RenderOpts {
  scrollX: number;
  scrollY: number;
  zoom: number;
  width: number;
  height: number;
  background: string | null;
  grid: boolean;
  files: Record<string, FileData>;
  getEl: (id: string) => El | undefined;
  editingTextId?: string | null;
  erasing?: Set<string>;
  pending?: Set<string>;
  dark?: boolean;
  skipEmbeds?: boolean;
}

export function renderElement(ctx: CanvasRenderingContext2D, rc: any, el: El, opts: RenderOpts) {
  ctx.save();
  ctx.globalAlpha = (el.opacity / 100) * (opts.erasing?.has(el.id) ? 0.2 : 1) * (opts.pending?.has(el.id) ? 0.45 : 1);
  if (el.frameId) {
    const f = opts.getEl(el.frameId);
    if (f && !f.isDeleted) {
      ctx.beginPath();
      ctx.rect(f.x, f.y, f.width, f.height);
      ctx.clip();
    }
  }
  const cx = el.x + el.width / 2, cy = el.y + el.height / 2;
  ctx.translate(cx, cy);
  if (el.angle) ctx.rotate(el.angle);
  if (el.type === "image" && (el.scaleX === -1 || el.scaleY === -1)) ctx.scale(el.scaleX || 1, el.scaleY || 1);
  ctx.translate(-el.width / 2, -el.height / 2);
  switch (el.type) {
    case "rectangle":
    case "diamond":
    case "ellipse":
    case "arrow":
    case "line":
      for (const s of generateShapes(el)) rc.draw(s);
      break;
    case "embeddable": {
      for (const s of generateShapes(el)) rc.draw(s);
      ctx.fillStyle = el.strokeColor;
      ctx.font = `14px Assistant, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let host = el.link || "Empty web embed";
      try {
        if (el.link) host = new URL(el.link).host;
      } catch {}
      ctx.fillText(host, el.width / 2, el.height / 2);
      break;
    }
    case "freedraw": {
      ctx.fillStyle = el.strokeColor;
      const p = new Path2D(freedrawPath(el));
      ctx.fill(p);
      break;
    }
    case "text": {
      if (opts.editingTextId === el.id) break;
      const container = el.containerId ? opts.getEl(el.containerId) : null;
      const lines = textLines(el, container);
      ctx.font = fontString(el);
      ctx.fillStyle = el.strokeColor;
      ctx.textBaseline = "middle";
      const lh = (el.fontSize || 20) * LINE_HEIGHT;
      ctx.textAlign = el.textAlign === "center" ? "center" : el.textAlign === "right" ? "right" : "left";
      const x = el.textAlign === "center" ? el.width / 2 : el.textAlign === "right" ? el.width : 0;
      lines.forEach((l, i) => ctx.fillText(l, x, i * lh + lh / 2));
      break;
    }
    case "image": {
      const img = el.fileId ? getImage(opts.files[el.fileId]) : null;
      if (img) ctx.drawImage(img, 0, 0, el.width, el.height);
      else {
        ctx.fillStyle = "#f1f0ff";
        ctx.fillRect(0, 0, el.width, el.height);
      }
      break;
    }
    case "frame": {
      ctx.strokeStyle = "#bbb";
      ctx.lineWidth = 2 / opts.zoom;
      ctx.beginPath();
      if ((ctx as any).roundRect) (ctx as any).roundRect(0, 0, el.width, el.height, 8 / opts.zoom);
      else ctx.rect(0, 0, el.width, el.height);
      ctx.stroke();
      ctx.fillStyle = opts.dark ? "#999" : "#666";
      ctx.font = `${14 / opts.zoom}px Assistant, sans-serif`;
      ctx.textBaseline = "bottom";
      ctx.textAlign = "left";
      ctx.fillText(el.name || "Frame", 0, -6 / opts.zoom);
      break;
    }
  }
  ctx.restore();
}

export function renderGrid(ctx: CanvasRenderingContext2D, opts: RenderOpts) {
  const { zoom, scrollX, scrollY, width, height } = opts;
  const step = GRID_SIZE;
  const x0 = Math.floor(-scrollX / step) * step;
  const y0 = Math.floor(-scrollY / step) * step;
  const x1 = -scrollX + width / zoom, y1 = -scrollY + height / zoom;
  ctx.save();
  ctx.lineWidth = 1 / zoom;
  for (let x = x0; x < x1; x += step) {
    const bold = Math.round(x / step) % 5 === 0;
    if (!bold && zoom < 0.5) continue;
    ctx.strokeStyle = bold ? "#dddddd" : "#e5e5e5";
    ctx.globalAlpha = bold ? 1 : 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y1);
    ctx.stroke();
  }
  for (let y = y0; y < y1; y += step) {
    const bold = Math.round(y / step) % 5 === 0;
    if (!bold && zoom < 0.5) continue;
    ctx.strokeStyle = bold ? "#dddddd" : "#e5e5e5";
    ctx.globalAlpha = bold ? 1 : 0.6;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderStatic(canvas: HTMLCanvasElement, elements: El[], opts: RenderOpts) {
  const dpr = window.devicePixelRatio || 1;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, opts.width, opts.height);
  if (opts.background) {
    ctx.fillStyle = opts.background;
    ctx.fillRect(0, 0, opts.width, opts.height);
  }
  ctx.scale(opts.zoom, opts.zoom);
  ctx.translate(opts.scrollX, opts.scrollY);
  if (opts.grid) renderGrid(ctx, opts);
  const rc = rough.canvas(canvas);
  const view: Bounds = [-opts.scrollX, -opts.scrollY, -opts.scrollX + opts.width / opts.zoom, -opts.scrollY + opts.height / opts.zoom];
  for (const el of elements) {
    if (el.isDeleted) continue;
    const b = getElementBounds(el);
    const pad = 50;
    if (b[2] < view[0] - pad || b[0] > view[2] + pad || b[3] < view[1] - pad || b[1] > view[3] + pad) continue;
    renderElement(ctx, rc, el, opts);
  }
}

// ---------- interactive layer ----------
export type HandleName = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "rotation";

export function getHandles(bounds: Bounds, angle: number, zoom: number, opts: { rotation?: boolean; sides?: boolean } = {}) {
  const pad = 8 / zoom;
  const [x1, y1, x2, y2] = [bounds[0] - pad, bounds[1] - pad, bounds[2] + pad, bounds[3] + pad];
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
  const raw: Partial<Record<HandleName, Point>> = {
    nw: [x1, y1],
    ne: [x2, y1],
    se: [x2, y2],
    sw: [x1, y2],
  };
  const w = x2 - x1, h = y2 - y1;
  if (opts.sides !== false && w * zoom > 40) {
    raw.n = [cx, y1];
    raw.s = [cx, y2];
  }
  if (opts.sides !== false && h * zoom > 40) {
    raw.e = [x2, cy];
    raw.w = [x1, cy];
  }
  if (opts.rotation !== false) raw.rotation = [cx, y1 - 16 / zoom];
  const out: Partial<Record<HandleName, Point>> = {};
  for (const k in raw) {
    const p = raw[k as HandleName]!;
    out[k as HandleName] = angle ? rotatePoint(p[0], p[1], cx, cy, angle) : p;
  }
  return out;
}

export interface InteractiveState {
  selected: El[];
  selectionBox: Bounds | null;
  lasso: Point[] | null;
  laser: { x: number; y: number; t: number }[][];
  linearEditing: El | null;
  hoveredBindable: El | null;
  showHandles: boolean;
  groupBoxes: Bounds[];
  collaborators: { x: number; y: number; name: string; color: string }[];
  frameHighlight: El | null;
  searchHighlights: El[];
  snapLines: [Point, Point][];
}

export function renderInteractive(canvas: HTMLCanvasElement, st: InteractiveState, opts: RenderOpts) {
  const dpr = window.devicePixelRatio || 1;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, opts.width, opts.height);
  ctx.scale(opts.zoom, opts.zoom);
  ctx.translate(opts.scrollX, opts.scrollY);
  const z = opts.zoom;
  ctx.lineWidth = 1 / z;

  const dashedRect = (b: Bounds, angle: number, color = SELECTION_COLOR, dash = true, pad = 8 / z) => {
    ctx.save();
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1 / z;
    if (dash) ctx.setLineDash([8 / z, 4 / z]);
    ctx.strokeRect(b[0] - cx - pad, b[1] - cy - pad, b[2] - b[0] + pad * 2, b[3] - b[1] + pad * 2);
    ctx.restore();
  };

  for (const el of st.searchHighlights) {
    const b = getElementBounds(el);
    ctx.save();
    ctx.fillStyle = "rgba(255, 212, 59, 0.35)";
    ctx.fillRect(b[0] - 4 / z, b[1] - 4 / z, b[2] - b[0] + 8 / z, b[3] - b[1] + 8 / z);
    ctx.restore();
  }

  if (st.hoveredBindable) {
    const b = st.hoveredBindable;
    ctx.save();
    ctx.strokeStyle = "rgba(105, 101, 219, 0.4)";
    ctx.lineWidth = 6 / z;
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate(b.angle);
    ctx.beginPath();
    if (b.type === "ellipse") ctx.ellipse(0, 0, b.width / 2 + 4 / z, b.height / 2 + 4 / z, 0, 0, Math.PI * 2);
    else if (b.type === "diamond") {
      ctx.moveTo(0, -b.height / 2 - 5 / z);
      ctx.lineTo(b.width / 2 + 5 / z, 0);
      ctx.lineTo(0, b.height / 2 + 5 / z);
      ctx.lineTo(-b.width / 2 - 5 / z, 0);
      ctx.closePath();
    } else ctx.rect(-b.width / 2 - 4 / z, -b.height / 2 - 4 / z, b.width + 8 / z, b.height + 8 / z);
    ctx.stroke();
    ctx.restore();
  }

  if (st.frameHighlight) {
    const f = st.frameHighlight;
    ctx.save();
    ctx.strokeStyle = SELECTION_COLOR;
    ctx.lineWidth = 2 / z;
    ctx.strokeRect(f.x, f.y, f.width, f.height);
    ctx.restore();
  }

  // selection outlines
  const sel = st.selected;
  if (sel.length) {
    for (const el of sel) {
      if (st.linearEditing && st.linearEditing.id === el.id) continue;
      if ((el.type === "arrow" || el.type === "line") && sel.length === 1) {
        // outline of points
        continue;
      }
      if (sel.length > 1 || el.type !== "frame") {
        const b: Bounds = [el.x, el.y, el.x + el.width, el.y + el.height];
        if (el.type === "freedraw" || el.type === "arrow" || el.type === "line") dashedRect(getElementBounds(el), 0, SELECTION_COLOR, false, 4 / z);
        else dashedRect(b, el.angle, SELECTION_COLOR, false, 4 / z);
      }
    }
    for (const gb of st.groupBoxes) dashedRect(gb, 0, SELECTION_COLOR, true, 4 / z);
    if (st.showHandles) {
      const single = sel.length === 1 ? sel[0] : null;
      if (single && (single.type === "arrow" || single.type === "line")) {
        // draw point handles
        const pts = (single.points || []).map((p) => [single.x + p[0], single.y + p[1]] as Point);
        const cx = single.x + single.width / 2, cy = single.y + single.height / 2;
        ctx.save();
        if (single.points!.length > 2 || st.linearEditing) {
          ctx.strokeStyle = SELECTION_COLOR;
          ctx.setLineDash([4 / z, 4 / z]);
          dashedRect(getElementBounds(single), 0, SELECTION_COLOR, true, 4 / z);
        }
        ctx.setLineDash([]);
        pts.forEach((p, i) => {
          const q = single.angle ? rotatePoint(p[0], p[1], cx, cy, single.angle) : p;
          ctx.beginPath();
          ctx.arc(q[0], q[1], (i === 0 || i === pts.length - 1 ? 5 : 4.5) / z, 0, Math.PI * 2);
          ctx.fillStyle = "#fff";
          ctx.strokeStyle = SELECTION_COLOR;
          ctx.lineWidth = 1.5 / z;
          ctx.fill();
          ctx.stroke();
        });
        // midpoints (add point)
        if (single.arrowType !== "elbow") {
          for (let i = 1; i < pts.length; i++) {
            const m: Point = [(pts[i][0] + pts[i - 1][0]) / 2, (pts[i][1] + pts[i - 1][1]) / 2];
            if (Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) * z < 40) continue;
            const q = single.angle ? rotatePoint(m[0], m[1], cx, cy, single.angle) : m;
            ctx.beginPath();
            ctx.arc(q[0], q[1], 3.5 / z, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(105,101,219,0.25)";
            ctx.fill();
          }
        }
        ctx.restore();
      } else {
        const angle = single ? single.angle : 0;
        const b: Bounds = single && !["freedraw"].includes(single.type) ? [single.x, single.y, single.x + single.width, single.y + single.height] : getCommonBounds(sel);
        if (sel.length > 1) dashedRect(b, 0, SELECTION_COLOR, true, 8 / z);
        else dashedRect(b, angle, SELECTION_COLOR, false, 8 / z);
        const handles = getHandles(b, angle, z, { rotation: true, sides: !(single && single.type === "text") || true });
        const size = 8 / z;
        ctx.save();
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = SELECTION_COLOR;
        ctx.lineWidth = 1 / z;
        for (const k in handles) {
          const [hx, hy] = handles[k as HandleName]!;
          ctx.save();
          ctx.translate(hx, hy);
          ctx.rotate(angle);
          ctx.beginPath();
          if (k === "rotation") ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
          else if ((ctx as any).roundRect) (ctx as any).roundRect(-size / 2, -size / 2, size, size, 2 / z);
          else ctx.rect(-size / 2, -size / 2, size, size);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }
    }
  }

  // link icons
  for (const el of sel) {
    if (el.link && el.type !== "embeddable") {
      const b = getElementBounds(el);
      drawLinkIcon(ctx, b[2] + 4 / z, b[1] - 24 / z, z);
    }
  }

  for (const [a, b] of st.snapLines) {
    ctx.save();
    ctx.strokeStyle = "#ff6b6b";
    ctx.lineWidth = 1 / z;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    ctx.restore();
  }

  if (st.selectionBox) {
    const [x1, y1, x2, y2] = st.selectionBox;
    ctx.save();
    ctx.fillStyle = "rgba(105, 101, 219, 0.08)";
    ctx.strokeStyle = SELECTION_COLOR;
    ctx.lineWidth = 1 / z;
    ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    ctx.restore();
  }

  if (st.lasso && st.lasso.length > 1) {
    ctx.save();
    ctx.strokeStyle = SELECTION_COLOR;
    ctx.fillStyle = "rgba(105, 101, 219, 0.08)";
    ctx.lineWidth = 1.5 / z;
    ctx.setLineDash([6 / z, 4 / z]);
    ctx.beginPath();
    st.lasso.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // laser trails
  const now = performance.now();
  for (const trail of st.laser) {
    const pts = trail.filter((p) => now - p.t < 1000);
    if (pts.length < 2) continue;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 1; i < pts.length; i++) {
      const age = (now - pts[i].t) / 1000;
      ctx.strokeStyle = `rgba(255, 0, 0, ${Math.max(0, 1 - age)})`;
      ctx.lineWidth = (4 * (1 - age * 0.6)) / z;
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // collaborators
  for (const c of st.collaborators) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(1 / z, 1 / z);
    ctx.fillStyle = c.color;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 14);
    ctx.lineTo(4, 10);
    ctx.lineTo(10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.font = "12px Assistant, sans-serif";
    const tw = ctx.measureText(c.name).width;
    ctx.fillRect(10, 14, tw + 10, 18);
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "middle";
    ctx.fillText(c.name, 15, 23);
    ctx.restore();
  }
}

function drawLinkIcon(ctx: CanvasRenderingContext2D, x: number, y: number, z: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1 / z, 1 / z);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = SELECTION_COLOR;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if ((ctx as any).roundRect) (ctx as any).roundRect(0, 0, 20, 20, 4);
  else ctx.rect(0, 0, 20, 20);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(8, 6);
  ctx.lineTo(14, 6);
  ctx.lineTo(14, 12);
  ctx.moveTo(14, 6);
  ctx.lineTo(6, 14);
  ctx.stroke();
  ctx.restore();
}

// ---------- export ----------
export interface ExportOpts {
  background: boolean;
  dark: boolean;
  scale: number;
  padding: number;
  viewBackgroundColor: string;
  files: Record<string, FileData>;
}

export function exportToCanvas(elements: El[], all: El[], o: ExportOpts): HTMLCanvasElement {
  const els = elements.filter((e) => !e.isDeleted);
  const [x1, y1, x2, y2] = els.length ? getCommonBounds(els) : [0, 0, 100, 100];
  const pad = o.padding;
  const w = Math.max(1, Math.ceil((x2 - x1 + pad * 2) * o.scale));
  const h = Math.max(1, Math.ceil((y2 - y1 + pad * 2) * o.scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  if (o.dark) ctx.filter = "invert(93%) hue-rotate(180deg)";
  if (o.background) {
    ctx.fillStyle = o.viewBackgroundColor;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.scale(o.scale, o.scale);
  ctx.translate(-x1 + pad, -y1 + pad);
  const rc = rough.canvas(canvas);
  const map = new Map(all.map((e) => [e.id, e]));
  const ropts: RenderOpts = {
    scrollX: 0,
    scrollY: 0,
    zoom: 1,
    width: w,
    height: h,
    background: null,
    grid: false,
    files: o.files,
    getEl: (id) => map.get(id),
  };
  for (const el of els) renderElement(ctx, rc, el, ropts);
  if (o.dark) {
    // re-apply filter on whole canvas for browsers ignoring ctx.filter
    ctx.filter = "none";
  }
  return canvas;
}

/** Bundled font files by font family id, embedded into SVG exports. */
const EXPORT_FONTS: Record<number, { family: string; file: string }> = {
  1: { family: "Excalifont", file: "fonts/Excalifont.woff2" },
  2: { family: "Nunito", file: "fonts/Nunito.woff2" },
  3: { family: "'Comic Shanns'", file: "fonts/ComicShanns.woff2" },
  4: { family: "Assistant", file: "fonts/Assistant-Regular.woff2" },
};
const exportFontData: Record<number, string> = {};

/** Loads the bundled fonts as data URLs once, so SVG export (which is synchronous) can embed them. */
export async function preloadExportFonts() {
  await Promise.all(
    Object.entries(EXPORT_FONTS).map(async ([id, f]) => {
      try {
        const blob = await (await fetch(f.file)).blob();
        exportFontData[Number(id)] = await new Promise<string>((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result as string);
          r.onerror = () => rej(r.error);
          r.readAsDataURL(new Blob([blob], { type: "font/woff2" }));
        });
      } catch {
        /* the SVG falls back to the viewer's fonts */
      }
    }),
  );
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function exportToSvg(elements: El[], all: El[], o: ExportOpts): string {
  const els = elements.filter((e) => !e.isDeleted);
  const [x1, y1, x2, y2] = els.length ? getCommonBounds(els) : [0, 0, 100, 100];
  const pad = o.padding;
  const w = x2 - x1 + pad * 2, h = y2 - y1 + pad * 2;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("xmlns", NS);
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("width", String(w * o.scale));
  svg.setAttribute("height", String(h * o.scale));
  if (o.dark) svg.setAttribute("filter", "invert(93%) hue-rotate(180deg)");
  // Embed the bundled fonts the drawing uses, so the SVG looks right anywhere and needs no download.
  const used = new Set(els.filter((e) => e.type === "text").map((e) => e.fontFamily || 1));
  if (els.some((e) => e.type === "frame")) used.add(4);
  const faces = [...used].map((f) => EXPORT_FONTS[f] && exportFontData[f] ? `@font-face{font-family:${EXPORT_FONTS[f].family};src:url(${exportFontData[f]}) format("woff2")}` : "").join("");
  if (faces) {
    const style = document.createElementNS(NS, "style");
    style.textContent = faces;
    svg.appendChild(style);
  }
  if (o.background) {
    const r = document.createElementNS(NS, "rect");
    r.setAttribute("width", "100%");
    r.setAttribute("height", "100%");
    r.setAttribute("fill", o.viewBackgroundColor);
    svg.appendChild(r);
  }
  const rs = rough.svg(svg);
  const map = new Map(all.map((e) => [e.id, e]));
  for (const el of els) {
    const g = document.createElementNS(NS, "g");
    const tx = el.x - x1 + pad, ty = el.y - y1 + pad;
    const cx = el.width / 2, cy = el.height / 2;
    g.setAttribute("transform", `translate(${tx} ${ty}) rotate(${(el.angle * 180) / Math.PI} ${cx} ${cy})`);
    g.setAttribute("opacity", String(el.opacity / 100));
    if (["rectangle", "diamond", "ellipse", "arrow", "line", "embeddable"].includes(el.type)) {
      for (const s of generateShapes(el)) g.appendChild(rs.draw(s));
    } else if (el.type === "freedraw") {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", freedrawPath(el));
      p.setAttribute("fill", el.strokeColor);
      g.appendChild(p);
    } else if (el.type === "text") {
      const container = el.containerId ? map.get(el.containerId) : null;
      const lines = textLines(el, container);
      const lh = (el.fontSize || 20) * LINE_HEIGHT;
      const anchor = el.textAlign === "center" ? "middle" : el.textAlign === "right" ? "end" : "start";
      const x = el.textAlign === "center" ? el.width / 2 : el.textAlign === "right" ? el.width : 0;
      lines.forEach((l, i) => {
        const t = document.createElementNS(NS, "text");
        t.setAttribute("x", String(x));
        t.setAttribute("y", String(i * lh + lh / 2));
        t.setAttribute("font-family", FONT_FAMILIES[el.fontFamily || 1].css);
        t.setAttribute("font-size", `${el.fontSize}px`);
        t.setAttribute("fill", el.strokeColor);
        t.setAttribute("text-anchor", anchor);
        t.setAttribute("dominant-baseline", "middle");
        t.setAttribute("style", "white-space: pre;");
        t.textContent = l;
        g.appendChild(t);
      });
    } else if (el.type === "image" && el.fileId && o.files[el.fileId]) {
      const im = document.createElementNS(NS, "image");
      im.setAttribute("href", o.files[el.fileId].dataURL);
      im.setAttribute("width", String(el.width));
      im.setAttribute("height", String(el.height));
      g.appendChild(im);
    } else if (el.type === "frame") {
      const r = document.createElementNS(NS, "rect");
      r.setAttribute("width", String(el.width));
      r.setAttribute("height", String(el.height));
      r.setAttribute("rx", "8");
      r.setAttribute("fill", "none");
      r.setAttribute("stroke", "#bbb");
      r.setAttribute("stroke-width", "2");
      g.appendChild(r);
      const t = document.createElementNS(NS, "text");
      t.setAttribute("y", "-6");
      t.setAttribute("font-family", "Assistant, sans-serif");
      t.setAttribute("font-size", "14px");
      t.setAttribute("fill", "#666");
      t.textContent = el.name || "Frame";
      g.appendChild(t);
    }
    svg.appendChild(g);
  }
  return new XMLSerializer().serializeToString(svg).replace(/^<svg/, `<!-- ${esc("CraftBoard export")} -->\n<svg`);
}
