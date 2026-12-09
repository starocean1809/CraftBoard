// A small flowchart parser: turns "graph TD; A[Start] --> B{Choice}" text into shapes and arrows.
import type { AppState, El } from "./types";
import { newElement, refreshTextDims } from "./elements";
import { randomId } from "./constants";

interface Node {
  id: string;
  label: string;
  shape: "rectangle" | "diamond" | "ellipse";
}
interface Edge {
  from: string;
  to: string;
  label: string;
  dashed: boolean;
}

export function parseFlowchart(src: string) {
  const lines = src
    .split(/\n|;/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("%%"));
  let dir = "TD";
  const nodes = new Map<string, Node>();
  const edges: Edge[] = [];
  const nodeRe = /^([A-Za-z0-9_\-]+)\s*(\(\((.*?)\)\)|\(\[(.*?)\]\)|\[(.*?)\]|\{(.*?)\}|\((.*?)\))?/;
  const parseNode = (s: string): string | null => {
    const m = s.trim().match(nodeRe);
    if (!m) return null;
    const id = m[1];
    let label = id;
    let shape: Node["shape"] = "rectangle";
    if (m[3] !== undefined) { label = m[3]; shape = "ellipse"; }
    else if (m[4] !== undefined) { label = m[4]; shape = "ellipse"; }
    else if (m[5] !== undefined) { label = m[5]; shape = "rectangle"; }
    else if (m[6] !== undefined) { label = m[6]; shape = "diamond"; }
    else if (m[7] !== undefined) { label = m[7]; shape = "ellipse"; }
    label = label.replace(/^"|"$/g, "");
    const ex = nodes.get(id);
    if (!ex || m[2]) nodes.set(id, { id, label: m[2] ? label : ex?.label || label, shape: m[2] ? shape : ex?.shape || shape });
    return id;
  };
  for (const line of lines) {
    const head = line.match(/^(graph|flowchart)\s+(TD|TB|BT|LR|RL)?/i);
    if (head) { dir = (head[2] || "TD").toUpperCase(); continue; }
    if (/^(classDef|class|style|linkStyle|subgraph|end)\b/.test(line)) continue;
    const parts = line.split(/\s*(-\.->|==>|-->|---|-\.-)\s*(?:\|([^|]*)\|)?\s*/);
    if (parts.length >= 4) {
      let prev = parseNode(parts[0]);
      for (let i = 1; i + 2 < parts.length + 1; i += 3) {
        const op = parts[i];
        const label = parts[i + 1] || "";
        const next = parts[i + 2] !== undefined ? parseNode(parts[i + 2]) : null;
        if (prev && next) edges.push({ from: prev, to: next, label, dashed: op.includes(".") });
        prev = next;
      }
    } else parseNode(line);
  }
  return { dir, nodes: [...nodes.values()], edges };
}

export function flowchartToElements(src: string, s: AppState, originX = 0, originY = 0): El[] {
  if (!/^\s*(%%.*\n\s*)*(graph|flowchart)\b/i.test(src)) throw new Error('Start with "flowchart TD" (or "graph LR"), then one connection per line, like: A[Start] --> B[End]');
  const { dir, nodes, edges } = parseFlowchart(src);
  if (!nodes.length) throw new Error("No nodes found. Try something like: graph TD; A[Start] --> B[End]");
  // levels via longest path from roots
  const level = new Map<string, number>();
  nodes.forEach((n) => level.set(n.id, 0));
  for (let k = 0; k < nodes.length; k++) {
    for (const e of edges) {
      if (e.from === e.to) continue;
      const l = (level.get(e.from) || 0) + 1;
      if (l > (level.get(e.to) || 0) && l < nodes.length) level.set(e.to, l);
    }
  }
  const byLevel = new Map<number, Node[]>();
  nodes.forEach((n) => {
    const l = level.get(n.id)!;
    if (!byLevel.has(l)) byLevel.set(l, []);
    byLevel.get(l)!.push(n);
  });
  const horizontal = dir === "LR" || dir === "RL";
  const W = 160, H = 70, GAPX = 60, GAPY = 80;
  const out: El[] = [];
  const shapeById = new Map<string, El>();
  const base = { ...s, backgroundColor: "transparent", fillStyle: "solid" as const, strokeStyle: "solid" as const };
  for (const [l, list] of byLevel) {
    list.forEach((n, i) => {
      const offset = (i - (list.length - 1) / 2) * ((horizontal ? H : W) + GAPX);
      let x = horizontal ? originX + l * (W + GAPY + 40) : originX + offset;
      let y = horizontal ? originY + offset : originY + l * (H + GAPY);
      if (dir === "BT") y = originY - l * (H + GAPY);
      if (dir === "RL") x = originX - l * (W + GAPY + 40);
      const w = n.shape === "diamond" ? W * 1.1 : W, h = n.shape === "diamond" ? H * 1.3 : H;
      const shape = newElement(n.shape, x - w / 2, y - h / 2, base, { width: w, height: h });
      const textId = randomId();
      shape.boundTextId = textId;
      let t = newElement("text", 0, 0, base, { id: textId, text: n.label, textAlign: "center", containerId: shape.id, fontSize: 20 });
      t = refreshTextDims(t, shape);
      out.push(shape, t);
      shapeById.set(n.id, shape);
    });
  }
  for (const e of edges) {
    const a = shapeById.get(e.from), b = shapeById.get(e.to);
    if (!a || !b) continue;
    const ac = [a.x + a.width / 2, a.y + a.height / 2], bc = [b.x + b.width / 2, b.y + b.height / 2];
    const edgePoint = (el: El, from: number[], to: number[]) => {
      const dx = to[0] - from[0], dy = to[1] - from[1];
      const tx = dx ? (el.width / 2 + 6) / Math.abs(dx) : Infinity;
      const ty = dy ? (el.height / 2 + 6) / Math.abs(dy) : Infinity;
      const t = Math.min(tx, ty, 1);
      return [from[0] + dx * t, from[1] + dy * t];
    };
    const p1 = edgePoint(a, ac, bc), p2 = edgePoint(b, bc, ac);
    const arrow = newElement("arrow", p1[0], p1[1], { ...base, arrowType: "sharp", startArrowhead: null, endArrowhead: "arrow", strokeStyle: e.dashed ? "dashed" : "solid" });
    arrow.points = [[0, 0], [p2[0] - p1[0], p2[1] - p1[1]]];
    arrow.width = Math.abs(p2[0] - p1[0]);
    arrow.height = Math.abs(p2[1] - p1[1]);
    const norm = (el: El, p: number[]) => ({ elementId: el.id, fx: (p[0] - el.x) / el.width, fy: (p[1] - el.y) / el.height });
    arrow.startBinding = norm(a, p1);
    arrow.endBinding = norm(b, p2);
    // normalise points so x/y is the top-left
    const minX = Math.min(0, arrow.points[1][0]), minY = Math.min(0, arrow.points[1][1]);
    arrow.x += minX; arrow.y += minY;
    arrow.points = arrow.points.map((p) => [p[0] - minX, p[1] - minY]);
    out.push(arrow);
    if (e.label) {
      const textId = randomId();
      arrow.boundTextId = textId;
      let t = newElement("text", 0, 0, base, { id: textId, text: e.label, textAlign: "center", containerId: arrow.id, fontSize: 16 });
      t = refreshTextDims(t, arrow);
      out.push(t);
    }
  }
  return out;
}
