import React, { useEffect, useRef, useState } from "react";
import { CANVAS_BG_PICKS } from "../editor/constants";
import { Icons } from "./icons";
import { kb, useEditor } from "./hooks";
import { ColorPopover } from "./PropertiesPanel";

type ItemProps = {
  icon?: keyof typeof Icons;
  label: React.ReactNode;
  shortcut?: string;
  onSelect: () => void;
  highlight?: boolean;
  badge?: string;
  selected?: boolean;
  disabled?: boolean;
  danger?: boolean;
};

export function MenuItem({ icon, label, shortcut, onSelect, highlight, badge, selected, disabled, danger }: ItemProps) {
  const ed = useEditor();
  const I = icon ? Icons[icon] : null;
  return (
    <button
      type="button"
      className={"dropdown-menu-item" + (highlight ? " dropdown-menu-item--highlight" : "") + (selected ? " dropdown-menu-item--selected" : "") + (danger ? " dropdown-menu-item--danger" : "")}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        ed.setUI({ menu: null, contextMenu: null });
        onSelect();
      }}
    >
      {I && (
        <span className="dropdown-menu-item__icon">
          <I size={16} />
        </span>
      )}
      <span className="dropdown-menu-item__text">{label}</span>
      {badge && <span className="dropdown-menu-item__badge">{badge}</span>}
      {shortcut && <span className="dropdown-menu-item__shortcut">{kb(shortcut)}</span>}
    </button>
  );
}

const Separator = () => <div className="dropdown-menu-separator" />;

function useOutsideClose(ref: React.RefObject<HTMLElement>, close: () => void) {
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const menu = ref.current;
      if (!menu || menu.contains(e.target as Node)) return;
      // A press on the menu's own button is left to that button, which toggles the menu closed.
      // Closing here as well would make the button re-open it straight away.
      const anchor = menu.parentElement;
      if (anchor?.classList.contains("dropdown-anchor") && anchor.contains(e.target as Node)) return;
      close();
    };
    const t = setTimeout(() => window.addEventListener("pointerdown", on), 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointerdown", on);
    };
  }, [ref, close]);
}

export function MainMenu({ mobile }: { mobile: boolean }) {
  const ed = useEditor();
  const s = ed.state;
  const ref = useRef<HTMLDivElement>(null);
  const [prefs, setPrefs] = useState(false);
  const [bgOpen, setBgOpen] = useState(false);
  useOutsideClose(ref, () => !bgOpen && ed.menu === "main" && ed.setUI({ menu: null }));
  return (
    <div className={"dropdown-menu main-menu" + (mobile ? " main-menu--mobile" : "")} ref={ref} onPointerDown={(e) => e.stopPropagation()} role="dialog">
      <MenuItem icon="folder" label="Open" shortcut="Ctrl+O" onSelect={() => ed.openDialog("open")} />
      <MenuItem icon="download" label="Save to..." onSelect={() => ed.openDialog("save")} />
      <MenuItem icon="exportImage" label="Export image..." shortcut={mobile ? undefined : "Ctrl+Shift+E"} onSelect={() => ed.openDialog("export")} />
      <MenuItem icon="users" label="Live collaboration..." onSelect={() => ed.openDialog("share")} />
      <MenuItem icon="bolt" label="Command palette" shortcut={mobile ? undefined : "Ctrl+/"} highlight onSelect={() => ed.openDialog("command")} />
      <MenuItem icon="search" label="Find on canvas" shortcut={mobile ? undefined : "Ctrl+F"} onSelect={() => ed.setUI({ sidebar: "find" })} />
      <MenuItem icon="help" label="Help" shortcut={mobile ? undefined : "?"} onSelect={() => ed.openDialog("help")} />
      <MenuItem icon="trash" label="Reset the canvas" onSelect={() => ed.openDialog("reset")} />
      <Separator />
      <MenuItem icon="star" label="Saved workflows" onSelect={() => ed.setUI({ sidebar: "workflows" })} />
      <MenuItem icon="library" label="Shape library" onSelect={() => ed.setUI({ sidebar: "library" })} />
      <MenuItem icon="save" label="Save to computer" onSelect={() => ed.saveToDisk()} />
      <MenuItem icon="share" label="Share a link" onSelect={() => ed.openDialog("share", { tab: "link" })} />
      <MenuItem icon="filePlus" label="New workflow" highlight onSelect={() => (ed.live().length && ed.dirty ? ed.openDialog("reset", { newWorkflow: true }) : ed.newCanvas())} />
      <Separator />
      <div className="dropdown-anchor main-menu__prefs">
        <button type="button" className={"dropdown-menu-item" + (prefs ? " dropdown-menu-item--open" : "")} onClick={() => setPrefs(!prefs)}>
          <span className="dropdown-menu-item__icon">
            <Icons.sliders size={16} />
          </span>
          <span className="dropdown-menu-item__text">Preferences</span>
          <span className="dropdown-menu-item__chevron">
            <Icons.chevronRight size={16} />
          </span>
        </button>
        {prefs && (
          <div className={"dropdown-menu preferences-menu" + (mobile ? " preferences-menu--mobile" : "")}>
            <PrefItem label="Tool lock" shortcut="Q" on={s.toolLocked} onToggle={() => ed.set({ toolLocked: !s.toolLocked })} />
            <PrefItem label="Toggle grid" shortcut="Ctrl+'" on={s.gridMode} onToggle={() => ed.set({ gridMode: !s.gridMode })} />
            <PrefItem label="Snap to grid" on={s.gridMode && s.snapToGrid !== false} onToggle={() => ed.set({ gridMode: true, snapToGrid: !(s.gridMode && s.snapToGrid !== false) })} />
            <PrefItem label="Arrow binding" on={s.arrowBinding} onToggle={() => ed.set({ arrowBinding: !s.arrowBinding })} />
            <PrefItem label="Zen mode" shortcut="Alt+Z" on={s.zenMode} onToggle={() => ed.set({ zenMode: !s.zenMode })} />
            <PrefItem label="View mode" shortcut="Alt+R" on={s.viewMode} onToggle={() => ed.set({ viewMode: !s.viewMode })} />
            <PrefItem label="Canvas & shape properties" shortcut="Alt+/" on={s.showStats} onToggle={() => ed.set({ showStats: !s.showStats })} />
            <PrefItem label="Minimap" on={s.minimap} onToggle={() => ed.set({ minimap: !s.minimap })} />
          </div>
        )}
      </div>
      <div className="main-menu__row">
        <span>Theme</span>
        <div className="theme-toggle" role="radiogroup" aria-label="Theme">
          {(["light", "dark", "system"] as const).map((t) => {
            const I = t === "light" ? Icons.sun : t === "dark" ? Icons.moon : Icons.monitor;
            return (
              <button key={t} type="button" className={s.theme === t ? "active" : ""} aria-label={t} title={t[0].toUpperCase() + t.slice(1)} onClick={() => ed.set({ theme: t })}>
                <I size={14} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="main-menu__select">
        <select aria-label="Language" defaultValue="en">
          <option value="en">English</option>
        </select>
        <Icons.caretUp size={14} className="main-menu__select-caret" />
      </div>
      <div className="main-menu__label">Canvas background</div>
      <div className={"canvas-bg-row" + (mobile ? " canvas-bg-row--mobile" : "")}>
        {!mobile &&
          CANVAS_BG_PICKS.map((c) => (
            <button
              key={c}
              type="button"
              className={"color-swatch" + (s.viewBackgroundColor === c ? " active" : "")}
              style={{ "--swatch-color": c } as React.CSSProperties}
              title={c}
              aria-label={c}
              onClick={() => ed.set({ viewBackgroundColor: c })}
            />
          ))}
        {!mobile && <div className="color-row__divider" />}
        <div className="dropdown-anchor">
          <button
            type="button"
            className="color-swatch color-swatch--big"
            style={{ "--swatch-color": s.viewBackgroundColor } as React.CSSProperties}
            aria-label="Canvas background colour"
            title="Canvas background colour"
            onClick={() => setBgOpen(!bgOpen)}
          />
          {bgOpen && (
            <ColorPopover
              value={s.viewBackgroundColor}
              kind="canvas"
              onChange={(c) => ed.set({ viewBackgroundColor: c === "transparent" ? "#ffffff" : c })}
              onClose={() => setBgOpen(false)}
              style={{ left: mobile ? -60 : 40, bottom: 0, top: "auto" }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function PrefItem({ label, shortcut, on, onToggle }: { label: string; shortcut?: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="dropdown-menu-item" onClick={onToggle} role="menuitemcheckbox" aria-checked={on}>
      <span className="dropdown-menu-item__icon">{on ? <Icons.check size={16} /> : null}</span>
      <span className="dropdown-menu-item__text">{label}</span>
      {shortcut && <span className="dropdown-menu-item__shortcut">{kb(shortcut)}</span>}
    </button>
  );
}

export function MoreToolsMenu({ mobile }: { mobile: boolean }) {
  const ed = useEditor();
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClose(ref, () => ed.menu === "more" && ed.setUI({ menu: null }));
  const s = ed.state;
  return (
    <div className={"dropdown-menu more-tools-menu" + (mobile ? " more-tools-menu--mobile" : "")} ref={ref} onPointerDown={(e) => e.stopPropagation()} role="menu">
      <MenuItem icon="image" label="Insert image" shortcut={mobile ? undefined : "9"} onSelect={() => ed.setTool("image")} />
      {mobile && <MenuItem icon="note" label="Sticky note" selected={s.tool === "sticky"} onSelect={() => ed.setTool("sticky")} />}
      <MenuItem icon="frame" label="Frame tool" shortcut={mobile ? undefined : "F"} selected={s.tool === "frame"} onSelect={() => ed.setTool("frame")} />
      <MenuItem icon="code" label="Web Embed" selected={s.tool === "embeddable"} onSelect={() => ed.setTool("embeddable")} />
      <MenuItem icon="shapes" label="Draw to shape" shortcut={mobile ? undefined : "Shift+X"} selected={ed.drawToShape} onSelect={() => ed.toggleDrawToShape()} />
      <MenuItem icon="laser" label="Laser pointer" shortcut={mobile ? undefined : "K"} selected={s.tool === "laser"} onSelect={() => ed.setTool("laser")} />
      <MenuItem icon="bucket" label="Bucket fill" shortcut={mobile ? undefined : "B"} selected={s.tool === "bucket"} onSelect={() => ed.setTool("bucket")} />
      {!mobile && <MenuItem icon="lasso" label="Lasso selection" selected={s.tool === "lasso"} onSelect={() => ed.setTool("lasso")} />}
      <div className="dropdown-menu-group-title">Generate</div>
      <MenuItem icon="brain" label="Text to diagram" badge="AI" onSelect={() => ed.openDialog("ai-text")} />
      <MenuItem icon="mermaid" label="Mermaid to diagram" onSelect={() => ed.openDialog("mermaid")} />
      <MenuItem icon="wand" label="Wireframe to code" badge="AI" onSelect={() => ed.openDialog("ai-wire")} />
    </div>
  );
}

export function ZoomMenu() {
  const ed = useEditor();
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClose(ref, () => ed.menu === "zoom" && ed.setUI({ menu: null }));
  return (
    <div className="dropdown-menu zoom-menu" ref={ref} onPointerDown={(e) => e.stopPropagation()} role="menu">
      <MenuItem icon="plus" label="Zoom in" shortcut="Ctrl++" onSelect={() => ed.zoomIn()} />
      <MenuItem icon="minus" label="Zoom out" shortcut="Ctrl+-" onSelect={() => ed.zoomOut()} />
      <Separator />
      <MenuItem icon="zoomFit" label="Zoom to fit" shortcut="Shift+1" onSelect={() => ed.zoomToFit()} />
      <MenuItem icon="zoomFit" label="Zoom to selection" shortcut="Shift+2" onSelect={() => ed.zoomToSelection()} />
      <MenuItem icon="zoomReset" label="Reset zoom" shortcut="Shift+0" onSelect={() => ed.resetZoom()} />
    </div>
  );
}

export function ContextMenu() {
  const ed = useEditor();
  const ref = useRef<HTMLDivElement>(null);
  const cm = ed.contextMenu;
  useOutsideClose(ref, () => ed.contextMenu && ed.setUI({ contextMenu: null }));
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    if (!cm || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setPos({ left: Math.min(cm.x, window.innerWidth - r.width - 8), top: Math.max(8, Math.min(cm.y, window.innerHeight - r.height - 8)) });
  }, [cm]);
  if (!cm) return null;
  const sel = ed.selected();
  const s = ed.state;
  const anyGroup = sel.some((e) => e.groupIds.length);
  const anyLocked = sel.some((e) => e.locked);
  return (
    <div className="dropdown-menu context-menu" ref={ref} style={pos ? pos : { left: cm.x, top: cm.y, visibility: "hidden" }} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
      {cm.onElement && sel.length > 0 ? (
        <>
          <MenuItem label="Cut" shortcut="Ctrl+X" onSelect={() => ed.copy(true)} />
          <MenuItem label="Copy" shortcut="Ctrl+C" onSelect={() => ed.copy(false)} />
          <MenuItem label="Paste" shortcut="Ctrl+V" onSelect={() => ed.pasteFromSystem()} />
          <Separator />
          <MenuItem label="Copy to clipboard as PNG" shortcut="Shift+Alt+C" onSelect={() => ed.copyAs("png")} />
          <MenuItem label="Copy to clipboard as SVG" onSelect={() => ed.copyAs("svg")} />
          <MenuItem label="Copy styles" shortcut="Ctrl+Alt+C" onSelect={() => ed.copyStyles()} />
          <MenuItem label="Paste styles" shortcut="Ctrl+Alt+V" disabled={!ed.copiedStyles} onSelect={() => ed.pasteStyles()} />
          <Separator />
          <MenuItem label="Add to library" onSelect={() => ed.addToLibrary()} />
          {sel.length > 1 && <MenuItem label="Group selection" shortcut="Ctrl+G" onSelect={() => ed.group()} />}
          {anyGroup && <MenuItem label="Ungroup" shortcut="Ctrl+Shift+G" onSelect={() => ed.ungroup()} />}
          <Separator />
          <MenuItem label="Send backward" shortcut="Ctrl+[" onSelect={() => ed.reorder("backward")} />
          <MenuItem label="Bring forward" shortcut="Ctrl+]" onSelect={() => ed.reorder("forward")} />
          <MenuItem label="Send to back" shortcut="Ctrl+Shift+[" onSelect={() => ed.reorder("back")} />
          <MenuItem label="Bring to front" shortcut="Ctrl+Shift+]" onSelect={() => ed.reorder("front")} />
          <Separator />
          <MenuItem label="Flip horizontal" shortcut="Shift+H" onSelect={() => ed.flip("x")} />
          <MenuItem label="Flip vertical" shortcut="Shift+V" onSelect={() => ed.flip("y")} />
          {sel.length === 1 && <MenuItem label={sel[0].link ? "Edit link" : "Add link"} shortcut="Ctrl+K" onSelect={() => ed.openDialog("link")} />}
          <MenuItem label="Duplicate" shortcut="Ctrl+D" onSelect={() => ed.duplicateSelected()} />
          <MenuItem label={anyLocked ? "Unlock" : "Lock"} shortcut="Ctrl+Shift+L" onSelect={() => ed.toggleLock()} />
          <Separator />
          <MenuItem label="Delete" shortcut="Delete" danger onSelect={() => ed.deleteSelected()} />
        </>
      ) : (
        <>
          <MenuItem label="Paste" shortcut="Ctrl+V" onSelect={() => ed.pasteFromSystem()} />
          <Separator />
          <MenuItem label="Select all" shortcut="Ctrl+A" onSelect={() => ed.selectAll()} />
          {ed.live().some((e) => e.locked) && <MenuItem label="Unlock all" onSelect={() => ed.unlockAll()} />}
          <Separator />
          <MenuItem label={s.gridMode ? "Hide grid" : "Show grid"} shortcut="Ctrl+'" onSelect={() => ed.set({ gridMode: !s.gridMode })} />
          <MenuItem label="Zen mode" shortcut="Alt+Z" selected={s.zenMode} onSelect={() => ed.set({ zenMode: !s.zenMode })} />
          <MenuItem label="View mode" shortcut="Alt+R" selected={s.viewMode} onSelect={() => ed.set({ viewMode: !s.viewMode })} />
          <MenuItem label="Canvas & shape properties" shortcut="Alt+/" selected={s.showStats} onSelect={() => ed.set({ showStats: !s.showStats })} />
          <Separator />
          <MenuItem label="Zoom to fit" shortcut="Shift+1" onSelect={() => ed.zoomToFit()} />
          <MenuItem label="Export image..." shortcut="Ctrl+Shift+E" onSelect={() => ed.openDialog("export")} />
          <MenuItem label="Save workflow" shortcut="Ctrl+S" onSelect={() => (ed.currentWorkflow ? ed.saveWorkflow() : ed.openDialog("save"))} />
        </>
      )}
    </div>
  );
}
