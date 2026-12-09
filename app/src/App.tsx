import React, { useEffect, useRef } from "react";
import { editor } from "./editor/editor";
import { useEditor, useViewport, kb } from "./ui/hooks";
import { Icons } from "./ui/icons";
import { DesktopToolbar, MobileToolbar } from "./ui/Toolbar";
import { PropertiesPanel } from "./ui/PropertiesPanel";
import { ContextMenu, MainMenu, ZoomMenu } from "./ui/Menus";
import { WelcomeHints, WelcomeScreen } from "./ui/Welcome";
import { Dialogs } from "./ui/Dialogs";
import { Sidebar } from "./ui/Sidebar";
import { Embeds, Minimap, StatsPanel, TextEditor, Toast } from "./ui/Overlays";
import { isLinear } from "./editor/elements";
import { preloadExportFonts } from "./editor/renderer";

function Hint() {
  const ed = useEditor();
  const s = ed.state;
  const sel = ed.selected();
  let hint: React.ReactNode = null;
  if (ed.pendingFlow) hint = <>Press <kbd>Enter</kbd> to confirm the new shape, <kbd>Escape</kbd> to cancel, or <kbd>Ctrl</kbd>+<kbd>Arrow</kbd> again to add more</>;
  else if (ed.multiPoint) hint = <>Press <kbd>Escape</kbd> or <kbd>Enter</kbd> to finish, or click on the last point</>;
  else if (s.tool === "arrow") hint = <>Click to start multiple points, drag for single line. Press <kbd>A</kbd> again to change arrow type.</>;
  else if (s.tool === "line") hint = <>Click to start multiple points, drag for single line</>;
  else if (s.tool === "text") hint = <>Tip: you can also add text by double-clicking anywhere with the selection tool</>;
  else if (s.tool === "freedraw" && ed.drawToShape) hint = <>Draw to shape is on — rough strokes turn into neat shapes. Press <kbd>Shift+X</kbd> to turn it off.</>;
  else if (s.tool === "frame") hint = <>Drag to create a frame. Shapes inside it move together with it.</>;
  else if (s.tool === "eraser") hint = <>Drag across shapes to erase them</>;
  else if (s.tool === "bucket") hint = <>Click a shape to fill it with the current background colour</>;
  else if (s.tool === "lasso") hint = <>Draw around the shapes you want to select</>;
  else if (s.tool === "laser") hint = <>Point at things for your audience — the trail fades away</>;
  else if (s.tool === "sticky") hint = <>Click or drag to place a sticky note, then type</>;
  else if (ed.drag?.kind === "resize") hint = <>Hold <kbd>Shift</kbd> to keep proportions, <kbd>Alt</kbd> to resize from the centre</>;
  else if (ed.drag?.kind === "rotate") hint = <>Hold <kbd>Shift</kbd> to snap the angle</>;
  else if (s.tool === "selection" && sel.length === 1 && isLinear(sel[0])) hint = <>Drag a point to move it, drag a small midpoint to add a new point</>;
  else if (s.tool === "selection" && sel.length === 1 && sel[0].type === "text") hint = <>Press <kbd>Enter</kbd> or double-click to edit the text</>;
  else if (s.tool === "selection" && sel.length === 1 && ["rectangle", "ellipse", "diamond"].includes(sel[0].type)) hint = <>Press <kbd>Enter</kbd> to add a label, or <kbd>Ctrl</kbd>+<kbd>Arrow</kbd> keys to add a linked shape</>;
  else if ((s.tool === "selection" || s.tool === "hand") && !ed.live().length)
    hint = (
      <>
        To move canvas, hold <kbd>Scroll wheel</kbd> or <kbd>Space</kbd> while dragging, or use the hand tool
      </>
    );
  if (!hint) return null;
  return <div className="HintViewer">{hint}</div>;
}

function Footer({ mobile }: { mobile: boolean }) {
  const ed = useEditor();
  const s = ed.state;
  if (mobile) {
    return (
      <div className="mobile-undo-redo">
        {ed.selected().length > 0 || ["rectangle", "diamond", "ellipse", "arrow", "line", "freedraw", "text", "sticky"].includes(s.tool) ? (
          <button type="button" className={"ToolIcon mobile-style-toggle" + (ed.styleSheetOpen ? " ToolIcon--checked" : "")} aria-label="Shape properties" onClick={() => ed.setUI({ styleSheetOpen: !ed.styleSheetOpen })}>
            <Icons.palette size={16} />
          </button>
        ) : null}
        <span style={{ flex: 1 }} />
        <button type="button" className="ToolIcon ToolIcon--plain" aria-label="Undo" disabled={!ed.canUndo()} onClick={() => ed.undo()}>
          <Icons.undo size={16} />
        </button>
        <button type="button" className="ToolIcon ToolIcon--plain" aria-label="Redo" disabled={!ed.canRedo()} onClick={() => ed.redo()}>
          <Icons.redo size={16} />
        </button>
      </div>
    );
  }
  return (
    <footer className="layer-ui__footer" role="contentinfo">
      <section className="layer-ui__footer-left" aria-labelledby="canvas-actions-title">
        <h2 className="visually-hidden" id="canvas-actions-title">
          Canvas actions
        </h2>
        <div className="zoom-actions">
          <div className="dropdown-anchor">
            <button
              type="button"
              className={"zoom-menu-trigger" + (ed.menu === "zoom" ? " active" : "")}
              aria-haspopup="menu"
              aria-expanded={ed.menu === "zoom"}
              title="Zoom options"
              onClick={(e) => {
                e.stopPropagation();
                ed.setUI({ menu: ed.menu === "zoom" ? null : "zoom" });
              }}
            >
              {Math.round(s.zoom * 100)}%
            </button>
            {ed.menu === "zoom" && <ZoomMenu />}
          </div>
          <button type="button" className={"ToolIcon ToolIcon--footer" + (s.minimap ? " ToolIcon--checked" : "")} aria-label="Minimap" title="Minimap" onClick={() => ed.set({ minimap: !s.minimap })}>
            <Icons.map size={16} />
          </button>
        </div>
        <div className="undo-redo-buttons">
          <button type="button" className="ToolIcon ToolIcon--footer" aria-label="Undo" title={`Undo — ${kb("Ctrl+Z")}`} disabled={!ed.canUndo()} onClick={() => ed.undo()}>
            <Icons.undo size={16} />
          </button>
          <button type="button" className="ToolIcon ToolIcon--footer" aria-label="Redo" title={`Redo — ${kb("Ctrl+Shift+Z")}`} disabled={!ed.canRedo()} onClick={() => ed.redo()}>
            <Icons.redo size={16} />
          </button>
        </div>
        {s.zenMode && (
          <button type="button" className="button exit-mode-button" onClick={() => ed.set({ zenMode: false })}>
            Exit zen mode
          </button>
        )}
        {s.viewMode && (
          <button type="button" className="button exit-mode-button" onClick={() => ed.set({ viewMode: false })}>
            Exit view mode
          </button>
        )}
      </section>
      <div className="layer-ui__footer-right">
        <span className="encrypted-icon" title="Your drawings are stored only in this browser and in the files you save.">
          <Icons.shieldCheck size={19} />
        </span>
        <button type="button" className="help-icon" aria-label="Help" title={`Help — ?`} onClick={() => ed.openDialog("help")}>
          <Icons.help size={16} />
        </button>
      </div>
    </footer>
  );
}

function TopRight({ compact, mobile }: { compact: boolean; mobile: boolean }) {
  const ed = useEditor();
  const collabs = Object.entries(ed.collaborators);
  return (
    <div className="layer-ui__top-right">
      {ed.room && !mobile && (
        <div className="collaborator-avatars">
          <span className="avatar" style={{ background: ed.room.color }} title={`${ed.room.name} (you)`}>
            {ed.room.name.slice(0, 1).toUpperCase()}
          </span>
          {collabs.map(([id, c]) => (
            <span key={id} className="avatar" style={{ background: c.color }} title={c.name}>
              {c.name.slice(0, 1).toUpperCase()}
            </span>
          ))}
        </div>
      )}
      {!compact && !mobile && (
        <button type="button" className="workflows-banner" onClick={() => ed.setUI({ sidebar: ed.sidebar === "workflows" ? null : "workflows" })}>
          <Icons.folder size={20} />
          <span className="workflows-banner__text">
            <span className="workflows-banner__title">Saved workflows</span>
            <span className="workflows-banner__sub">{ed.workflows.length ? `${ed.workflows.length} saved` : "Save & open"}</span>
          </span>
        </button>
      )}
      {!mobile &&
        (compact ? (
          <button type="button" className={"collab-button collab-button--icon" + (ed.room ? " active" : "")} aria-label="Share" title="Share" onClick={() => ed.openDialog("share")}>
            <Icons.share size={16} />
          </button>
        ) : (
          <button type="button" className={"collab-button" + (ed.room ? " active" : "")} onClick={() => ed.openDialog("share")}>
            <span className="collab-button__label">Share</span>
            {ed.room && collabs.length > 0 && <span className="collab-button__count">{collabs.length + 1}</span>}
          </button>
        ))}
      <button type="button" className={"sidebar-trigger" + (ed.sidebar ? " active" : "")} aria-label="Library" title="Library & workflows" onClick={() => ed.setUI({ sidebar: ed.sidebar ? null : "library" })}>
        <Icons.sidebar size={16} />
      </button>
    </div>
  );
}

function LayerUI() {
  const ed = useEditor();
  const vp = useViewport();
  const s = ed.state;
  const mobile = vp.isMobile;
  const empty = ed.live().length === 0;
  const showWelcome = empty && s.tool === "selection" && !ed.editingText && !s.viewMode;
  const panelAvailable = !s.viewMode && (ed.selected().length > 0 || !!ed.editingText || ["rectangle", "diamond", "ellipse", "arrow", "line", "freedraw", "text", "sticky", "frame", "embeddable"].includes(s.tool));
  if (s.zenMode) {
    return (
      <div className="layer-ui layer-ui--zen">
        <Footer mobile={false} />
      </div>
    );
  }
  return (
    <div className={"layer-ui" + (mobile ? " layer-ui--mobile" : "") + (vp.compact ? " layer-ui--compact" : "")}>
      <div className="layer-ui__top-left">
        <div className="dropdown-anchor">
          <button
            type="button"
            className={"main-menu-trigger" + (ed.menu === "main" ? " active" : "")}
            aria-haspopup="menu"
            aria-expanded={ed.menu === "main"}
            data-testid="main-menu-trigger"
            onClick={(e) => {
              e.stopPropagation();
              ed.setUI({ menu: ed.menu === "main" ? null : "main" });
            }}
          >
            <Icons.menu size={16} />
          </button>
          {ed.menu === "main" && <MainMenu mobile={mobile} />}
        </div>
      </div>
      {!mobile && panelAvailable && <PropertiesPanel />}
      {mobile && panelAvailable && ed.styleSheetOpen && <PropertiesPanel mobile />}
      {!mobile && !s.viewMode && (
        <div className="layer-ui__top-center">
          <DesktopToolbar />
          <Hint />
        </div>
      )}
      <TopRight compact={vp.compact} mobile={mobile} />
      {showWelcome && <WelcomeScreen mobile={mobile} />}
      {showWelcome && !mobile && <WelcomeHints compact={vp.w < 1024} />}
      {mobile && !s.viewMode && (
        <div className="mobile-bottom">
          <Footer mobile />
          <MobileToolbar />
        </div>
      )}
      {mobile && s.viewMode && (
        <button type="button" className="button exit-mode-button exit-mode-button--mobile" onClick={() => ed.set({ viewMode: false })}>
          Exit view mode
        </button>
      )}
      {!mobile && <Footer mobile={false} />}
      {s.minimap && !mobile && <Minimap />}
      {s.showStats && <StatsPanel />}
    </div>
  );
}

export default function App() {
  const ed = useEditor();
  const vp = useViewport();
  const staticRef = useRef<HTMLCanvasElement>(null);
  const interactiveRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    editor.staticCanvas = staticRef.current;
    editor.interactiveCanvas = interactiveRef.current;
    editor.resize(window.innerWidth, window.innerHeight);
    editor.restore();
    const fontTimer = setTimeout(() => void preloadExportFonts(), 1500);
    const onKey = (e: KeyboardEvent) => editor.onKeyDown(e);
    const onKeyUp = (e: KeyboardEvent) => editor.onKeyUp(e);
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      editor.pasteFromClipboardEvent(e);
    };
    const onWheel = (e: WheelEvent) => {
      const t = e.target as HTMLElement;
      if (t === interactiveRef.current || t.closest?.(".welcome-screen-center, .welcome-hint")) editor.onWheel(e);
      else if (e.ctrlKey) e.preventDefault();
    };
    const onResize = () => editor.resize(window.innerWidth, window.innerHeight);
    const onDragOver = (e: DragEvent) => e.preventDefault();
    const onDrop = async (e: DragEvent) => {
      e.preventDefault();
      const files = Array.from(e.dataTransfer?.files || []);
      const at = editor.toScene(e.clientX, e.clientY);
      for (const f of files) {
        if (f.type.startsWith("image/")) {
          if (!editor.state.viewMode) await editor.insertImageFile(f, at);
        }
        else if (/\.(craftboard|whiteboard|excalidraw|json)$/i.test(f.name) || f.type === "application/json") await editor.loadFile(f);
      }
      const text = !files.length ? e.dataTransfer?.getData("text/plain") : "";
      if (text && !editor.state.viewMode) {
        editor.pointer = at;
        editor.pasteText(text);
      }
    };
    const onBeforeUnload = () => editor.persist();
    const onPageHide = () => editor.announceLeave();
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onScheme = () => editor.emit();
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    document.addEventListener("paste", onPaste);
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", onResize);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("pagehide", onPageHide);
    mq?.addEventListener?.("change", onScheme);
    return () => {
      clearTimeout(fontTimer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("paste", onPaste);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("pagehide", onPageHide);
      mq?.removeEventListener?.("change", onScheme);
    };
  }, []);

  const dark = ed.isDark();
  useEffect(() => {
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#121212" : "#ffffff");
  }, [dark]);

  return (
    <div className={"craftboard-app" + (dark ? " theme--dark" : "") + (vp.isMobile ? " is-mobile" : "")} onContextMenu={(e) => e.preventDefault()}>
      <h1 className="visually-hidden app-title">CraftBoard</h1>
      <canvas className="static-canvas" ref={staticRef} />
      <canvas
        className="interactive-canvas"
        ref={interactiveRef}
        onPointerDown={(e) => editor.onPointerDown(e.nativeEvent)}
        onPointerMove={(e) => editor.onPointerMove(e.nativeEvent)}
        onPointerUp={(e) => editor.onPointerUp(e.nativeEvent)}
        onPointerCancel={(e) => editor.onPointerUp(e.nativeEvent)}
        onDoubleClick={(e) => editor.onDoubleClick(e.nativeEvent)}
        onContextMenu={(e) => {
          e.preventDefault();
          if (editor.state.viewMode) return;
          const [x, y] = editor.toScene(e.clientX, e.clientY);
          editor.pointer = [x, y];
          const hit = editor.hitElement(x, y, { includeLocked: true });
          if (hit && !editor.state.selectedIds[hit.id]) editor.set({ selectedIds: editor.selectWithGroup(hit, false) });
          editor.setUI({ contextMenu: { x: e.clientX, y: e.clientY, onElement: !!hit }, menu: null });
        }}
        style={{ touchAction: "none" }}
      />
      <Embeds />
      <TextEditor />
      <LayerUI />
      <ContextMenu />
      <Sidebar />
      <Dialogs />
      <Toast />
    </div>
  );
}
