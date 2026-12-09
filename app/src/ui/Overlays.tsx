import React, { useEffect, useLayoutEffect, useRef } from "react";
import { useEditor } from "./hooks";
import { FONT_FAMILIES, LINE_HEIGHT } from "../editor/constants";
import { containerInnerWidth, getCommonBounds, getElementBounds } from "../editor/elements";
import type { El } from "../editor/types";

export function TextEditor() {
  const ed = useEditor();
  const ref = useRef<HTMLTextAreaElement>(null);
  const openedAt = useRef(0);
  const editing = ed.editingText;
  const el = editing ? ed.getEl(editing.id) : null;
  useLayoutEffect(() => {
    if (!editing) return;
    openedAt.current = performance.now();
    // Focus after the browser finishes handling the pointer press that created the text,
    // otherwise that press moves focus back to the page and closes the editor at once.
    const focus = () => {
      const t = ref.current;
      if (!t) return;
      t.focus();
      const len = t.value.length;
      t.setSelectionRange(len, len);
    };
    focus();
    const raf = requestAnimationFrame(focus);
    const timer = setTimeout(focus, 50);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [editing?.id]);
  if (!editing || !el) return null;
  const z = ed.state.zoom;
  const container = el.containerId ? ed.getEl(el.containerId) : null;
  const [sx, sy] = ed.toScreen(el.x, el.y);
  const lh = (el.fontSize || 20) * LINE_HEIGHT;
  let width = Math.max(el.width, 10) + (el.fontSize || 20) * 0.5;
  let left = sx;
  if (container) {
    width = container.type === "arrow" || container.type === "line" ? Math.max(el.width + 20, 80) : containerInnerWidth(container);
    const cx = container.type === "arrow" || container.type === "line" ? el.x + el.width / 2 : container.x + container.width / 2;
    left = ed.toScreen(cx - width / 2, 0)[0];
  }
  const style: React.CSSProperties = {
    left,
    top: sy,
    width: width * z,
    height: Math.max(el.height, lh) * z,
    fontSize: (el.fontSize || 20) * z,
    lineHeight: LINE_HEIGHT,
    fontFamily: FONT_FAMILIES[el.fontFamily || 1].css,
    color: el.strokeColor,
    textAlign: el.textAlign,
    opacity: el.opacity / 100,
    transform: el.angle ? `rotate(${el.angle}rad)` : undefined,
    transformOrigin: container ? "center" : "top left",
    whiteSpace: container ? "pre-wrap" : "pre",
    filter: ed.isDark() ? "invert(93%) hue-rotate(180deg)" : undefined,
  };
  return (
    <textarea
      ref={ref}
      className="wysiwyg"
      style={style}
      value={el.text || ""}
      dir="auto"
      wrap={container ? "soft" : "off"}
      spellCheck
      onChange={(e) => ed.updateEditingText(e.target.value)}
      onBlur={() => {
        const opened = openedAt.current;
        if (performance.now() - opened < 150) {
          setTimeout(() => ref.current?.focus(), 0);
          return;
        }
        ed.commitTextEditing();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
          e.preventDefault();
          ed.commitTextEditing();
          if (el.containerId) ed.set({ selectedIds: { [el.containerId]: true } });
          else ed.set({ selectedIds: { [el.id]: true } });
        }
        if (e.key === "Tab") {
          e.preventDefault();
          const t = e.currentTarget;
          const start = t.selectionStart;
          const v = t.value.slice(0, start) + "    " + t.value.slice(t.selectionEnd);
          ed.updateEditingText(v);
          requestAnimationFrame(() => t.setSelectionRange(start + 4, start + 4));
        }
      }}
    />
  );
}

function embedUrl(link: string) {
  try {
    const u = new URL(link);
    if (/youtube\.com$/.test(u.hostname.replace(/^www\./, "")) && u.searchParams.get("v")) return `https://www.youtube.com/embed/${u.searchParams.get("v")}`;
    if (u.hostname === "youtu.be") return `https://www.youtube.com/embed${u.pathname}`;
    if (/vimeo\.com$/.test(u.hostname) && /^\/\d+/.test(u.pathname)) return `https://player.vimeo.com/video${u.pathname}`;
    if (/figma\.com$/.test(u.hostname)) return `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(link)}`;
    return link;
  } catch {
    return null;
  }
}

export function Embeds() {
  const ed = useEditor();
  const embeds = ed.live().filter((e) => e.type === "embeddable" && e.link);
  if (!embeds.length) return null;
  const z = ed.state.zoom;
  return (
    <div className="embeds-layer">
      {embeds.map((el) => {
        const src = embedUrl(el.link!);
        if (!src) return null;
        const [x, y] = ed.toScreen(el.x, el.y);
        const active = !!ed.state.selectedIds[el.id] && Object.keys(ed.state.selectedIds).length === 1 && !ed.drag;
        return (
          <div
            key={el.id}
            className="embed-frame"
            style={{
              left: x,
              top: y,
              width: el.width,
              height: el.height,
              transform: `scale(${z}) rotate(${el.angle}rad)`,
              opacity: el.opacity / 100,
              pointerEvents: active ? "auto" : "none",
            }}
          >
            <iframe src={src} title="Embedded page" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" referrerPolicy="no-referrer-when-downgrade" sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation" />
          </div>
        );
      })}
    </div>
  );
}

export function Minimap() {
  const ed = useEditor();
  const ref = useRef<HTMLCanvasElement>(null);
  const W = 200, H = 140;
  const live = ed.live();
  const s = ed.state;
  const view = [-s.scrollX, -s.scrollY, -s.scrollX + ed.width / s.zoom, -s.scrollY + ed.height / s.zoom];
  const content = live.length ? getCommonBounds(live) : [0, 0, 0, 0];
  const b = [Math.min(view[0], content[0]), Math.min(view[1], content[1]), Math.max(view[2], content[2]), Math.max(view[3], content[3])];
  const scale = Math.min(W / (b[2] - b[0] || 1), H / (b[3] - b[1] || 1));
  const ox = (W - (b[2] - b[0]) * scale) / 2, oy = (H - (b[3] - b[1]) * scale) / 2;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = W * dpr;
    c.height = H * dpr;
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = s.viewBackgroundColor;
    ctx.fillRect(0, 0, W, H);
    const tx = (x: number) => ox + (x - b[0]) * scale, ty = (y: number) => oy + (y - b[1]) * scale;
    for (const el of live) {
      const eb = getElementBounds(el);
      ctx.fillStyle = el.backgroundColor !== "transparent" ? el.backgroundColor : el.strokeColor === "transparent" ? "#ccc" : el.strokeColor;
      ctx.globalAlpha = el.backgroundColor !== "transparent" ? 0.8 : 0.5;
      ctx.fillRect(tx(eb[0]), ty(eb[1]), Math.max(1, (eb[2] - eb[0]) * scale), Math.max(1, (eb[3] - eb[1]) * scale));
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#6965db";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tx(view[0]), ty(view[1]), (view[2] - view[0]) * scale, (view[3] - view[1]) * scale);
  });
  const move = (e: React.PointerEvent) => {
    const r = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    const sx = (e.clientX - r.left - ox) / scale + b[0];
    const sy = (e.clientY - r.top - oy) / scale + b[1];
    ed.set({ scrollX: ed.width / 2 / s.zoom - sx, scrollY: ed.height / 2 / s.zoom - sy });
  };
  return (
    <div className="minimap island" onPointerDown={(e) => e.stopPropagation()}>
      <canvas
        ref={ref}
        style={{ width: W, height: H }}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={(e) => e.buttons && move(e)}
      />
    </div>
  );
}

function NumField({ label, value, onCommit, unit }: { label: string; value: number; onCommit: (v: number) => void; unit?: string }) {
  const [v, setV] = React.useState(String(Math.round(value * 100) / 100));
  useEffect(() => setV(String(Math.round(value * 100) / 100)), [value]);
  return (
    <label className="stats-field">
      <span>{label}</span>
      <input
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          const n = parseFloat(v);
          if (!isNaN(n)) onCommit(n);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
      {unit && <em>{unit}</em>}
    </label>
  );
}

export function StatsPanel() {
  const ed = useEditor();
  const live = ed.live();
  const sel = ed.selected();
  const b = live.length ? getCommonBounds(live) : [0, 0, 0, 0];
  const one: El | undefined = sel.length === 1 ? sel[0] : undefined;
  return (
    <div className="stats-panel island" onPointerDown={(e) => e.stopPropagation()}>
      <div className="stats-panel__header">
        <h3>Canvas & shape properties</h3>
        <button className="icon-button" aria-label="Close" onClick={() => ed.set({ showStats: false })}>
          ×
        </button>
      </div>
      <div className="stats-panel__section">
        <h4>Scene</h4>
        <div className="stats-row">
          <span>Shapes</span>
          <span>{live.filter((e) => !e.containerId).length}</span>
        </div>
        <div className="stats-row">
          <span>Width</span>
          <span>{Math.round(b[2] - b[0])}</span>
        </div>
        <div className="stats-row">
          <span>Height</span>
          <span>{Math.round(b[3] - b[1])}</span>
        </div>
        <div className="stats-row">
          <span>Zoom</span>
          <span>{Math.round(ed.state.zoom * 100)}%</span>
        </div>
      </div>
      {one && (
        <div className="stats-panel__section">
          <h4>{one.type[0].toUpperCase() + one.type.slice(1)}</h4>
          <div className="stats-grid">
            <NumField label="X" value={one.x} onCommit={(x) => ed.setElementGeometry(one.id, { x })} />
            <NumField label="Y" value={one.y} onCommit={(y) => ed.setElementGeometry(one.id, { y })} />
            <NumField label="W" value={one.width} onCommit={(width) => ed.setElementGeometry(one.id, { width: Math.max(1, width) })} />
            <NumField label="H" value={one.height} onCommit={(height) => ed.setElementGeometry(one.id, { height: Math.max(1, height) })} />
            <NumField label="A" value={(one.angle * 180) / Math.PI} unit="°" onCommit={(a) => ed.setElementGeometry(one.id, { angle: (((a % 360) + 360) % 360) * (Math.PI / 180) })} />
          </div>
        </div>
      )}
      {sel.length > 1 && (
        <div className="stats-panel__section">
          <h4>Selection</h4>
          <div className="stats-row">
            <span>Shapes</span>
            <span>{sel.length}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function Toast() {
  const ed = useEditor();
  if (!ed.toast) return null;
  return (
    <div className="toast" role="status" key={ed.toast.id}>
      {ed.toast.message}
    </div>
  );
}
