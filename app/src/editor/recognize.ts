// "Draw to shape": guesses which simple shape a hand-drawn stroke was meant to be.
import type { Point } from "./types";

export type Guess = { type: "rectangle" | "ellipse" | "diamond" | "line" | "arrow"; x: number; y: number; w: number; h: number; points?: Point[] } | null;

export function recognize(abs: Point[]): Guess {
  if (abs.length < 4) return null;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const [x, y] of abs) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
  const w = x2 - x1, h = y2 - y1;
  const diag = Math.hypot(w, h);
  if (diag < 10) return null;
  const start = abs[0], end = abs[abs.length - 1];
  const closed = Math.hypot(start[0] - end[0], start[1] - end[1]) < diag * 0.25;
  if (!closed) {
    // straight line?
    const len = abs.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - abs[i - 1][0], p[1] - abs[i - 1][1]) : 0), 0);
    const direct = Math.hypot(end[0] - start[0], end[1] - start[1]);
    if (direct / len > 0.85) return { type: "line", x: start[0], y: start[1], w, h, points: [[0, 0], [end[0] - start[0], end[1] - start[1]]] };
    // arrow: straight line ending with a hook back
    return null;
  }
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rx = w / 2 || 1, ry = h / 2 || 1;
  let eErr = 0, rErr = 0, dErr = 0;
  for (const [x, y] of abs) {
    const nx = (x - cx) / rx, ny = (y - cy) / ry;
    eErr += Math.abs(Math.hypot(nx, ny) - 1);
    rErr += Math.min(Math.abs(Math.abs(nx) - 1), Math.abs(Math.abs(ny) - 1));
    dErr += Math.abs(Math.abs(nx) + Math.abs(ny) - 1);
  }
  const best = Math.min(eErr, rErr, dErr);
  const type = best === rErr ? "rectangle" : best === eErr ? "ellipse" : "diamond";
  return { type, x: x1, y: y1, w, h };
}
