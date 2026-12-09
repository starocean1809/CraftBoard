import React, { useEffect, useMemo, useRef, useState } from "react";
import { Icons } from "./icons";
import { kb, useEditor } from "./hooks";
import { exportToCanvas, exportToSvg } from "../editor/renderer";
import { flowchartToElements } from "../editor/mermaid";
import { getCommonBounds } from "../editor/elements";
import { sceneToLink } from "../editor/storage";
import type { El, ToolType } from "../editor/types";

function Modal({ title, onClose, children, wide, className }: { title?: string; onClose: () => void; children: React.ReactNode; wide?: boolean; className?: string }) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onPointerDown={onClose}>
      <div className={"modal" + (wide ? " modal--wide" : "") + (className ? " " + className : "")} role="dialog" aria-modal="true" aria-label={title} onPointerDown={(e) => e.stopPropagation()}>
        {title && (
          <div className="modal__header">
            <h2 className="modal__title">{title}</h2>
            <button className="modal__close" aria-label="Close" onClick={onClose}>
              <Icons.close size={18} />
            </button>
          </div>
        )}
        <div className="modal__content">{children}</div>
      </div>
    </div>
  );
}

export function Dialogs() {
  const ed = useEditor();
  const close = () => ed.setUI({ dialog: null, dialogData: null });
  switch (ed.dialog) {
    case "help":
      return <HelpDialog onClose={close} />;
    case "export":
      return <ExportDialog onClose={close} />;
    case "open":
      return <OpenDialog onClose={close} />;
    case "save":
      return <SaveDialog onClose={close} />;
    case "share":
      return <ShareDialog onClose={close} />;
    case "reset":
      return <ResetDialog onClose={close} />;
    case "command":
      return <CommandPalette onClose={close} />;
    case "mermaid":
      return <MermaidDialog onClose={close} />;
    case "ai-text":
      return <TextToDiagramDialog onClose={close} />;
    case "ai-wire":
      return <WireframeDialog onClose={close} />;
    case "embed":
      return <EmbedDialog onClose={close} />;
    case "link":
      return <LinkDialog onClose={close} />;
    case "rename":
      return <RenameDialog onClose={close} />;
    default:
      return null;
  }
}

// ---------------- Help ----------------
const SHORTCUTS: { title: string; items: [string, string][] }[] = [
  {
    title: "Tools",
    items: [
      ["Hand (panning tool)", "H"],
      ["Selection", "V or 1"],
      ["Rectangle", "R or 2"],
      ["Diamond", "D or 3"],
      ["Ellipse", "O or 4"],
      ["Arrow", "A or 5"],
      ["Line", "L or 6"],
      ["Draw", "P or 7"],
      ["Text", "T or 8"],
      ["Insert image", "9"],
      ["Eraser", "E or 0"],
      ["Sticky note", "N"],
      ["Frame tool", "F"],
      ["Laser pointer", "K"],
      ["Bucket fill", "B"],
      ["Draw to shape", "Shift+X"],
      ["Keep selected tool active", "Q"],
    ],
  },
  {
    title: "View",
    items: [
      ["Zoom in", "Ctrl++"],
      ["Zoom out", "Ctrl+-"],
      ["Reset zoom", "Ctrl+0"],
      ["Zoom to fit all elements", "Shift+1"],
      ["Zoom to selection", "Shift+2"],
      ["Move canvas", "Space+drag or wheel"],
      ["Toggle grid", "Ctrl+'"],
      ["Zen mode", "Alt+Z"],
      ["View mode", "Alt+R"],
      ["Canvas & shape properties", "Alt+/"],
      ["Find on canvas", "Ctrl+F"],
      ["Command palette", "Ctrl+/"],
    ],
  },
  {
    title: "Editor",
    items: [
      ["Open workflow", "Ctrl+O"],
      ["Save workflow", "Ctrl+S"],
      ["Save as new workflow", "Ctrl+Shift+S"],
      ["Export image", "Ctrl+Shift+E"],
      ["Undo", "Ctrl+Z"],
      ["Redo", "Ctrl+Shift+Z"],
      ["Cut / Copy / Paste", "Ctrl+X / C / V"],
      ["Copy as PNG", "Shift+Alt+C"],
      ["Copy / paste styles", "Ctrl+Alt+C / V"],
      ["Duplicate", "Ctrl+D"],
      ["Delete", "Delete"],
      ["Select all", "Ctrl+A"],
      ["Group / Ungroup", "Ctrl+G / Ctrl+Shift+G"],
      ["Bring forward / Send backward", "Ctrl+] / Ctrl+["],
      ["Bring to front / Send to back", "Ctrl+Shift+] / ["],
      ["Flip horizontal / vertical", "Shift+H / Shift+V"],
      ["Add link", "Ctrl+K"],
      ["Lock / unlock", "Ctrl+Shift+L"],
      ["Bigger / smaller text", "Ctrl+Shift+> / <"],
      ["Edit text / add label", "Enter or double-click"],
      ["Add a linked shape (flowchart)", "Ctrl+Arrow keys"],
      ["Jump to a linked shape", "Alt+Arrow keys"],
      ["Keep proportions / snap angle", "Shift while dragging"],
      ["Resize from centre / duplicate", "Alt while dragging"],
    ],
  },
];

function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Help" onClose={onClose} wide className="help-dialog">
      <div className="help-dialog__links">
        <span className="help-dialog__link">
          <Icons.book size={16} /> Tip: double-click anywhere to write text
        </span>
        <span className="help-dialog__link">
          <Icons.star size={16} /> Save workflows with {kb("Ctrl+S")}
        </span>
      </div>
      <h3 className="help-dialog__subtitle">Keyboard shortcuts</h3>
      <div className="help-dialog__columns">
        {SHORTCUTS.map((g) => (
          <div className="help-dialog__group" key={g.title}>
            <h4>{g.title}</h4>
            {g.items.map(([label, key]) => (
              <div className="help-dialog__row" key={label}>
                <span>{label}</span>
                <span className="help-dialog__keys">
                  {kb(key)
                    .split(" or ")
                    .map((k, i) => (
                      <React.Fragment key={k}>
                        {i > 0 && <span className="help-dialog__or">or</span>}
                        <kbd>{k}</kbd>
                      </React.Fragment>
                    ))}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Modal>
  );
}

// ---------------- Export ----------------
function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="switch-row">
      <span>{label}</span>
      <button type="button" role="switch" aria-checked={checked} className={"switch" + (checked ? " switch--on" : "")} onClick={() => onChange(!checked)}>
        <span />
      </button>
    </label>
  );
}

function ExportDialog({ onClose }: { onClose: () => void }) {
  const ed = useEditor();
  const hasSel = ed.selected().length > 0;
  const [background, setBackground] = useState(true);
  const [dark, setDark] = useState(ed.isDark());
  const [scale, setScale] = useState(2);
  const [onlySelected, setOnlySelected] = useState(hasSel);
  const [name, setName] = useState(ed.currentWorkflow?.name || ed.pendingName || `Drawing ${new Date().toISOString().slice(0, 10)}`);
  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = preview.current;
    if (!host) return;
    host.innerHTML = "";
    const els = onlySelected && hasSel ? ed.selectedWithBoundText() : ed.live();
    if (!els.length) {
      host.textContent = "Nothing to export yet — draw something first.";
      return;
    }
    const c = exportToCanvas(els, ed.elements, { background, dark, scale: 1, padding: 10, viewBackgroundColor: ed.state.viewBackgroundColor, files: ed.files });
    c.className = "export-preview__canvas";
    host.appendChild(c);
  }, [background, dark, onlySelected, ed, hasSel]);
  const opts = { background, dark, scale, onlySelected, name };
  return (
    <Modal title="Export image" onClose={onClose} wide className="export-dialog">
      <div className="export-dialog__body">
        <div className="export-preview" ref={preview} />
        <div className="export-dialog__options">
          <label className="field">
            <span>File name</span>
            <input className="text-input" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {hasSel && <Switch label="Only selected" checked={onlySelected} onChange={setOnlySelected} />}
          <Switch label="Background" checked={background} onChange={setBackground} />
          <Switch label="Dark mode" checked={dark} onChange={setDark} />
          <div className="switch-row">
            <span>Scale</span>
            <div className="segmented">
              {[1, 2, 3].map((n) => (
                <button key={n} className={scale === n ? "active" : ""} onClick={() => setScale(n)}>
                  {n}×
                </button>
              ))}
            </div>
          </div>
          <div className="export-dialog__buttons">
            <button className="button button--primary" onClick={() => ed.exportImage("png", opts)}>
              <Icons.download size={16} /> PNG
            </button>
            <button className="button button--primary" onClick={() => ed.exportImage("svg", opts)}>
              <Icons.download size={16} /> SVG
            </button>
            <button className="button" onClick={() => ed.exportImage("clipboard", opts)}>
              <Icons.copy size={16} /> Copy to clipboard
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ---------------- Workflows: open ----------------
function timeAgo(t: number) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function WorkflowList({ compact = false, onOpened }: { compact?: boolean; onOpened?: () => void }) {
  const ed = useEditor();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const list = ed.workflows.filter((w) => w.name.toLowerCase().includes(q.trim().toLowerCase()));
  const open = async (id: string) => {
    if (ed.dirty && ed.live().length && ed.currentWorkflow?.id !== id && !window.confirm("Open this workflow? Unsaved changes on the current canvas will be replaced.")) return;
    await ed.openWorkflow(id);
    onOpened?.();
  };
  return (
    <div className={"workflow-list" + (compact ? " workflow-list--compact" : "")}>
      {ed.workflows.length > 3 && (
        <input className="text-input workflow-list__search" placeholder="Search workflows" value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {!ed.workflows.length && (
        <div className="workflow-list__empty">
          <Icons.star size={28} />
          <p>No saved workflows yet.</p>
          <p className="muted">Draw something, then choose “Save to...” or press {kb("Ctrl+S")}.</p>
        </div>
      )}
      <div className="workflow-grid">
        {list.map((w) => (
          <div key={w.id} className={"workflow-card" + (ed.currentWorkflow?.id === w.id ? " workflow-card--current" : "")}>
            <button className="workflow-card__thumb" onClick={() => open(w.id)} title={`Open "${w.name}"`}>
              {w.thumbnail ? <img src={w.thumbnail} alt="" /> : <Icons.image size={28} />}
            </button>
            <div className="workflow-card__meta">
              {renaming === w.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    ed.renameWorkflow(w.id, draft);
                    setRenaming(null);
                  }}
                >
                  <input className="text-input" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => { ed.renameWorkflow(w.id, draft); setRenaming(null); }} />
                </form>
              ) : (
                <div className="workflow-card__name" title={w.name}>
                  {w.name}
                  {ed.currentWorkflow?.id === w.id && <span className="workflow-card__badge">Open</span>}
                </div>
              )}
              <div className="workflow-card__date">
                <Icons.clock size={12} /> {timeAgo(w.updatedAt)} · {w.elements.length} element{w.elements.length === 1 ? "" : "s"}
              </div>
            </div>
            {confirmDel === w.id ? (
              <div className="workflow-card__confirm">
                <span>Delete?</span>
                <button className="button button--danger button--small" onClick={() => { ed.removeWorkflow(w.id); setConfirmDel(null); }}>
                  Delete
                </button>
                <button className="button button--small" onClick={() => setConfirmDel(null)}>
                  Keep
                </button>
              </div>
            ) : (
              <div className="workflow-card__actions">
                <button className="button button--primary button--small" onClick={() => open(w.id)}>
                  Open
                </button>
                <button className="icon-button" title="Rename" onClick={() => { setRenaming(w.id); setDraft(w.name); }}>
                  <Icons.edit size={16} />
                </button>
                <button className="icon-button" title="Duplicate" onClick={() => ed.duplicateWorkflow(w.id)}>
                  <Icons.duplicate size={16} />
                </button>
                <button className="icon-button" title="Download as file" onClick={() => ed.exportWorkflow(w.id)}>
                  <Icons.download size={16} />
                </button>
                <button className="icon-button" title="Delete" onClick={() => setConfirmDel(w.id)}>
                  <Icons.trash size={16} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function OpenDialog({ onClose }: { onClose: () => void }) {
  const ed = useEditor();
  return (
    <Modal title="Open a workflow" onClose={onClose} wide className="open-dialog">
      <div className="open-dialog__actions">
        <button className="button button--primary" onClick={() => ed.openFromFile()}>
          <Icons.folder size={16} /> Open from file...
        </button>
        <button
          className="button"
          onClick={() => {
            if (ed.dirty && ed.live().length && !window.confirm("Start a new workflow? Unsaved changes on the current canvas will be cleared.")) return;
            ed.newCanvas();
            onClose();
          }}
        >
          <Icons.filePlus size={16} /> New workflow
        </button>
      </div>
      <h3 className="modal__subtitle">Saved in this browser</h3>
      <WorkflowList onOpened={onClose} />
    </Modal>
  );
}

// ---------------- Save ----------------
function SaveDialog({ onClose }: { onClose: () => void }) {
  const ed = useEditor();
  const asNew = !!ed.dialogData?.asNew;
  const [name, setName] = useState(asNew && ed.currentWorkflow ? ed.currentWorkflow.name + " (copy)" : ed.currentWorkflow?.name || ed.pendingName || "");
  const empty = !ed.live().length;
  return (
    <Modal title="Save to..." onClose={onClose} className="save-dialog">
      <div className="save-dialog__cards">
        <div className="save-card">
          <div className="save-card__icon">
            <Icons.star size={28} />
          </div>
          <h3>Save as workflow</h3>
          <p>Keep it in this browser and open it again from “Open” or the workflows panel.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ed.saveWorkflow(name || undefined, asNew || !ed.currentWorkflow || name !== ed.currentWorkflow.name && false);
            }}
          >
            <input className="text-input" placeholder="Workflow name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
            <div className="save-card__buttons">
              <button type="submit" className="button button--primary" disabled={empty}>
                {ed.currentWorkflow && !asNew ? "Save changes" : "Save workflow"}
              </button>
              {ed.currentWorkflow && !asNew && (
                <button type="button" className="button" disabled={empty} onClick={() => ed.saveWorkflow(name && name !== ed.currentWorkflow!.name ? name : ed.currentWorkflow!.name + " (copy)", true)}>
                  Save as new
                </button>
              )}
            </div>
          </form>
        </div>
        <div className="save-card">
          <div className="save-card__icon">
            <Icons.download size={28} />
          </div>
          <h3>Save to disk</h3>
          <p>Download the drawing as a file you can open again later, on any computer.</p>
          <button className="button button--primary" disabled={empty} onClick={() => { ed.saveToDisk(name || undefined); onClose(); }}>
            Save file
          </button>
        </div>
      </div>
      {empty && <p className="muted center">The canvas is empty — draw something first.</p>}
    </Modal>
  );
}

// ---------------- Share / collaboration ----------------
function ShareDialog({ onClose }: { onClose: () => void }) {
  const ed = useEditor();
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState("");
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      /* ignore */
    }
  };
  return (
    <Modal title="Share" onClose={onClose} className="share-dialog">
      <section className="share-section">
        <h3>
          <Icons.users size={18} /> Live collaboration
        </h3>
        {!ed.room ? (
          <>
            <p>Invite another window or tab of this browser to draw with you in real time. Open the session link in a new tab to join.</p>
            <button className="button button--primary" onClick={() => ed.startRoom()}>
              Start session
            </button>
          </>
        ) : (
          <>
            <label className="field">
              <span>Your name</span>
              <input className="text-input" value={ed.room.name} onChange={(e) => ed.setRoomName(e.target.value)} />
            </label>
            <label className="field">
              <span>Session link</span>
              <div className="input-with-button">
                <input className="text-input" readOnly value={ed.roomLink()} onFocus={(e) => e.target.select()} />
                <button className="button button--primary" onClick={() => copy(ed.roomLink(), "room")}>
                  {copied === "room" ? "Copied!" : "Copy link"}
                </button>
              </div>
            </label>
            <p className="muted">{Object.keys(ed.collaborators).length} other participant(s) connected.</p>
            <button className="button button--danger" onClick={() => ed.leaveRoom()}>
              Stop session
            </button>
          </>
        )}
      </section>
      <section className="share-section">
        <h3>
          <Icons.link size={18} /> Shareable link
        </h3>
        <p>Create a link that contains the whole drawing. Anyone who opens it gets their own copy.</p>
        {link ? (
          <div className="input-with-button">
            <input className="text-input" readOnly value={link} onFocus={(e) => e.target.select()} />
            <button className="button button--primary" onClick={() => copy(link, "link")}>
              {copied === "link" ? "Copied!" : "Copy"}
            </button>
          </div>
        ) : (
          <button className="button" disabled={!ed.live().length} onClick={async () => setLink(await sceneToLink(ed.sceneData()))}>
            Create link
          </button>
        )}
      </section>
    </Modal>
  );
}

// ---------------- Reset ----------------
function ResetDialog({ onClose }: { onClose: () => void }) {
  const ed = useEditor();
  const isNew = !!ed.dialogData?.newWorkflow;
  return (
    <Modal title={isNew ? "New workflow" : "Clear canvas"} onClose={onClose} className="confirm-dialog">
      <p>{isNew ? "Start a new, empty workflow? Unsaved changes on the current canvas will be lost." : "This will clear the whole canvas. Are you sure?"}</p>
      {ed.dirty && ed.live().length > 0 && (
        <p className="muted">
          Tip: save it first with <b>Save to...</b> if you want to keep it.
        </p>
      )}
      <div className="confirm-dialog__buttons">
        <button className="button" onClick={onClose}>
          Cancel
        </button>
        <button
          className="button button--danger"
          onClick={() => {
            if (isNew) ed.newCanvas();
            else {
              ed.deleteElements(ed.live().map((e) => e.id));
              ed.set({ scrollX: 0, scrollY: 0, zoom: 1 });
            }
            onClose();
          }}
        >
          {isNew ? "Start new" : "Confirm"}
        </button>
      </div>
    </Modal>
  );
}

// ---------------- Command palette ----------------
function CommandPalette({ onClose }: { onClose: () => void }) {
  const ed = useEditor();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const tools: [ToolType, string, string][] = [
    ["selection", "Selection", "V"], ["hand", "Hand", "H"], ["rectangle", "Rectangle", "R"], ["diamond", "Diamond", "D"], ["ellipse", "Ellipse", "O"],
    ["arrow", "Arrow", "A"], ["line", "Line", "L"], ["freedraw", "Draw", "P"], ["text", "Text", "T"], ["image", "Insert image", "9"], ["eraser", "Eraser", "E"],
    ["sticky", "Sticky note", "N"], ["frame", "Frame tool", "F"], ["embeddable", "Web embed", ""], ["laser", "Laser pointer", "K"], ["bucket", "Bucket fill", "B"], ["lasso", "Lasso selection", ""],
  ];
  const commands = useMemo(
    () => [
      ...tools.map(([t, label, key]) => ({ cat: "Tools", label, key, run: () => ed.setTool(t) })),
      { cat: "Workflows", label: "Open workflow...", key: "Ctrl+O", run: () => ed.openDialog("open") },
      { cat: "Workflows", label: "Save workflow", key: "Ctrl+S", run: () => (ed.currentWorkflow ? ed.saveWorkflow() : ed.openDialog("save")) },
      { cat: "Workflows", label: "Save as new workflow...", key: "Ctrl+Shift+S", run: () => ed.openDialog("save", { asNew: true }) },
      { cat: "Workflows", label: "New workflow", key: "", run: () => ed.openDialog("reset", { newWorkflow: true }) },
      { cat: "Workflows", label: "Show saved workflows", key: "", run: () => ed.setUI({ sidebar: "workflows" }) },
      { cat: "Workflows", label: "Open file from computer...", key: "", run: () => ed.openFromFile() },
      { cat: "Workflows", label: "Save to computer", key: "", run: () => ed.saveToDisk() },
      { cat: "Export", label: "Export image...", key: "Ctrl+Shift+E", run: () => ed.openDialog("export") },
      { cat: "Export", label: "Copy as PNG", key: "Shift+Alt+C", run: () => ed.copyAs("png") },
      { cat: "Export", label: "Copy as SVG", key: "", run: () => ed.copyAs("svg") },
      { cat: "Export", label: "Share a link / live collaboration", key: "", run: () => ed.openDialog("share") },
      { cat: "Editor", label: "Undo", key: "Ctrl+Z", run: () => ed.undo() },
      { cat: "Editor", label: "Redo", key: "Ctrl+Shift+Z", run: () => ed.redo() },
      { cat: "Editor", label: "Select all", key: "Ctrl+A", run: () => ed.selectAll() },
      { cat: "Editor", label: "Duplicate", key: "Ctrl+D", run: () => ed.duplicateSelected() },
      { cat: "Editor", label: "Delete", key: "Delete", run: () => ed.deleteSelected() },
      { cat: "Editor", label: "Group selection", key: "Ctrl+G", run: () => ed.group() },
      { cat: "Editor", label: "Ungroup", key: "Ctrl+Shift+G", run: () => ed.ungroup() },
      { cat: "Editor", label: "Bring to front", key: "Ctrl+Shift+]", run: () => ed.reorder("front") },
      { cat: "Editor", label: "Send to back", key: "Ctrl+Shift+[", run: () => ed.reorder("back") },
      { cat: "Editor", label: "Flip horizontal", key: "Shift+H", run: () => ed.flip("x") },
      { cat: "Editor", label: "Flip vertical", key: "Shift+V", run: () => ed.flip("y") },
      { cat: "Editor", label: "Lock / unlock selection", key: "Ctrl+Shift+L", run: () => ed.toggleLock() },
      { cat: "Editor", label: "Add to library", key: "", run: () => ed.addToLibrary() },
      { cat: "Editor", label: "Reset the canvas", key: "", run: () => ed.openDialog("reset") },
      { cat: "View", label: "Zoom in", key: "Ctrl++", run: () => ed.zoomIn() },
      { cat: "View", label: "Zoom out", key: "Ctrl+-", run: () => ed.zoomOut() },
      { cat: "View", label: "Zoom to fit", key: "Shift+1", run: () => ed.zoomToFit() },
      { cat: "View", label: "Reset zoom", key: "Shift+0", run: () => ed.resetZoom() },
      { cat: "View", label: "Toggle grid", key: "Ctrl+'", run: () => ed.set({ gridMode: !ed.state.gridMode }) },
      { cat: "View", label: "Toggle zen mode", key: "Alt+Z", run: () => ed.set({ zenMode: !ed.state.zenMode }) },
      { cat: "View", label: "Toggle view mode", key: "Alt+R", run: () => ed.set({ viewMode: !ed.state.viewMode }) },
      { cat: "View", label: "Toggle dark theme", key: "", run: () => ed.set({ theme: ed.isDark() ? "light" : "dark" }) },
      { cat: "View", label: "Canvas & shape properties", key: "Alt+/", run: () => ed.set({ showStats: !ed.state.showStats }) },
      { cat: "View", label: "Toggle minimap", key: "", run: () => ed.set({ minimap: !ed.state.minimap }) },
      { cat: "View", label: "Find on canvas", key: "Ctrl+F", run: () => ed.setUI({ sidebar: "find" }) },
      { cat: "View", label: "Shape library", key: "", run: () => ed.setUI({ sidebar: "library" }) },
      { cat: "Generate", label: "Text to diagram", key: "", run: () => ed.openDialog("ai-text") },
      { cat: "Generate", label: "Mermaid to diagram", key: "", run: () => ed.openDialog("mermaid") },
      { cat: "Generate", label: "Wireframe to code", key: "", run: () => ed.openDialog("ai-wire") },
      { cat: "Help", label: "Keyboard shortcuts & help", key: "?", run: () => ed.openDialog("help") },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const filtered = commands.filter((c) => (c.cat + " " + c.label).toLowerCase().includes(q.trim().toLowerCase()));
  useEffect(() => setIdx(0), [q]);
  const run = (i: number) => {
    const c = filtered[i];
    if (!c) return;
    onClose();
    setTimeout(c.run, 0);
  };
  return (
    <Modal onClose={onClose} className="command-palette">
      <div className="command-palette__search">
        <Icons.search size={16} />
        <input
          autoFocus
          placeholder="Search menus, commands, and tools"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setIdx((i) => Math.min(filtered.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setIdx((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter") run(idx);
          }}
        />
      </div>
      <div className="command-palette__list">
        {filtered.map((c, i) => (
          <React.Fragment key={c.cat + c.label}>
            {(i === 0 || filtered[i - 1].cat !== c.cat) && <div className="command-palette__cat">{c.cat}</div>}
            <button className={"command-palette__item" + (i === idx ? " active" : "")} onMouseEnter={() => setIdx(i)} onClick={() => run(i)}>
              <span>{c.label}</span>
              {c.key && <kbd>{kb(c.key)}</kbd>}
            </button>
          </React.Fragment>
        ))}
        {!filtered.length && <div className="muted center">No matching commands</div>}
      </div>
    </Modal>
  );
}

// ---------------- Generators ----------------
function DiagramPreview({ elements, error }: { elements: El[] | null; error: string }) {
  const ed = useEditor();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    host.innerHTML = "";
    if (!elements || !elements.length) return;
    const c = exportToCanvas(elements, elements, { background: true, dark: false, scale: 1, padding: 20, viewBackgroundColor: ed.state.viewBackgroundColor, files: {} });
    c.className = "export-preview__canvas";
    host.appendChild(c);
  }, [elements, ed]);
  return (
    <div className="diagram-preview">
      {error ? <div className="diagram-preview__error">{error}</div> : null}
      <div ref={ref} className="diagram-preview__canvas" />
    </div>
  );
}

const MERMAID_EXAMPLE = `flowchart TD
  A[Christmas] -->|Get money| B(Go shopping)
  B --> C{Let me think}
  C -->|One| D[Laptop]
  C -->|Two| E[iPhone]
  C -->|Three| F[Car]`;

function MermaidDialog({ onClose }: { onClose: () => void }) {
  const ed = useEditor();
  const [src, setSrc] = useState(MERMAID_EXAMPLE);
  const { els, err } = useMemo(() => {
    try {
      return { els: flowchartToElements(src, ed.state), err: "" };
    } catch (e: any) {
      return { els: null, err: e.message };
    }
  }, [src, ed.state]);
  return (
    <Modal title="Mermaid to diagram" onClose={onClose} wide className="generate-dialog">
      <p className="muted">Write a flowchart in Mermaid syntax (flowchart/graph with [box], (round), {"{decision}"} and --&gt; arrows). It becomes editable shapes.</p>
      <div className="generate-dialog__body">
        <textarea className="code-input" value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} />
        <DiagramPreview elements={els} error={err} />
      </div>
      <div className="generate-dialog__footer">
        <button
          className="button button--primary"
          disabled={!els}
          onClick={() => {
            if (els) ed.pasteElements(els, {}, ed.toScene(ed.width / 2, ed.height / 2));
            onClose();
          }}
        >
          Insert <Icons.chevronRight size={14} />
        </button>
      </div>
    </Modal>
  );
}

function textToFlowchart(text: string) {
  const ids = new Map<string, string>();
  const nodeFor = (label: string) => {
    const clean = label.trim().replace(/[[\]{}()|"]/g, "");
    if (!ids.has(clean.toLowerCase())) ids.set(clean.toLowerCase(), "n" + ids.size);
    const id = ids.get(clean.toLowerCase())!;
    return clean.endsWith("?") ? `${id}{${clean}}` : /^(start|end|begin|finish|done)$/i.test(clean) ? `${id}(${clean})` : `${id}[${clean}]`;
  };
  const lines = text
    .split(/\n/)
    .map((l) => l.replace(/^\s*([-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
  const out = ["flowchart TD"];
  const arrow = /\s*(?:->|→|=>|-->|\bthen\b)\s*/i;
  const chained = lines.some((l) => arrow.test(l));
  if (chained) {
    for (const l of lines) {
      const parts = l.split(arrow).filter(Boolean);
      if (parts.length === 1) out.push(nodeFor(parts[0]));
      for (let i = 1; i < parts.length; i++) {
        const m = parts[i].match(/^\[(.+?)\]\s*(.*)$/) || parts[i].match(/^\((.+?)\)\s*(.*)$/);
        if (m) out.push(`${nodeFor(parts[i - 1])} -->|${m[1]}| ${nodeFor(m[2])}`);
        else out.push(`${nodeFor(parts[i - 1])} --> ${nodeFor(parts[i])}`);
      }
    }
  } else {
    for (let i = 1; i < lines.length; i++) out.push(`${nodeFor(lines[i - 1])} --> ${nodeFor(lines[i])}`);
    if (lines.length === 1) out.push(nodeFor(lines[0]));
  }
  return out.join("\n");
}

function TextToDiagramDialog({ onClose }: { onClose: () => void }) {
  const ed = useEditor();
  const [text, setText] = useState("Start -> Receive order -> In stock?\nIn stock? -> [yes] Ship order -> End\nIn stock? -> [no] Reorder items -> Ship order");
  const { els, err } = useMemo(() => {
    try {
      return { els: flowchartToElements(textToFlowchart(text), ed.state), err: "" };
    } catch (e: any) {
      return { els: null, err: e.message };
    }
  }, [text, ed.state]);
  return (
    <Modal title="Text to diagram" onClose={onClose} wide className="generate-dialog">
      <p className="muted">
        Describe the steps of a process, one per line or joined with arrows (-&gt;). Questions ending in “?” become decisions, and <code>[label]</code> after an arrow labels it. This works on your computer — no online AI is used.
      </p>
      <div className="generate-dialog__body">
        <textarea className="code-input" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        <DiagramPreview elements={els} error={err} />
      </div>
      <div className="generate-dialog__footer">
        <button className="button button--primary" disabled={!els} onClick={() => { if (els) ed.pasteElements(els, {}, ed.toScene(ed.width / 2, ed.height / 2)); onClose(); }}>
          Insert <Icons.chevronRight size={14} />
        </button>
      </div>
    </Modal>
  );
}

function wireframeToHtml(els: El[], getEl: (id: string) => El | undefined) {
  if (!els.length) return "";
  const b = getCommonBounds(els);
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const parts: string[] = [];
  for (const e of els) {
    if (e.type === "frame" || e.isDeleted) continue;
    const x = Math.round(e.x - b[0]), y = Math.round(e.y - b[1]), w = Math.round(e.width), h = Math.round(e.height);
    const base = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;`;
    const color = e.strokeColor === "transparent" ? "transparent" : e.strokeColor;
    const bg = e.backgroundColor === "transparent" ? "transparent" : e.backgroundColor;
    if (e.type === "text") {
      if (e.containerId) continue;
      parts.push(`  <p style="${base}color:${color};font-size:${Math.round(e.fontSize || 20)}px;text-align:${e.textAlign}">${esc(e.text || "")}</p>`);
    } else if (e.type === "rectangle" || e.type === "ellipse" || e.type === "diamond" || e.type === "embeddable") {
      const label = e.boundTextId ? getEl(e.boundTextId)?.text || "" : "";
      const isButton = label && h < 80 && w < 300;
      const tag = isButton ? "button" : "div";
      const radius = e.type === "ellipse" ? "50%" : e.roundness ? "12px" : "0";
      parts.push(`  <${tag} style="${base}border:${e.strokeWidth}px ${e.strokeStyle} ${color};background:${bg};border-radius:${radius};${e.type === "diamond" ? "clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);" : ""}">${esc(label)}</${tag}>`);
    } else if (e.type === "image") {
      parts.push(`  <div style="${base}background:#e9ecef;display:grid;place-items:center;color:#868e96">image</div>`);
    } else if (e.type === "line" || e.type === "arrow") {
      parts.push(`  <hr style="${base}height:0;border:0;border-top:${e.strokeWidth}px solid ${color};" />`);
    }
  }
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Wireframe</title>
<style>
  body { margin: 0; font-family: system-ui, sans-serif; }
  .page { position: relative; width: ${Math.round(b[2] - b[0])}px; height: ${Math.round(b[3] - b[1])}px; margin: 16px auto; }
  .page > * { position: absolute; box-sizing: border-box; margin: 0; display: flex; align-items: center; justify-content: center; text-align: center; font: inherit; }
  .page > p { display: block; text-align: left; white-space: pre-wrap; line-height: 1.25; }
</style>
</head>
<body>
<div class="page">
${parts.join("\n")}
</div>
</body>
</html>`;
}

function WireframeDialog({ onClose }: { onClose: () => void }) {
  const ed = useEditor();
  const sel = ed.selected();
  const source = sel.length ? (sel.length === 1 && sel[0].type === "frame" ? ed.live().filter((e) => e.frameId === sel[0].id) : ed.selectedWithBoundText()) : ed.live();
  const html = useMemo(() => wireframeToHtml(source, ed.getEl), [source, ed.getEl]);
  const [copied, setCopied] = useState(false);
  return (
    <Modal title="Wireframe to code" onClose={onClose} wide className="generate-dialog">
      <p className="muted">Turns {sel.length ? "the selected shapes" : "the whole drawing"} into a web page: boxes become blocks, short labelled boxes become buttons and text stays text. This runs on your computer — no online AI is used.</p>
      {!html ? (
        <p className="center">Draw a wireframe first (boxes and text), then try again.</p>
      ) : (
        <div className="generate-dialog__body">
          <textarea className="code-input" readOnly value={html} spellCheck={false} />
          <iframe className="wireframe-preview" title="Preview" srcDoc={html} sandbox="" />
        </div>
      )}
      <div className="generate-dialog__footer">
        <button
          className="button"
          disabled={!html}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(html);
              setCopied(true);
            } catch {
              /* ignore */
            }
          }}
        >
          <Icons.copy size={16} /> {copied ? "Copied!" : "Copy code"}
        </button>
        <button className="button button--primary" disabled={!html} onClick={() => { const blob = new Blob([html], { type: "text/html" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "wireframe.html"; a.click(); }}>
          <Icons.download size={16} /> Download HTML
        </button>
      </div>
    </Modal>
  );
}

// ---------------- Embed / link / rename ----------------
function EmbedDialog({ onClose }: { onClose: () => void }) {
  const ed = useEditor();
  const id = ed.dialogData?.id;
  const el = id ? ed.getEl(id) : null;
  const [url, setUrl] = useState(el?.link || "");
  return (
    <Modal title="Web embed" onClose={onClose} className="small-dialog">
      <p className="muted">Paste a link to a video (YouTube, Vimeo), a map, a design file or any page that allows embedding.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (id && url.trim()) ed.setEmbedLink(id, /^https?:/.test(url.trim()) ? url.trim() : "https://" + url.trim());
          onClose();
        }}
      >
        <input className="text-input" autoFocus placeholder="https://www.youtube.com/watch?v=..." value={url} onChange={(e) => setUrl(e.target.value)} />
        <div className="confirm-dialog__buttons">
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button--primary">
            Embed
          </button>
        </div>
      </form>
    </Modal>
  );
}

function LinkDialog({ onClose }: { onClose: () => void }) {
  const ed = useEditor();
  const el = ed.selected()[0];
  const [url, setUrl] = useState(el?.link || "");
  return (
    <Modal title={el?.link ? "Edit link" : "Add link"} onClose={onClose} className="small-dialog">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ed.setLink(url.trim() || null);
          onClose();
        }}
      >
        <input className="text-input" autoFocus placeholder="Type or paste your link here" value={url} onChange={(e) => setUrl(e.target.value)} />
        <div className="confirm-dialog__buttons">
          {el?.link && (
            <button type="button" className="button button--danger" onClick={() => { ed.setLink(null); onClose(); }}>
              Remove link
            </button>
          )}
          <button type="submit" className="button button--primary">
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RenameDialog({ onClose }: { onClose: () => void }) {
  const ed = useEditor();
  const el = ed.dialogData?.id ? ed.getEl(ed.dialogData.id) : null;
  const [name, setName] = useState(el?.name || "Frame");
  return (
    <Modal title="Rename frame" onClose={onClose} className="small-dialog">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (el) ed.renameFrame(el.id, name.trim() || "Frame");
          onClose();
        }}
      >
        <input className="text-input" autoFocus value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} />
        <div className="confirm-dialog__buttons">
          <button type="submit" className="button button--primary">
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

export { exportToSvg };
