import type { AppState, Binding, El, FileData, LibraryItem, Point, SceneData, ToolType, Workflow } from "./types";
import { DEFAULT_APP_STATE, GRID_SIZE, LINE_HEIGHT, randomId, STICKY_COLOR } from "./constants";
import {
  boundsInside,
  boundsIntersect,
  cloneElement,
  elementCorners,
  getCommonBounds,
  getElementBounds,
  hitTest,
  isBindable,
  isContainer,
  isLinear,
  newElement,
  normalizeLinear,
  pointInPolygon,
  refreshTextDims,
  rotatePoint,
  type Bounds,
} from "./elements";
import { exportToCanvas, exportToSvg, getHandles, renderInteractive, renderStatic, setImageLoadedCallback, type HandleName } from "./renderer";
import {
  deleteWorkflow,
  downloadBlob,
  fileToDataURL,
  getWorkflow,
  kvGet,
  kvSet,
  listWorkflows,
  loadLibrary,
  newWorkflowId,
  openFilePicker,
  parseScene,
  pickAppState,
  putWorkflow,
  saveFileToDisk,
  saveLibrary,
  sceneFromHash,
  serializeScene,
  usedFiles,
} from "./storage";
import { recognize } from "./recognize";

export type DialogName =
  | null
  | "help"
  | "export"
  | "open"
  | "save"
  | "share"
  | "reset"
  | "command"
  | "mermaid"
  | "embed"
  | "ai-text"
  | "ai-wire"
  | "link"
  | "about-plus"
  | "rename";
export type MenuName = null | "main" | "more" | "zoom" | "preferences" | "shapes";
export type SidebarName = null | "library" | "workflows" | "find";

type Drag =
  | { kind: "pan"; sx: number; sy: number; scrollX: number; scrollY: number }
  | { kind: "move"; start: Point; orig: Map<string, El>; moved: boolean }
  | { kind: "box"; start: Point; base: Record<string, true> }
  | { kind: "lasso"; points: Point[] }
  | { kind: "create"; id: string; start: Point }
  | { kind: "linear"; id: string; start: Point; moved: boolean }
  | { kind: "freedraw"; id: string }
  | { kind: "resize"; handle: HandleName; start: Point; orig: Map<string, El>; bounds: Bounds; single: El | null }
  | { kind: "rotate"; start: Point; orig: Map<string, El>; center: Point; startAngle: number }
  | { kind: "point"; id: string; index: number; orig: El }
  | { kind: "erase"; ids: Set<string>; last: Point }
  | { kind: "laser" };

const isTyping = (t: EventTarget | null, key = "") => {
  const el = t as HTMLElement | null;
  if (!el) return false;
  if (el.tagName === "INPUT") {
    // Sliders, checkboxes and colour pickers keep only the keys they use themselves, so tool
    // shortcuts still work right after you change the opacity.
    if (["range", "checkbox", "radio", "color", "button", "submit"].includes((el as HTMLInputElement).type))
      return key.startsWith("Arrow") || ["Home", "End", "PageUp", "PageDown", " ", "Enter"].includes(key);
    return true;
  }
  return el.tagName === "TEXTAREA" || el.isContentEditable || el.tagName === "SELECT";
};

export class Editor {
  elements: El[] = [];
  state: AppState = { ...DEFAULT_APP_STATE };
  files: Record<string, FileData> = {};
  library: LibraryItem[] = [];
  workflows: Workflow[] = [];

  // ui
  dialog: DialogName = null;
  dialogData: any = null;
  menu: MenuName = null;
  sidebar: SidebarName = null;
  contextMenu: { x: number; y: number; onElement: boolean } | null = null;
  editingText: { id: string; isNew: boolean } | null = null;
  toast: { message: string; id: number } | null = null;
  currentWorkflow: { id: string; name: string } | null = null;
  dirty = false;
  drawToShape = false;
  searchQuery = "";
  searchHighlights: string[] = [];
  copiedStyles: Partial<El> | null = null;
  styleSheetOpen = false;
  pendingName = "";

  // view
  width = window.innerWidth;
  height = window.innerHeight;
  staticCanvas: HTMLCanvasElement | null = null;
  interactiveCanvas: HTMLCanvasElement | null = null;

  // interaction
  drag: Drag | null = null;
  multiPoint: string | null = null;
  pointer: Point = [0, 0];
  spaceDown = false;
  hoveredBindable: El | null = null;
  frameHighlight: El | null = null;
  selectionBox: Bounds | null = null;
  lasso: Point[] | null = null;
  laser: { x: number; y: number; t: number }[][] = [];
  touches = new Map<number, Point>();
  pinch: { dist: number; zoom: number; mid: Point; scrollX: number; scrollY: number } | null = null;
  clipboard: El[] = [];
  collaborators: Record<string, { x: number; y: number; name: string; color: string; t: number }> = {};

  // history
  private undoStack: El[][] = [];
  private redoStack: El[][] = [];
  private committed: El[] = [];

  // collab
  room: { id: string; channel: BroadcastChannel; name: string; color: string; me: string } | null = null;

  private listeners = new Set<() => void>();
  private version = 0;
  private raf = 0;
  private saveTimer: any = 0;
  private liveCache: { src: El[]; out: El[] } = { src: [], out: [] };
  private mapCache: { src: El[]; map: Map<string, El> } = { src: [], map: new Map() };

  constructor() {
    setImageLoadedCallback(() => this.invalidate());
  }

  // ---------- store ----------
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getSnapshot = () => this.version;
  emit() {
    this.version++;
    this.listeners.forEach((l) => l());
    this.invalidate();
  }
  set(partial: Partial<AppState>) {
    this.state = { ...this.state, ...partial };
    this.emit();
    this.scheduleSave();
  }
  setUI(p: Partial<Pick<Editor, "dialog" | "dialogData" | "menu" | "sidebar" | "contextMenu" | "styleSheetOpen">>) {
    Object.assign(this, p);
    this.emit();
  }
  showToast(message: string) {
    const id = Date.now();
    this.toast = { message, id };
    this.emit();
    setTimeout(() => {
      if (this.toast?.id === id) {
        this.toast = null;
        this.emit();
      }
    }, 3000);
  }

  live(): El[] {
    if (this.liveCache.src !== this.elements) this.liveCache = { src: this.elements, out: this.elements.filter((e) => !e.isDeleted) };
    return this.liveCache.out;
  }
  getEl = (id: string) => this.elementMap().get(id);
  elementMap() {
    if (this.mapCache.src !== this.elements) this.mapCache = { src: this.elements, map: new Map(this.elements.map((e) => [e.id, e])) };
    return this.mapCache.map;
  }
  selected(): El[] {
    const ids = this.state.selectedIds;
    return this.live().filter((e) => ids[e.id]);
  }

  setElements(els: El[]) {
    this.elements = els;
    this.dirty = true;
    this.emit();
    this.broadcastScene();
    this.scheduleSave();
  }
  /** Replace changed elements (by id), bumping versions. */
  update(changed: El[]) {
    if (!changed.length) return;
    const map = new Map(changed.map((c) => [c.id, c]));
    this.setElements(this.elements.map((e) => (map.has(e.id) ? { ...map.get(e.id)!, version: e.version + 1 } : e)));
  }
  private replaceQuiet(changed: El[]) {
    const cm = new Map(changed.map((c) => [c.id, c]));
    this.elements = this.elements.map((q) => (cm.has(q.id) ? { ...cm.get(q.id)!, version: q.version + 1 } : q));
  }
  mutateSelected(fn: (e: El) => Partial<El> | null) {
    const sel = this.selectedWithBoundText();
    const ch: El[] = [];
    for (const e of sel) {
      const p = fn(e);
      if (p) ch.push({ ...e, ...p });
    }
    this.update(ch);
    this.afterTransform(ch.map((c) => c.id));
    this.commit();
  }
  selectedWithBoundText() {
    const sel = this.selected();
    const ids = new Set(sel.map((e) => e.id));
    const extra: El[] = [];
    for (const e of sel)
      if (e.boundTextId && !ids.has(e.boundTextId)) {
        const t = this.getEl(e.boundTextId);
        if (t && !t.isDeleted) extra.push(t);
      }
    return [...sel, ...extra];
  }

  // ---------- history ----------
  commit() {
    if (this.elements === this.committed) return;
    this.undoStack.push(this.committed);
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack = [];
    this.committed = this.elements;
    this.emit();
  }
  canUndo() {
    return this.undoStack.length > 0;
  }
  canRedo() {
    return this.redoStack.length > 0;
  }
  undo() {
    if (this.pendingFlow) return this.cancelPendingFlow();
    this.finishMultiPoint();
    if (!this.undoStack.length) return;
    this.redoStack.push(this.elements);
    this.restoreHistory(this.undoStack.pop()!);
  }
  redo() {
    if (!this.redoStack.length) return;
    this.undoStack.push(this.elements);
    this.restoreHistory(this.redoStack.pop()!);
  }
  private restoreHistory(els: El[]) {
    const old = this.elementMap();
    this.elements = els.map((e) => {
      const o = old.get(e.id);
      return o && o !== e ? { ...e, version: Math.max(o.version, e.version) + 1 } : e;
    });
    this.committed = this.elements;
    const liveIds = new Set(this.live().map((e) => e.id));
    const sel: Record<string, true> = {};
    for (const id in this.state.selectedIds) if (liveIds.has(id)) sel[id] = true;
    this.state = { ...this.state, selectedIds: sel };
    this.dirty = true;
    this.emit();
    this.broadcastScene();
    this.scheduleSave();
  }
  resetHistory() {
    this.undoStack = [];
    this.redoStack = [];
    this.committed = this.elements;
  }

  // ---------- coordinates ----------
  toScene(cx: number, cy: number): Point {
    return [cx / this.state.zoom - this.state.scrollX, cy / this.state.zoom - this.state.scrollY];
  }
  toScreen(x: number, y: number): Point {
    return [(x + this.state.scrollX) * this.state.zoom, (y + this.state.scrollY) * this.state.zoom];
  }
  snap(v: number) {
    return this.state.gridMode && this.state.snapToGrid ? Math.round(v / GRID_SIZE) * GRID_SIZE : v;
  }

  // ---------- render ----------
  invalidate() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.render();
    });
  }
  isDark() {
    return this.state.theme === "dark" || (this.state.theme === "system" && !!window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  }
  render() {
    const s = this.state;
    const opts = {
      scrollX: s.scrollX,
      scrollY: s.scrollY,
      zoom: s.zoom,
      width: this.width,
      height: this.height,
      background: s.viewBackgroundColor,
      grid: s.gridMode,
      files: this.files,
      getEl: this.getEl,
      editingTextId: this.editingText?.id,
      erasing: this.drag?.kind === "erase" ? this.drag.ids : undefined,
      pending: this.pendingFlow ? new Set(this.pendingFlow.ids) : undefined,
      dark: this.isDark(),
    };
    if (this.staticCanvas) renderStatic(this.staticCanvas, this.elements, opts);
    if (this.interactiveCanvas) {
      const sel = this.editingText ? [] : this.selected();
      const groupBoxes: Bounds[] = [];
      const seen = new Set<string>();
      for (const el of sel) {
        const g = this.outerGroup(el);
        if (g && !seen.has(g)) {
          seen.add(g);
          groupBoxes.push(getCommonBounds(this.live().filter((e) => e.groupIds.includes(g))));
        }
      }
      const now = performance.now();
      this.laser = this.laser.filter((tr) => tr.length && now - tr[tr.length - 1].t < 1000);
      const collabs = Object.values(this.collaborators).filter((c) => Date.now() - c.t < 30000);
      renderInteractive(
        this.interactiveCanvas,
        {
          selected: sel,
          selectionBox: this.selectionBox,
          lasso: this.lasso,
          laser: this.laser,
          linearEditing: null,
          hoveredBindable: this.hoveredBindable,
          showHandles: !s.viewMode && (!this.drag || this.drag.kind === "resize" || this.drag.kind === "rotate" || this.drag.kind === "point"),
          groupBoxes,
          collaborators: collabs,
          frameHighlight: this.frameHighlight,
          searchHighlights: this.searchHighlights.map((id) => this.getEl(id)).filter(Boolean) as El[],
          snapLines: [],
        },
        opts,
      );
      if (this.laser.length) this.invalidate();
    }
  }

  resize(w: number, h: number) {
    this.width = w;
    this.height = h;
    const dpr = window.devicePixelRatio || 1;
    for (const c of [this.staticCanvas, this.interactiveCanvas]) {
      if (!c) continue;
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
      c.style.width = w + "px";
      c.style.height = h + "px";
    }
    this.emit();
  }

  // ---------- tools ----------
  setTool(tool: ToolType) {
    this.finishMultiPoint();
    this.commitTextEditing();
    this.menu = null;
    if (tool === "image") {
      this.emit();
      this.insertImageFromPicker();
      return;
    }
    if (tool === "arrow" && this.state.tool === "arrow") {
      const order = ["sharp", "round", "elbow"] as const;
      const next = order[(order.indexOf(this.state.arrowType) + 1) % 3];
      this.set({ arrowType: next });
      return;
    }
    if (tool !== "freedraw") this.drawToShape = false;
    const keepSel = tool === "selection" || tool === "lasso";
    this.set({ tool, selectedIds: keepSel ? this.state.selectedIds : {} });
  }

  // ---------- groups ----------
  outerGroup(el: El): string | null {
    const gs = el.groupIds;
    if (!gs.length) return null;
    if (this.state.editingGroupId) {
      const i = gs.indexOf(this.state.editingGroupId);
      if (i === 0) return null;
      if (i > 0) return gs[i - 1];
    }
    return gs[gs.length - 1];
  }
  selectWithGroup(el: El, add: boolean): Record<string, true> {
    const base: Record<string, true> = add ? { ...this.state.selectedIds } : {};
    const g = this.outerGroup(el);
    if (g) for (const e of this.live()) if (e.groupIds.includes(g)) base[e.id] = true;
    base[el.id] = true;
    return base;
  }
  private addGroupOf(el: El, sel: Record<string, true>) {
    const g = this.outerGroup(el);
    if (g) for (const q of this.live()) if (q.groupIds.includes(g)) sel[q.id] = true;
    sel[el.id] = true;
  }

  // ---------- hit testing ----------
  hitElement(x: number, y: number, opts: { includeLocked?: boolean; filled?: boolean } = {}): El | null {
    const tol = 10 / this.state.zoom;
    const els = this.live();
    for (let i = els.length - 1; i >= 0; i--) {
      const el = els[i];
      if (el.locked && !opts.includeLocked) continue;
      if (el.type === "text" && el.containerId) {
        const c = this.getEl(el.containerId);
        if (c && !c.isDeleted) {
          if (hitTest(el, x, y, 0)) return c.locked && !opts.includeLocked ? null : c;
          continue;
        }
      }
      const bt = el.boundTextId ? this.getEl(el.boundTextId) : null;
      // "filled": treat an unfilled shape's inside as part of it (used by the bucket tool)
      const probe = opts.filled && isContainer(el) && el.backgroundColor === "transparent" ? { ...el, backgroundColor: "#000" } : el;
      if (hitTest(probe, x, y, tol, bt)) return el;
    }
    return null;
  }
  selectionFrame(sel: El[]): { bounds: Bounds; angle: number; single: El | null } {
    const single = sel.length === 1 ? sel[0] : null;
    if (single && single.type !== "freedraw" && !isLinear(single)) return { bounds: [single.x, single.y, single.x + single.width, single.y + single.height], angle: single.angle, single };
    return { bounds: getCommonBounds(sel), angle: 0, single };
  }
  handleAt(x: number, y: number): HandleName | null {
    const sel = this.selected().filter((e) => !e.locked);
    if (!sel.length || this.state.viewMode) return null;
    if (sel.length === 1 && isLinear(sel[0])) return null;
    const f = this.selectionFrame(sel);
    const hs = getHandles(f.bounds, f.angle, this.state.zoom);
    const r = 9 / this.state.zoom;
    for (const k in hs) {
      const [hx, hy] = hs[k as HandleName]!;
      if (Math.abs(x - hx) <= r && Math.abs(y - hy) <= r) return k as HandleName;
    }
    return null;
  }
  linearPointAt(el: El, x: number, y: number): { index: number; mid: boolean } | null {
    const r = 10 / this.state.zoom;
    const pts = el.points || [];
    const cx = el.x + el.width / 2, cy = el.y + el.height / 2;
    const abs = pts.map((p) => {
      const q: Point = [el.x + p[0], el.y + p[1]];
      return el.angle ? rotatePoint(q[0], q[1], cx, cy, el.angle) : q;
    });
    for (let i = 0; i < abs.length; i++) if (Math.hypot(abs[i][0] - x, abs[i][1] - y) <= r) return { index: i, mid: false };
    if (el.arrowType !== "elbow")
      for (let i = 1; i < abs.length; i++) {
        if (Math.hypot(abs[i][0] - abs[i - 1][0], abs[i][1] - abs[i - 1][1]) * this.state.zoom < 40) continue;
        const m = [(abs[i][0] + abs[i - 1][0]) / 2, (abs[i][1] + abs[i - 1][1]) / 2];
        if (Math.hypot(m[0] - x, m[1] - y) <= r) return { index: i, mid: true };
      }
    return null;
  }
  bindableAt(x: number, y: number, exclude: string): El | null {
    if (!this.state.arrowBinding) return null;
    const tol = 12 / this.state.zoom;
    const els = this.live();
    for (let i = els.length - 1; i >= 0; i--) {
      const el = els[i];
      if (el.id === exclude || !isBindable(el) || el.type === "frame") continue;
      const b = getElementBounds(el);
      if (x >= b[0] - tol && x <= b[2] + tol && y >= b[1] - tol && y <= b[3] + tol) {
        if (hitTest({ ...el, backgroundColor: "#000" }, x, y, tol, null)) return el;
      }
    }
    return null;
  }
  makeBinding(target: El, x: number, y: number): Binding {
    const cx = target.x + target.width / 2, cy = target.y + target.height / 2;
    const [lx, ly] = target.angle ? rotatePoint(x, y, cx, cy, -target.angle) : [x, y];
    const fx = target.width ? (lx - target.x) / target.width : 0.5;
    const fy = target.height ? (ly - target.y) / target.height : 0.5;
    return { elementId: target.id, fx: Math.max(-0.1, Math.min(1.1, fx)), fy: Math.max(-0.1, Math.min(1.1, fy)) };
  }
  bindingPoint(b: Binding): Point | null {
    const t = this.getEl(b.elementId);
    if (!t || t.isDeleted) return null;
    const px = t.x + b.fx * t.width, py = t.y + b.fy * t.height;
    const cx = t.x + t.width / 2, cy = t.y + t.height / 2;
    return t.angle ? rotatePoint(px, py, cx, cy, t.angle) : [px, py];
  }

  /** Keep bound text and bound arrows consistent after elements moved or resized. */
  afterTransform(ids: string[]) {
    if (!ids.length) return;
    const idSet = new Set(ids);
    const changed: El[] = [];
    const map = this.elementMap();
    for (const id of ids) {
      const el = map.get(id);
      if (!el || el.isDeleted) continue;
      if (el.boundTextId) {
        const t = map.get(el.boundTextId);
        if (t && !t.isDeleted) changed.push(refreshTextDims(t, el));
      }
    }
    for (const a of this.live()) {
      if (a.type !== "arrow" && a.type !== "line") continue;
      const sb = a.startBinding && idSet.has(a.startBinding.elementId) ? a.startBinding : null;
      const eb = a.endBinding && idSet.has(a.endBinding.elementId) ? a.endBinding : null;
      if (!sb && !eb) continue;
      if (idSet.has(a.id) && (!a.startBinding || idSet.has(a.startBinding.elementId)) && (!a.endBinding || idSet.has(a.endBinding.elementId))) continue;
      const abs: Point[] = a.points!.map((p) => [a.x + p[0], a.y + p[1]]);
      if (sb) {
        const p = this.bindingPoint(sb);
        if (p) abs[0] = p;
      }
      if (eb) {
        const p = this.bindingPoint(eb);
        if (p) abs[abs.length - 1] = p;
      }
      const updated = normalizeLinear({ ...a, x: 0, y: 0, angle: 0, points: abs });
      changed.push(updated);
      if (a.boundTextId) {
        const t = map.get(a.boundTextId);
        if (t) changed.push(refreshTextDims(t, updated));
      }
    }
    if (changed.length) {
      this.replaceQuiet(changed);
      this.emit();
      this.broadcastScene();
    }
  }

  // ---------- pointer events ----------
  onPointerDown(e: PointerEvent) {
    if (this.pendingFlow) this.cancelPendingFlow();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    this.contextMenu = null;
    this.menu = null;
    if (this.editingText) {
      this.commitTextEditing();
      if (this.state.tool === "text") return;
    }
    if (e.pointerType === "touch") {
      this.touches.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.touches.size === 2) {
        const [a, b] = [...this.touches.values()];
        this.cancelDrag();
        this.pinch = {
          dist: Math.hypot(a[0] - b[0], a[1] - b[1]),
          zoom: this.state.zoom,
          mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
          scrollX: this.state.scrollX,
          scrollY: this.state.scrollY,
        };
        return;
      }
    }
    const [x, y] = this.toScene(e.clientX, e.clientY);
    this.pointer = [x, y];
    const s = this.state;
    if (e.button === 2) return;
    if (e.button === 1 || this.spaceDown || s.tool === "hand" || (s.viewMode && s.tool !== "laser")) {
      this.drag = { kind: "pan", sx: e.clientX, sy: e.clientY, scrollX: s.scrollX, scrollY: s.scrollY };
      document.body.style.cursor = "grabbing";
      return;
    }
    switch (s.tool) {
      case "selection":
        return this.downSelection(e, x, y);
      case "lasso":
        this.lasso = [[x, y]];
        this.drag = { kind: "lasso", points: [[x, y]] };
        if (!e.shiftKey) this.set({ selectedIds: {} });
        return;
      case "rectangle":
      case "diamond":
      case "ellipse":
      case "frame":
      case "embeddable":
      case "sticky": {
        const sx = this.snap(x), sy = this.snap(y);
        const type = s.tool === "sticky" ? "rectangle" : s.tool;
        const extra: Partial<El> = {};
        if (s.tool === "sticky") Object.assign(extra, { backgroundColor: STICKY_COLOR, fillStyle: "solid", strokeColor: "transparent", roundness: false, roughness: 0 });
        if (s.tool === "embeddable") Object.assign(extra, { backgroundColor: "transparent", roughness: 0, strokeWidth: 2 });
        const el = newElement(type as any, sx, sy, s, extra);
        this.setElements([...this.elements, el]);
        this.drag = { kind: "create", id: el.id, start: [sx, sy] };
        return;
      }
      case "arrow":
      case "line":
        return this.downLinear(e, x, y);
      case "freedraw": {
        const el = newElement("freedraw", x, y, s);
        el.points = [[0, 0]];
        el.pressures = [e.pointerType === "pen" ? e.pressure : 0.5];
        this.setElements([...this.elements, el]);
        this.drag = { kind: "freedraw", id: el.id };
        return;
      }
      case "text": {
        const hit = this.hitElement(x, y);
        if (hit && hit.type === "text") return this.startTextEditing(hit.id, false);
        if (hit && isContainer(hit) && hit.type !== "arrow") return this.editContainerText(hit);
        this.createText(x, y);
        return;
      }
      case "eraser":
        this.drag = { kind: "erase", ids: new Set(), last: [x, y] };
        this.eraseAt(x, y);
        return;
      case "laser":
        this.laser.push([{ x, y, t: performance.now() }]);
        this.drag = { kind: "laser" };
        this.invalidate();
        return;
      case "bucket": {
        const hit = this.hitElement(x, y, { filled: true });
        if (hit && hit.type !== "text" && hit.type !== "image") {
          const color = s.backgroundColor !== "transparent" ? s.backgroundColor : s.strokeColor;
          if (hit.type === "freedraw" || isLinear(hit)) this.update([{ ...hit, strokeColor: color }]);
          else this.update([{ ...hit, backgroundColor: color, fillStyle: s.fillStyle }]);
          this.commit();
        }
        return;
      }
    }
  }

  private downLinear(e: PointerEvent, x: number, y: number) {
    const s = this.state;
    if (this.multiPoint) {
      const el = this.getEl(this.multiPoint);
      if (el) {
        const pts = el.points!;
        const prevAbs: Point = [el.x + pts[pts.length - 2][0], el.y + pts[pts.length - 2][1]];
        const first: Point = [el.x + pts[0][0], el.y + pts[0][1]];
        if (pts.length > 2 && Math.hypot(prevAbs[0] - x, prevAbs[1] - y) < 10 / s.zoom) {
          this.finishMultiPoint();
          return;
        }
        if (el.type === "line" && pts.length > 3 && Math.hypot(first[0] - x, first[1] - y) < 12 / s.zoom) {
          const closed = [...pts.slice(0, -1), [pts[0][0], pts[0][1]] as Point];
          this.update([{ ...el, points: closed }]);
          this.finishMultiPoint();
          return;
        }
        this.drag = { kind: "linear", id: el.id, start: [x, y], moved: false };
        return;
      }
    }
    const sx = this.snap(x), sy = this.snap(y);
    const el = newElement(s.tool as "arrow" | "line", sx, sy, s);
    el.points = [[0, 0], [0, 0]];
    const bt = s.tool === "arrow" ? this.bindableAt(sx, sy, el.id) : null;
    if (bt) el.startBinding = this.makeBinding(bt, sx, sy);
    this.setElements([...this.elements, el]);
    this.drag = { kind: "linear", id: el.id, start: [sx, sy], moved: false };
    void e;
  }

  private downSelection(e: PointerEvent, x: number, y: number) {
    const s = this.state;
    for (const el of this.selected()) {
      if (el.link && el.type !== "embeddable") {
        const b = getElementBounds(el);
        const z = s.zoom;
        const lx = b[2] + 4 / z, ly = b[1] - 24 / z;
        if (x >= lx && x <= lx + 20 / z && y >= ly && y <= ly + 20 / z) {
          window.open(/^https?:/.test(el.link) ? el.link : "https://" + el.link, "_blank", "noopener");
          return;
        }
      }
    }
    const h = this.handleAt(x, y);
    if (h) {
      const sel = this.selected();
      const orig = new Map<string, El>();
      for (const el of this.selectedWithBoundText()) orig.set(el.id, el);
      const f = this.selectionFrame(sel);
      if (h === "rotation") {
        const center: Point = [(f.bounds[0] + f.bounds[2]) / 2, (f.bounds[1] + f.bounds[3]) / 2];
        this.drag = { kind: "rotate", start: [x, y], orig, center, startAngle: Math.atan2(y - center[1], x - center[0]) };
      } else this.drag = { kind: "resize", handle: h, start: [x, y], orig, bounds: f.bounds, single: f.single };
      return;
    }
    const sel = this.selected();
    if (sel.length === 1 && isLinear(sel[0]) && !sel[0].locked) {
      const el = sel[0];
      const pt = this.linearPointAt(el, x, y);
      if (pt) {
        let target = el;
        if (pt.mid) {
          const pts = [...el.points!];
          const i = pt.index;
          pts.splice(i, 0, [(pts[i][0] + pts[i - 1][0]) / 2, (pts[i][1] + pts[i - 1][1]) / 2]);
          this.update([{ ...el, points: pts }]);
          target = this.getEl(el.id)!;
        }
        this.drag = { kind: "point", id: el.id, index: pt.index, orig: target };
        return;
      }
    }
    const hit = this.hitElement(x, y);
    if (hit) {
      let selIds = s.selectedIds;
      if (e.shiftKey) {
        if (selIds[hit.id]) {
          const n = { ...selIds };
          const g = this.outerGroup(hit);
          if (g) for (const el of this.live()) if (el.groupIds.includes(g)) delete n[el.id];
          delete n[hit.id];
          this.set({ selectedIds: n });
          return;
        }
        selIds = this.selectWithGroup(hit, true);
      } else if (!selIds[hit.id]) selIds = this.selectWithGroup(hit, false);
      this.state = { ...this.state, selectedIds: selIds };
      if (e.altKey) this.duplicateForDrag();
      this.startMove([x, y]);
      this.emit();
      return;
    }
    if (sel.length > 1 && !e.shiftKey) {
      const b = getCommonBounds(sel);
      if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) {
        this.startMove([x, y]);
        return;
      }
    }
    const base: Record<string, true> = e.shiftKey ? { ...s.selectedIds } : {};
    this.state = { ...this.state, selectedIds: base, editingGroupId: e.shiftKey ? s.editingGroupId : null };
    this.drag = { kind: "box", start: [x, y], base };
    this.selectionBox = [x, y, x, y];
    this.emit();
  }

  private startMove(start: Point) {
    const orig = new Map<string, El>();
    const add = (el: El) => {
      if (el.locked) return;
      orig.set(el.id, el);
      if (el.boundTextId) {
        const t = this.getEl(el.boundTextId);
        if (t) orig.set(t.id, t);
      }
    };
    for (const el of this.selected()) {
      add(el);
      if (el.type === "frame") for (const c of this.live()) if (c.frameId === el.id) add(c);
    }
    this.drag = { kind: "move", start, orig, moved: false };
  }

  private duplicateForDrag() {
    const sel = this.selectedWithBoundText();
    const copies = this.cloneSet(sel, 0, 0);
    // copies stay where the originals were; the originals get dragged
    const origIds = new Set(sel.map((e) => e.id));
    const idx = Math.min(...this.elements.map((e, i) => (origIds.has(e.id) ? i : Infinity)));
    const arr = [...this.elements];
    arr.splice(idx, 0, ...copies);
    this.elements = arr;
  }

  onPointerMove(e: PointerEvent) {
    if (e.pointerType === "touch" && this.touches.has(e.pointerId)) {
      this.touches.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.pinch && this.touches.size === 2) {
        const [a, b] = [...this.touches.values()];
        const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const p = this.pinch;
        const zoom = clampZoom((p.zoom * dist) / p.dist);
        const sceneMid = [p.mid[0] / p.zoom - p.scrollX, p.mid[1] / p.zoom - p.scrollY];
        this.set({ zoom, scrollX: mid[0] / zoom - sceneMid[0], scrollY: mid[1] / zoom - sceneMid[1] });
        return;
      }
    }
    const [x, y] = this.toScene(e.clientX, e.clientY);
    this.pointer = [x, y];
    this.broadcastCursor(x, y);
    const d = this.drag;
    const s = this.state;
    if (!d) {
      this.updateHoverCursor(x, y);
      if (this.multiPoint) {
        const el = this.getEl(this.multiPoint);
        if (el) {
          const pts = [...el.points!];
          let px = x, py = y;
          if (e.shiftKey && pts.length > 1) [px, py] = snapAngle(el.x + pts[pts.length - 2][0], el.y + pts[pts.length - 2][1], x, y);
          pts[pts.length - 1] = [this.snap(px) - el.x, this.snap(py) - el.y];
          this.replaceQuiet([{ ...el, points: pts }]);
          this.hoveredBindable = el.type === "arrow" ? this.bindableAt(px, py, el.id) : null;
          this.emit();
        }
      }
      return;
    }
    switch (d.kind) {
      case "pan":
        this.set({ scrollX: d.scrollX + (e.clientX - d.sx) / s.zoom, scrollY: d.scrollY + (e.clientY - d.sy) / s.zoom });
        return;
      case "move": {
        let dx = x - d.start[0], dy = y - d.start[1];
        if (e.shiftKey) {
          if (Math.abs(dx) > Math.abs(dy)) dy = 0;
          else dx = 0;
        }
        if (s.gridMode && d.orig.size) {
          const first = [...d.orig.values()][0];
          dx = this.snap(first.x + dx) - first.x;
          dy = this.snap(first.y + dy) - first.y;
        }
        d.moved = d.moved || Math.hypot(dx, dy) * s.zoom > 1;
        const moved: El[] = [];
        for (const o of d.orig.values()) moved.push({ ...o, x: o.x + dx, y: o.y + dy });
        this.replaceQuiet(moved);
        this.afterTransform([...d.orig.keys()]);
        const sel = this.selected();
        this.frameHighlight = null;
        if (!sel.some((q) => q.type === "frame")) {
          const b = getCommonBounds(sel);
          this.frameHighlight = this.live().find((f) => f.type === "frame" && boundsInside(b, getElementBounds(f))) || null;
        }
        this.emit();
        this.broadcastScene();
        return;
      }
      case "box": {
        this.selectionBox = [d.start[0], d.start[1], x, y];
        const box: Bounds = [Math.min(d.start[0], x), Math.min(d.start[1], y), Math.max(d.start[0], x), Math.max(d.start[1], y)];
        const sel: Record<string, true> = { ...d.base };
        for (const el of this.live()) {
          if (el.locked || el.containerId) continue;
          if (boundsInside(getElementBounds(el), box)) this.addGroupOf(el, sel);
        }
        this.state = { ...this.state, selectedIds: sel };
        this.emit();
        return;
      }
      case "lasso": {
        d.points.push([x, y]);
        this.lasso = d.points;
        const sel: Record<string, true> = e.shiftKey ? { ...s.selectedIds } : {};
        if (d.points.length > 2) {
          for (const el of this.live()) {
            if (el.locked || el.containerId) continue;
            if (elementCorners(el).every((p) => pointInPolygon(p[0], p[1], d.points))) this.addGroupOf(el, sel);
          }
        }
        this.state = { ...this.state, selectedIds: sel };
        this.emit();
        return;
      }
      case "create": {
        const el = this.getEl(d.id);
        if (!el) return;
        let x1 = d.start[0], y1 = d.start[1];
        let w = this.snap(x) - x1, h = this.snap(y) - y1;
        if (e.shiftKey) {
          const m = Math.max(Math.abs(w), Math.abs(h));
          w = Math.sign(w || 1) * m;
          h = Math.sign(h || 1) * m;
        }
        if (e.altKey) {
          x1 -= w;
          y1 -= h;
          w *= 2;
          h *= 2;
        }
        const nx = w < 0 ? x1 + w : x1, ny = h < 0 ? y1 + h : y1;
        this.replaceQuiet([{ ...el, x: nx, y: ny, width: Math.abs(w), height: Math.abs(h) }]);
        if (el.type !== "frame") {
          const b: Bounds = [nx, ny, nx + Math.abs(w), ny + Math.abs(h)];
          this.frameHighlight = this.live().find((f) => f.type === "frame" && f.id !== el.id && boundsInside(b, getElementBounds(f))) || null;
        }
        this.emit();
        return;
      }
      case "linear": {
        const el = this.getEl(d.id);
        if (!el) return;
        const pts = [...el.points!];
        const prev = pts.length > 1 ? pts[pts.length - 2] : [0, 0];
        let px = this.snap(x), py = this.snap(y);
        if (e.shiftKey) [px, py] = snapAngle(el.x + prev[0], el.y + prev[1], x, y);
        pts[pts.length - 1] = [px - el.x, py - el.y];
        d.moved = d.moved || Math.hypot(x - d.start[0], y - d.start[1]) * s.zoom > 5;
        this.hoveredBindable = el.type === "arrow" ? this.bindableAt(px, py, el.id) : null;
        this.replaceQuiet([{ ...el, points: pts }]);
        this.emit();
        return;
      }
      case "freedraw": {
        const el = this.getEl(d.id);
        if (!el) return;
        const pts = [...el.points!, [x - el.x, y - el.y] as Point];
        const pr = [...(el.pressures || []), e.pointerType === "pen" ? e.pressure : 0.5];
        this.replaceQuiet([{ ...el, points: pts, pressures: pr }]);
        this.emit();
        return;
      }
      case "resize":
        this.doResize(d, x, y, e.shiftKey, e.altKey);
        return;
      case "rotate": {
        let delta = Math.atan2(y - d.center[1], x - d.center[0]) - d.startAngle;
        const single = this.selected().length === 1;
        if (e.shiftKey && single) {
          const o = [...d.orig.values()][0];
          const step = Math.PI / 12;
          const target = Math.round((o.angle + delta) / step) * step;
          delta = target - o.angle;
        }
        const changed: El[] = [];
        for (const o of d.orig.values()) {
          const ocx = o.x + o.width / 2, ocy = o.y + o.height / 2;
          const [ncx, ncy] = rotatePoint(ocx, ocy, d.center[0], d.center[1], delta);
          changed.push({ ...o, x: ncx - o.width / 2, y: ncy - o.height / 2, angle: normalizeAngle(o.angle + delta) });
        }
        this.replaceQuiet(changed);
        this.afterTransform([...d.orig.keys()]);
        this.emit();
        return;
      }
      case "point": {
        const el = this.getEl(d.id);
        if (!el) return;
        const o = d.orig;
        const cx = o.x + o.width / 2, cy = o.y + o.height / 2;
        let [lx, ly] = o.angle ? rotatePoint(x, y, cx, cy, -o.angle) : [x, y];
        lx = this.snap(lx);
        ly = this.snap(ly);
        const abs: Point[] = o.points!.map((p) => [o.x + p[0], o.y + p[1]]);
        if (e.shiftKey && abs.length > 1) {
          const ref = abs[d.index === 0 ? 1 : d.index - 1];
          [lx, ly] = snapAngle(ref[0], ref[1], lx, ly);
        }
        abs[d.index] = [lx, ly];
        const isEnd = d.index === 0 || d.index === abs.length - 1;
        this.hoveredBindable = el.type === "arrow" && isEnd ? this.bindableAt(lx, ly, el.id) : null;
        const updated = { ...normalizeLinear({ ...o, x: 0, y: 0, points: abs }), angle: o.angle };
        this.replaceQuiet([updated]);
        if (el.boundTextId) {
          const t = this.getEl(el.boundTextId);
          if (t) this.replaceQuiet([refreshTextDims(t, updated)]);
        }
        this.emit();
        return;
      }
      case "erase":
        this.eraseAt(x, y, d.last);
        d.last = [x, y];
        return;
      case "laser": {
        const tr = this.laser[this.laser.length - 1];
        if (tr) tr.push({ x, y, t: performance.now() });
        this.invalidate();
        return;
      }
    }
  }

  private doResize(d: Extract<Drag, { kind: "resize" }>, x: number, y: number, keepRatio: boolean, fromCenter: boolean) {
    const h = d.handle;
    const single = d.single ? d.orig.get(d.single.id) : null;
    if (single && single.type !== "freedraw" && !isLinear(single)) {
      const o = single;
      const cx = o.x + o.width / 2, cy = o.y + o.height / 2;
      const [lx, ly] = o.angle ? rotatePoint(x, y, cx, cy, -o.angle) : [x, y];
      let x1 = o.x, y1 = o.y, x2 = o.x + o.width, y2 = o.y + o.height;
      if (h.includes("w")) x1 = this.snap(lx);
      if (h.includes("e")) x2 = this.snap(lx);
      if (h.includes("n")) y1 = this.snap(ly);
      if (h.includes("s")) y2 = this.snap(ly);
      const isText = o.type === "text";
      const isImage = o.type === "image";
      if ((keepRatio || isText || isImage) && o.width && o.height) {
        const ratio = o.width / o.height;
        let w = x2 - x1, hh = y2 - y1;
        if (h === "n" || h === "s") w = Math.sign(w || 1) * Math.abs(hh) * ratio;
        else if (h === "e" || h === "w") hh = Math.sign(hh || 1) * (Math.abs(w) / ratio);
        else if (Math.abs(w) / ratio > Math.abs(hh)) hh = Math.sign(hh || 1) * (Math.abs(w) / ratio);
        else w = Math.sign(w || 1) * Math.abs(hh) * ratio;
        if (h === "n" || h === "s") {
          x1 = cx - w / 2;
          x2 = cx + w / 2;
        } else if (h.includes("w")) x1 = x2 - w;
        else x2 = x1 + w;
        if (h === "e" || h === "w") {
          y1 = cy - hh / 2;
          y2 = cy + hh / 2;
        } else if (h.includes("n")) y1 = y2 - hh;
        else y2 = y1 + hh;
      }
      if (fromCenter) {
        if (h.includes("e")) x1 = cx - (x2 - cx);
        if (h.includes("w")) x2 = cx + (cx - x1);
        if (h.includes("s")) y1 = cy - (y2 - cy);
        if (h.includes("n")) y2 = cy + (cy - y1);
      }
      const flipX = x2 < x1, flipY = y2 < y1;
      const nw = Math.abs(x2 - x1), nh = Math.abs(y2 - y1);
      const ncxL = (x1 + x2) / 2, ncyL = (y1 + y2) / 2;
      const [ncx, ncy] = o.angle ? rotatePoint(ncxL, ncyL, cx, cy, o.angle) : [ncxL, ncyL];
      let updated: El = { ...o, x: ncx - nw / 2, y: ncy - nh / 2, width: nw, height: nh };
      if (isText && o.height) {
        updated.fontSize = Math.max(4, (o.fontSize || 20) * (nh / o.height));
        const r = refreshTextDims(updated);
        updated = { ...r, x: ncx - r.width / 2, y: ncy - r.height / 2 };
      }
      if (isImage) {
        if (flipX) updated.scaleX = -(o.scaleX || 1);
        if (flipY) updated.scaleY = -(o.scaleY || 1);
      }
      this.replaceQuiet([updated]);
      this.afterTransform([o.id]);
      this.emit();
      return;
    }
    // multiple elements, lines or freedraw: scale around the opposite anchor
    const [bx1, by1, bx2, by2] = d.bounds;
    const anchorX = h.includes("w") ? bx2 : h.includes("e") ? bx1 : (bx1 + bx2) / 2;
    const anchorY = h.includes("n") ? by2 : h.includes("s") ? by1 : (by1 + by2) / 2;
    const bw = bx2 - bx1 || 1, bh = by2 - by1 || 1;
    let sx = h.includes("e") ? (x - bx1) / bw : h.includes("w") ? (bx2 - x) / bw : 1;
    let sy = h.includes("s") ? (y - by1) / bh : h.includes("n") ? (by2 - y) / bh : 1;
    const freeform = single && (isLinear(single) || single.type === "freedraw") && !keepRatio;
    if (!freeform) {
      if (h === "n" || h === "s") sx = sy;
      else if (h === "e" || h === "w") sy = sx;
      else sx = sy = Math.max(sx, sy);
    }
    sx = Math.max(0.02, sx);
    sy = Math.max(0.02, sy);
    const changed: El[] = [];
    for (const o of d.orig.values()) {
      const u: El = { ...o, x: anchorX + (o.x - anchorX) * sx, y: anchorY + (o.y - anchorY) * sy, width: o.width * sx, height: o.height * sy };
      if (o.points) u.points = o.points.map((p) => [p[0] * sx, p[1] * sy] as Point);
      if (o.type === "text") u.fontSize = (o.fontSize || 20) * sy;
      changed.push(u);
    }
    this.replaceQuiet(changed);
    this.afterTransform([...d.orig.keys()]);
    this.emit();
  }

  private updateHoverCursor(x: number, y: number) {
    const c = this.interactiveCanvas;
    if (!c) return;
    const s = this.state;
    let cursor = "crosshair";
    if (this.spaceDown || s.tool === "hand" || s.viewMode) cursor = "grab";
    else if (s.tool === "selection") {
      cursor = "default";
      const h = this.handleAt(x, y);
      if (h) cursor = h === "rotation" ? "grab" : ({ n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize" } as Record<string, string>)[h];
      else {
        const sel = this.selected();
        if (sel.length === 1 && isLinear(sel[0]) && this.linearPointAt(sel[0], x, y)) cursor = "pointer";
        else if (this.hitElement(x, y)) cursor = "move";
      }
    } else if (s.tool === "text") cursor = "text";
    if (c.style.cursor !== cursor) c.style.cursor = cursor;
  }

  onPointerUp(e: PointerEvent) {
    if (e.pointerType === "touch") {
      this.touches.delete(e.pointerId);
      if (this.pinch) {
        if (this.touches.size < 2) this.pinch = null;
        return;
      }
    }
    document.body.style.cursor = "";
    const d = this.drag;
    this.drag = null;
    this.selectionBox = null;
    this.lasso = null;
    const s = this.state;
    if (!d) return;
    switch (d.kind) {
      case "pan":
      case "box":
      case "lasso":
      case "laser":
        this.emit();
        return;
      case "move": {
        if (d.moved) {
          this.assignFrames(this.selected());
          const ch: El[] = [];
          for (const el of this.selected()) {
            if (el.type !== "arrow") continue;
            const sb = el.startBinding && !s.selectedIds[el.startBinding.elementId] ? null : el.startBinding;
            const eb = el.endBinding && !s.selectedIds[el.endBinding.elementId] ? null : el.endBinding;
            if (sb !== el.startBinding || eb !== el.endBinding) ch.push({ ...el, startBinding: sb, endBinding: eb });
          }
          if (ch.length) this.update(ch);
          this.dirty = true;
          this.commit();
          this.scheduleSave();
        }
        this.frameHighlight = null;
        this.emit();
        return;
      }
      case "create": {
        let el = this.getEl(d.id);
        if (!el) return;
        const isSticky = s.tool === "sticky";
        this.frameHighlight = null;
        if (el.width < 3 && el.height < 3) {
          if (!isSticky && el.type !== "frame" && el.type !== "embeddable") {
            this.setElements(this.elements.filter((q) => q.id !== d.id));
            return;
          }
          const w = isSticky ? 200 : el.type === "frame" ? 320 : 360;
          const hgt = isSticky ? 200 : 200;
          el = { ...el, width: w, height: hgt, x: el.x - w / 2, y: el.y - hgt / 2 };
        }
        if (el.type === "frame") {
          const fb = getElementBounds(el);
          const frameId = el.id;
          const kids = this.live().filter((q) => q.id !== frameId && q.type !== "frame" && !q.frameId && !q.containerId && boundsInside(getElementBounds(q), fb));
          const kidIds = new Set(kids.map((k) => k.id));
          const others = this.elements.filter((q) => q.id !== frameId);
          const firstKid = others.findIndex((q) => kidIds.has(q.id));
          others.splice(firstKid >= 0 ? firstKid : others.length, 0, el);
          this.elements = others.map((q) => (kidIds.has(q.id) ? { ...q, frameId, version: q.version + 1 } : q));
          this.setElements(this.elements);
        } else {
          this.update([el]);
          this.assignFrames([el]);
        }
        this.state = { ...this.state, selectedIds: { [el.id]: true } };
        if (el.type === "embeddable") {
          this.dialog = "embed";
          this.dialogData = { id: el.id };
        }
        if (!s.toolLocked) this.state = { ...this.state, tool: "selection" };
        this.commit();
        if (isSticky) this.editContainerText(this.getEl(el.id)!);
        this.emit();
        return;
      }
      case "linear": {
        let el = this.getEl(d.id);
        if (!el) return;
        if (this.multiPoint) {
          // the click placed the floating point; add a new floating point
          const cur = this.getEl(el.id)!;
          const last = cur.points![cur.points!.length - 1];
          this.replaceQuiet([{ ...cur, points: [...cur.points!, [last[0], last[1]]] }]);
          this.emit();
          return;
        }
        if (!d.moved) {
          // start drawing point by point
          this.multiPoint = el.id;
          this.replaceQuiet([{ ...el, points: [[0, 0], [0, 0]] }]);
          this.emit();
          return;
        }
        el = normalizeLinear(el);
        if (el.type === "arrow") {
          const last = el.points![el.points!.length - 1];
          const p: Point = [el.x + last[0], el.y + last[1]];
          const bt = this.bindableAt(p[0], p[1], el.id);
          el.endBinding = bt ? this.makeBinding(bt, p[0], p[1]) : null;
        }
        this.hoveredBindable = null;
        this.update([el]);
        this.state = { ...this.state, selectedIds: { [el.id]: true }, tool: s.toolLocked ? s.tool : "selection" };
        this.commit();
        this.emit();
        return;
      }
      case "freedraw": {
        let el = this.getEl(d.id);
        if (!el) return;
        el = normalizeLinear(el);
        if (this.drawToShape) {
          const base = el;
          const g = recognize(base.points!.map((p) => [base.x + p[0], base.y + p[1]] as Point));
          if (g) {
            let shape = newElement(g.type, g.x, g.y, s, { width: g.w, height: g.h, seed: base.seed });
            if (g.points) shape = normalizeLinear({ ...shape, points: g.points });
            this.setElements(this.elements.map((q) => (q.id === base.id ? shape : q)));
            this.commit();
            return;
          }
        }
        this.update([el]);
        this.assignFrames([el]);
        this.commit();
        return;
      }
      case "resize":
      case "rotate":
        this.dirty = true;
        this.commit();
        this.broadcastScene();
        this.scheduleSave();
        return;
      case "point": {
        const el = this.getEl(d.id);
        if (el && el.type === "arrow") {
          const pts = el.points!;
          const isStart = d.index === 0, isEnd = d.index === pts.length - 1;
          if (isStart || isEnd) {
            const p: Point = [el.x + pts[d.index][0], el.y + pts[d.index][1]];
            const bt = this.bindableAt(p[0], p[1], el.id);
            const b = bt ? this.makeBinding(bt, p[0], p[1]) : null;
            this.update([isStart ? { ...el, startBinding: b } : { ...el, endBinding: b }]);
          }
        }
        this.hoveredBindable = null;
        this.dirty = true;
        this.commit();
        this.scheduleSave();
        return;
      }
      case "erase":
        if (d.ids.size) this.deleteElements([...d.ids]);
        this.emit();
        return;
    }
  }

  cancelDrag() {
    const d = this.drag as any;
    if (d && (d.kind === "create" || d.kind === "linear" || d.kind === "freedraw")) this.elements = this.elements.filter((e) => e.id !== d.id);
    this.drag = null;
    this.selectionBox = null;
    this.lasso = null;
    this.emit();
  }

  assignFrames(els: El[]) {
    const frames = this.live().filter((f) => f.type === "frame");
    const ch: El[] = [];
    for (const el0 of els) {
      const el = this.getEl(el0.id);
      if (!el || el.type === "frame" || el.containerId) continue;
      const b = getElementBounds(el);
      const f = frames.find((fr) => boundsInside(b, getElementBounds(fr)));
      const keep = el.frameId && frames.find((fr) => fr.id === el.frameId && boundsIntersect(b, getElementBounds(fr)));
      const fid = f ? f.id : keep ? el.frameId : null;
      if (fid !== el.frameId) ch.push({ ...el, frameId: fid });
    }
    if (ch.length) this.update(ch);
  }

  private eraseAt(x: number, y: number, last?: Point) {
    const d = this.drag;
    if (!d || d.kind !== "erase") return;
    const samples: Point[] = [[x, y]];
    if (last) {
      const n = Math.ceil(Math.hypot(x - last[0], y - last[1]) / 5);
      for (let i = 1; i < n; i++) samples.push([last[0] + ((x - last[0]) * i) / n, last[1] + ((y - last[1]) * i) / n]);
    }
    for (const [sx, sy] of samples) {
      const hit = this.hitElement(sx, sy);
      if (hit && !d.ids.has(hit.id)) {
        const sel: Record<string, true> = {};
        this.addGroupOf(hit, sel);
        for (const id in sel) d.ids.add(id);
        if (hit.boundTextId) d.ids.add(hit.boundTextId);
      }
    }
    this.invalidate();
  }

  onDoubleClick(e: MouseEvent) {
    if (this.state.viewMode) return;
    const [x, y] = this.toScene(e.clientX, e.clientY);
    if (this.multiPoint) {
      this.finishMultiPoint();
      return;
    }
    if (this.state.tool !== "selection") return;
    const hit = this.hitElement(x, y);
    if (hit) {
      const g = this.outerGroup(hit);
      if (g && hit.type !== "text" && !isContainer(hit)) {
        this.set({ editingGroupId: g, selectedIds: { [hit.id]: true } });
        return;
      }
      if (hit.type === "text") return this.startTextEditing(hit.id, false);
      if (isContainer(hit)) return this.editContainerText(hit);
      if (hit.type === "frame") return this.openDialog("rename", { id: hit.id });
      if (hit.type === "embeddable") return this.openDialog("embed", { id: hit.id });
      if (hit.type === "line") return;
    }
    this.createText(x, y);
  }

  onWheel(e: WheelEvent) {
    e.preventDefault();
    const s = this.state;
    if (e.ctrlKey || e.metaKey) {
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0025));
      this.zoomAt(clampZoom(s.zoom * factor), e.clientX, e.clientY);
      return;
    }
    let dx = e.deltaX, dy = e.deltaY;
    if (e.shiftKey && !dx) {
      dx = dy;
      dy = 0;
    }
    this.set({ scrollX: s.scrollX - dx / s.zoom, scrollY: s.scrollY - dy / s.zoom });
  }

  zoomAt(zoom: number, cx: number, cy: number) {
    const s = this.state;
    const sx = cx / s.zoom - s.scrollX, sy = cy / s.zoom - s.scrollY;
    this.set({ zoom, scrollX: cx / zoom - sx, scrollY: cy / zoom - sy });
  }
  zoomIn() {
    this.zoomAt(clampZoom(Math.round((this.state.zoom + 0.1) * 10) / 10), this.width / 2, this.height / 2);
  }
  zoomOut() {
    this.zoomAt(clampZoom(Math.round((this.state.zoom - 0.1) * 10) / 10), this.width / 2, this.height / 2);
  }
  resetZoom() {
    this.zoomAt(1, this.width / 2, this.height / 2);
  }
  zoomToBounds(b: Bounds, maxZoom = 1) {
    const w = b[2] - b[0], h = b[3] - b[1];
    const pad = 80;
    const zoom = clampZoom(Math.min((this.width - pad * 2) / Math.max(w, 1), (this.height - pad * 2) / Math.max(h, 1), maxZoom));
    this.set({ zoom, scrollX: this.width / 2 / zoom - (b[0] + w / 2), scrollY: this.height / 2 / zoom - (b[1] + h / 2) });
  }
  zoomToFit() {
    const els = this.live();
    if (!els.length) return this.set({ zoom: 1, scrollX: 0, scrollY: 0 });
    this.zoomToBounds(getCommonBounds(els), 1);
  }
  zoomToSelection() {
    const sel = this.selected();
    if (!sel.length) return this.zoomToFit();
    this.zoomToBounds(getCommonBounds(sel), 30);
  }
  scrollToContent() {
    const els = this.live();
    if (!els.length) return this.set({ scrollX: 0, scrollY: 0 });
    const b = getCommonBounds(els);
    const z = this.state.zoom;
    this.set({ scrollX: this.width / 2 / z - (b[0] + b[2]) / 2, scrollY: this.height / 2 / z - (b[1] + b[3]) / 2 });
  }

  finishMultiPoint() {
    if (!this.multiPoint) return;
    let el = this.getEl(this.multiPoint);
    this.multiPoint = null;
    this.hoveredBindable = null;
    if (!el) return;
    let pts = el.points!;
    if (pts.length > 2) pts = pts.slice(0, -1); // drop the floating point
    if (pts.length < 2 || (pts.length === 2 && Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) < 2)) {
      const id = el.id;
      this.setElements(this.elements.filter((q) => q.id !== id));
      this.commit();
      return;
    }
    el = normalizeLinear({ ...el, points: pts });
    if (el.type === "arrow") {
      const last = el.points![el.points!.length - 1];
      const p: Point = [el.x + last[0], el.y + last[1]];
      const bt = this.bindableAt(p[0], p[1], el.id);
      el.endBinding = bt ? this.makeBinding(bt, p[0], p[1]) : null;
    }
    this.update([el]);
    this.state = { ...this.state, selectedIds: { [el.id]: true }, tool: this.state.toolLocked ? this.state.tool : "selection" };
    this.commit();
  }

  // ---------- text ----------
  createText(x: number, y: number) {
    const s = this.state;
    const lh = s.fontSize * LINE_HEIGHT;
    const el = newElement("text", this.snap(x), this.snap(y) - lh / 2, s);
    const t = refreshTextDims({ ...el, text: "" });
    this.elements = [...this.elements, { ...t, width: 1 }];
    this.startTextEditing(el.id, true);
  }
  startTextEditing(id: string, isNew: boolean) {
    this.editingText = { id, isNew };
    const el = this.getEl(id);
    this.state = { ...this.state, selectedIds: el?.containerId ? { [el.containerId]: true } : { [id]: true } };
    this.emit();
  }
  editContainerText(c: El) {
    if (c.boundTextId) {
      const t = this.getEl(c.boundTextId);
      if (t && !t.isDeleted) return this.startTextEditing(t.id, false);
    }
    const s = this.state;
    const strokeColor = c.strokeColor === "transparent" ? "#1e1e1e" : c.type === "arrow" ? c.strokeColor : s.strokeColor;
    const t = newElement("text", c.x, c.y, s, { containerId: c.id, textAlign: "center", strokeColor });
    const placed = refreshTextDims({ ...t, text: "" }, c);
    this.elements = [...this.elements.map((e) => (e.id === c.id ? { ...e, boundTextId: t.id, version: e.version + 1 } : e)), placed];
    this.startTextEditing(t.id, true);
  }
  updateEditingText(text: string) {
    if (!this.editingText) return;
    const el = this.getEl(this.editingText.id);
    if (!el) return;
    const container = el.containerId ? this.getEl(el.containerId) : null;
    let u = refreshTextDims({ ...el, text }, container);
    if (!container) {
      // keep the anchor according to alignment
      const dx = el.textAlign === "center" ? (el.width - u.width) / 2 : el.textAlign === "right" ? el.width - u.width : 0;
      u = { ...u, x: el.x + dx, y: el.y };
    }
    this.replaceQuiet([u]);
    // grow container to fit the text
    if (container && container.type !== "arrow" && container.type !== "line") {
      const needH = u.height + 10 * 2;
      if (needH > container.height) {
        const grown = { ...container, height: needH };
        this.replaceQuiet([grown]);
        this.replaceQuiet([refreshTextDims(this.getEl(u.id)!, grown)]);
      }
    }
    this.emit();
    this.broadcastScene();
  }
  commitTextEditing() {
    if (!this.editingText) return;
    const id = this.editingText.id;
    this.editingText = null;
    const el = this.getEl(id);
    if (!el) return this.emit();
    if (!el.text || !el.text.trim()) {
      this.elements = this.elements.filter((e) => e.id !== id).map((e) => (e.boundTextId === id ? { ...e, boundTextId: null, version: e.version + 1 } : e));
      this.state = { ...this.state, selectedIds: el.containerId ? { [el.containerId]: true } : {} };
    } else {
      this.assignFrames([el]);
      if (!this.state.toolLocked && this.state.tool === "text") this.state = { ...this.state, tool: "selection" };
    }
    this.dirty = true;
    this.commit();
    this.emit();
    this.broadcastScene();
    this.scheduleSave();
  }

  // ---------- actions ----------
  deleteElements(ids: string[]) {
    const set = new Set(ids);
    for (const id of ids) {
      const el = this.getEl(id);
      if (el?.boundTextId) set.add(el.boundTextId);
      if (el?.type === "frame") for (const c of this.live()) if (c.frameId === id) set.add(c.id);
    }
    this.state = { ...this.state, selectedIds: {} };
    this.setElements(
      this.elements.map((e) => {
        if (set.has(e.id)) return { ...e, isDeleted: true, version: e.version + 1 };
        let u = e;
        if (e.boundTextId && set.has(e.boundTextId)) u = { ...u, boundTextId: null };
        if (e.startBinding && set.has(e.startBinding.elementId)) u = { ...u, startBinding: null };
        if (e.endBinding && set.has(e.endBinding.elementId)) u = { ...u, endBinding: null };
        return u === e ? e : { ...u, version: e.version + 1 };
      }),
    );
    this.commit();
  }
  deleteSelected() {
    if (this.multiPoint) return this.finishMultiPoint();
    const sel = this.selected().filter((e) => !e.locked);
    if (!sel.length) return;
    this.deleteElements(sel.map((e) => e.id));
  }
  selectAll() {
    const sel: Record<string, true> = {};
    for (const e of this.live()) if (!e.locked && !e.containerId) sel[e.id] = true;
    this.set({ selectedIds: sel, tool: "selection" });
  }
  duplicateSelected(offset = 10) {
    const sel = this.selectedWithBoundText();
    if (!sel.length) return;
    const copies = this.cloneSet(sel, offset, offset);
    const sel2: Record<string, true> = {};
    copies.forEach((c) => {
      if (!c.containerId) sel2[c.id] = true;
    });
    this.state = { ...this.state, selectedIds: sel2 };
    this.setElements([...this.elements, ...copies]);
    this.commit();
  }
  cloneSet(els: El[], dx: number, dy: number): El[] {
    const idMap = new Map<string, string>();
    els.forEach((e) => idMap.set(e.id, randomId()));
    const groupMap = new Map<string, string>();
    return els.map((e) => {
      const c = cloneElement(e, dx, dy, idMap);
      c.isDeleted = false;
      c.groupIds = e.groupIds.map((g) => {
        if (!groupMap.has(g)) groupMap.set(g, randomId());
        return groupMap.get(g)!;
      });
      c.boundTextId = e.boundTextId ? idMap.get(e.boundTextId) || null : null;
      c.containerId = e.containerId ? idMap.get(e.containerId) || null : null;
      c.frameId = e.frameId && idMap.has(e.frameId) ? idMap.get(e.frameId)! : e.frameId && this.getEl(e.frameId) ? e.frameId : null;
      if (c.startBinding) c.startBinding = idMap.has(c.startBinding.elementId) ? { ...c.startBinding, elementId: idMap.get(c.startBinding.elementId)! } : null;
      if (c.endBinding) c.endBinding = idMap.has(c.endBinding.elementId) ? { ...c.endBinding, elementId: idMap.get(c.endBinding.elementId)! } : null;
      return c;
    });
  }
  group() {
    const sel = this.selectedWithBoundText();
    if (this.selected().length < 2) return;
    const g = randomId();
    const ids = new Set(sel.map((e) => e.id));
    const eg = this.state.editingGroupId;
    const ch = sel.map((e) => {
      const gi = eg ? e.groupIds.indexOf(eg) : -1;
      const groupIds = gi >= 0 ? [...e.groupIds.slice(0, gi), g, ...e.groupIds.slice(gi)] : [...e.groupIds, g];
      return { ...e, groupIds };
    });
    this.replaceQuiet(ch);
    const grouped = this.elements.filter((e) => ids.has(e.id));
    const lastIdx = Math.max(...this.elements.map((e, i) => (ids.has(e.id) ? i : -1)));
    const after = this.elements.slice(lastIdx + 1);
    const before = this.elements.slice(0, lastIdx + 1).filter((e) => !ids.has(e.id));
    this.setElements([...before, ...grouped, ...after]);
    this.commit();
  }
  ungroup() {
    const sel = this.selected();
    const groups = new Set(sel.map((e) => this.outerGroup(e)).filter(Boolean) as string[]);
    if (!groups.size) return;
    this.update(this.live().filter((e) => e.groupIds.some((g) => groups.has(g))).map((e) => ({ ...e, groupIds: e.groupIds.filter((g) => !groups.has(g)) })));
    this.commit();
  }
  reorder(dir: "back" | "backward" | "forward" | "front") {
    const sel = new Set(this.selectedWithBoundText().map((e) => e.id));
    if (!sel.size) return;
    const els = [...this.elements];
    if (dir === "front") this.setElements([...els.filter((e) => !sel.has(e.id)), ...els.filter((e) => sel.has(e.id))]);
    else if (dir === "back") this.setElements([...els.filter((e) => sel.has(e.id)), ...els.filter((e) => !sel.has(e.id))]);
    else if (dir === "forward") {
      for (let i = els.length - 2; i >= 0; i--) {
        if (sel.has(els[i].id) && !sel.has(els[i + 1].id)) {
          let j = i + 1;
          while (j < els.length - 1 && els[j].isDeleted) j++;
          const [m] = els.splice(i, 1);
          els.splice(j, 0, m);
        }
      }
      this.setElements(els);
    } else {
      for (let i = 1; i < els.length; i++) {
        if (sel.has(els[i].id) && !sel.has(els[i - 1].id)) {
          let j = i - 1;
          while (j > 0 && els[j].isDeleted) j--;
          const [m] = els.splice(i, 1);
          els.splice(j, 0, m);
        }
      }
      this.setElements(els);
    }
    this.commit();
  }
  align(kind: "left" | "hcenter" | "right" | "top" | "vcenter" | "bottom") {
    const sel = this.selected();
    if (sel.length < 2) return;
    const units = this.selectionUnits(sel);
    const all = getCommonBounds(sel);
    const ch: El[] = [];
    for (const u of units) {
      const b = getCommonBounds(u);
      let dx = 0, dy = 0;
      if (kind === "left") dx = all[0] - b[0];
      if (kind === "right") dx = all[2] - b[2];
      if (kind === "hcenter") dx = (all[0] + all[2]) / 2 - (b[0] + b[2]) / 2;
      if (kind === "top") dy = all[1] - b[1];
      if (kind === "bottom") dy = all[3] - b[3];
      if (kind === "vcenter") dy = (all[1] + all[3]) / 2 - (b[1] + b[3]) / 2;
      for (const e of u) ch.push({ ...e, x: e.x + dx, y: e.y + dy });
    }
    this.update(ch);
    this.afterTransform(ch.map((c) => c.id));
    this.commit();
  }
  distribute(axis: "x" | "y") {
    const sel = this.selected();
    const units = this.selectionUnits(sel);
    if (units.length < 3) return;
    const bs = units.map((u) => ({ u, b: getCommonBounds(u) }));
    bs.sort((a, b) => (axis === "x" ? a.b[0] - b.b[0] : a.b[1] - b.b[1]));
    const all = getCommonBounds(sel);
    const size = (b: Bounds) => (axis === "x" ? b[2] - b[0] : b[3] - b[1]);
    const total = bs.reduce((s, x) => s + size(x.b), 0);
    const gap = ((axis === "x" ? all[2] - all[0] : all[3] - all[1]) - total) / (bs.length - 1);
    let pos = axis === "x" ? all[0] : all[1];
    const ch: El[] = [];
    for (const { u, b } of bs) {
      const dd = pos - (axis === "x" ? b[0] : b[1]);
      for (const e of u) ch.push(axis === "x" ? { ...e, x: e.x + dd } : { ...e, y: e.y + dd });
      pos += size(b) + gap;
    }
    this.update(ch);
    this.afterTransform(ch.map((c) => c.id));
    this.commit();
  }
  private selectionUnits(sel: El[]): El[][] {
    const groups = new Map<string, El[]>();
    const singles: El[][] = [];
    for (const e of sel) {
      const g = this.outerGroup(e);
      if (g) {
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g)!.push(e);
      } else singles.push([e]);
    }
    return [...groups.values(), ...singles].map((u) => {
      const extra: El[] = [];
      for (const e of u)
        if (e.boundTextId) {
          const t = this.getEl(e.boundTextId);
          if (t) extra.push(t);
        }
      return [...u, ...extra];
    });
  }
  flip(axis: "x" | "y") {
    const sel = this.selectedWithBoundText();
    if (!sel.length) return;
    const b = getCommonBounds(sel);
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    this.update(
      sel.map((e) => {
        const u: El = { ...e };
        if (axis === "x") u.x = 2 * cx - e.x - e.width;
        else u.y = 2 * cy - e.y - e.height;
        u.angle = e.angle ? normalizeAngle(-e.angle) : 0;
        if (e.points) u.points = e.points.map((p) => (axis === "x" ? [e.width - p[0], p[1]] : [p[0], e.height - p[1]]) as Point);
        if (e.type === "image") {
          if (axis === "x") u.scaleX = -(e.scaleX || 1);
          else u.scaleY = -(e.scaleY || 1);
        }
        if (e.startBinding || e.endBinding) {
          u.startBinding = null;
          u.endBinding = null;
        }
        return u;
      }),
    );
    this.afterTransform(sel.map((e) => e.id));
    this.commit();
  }
  toggleLock() {
    const sel = this.selected();
    if (!sel.length) return;
    const lock = !sel.every((e) => e.locked);
    this.update(sel.map((e) => ({ ...e, locked: lock })));
    if (lock) this.state = { ...this.state, selectedIds: {} };
    this.commit();
  }
  unlockAll() {
    this.update(this.live().filter((e) => e.locked).map((e) => ({ ...e, locked: false })));
    this.commit();
  }
  nudge(dx: number, dy: number) {
    const sel = this.selectedWithBoundText().filter((e) => !e.locked);
    if (!sel.length) return;
    this.update(sel.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy })));
    this.afterTransform(sel.map((e) => e.id));
    this.commit();
  }
  /** Change a style property on the selection, and the default for new elements. */
  changeProp(key: keyof AppState & keyof El, value: any) {
    this.state = { ...this.state, [key]: value };
    const sel = this.selectedWithBoundText();
    if (sel.length) {
      const ch: El[] = [];
      for (const e of sel) {
        if (key === "backgroundColor" && (e.type === "text" || e.type === "arrow" || e.type === "freedraw" || e.type === "image")) continue;
        if ((key === "fontSize" || key === "fontFamily" || key === "textAlign") && e.type !== "text") continue;
        if (key === "roundness" && !["rectangle", "diamond", "embeddable"].includes(e.type)) continue;
        if (key === "strokeColor" && e.type === "image") continue;
        let u: El = { ...e, [key]: value };
        if (e.type === "text") {
          const container = e.containerId ? this.getEl(e.containerId) : null;
          const r = refreshTextDims(u, container);
          u = container ? r : { ...r, x: e.x, y: e.y };
        }
        ch.push(u);
      }
      this.update(ch);
      this.afterTransform(ch.map((c) => c.id));
      this.commit();
    }
    this.emit();
    this.scheduleSave();
  }
  setArrowType(t: "sharp" | "round" | "elbow") {
    this.state = { ...this.state, arrowType: t };
    this.mutateSelected((e) => (isLinear(e) ? { arrowType: t, roundness: t === "round" } : null));
    this.emit();
  }
  setArrowhead(which: "start" | "end", v: any) {
    const key = which === "start" ? "startArrowhead" : "endArrowhead";
    this.state = { ...this.state, [key]: v };
    this.mutateSelected((e) => (e.type === "arrow" ? { [key]: v } : null));
    this.emit();
  }
  copyStyles() {
    const el = this.selected()[0];
    if (!el) return;
    const { strokeColor, backgroundColor, fillStyle, strokeWidth, strokeStyle, roughness, opacity, roundness, fontSize, fontFamily, textAlign } = el;
    this.copiedStyles = { strokeColor, backgroundColor, fillStyle, strokeWidth, strokeStyle, roughness, opacity, roundness, fontSize, fontFamily, textAlign };
    this.showToast("Styles copied.");
  }
  pasteStyles() {
    if (!this.copiedStyles) return;
    const st = this.copiedStyles;
    this.mutateSelected((e) => {
      const p: Partial<El> = { ...st };
      if (e.type !== "text") {
        delete p.fontSize;
        delete p.fontFamily;
        delete p.textAlign;
        return p;
      }
      const container = e.containerId ? this.getEl(e.containerId) : null;
      const r = refreshTextDims({ ...e, ...p }, container);
      return { ...p, width: r.width, height: r.height, x: r.x, y: r.y };
    });
  }

  // ---------- clipboard ----------
  async copy(cut = false) {
    const sel = this.selectedWithBoundText();
    if (!sel.length) return;
    this.clipboard = sel.map((e) => ({ ...e }));
    const data = JSON.stringify({ type: "craftboard/clipboard", elements: sel, files: usedFiles(sel, this.files) });
    try {
      await navigator.clipboard.writeText(data);
    } catch {
      /* clipboard permission refused: the in-app clipboard still works */
    }
    if (cut) this.deleteSelected();
  }
  pasteElements(els: El[], files: Record<string, FileData> = {}, at?: Point) {
    if (!els.length) return;
    Object.assign(this.files, files);
    const b = getCommonBounds(els);
    const target = at || this.pointer;
    const copies = this.cloneSet(els, target[0] - (b[0] + b[2]) / 2, target[1] - (b[1] + b[3]) / 2);
    const sel: Record<string, true> = {};
    copies.forEach((c) => {
      if (!c.containerId) sel[c.id] = true;
    });
    this.state = { ...this.state, selectedIds: sel, tool: "selection" };
    this.setElements([...this.elements, ...copies]);
    this.commit();
  }
  async pasteFromClipboardEvent(e: ClipboardEvent) {
    const dt = e.clipboardData;
    if (!dt || this.state.viewMode) return;
    const files = Array.from(dt.files || []).filter((f) => f.type.startsWith("image/"));
    if (files.length) {
      e.preventDefault();
      for (const f of files) await this.insertImageFile(f, this.pointer);
      return;
    }
    const text = dt.getData("text/plain");
    if (!text) {
      if (this.clipboard.length) this.pasteElements(this.clipboard);
      return;
    }
    e.preventDefault();
    this.pasteText(text);
  }
  pasteText(text: string) {
    try {
      const data = JSON.parse(text);
      if (data && Array.isArray(data.elements)) {
        const scene = parseScene(text);
        this.pasteElements(scene.elements, scene.files);
        return;
      }
    } catch {
      /* not JSON: paste as text */
    }
    const trimmed = text.trim();
    if (/^https?:\/\/\S+$/.test(trimmed) && /youtu|vimeo|figma|codepen|google\.com\/maps|player\./.test(trimmed)) {
      const el = newElement("embeddable", this.pointer[0] - 240, this.pointer[1] - 135, this.state, { width: 480, height: 270, link: trimmed, roughness: 0, backgroundColor: "transparent" });
      this.setElements([...this.elements, el]);
      this.set({ selectedIds: { [el.id]: true } });
      this.commit();
      return;
    }
    const t = refreshTextDims(newElement("text", this.pointer[0], this.pointer[1], this.state, { text }));
    this.setElements([...this.elements, t]);
    this.set({ selectedIds: { [t.id]: true }, tool: "selection" });
    this.commit();
  }
  async pasteFromSystem() {
    try {
      const items = await (navigator.clipboard as any).read?.();
      if (items) {
        for (const it of items) {
          const img = it.types.find((t: string) => t.startsWith("image/"));
          if (img) {
            await this.insertImageFile(await it.getType(img), this.pointer);
            return;
          }
        }
      }
      const text = await navigator.clipboard.readText();
      if (text) return this.pasteText(text);
    } catch {
      /* fall back to the in-app clipboard */
    }
    if (this.clipboard.length) this.pasteElements(this.clipboard);
  }

  // ---------- images ----------
  async insertImageFromPicker() {
    const files = await openFilePicker("image/*", true);
    const center = this.toScene(this.width / 2, this.height / 2);
    let off = 0;
    for (const f of files) {
      await this.insertImageFile(f, [center[0] + off, center[1] + off]);
      off += 20;
    }
  }
  async insertImageFile(file: Blob, at: Point) {
    const dataURL = await fileToDataURL(file);
    const img = new Image();
    await new Promise<void>((res) => {
      img.onload = () => res();
      img.onerror = () => res();
      img.src = dataURL;
    });
    const id = randomId();
    this.files[id] = { id, dataURL, mimeType: file.type || "image/png" };
    let w = img.naturalWidth || 200, h = img.naturalHeight || 200;
    const max = Math.max(w, h);
    const limit = (Math.min(this.width, this.height) * 0.6) / this.state.zoom;
    if (max > limit) {
      w = (w / max) * limit;
      h = (h / max) * limit;
    }
    const el = newElement("image", at[0] - w / 2, at[1] - h / 2, this.state, { width: w, height: h, fileId: id, backgroundColor: "transparent", strokeColor: "transparent" });
    this.setElements([...this.elements, el]);
    this.set({ selectedIds: { [el.id]: true }, tool: "selection" });
    this.commit();
  }

  // ---------- files / scenes / workflows ----------
  loadScene(scene: SceneData, opts: { workflow?: { id: string; name: string } | null; keepView?: boolean } = {}) {
    this.cancelDrag();
    this.editingText = null;
    this.multiPoint = null;
    this.elements = scene.elements;
    this.files = { ...scene.files };
    this.state = { ...this.state, ...scene.appState, selectedIds: {}, editingGroupId: null, tool: "selection" };
    if (opts.workflow !== undefined) this.currentWorkflow = opts.workflow;
    this.dirty = false;
    this.resetHistory();
    if (!opts.keepView || scene.appState.zoom === undefined) this.scrollToContent();
    this.emit();
    this.broadcastScene(true);
    this.scheduleSave();
    this.updateTitle();
  }
  async openFromFile() {
    const [file] = await openFilePicker(".craftboard,.whiteboard,.excalidraw,.json,application/json,image/*");
    if (!file) return;
    if (file.type.startsWith("image/")) return this.insertImageFile(file, this.toScene(this.width / 2, this.height / 2));
    await this.loadFile(file);
  }
  async loadFile(file: File) {
    try {
      const scene = parseScene(await file.text());
      const name = file.name.replace(/\.(craftboard|whiteboard|excalidraw|json)$/i, "");
      this.loadScene(scene, { workflow: null });
      this.pendingName = name;
      this.dialog = null;
      this.showToast(`Opened "${name}". Use Save to keep it as a workflow.`);
    } catch (err: any) {
      this.showToast(err?.message || "Couldn't open that file.");
    }
  }
  sceneData(onlySelected = false): SceneData {
    const els = onlySelected && this.selected().length ? this.selectedWithBoundText() : this.live();
    return serializeScene(els, this.state, this.files);
  }
  async saveToDisk(name?: string) {
    const n = name || this.currentWorkflow?.name || this.pendingName || "Untitled";
    const ok = await saveFileToDisk(JSON.stringify(this.sceneData(), null, 2), n);
    if (ok) this.showToast("Saved to your computer.");
  }
  thumbnail(): string {
    const els = this.live();
    try {
      const c = exportToCanvas(els, this.elements, { background: true, dark: false, scale: 1, padding: 20, viewBackgroundColor: this.state.viewBackgroundColor, files: this.files });
      const sc = Math.min(1, 320 / Math.max(c.width, c.height));
      const t = document.createElement("canvas");
      t.width = Math.max(1, Math.round(c.width * sc));
      t.height = Math.max(1, Math.round(c.height * sc));
      t.getContext("2d")!.drawImage(c, 0, 0, t.width, t.height);
      return t.toDataURL("image/png");
    } catch {
      return "";
    }
  }
  async saveWorkflow(name?: string, asNew = false) {
    this.commitTextEditing();
    const now = Date.now();
    const scene = this.sceneData();
    const existing = !asNew && this.currentWorkflow ? await getWorkflow(this.currentWorkflow.id).catch(() => null) : null;
    const wf: Workflow = {
      id: existing ? existing.id : newWorkflowId(),
      name: (name || existing?.name || this.pendingName || "Untitled workflow").trim() || "Untitled workflow",
      elements: scene.elements,
      appState: scene.appState,
      files: scene.files,
      thumbnail: this.thumbnail(),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };
    await putWorkflow(wf);
    this.currentWorkflow = { id: wf.id, name: wf.name };
    this.dirty = false;
    this.dialog = null;
    await this.refreshWorkflows();
    this.showToast(`Workflow "${wf.name}" saved.`);
    this.scheduleSave();
    this.updateTitle();
  }
  async refreshWorkflows() {
    this.workflows = await listWorkflows();
    this.emit();
  }
  async openWorkflow(id: string) {
    const wf = await getWorkflow(id);
    if (!wf) return this.showToast("That workflow no longer exists.");
    this.loadScene({ type: "craftboard", version: 2, elements: wf.elements, appState: wf.appState, files: wf.files }, { workflow: { id: wf.id, name: wf.name }, keepView: true });
    this.dialog = null;
    this.pendingName = "";
    this.showToast(`Opened "${wf.name}".`);
  }
  async renameWorkflow(id: string, name: string) {
    const wf = await getWorkflow(id);
    if (!wf) return;
    wf.name = name.trim() || wf.name;
    wf.updatedAt = Date.now();
    await putWorkflow(wf);
    if (this.currentWorkflow?.id === id) this.currentWorkflow = { id, name: wf.name };
    await this.refreshWorkflows();
    this.updateTitle();
    this.scheduleSave();
  }
  async duplicateWorkflow(id: string) {
    const wf = await getWorkflow(id);
    if (!wf) return;
    const now = Date.now();
    await putWorkflow({ ...wf, id: newWorkflowId(), name: wf.name + " (copy)", createdAt: now, updatedAt: now });
    await this.refreshWorkflows();
  }
  async removeWorkflow(id: string) {
    await deleteWorkflow(id);
    if (this.currentWorkflow?.id === id) this.currentWorkflow = null;
    await this.refreshWorkflows();
    this.updateTitle();
    this.scheduleSave();
  }
  async exportWorkflow(id: string) {
    const wf = await getWorkflow(id);
    if (!wf) return;
    const data: SceneData = { type: "craftboard", version: 2, elements: wf.elements, appState: wf.appState, files: wf.files };
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `${wf.name}.craftboard`);
  }
  newCanvas() {
    this.loadScene({ type: "craftboard", version: 2, elements: [], appState: { scrollX: 0, scrollY: 0, zoom: 1 }, files: {} }, { workflow: null, keepView: true });
    this.pendingName = "";
    this.dialog = null;
    this.emit();
  }
  updateTitle() {
    document.title = this.currentWorkflow ? `${this.currentWorkflow.name} — CraftBoard` : "CraftBoard";
  }

  exportImage(kind: "png" | "svg" | "clipboard", o: { background: boolean; dark: boolean; scale: number; onlySelected: boolean; name: string }) {
    const els = o.onlySelected && this.selected().length ? this.selectedWithBoundText() : this.live();
    if (!els.length) return this.showToast("Nothing to export — the canvas is empty.");
    const eo = { background: o.background, dark: o.dark, scale: o.scale, padding: 10, viewBackgroundColor: this.state.viewBackgroundColor, files: this.files };
    if (kind === "svg") {
      downloadBlob(new Blob([exportToSvg(els, this.elements, eo)], { type: "image/svg+xml" }), `${o.name || "drawing"}.svg`);
      return;
    }
    const canvas = exportToCanvas(els, this.elements, eo);
    const png = new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("PNG export failed"))), "image/png"));
    if (kind === "png") {
      png.then((blob) => downloadBlob(blob, `${o.name || "drawing"}.png`)).catch(() => this.showToast("Couldn't create the image."));
      return;
    }
    // Hand the clipboard a promise right away: browsers only allow the write during the click.
    const CI = (window as any).ClipboardItem;
    if (!CI || !navigator.clipboard?.write) return this.showToast("Your browser didn't allow copying the image.");
    navigator.clipboard
      .write([new CI({ "image/png": png })])
      .then(() => this.showToast("Copied to clipboard as PNG."))
      .catch(() => this.showToast("Your browser didn't allow copying the image."));
  }
  async copyAs(kind: "png" | "svg") {
    const has = this.selected().length > 0;
    const els = has ? this.selectedWithBoundText() : this.live();
    if (!els.length) return;
    if (kind === "svg") {
      const eo = { background: true, dark: false, scale: 1, padding: 10, viewBackgroundColor: this.state.viewBackgroundColor, files: this.files };
      try {
        await navigator.clipboard.writeText(exportToSvg(els, this.elements, eo));
        this.showToast("Copied to clipboard as SVG.");
      } catch {
        this.showToast("Your browser didn't allow copying.");
      }
      return;
    }
    this.exportImage("clipboard", { background: true, dark: false, scale: 2, onlySelected: has, name: "" });
  }

  // ---------- library ----------
  async loadLibrary() {
    this.library = await loadLibrary();
    this.emit();
  }
  addToLibrary() {
    const sel = this.selectedWithBoundText();
    if (!sel.length) return;
    this.library = [{ id: randomId(), elements: sel.map((e) => ({ ...e })), created: Date.now() }, ...this.library];
    saveLibrary(this.library);
    this.sidebar = "library";
    this.showToast("Added to library.");
  }
  removeLibraryItem(id: string) {
    this.library = this.library.filter((l) => l.id !== id);
    saveLibrary(this.library);
    this.emit();
  }
  insertLibraryItem(id: string) {
    const item = this.library.find((l) => l.id === id);
    if (item) this.pasteElements(item.elements, {}, this.toScene(this.width / 2, this.height / 2));
  }

  // ---------- links / search ----------
  setLink(link: string | null) {
    this.mutateSelected(() => ({ link }));
  }
  setEmbedLink(id: string, link: string) {
    const el = this.getEl(id);
    if (!el) return;
    this.update([{ ...el, link }]);
    this.commit();
  }
  renameFrame(id: string, name: string) {
    const el = this.getEl(id);
    if (!el) return;
    this.update([{ ...el, name }]);
    this.commit();
  }
  search(q: string) {
    this.searchQuery = q;
    const needle = q.trim().toLowerCase();
    this.searchHighlights = needle
      ? this.live()
          .filter((e) => (e.type === "text" && e.text?.toLowerCase().includes(needle)) || (e.type === "frame" && e.name?.toLowerCase().includes(needle)))
          .map((e) => e.id)
      : [];
    this.emit();
  }
  focusElement(id: string) {
    const el = this.getEl(id);
    if (!el) return;
    const b = getElementBounds(el);
    const z = Math.max(this.state.zoom, 1);
    this.set({ zoom: z, scrollX: this.width / 2 / z - (b[0] + b[2]) / 2, scrollY: this.height / 2 / z - (b[1] + b[3]) / 2, selectedIds: el.containerId ? { [el.containerId]: true } : { [id]: true } });
  }

  // ---------- flowchart (Ctrl + arrow keys) ----------
  private inDirection(src: El, n: El, dir: "up" | "down" | "left" | "right") {
    const scx = src.x + src.width / 2, scy = src.y + src.height / 2;
    const ncx = n.x + n.width / 2, ncy = n.y + n.height / 2;
    const dx = ncx - scx, dy = ncy - scy;
    if (dir === "right") return dx > 0 && dx >= Math.abs(dy) * 0.5;
    if (dir === "left") return dx < 0 && -dx >= Math.abs(dy) * 0.5;
    if (dir === "down") return dy > 0 && dy >= Math.abs(dx) * 0.5;
    return dy < 0 && -dy >= Math.abs(dx) * 0.5;
  }
  private linkedNodes(src: El): { node: El; outgoing: boolean }[] {
    const out: { node: El; outgoing: boolean }[] = [];
    for (const a of this.live()) {
      if (a.type !== "arrow") continue;
      const from = a.startBinding?.elementId, to = a.endBinding?.elementId;
      if (from === src.id && to) {
        const n = this.getEl(to);
        if (n && !n.isDeleted) out.push({ node: n, outgoing: true });
      } else if (to === src.id && from) {
        const n = this.getEl(from);
        if (n && !n.isDeleted) out.push({ node: n, outgoing: false });
      }
    }
    return out;
  }
  /** Shapes added with Ctrl + arrow that wait for Enter (confirm) or Escape (cancel). */
  pendingFlow: { sourceId: string; dir: "up" | "down" | "left" | "right"; ids: string[]; nodeIds: string[] } | null = null;
  isPending(id: string) {
    return !!this.pendingFlow && this.pendingFlow.ids.includes(id);
  }
  cancelPendingFlow() {
    const p = this.pendingFlow;
    if (!p) return;
    this.pendingFlow = null;
    const ids = new Set(p.ids);
    this.elements = this.elements.filter((e) => !ids.has(e.id));
    this.state = { ...this.state, selectedIds: this.getEl(p.sourceId) ? { [p.sourceId]: true } : {} };
    this.emit();
  }
  confirmPendingFlow() {
    const p = this.pendingFlow;
    if (!p) return;
    this.pendingFlow = null;
    const last = p.nodeIds[p.nodeIds.length - 1];
    this.state = { ...this.state, selectedIds: last ? { [last]: true } : {}, tool: "selection" };
    this.setElements([...this.elements]);
    this.commit();
    if (last) this.scrollIntoView(last);
  }
  private scrollIntoView(id: string) {
    const n = this.getEl(id);
    if (!n) return;
    const z = this.state.zoom;
    const [x1, y1] = this.toScreen(n.x, n.y);
    const [x2, y2] = this.toScreen(n.x + n.width, n.y + n.height);
    if (x1 < 20 || y1 < 80 || x2 > this.width - 20 || y2 > this.height - 80) {
      this.set({ scrollX: this.width / 2 / z - (n.x + n.width / 2), scrollY: this.height / 2 / z - (n.y + n.height / 2) });
    }
  }
  /** Ctrl + arrow: preview a linked copy of the selected shape on that side (confirmed with Enter). */
  createFlowchartNode(dir: "up" | "down" | "left" | "right") {
    if (this.state.viewMode) return;
    let src: El | undefined;
    if (this.pendingFlow) {
      src = this.getEl(this.pendingFlow.sourceId);
      // a new direction replaces the previewed shapes; the same direction adds one more
      if (this.pendingFlow.dir !== dir) {
        const keep = this.pendingFlow.sourceId;
        this.cancelPendingFlow();
        this.state = { ...this.state, selectedIds: { [keep]: true } };
      }
    }
    if (!src || src.isDeleted) {
      const sel = this.selected().filter((e) => !e.containerId);
      if (sel.length !== 1 || !["rectangle", "diamond", "ellipse"].includes(sel[0].type)) return;
      src = sel[0];
    }
    const s0 = src;
    const GAP = 100, SIB = 40;
    const horizontal = dir === "left" || dir === "right";
    const w = s0.width, h = s0.height;
    const existing = this.linkedNodes(s0).filter((l) => l.outgoing && this.inDirection(s0, l.node, dir)).length;
    const baseX = dir === "right" ? s0.x + w + GAP : dir === "left" ? s0.x - GAP - w : s0.x;
    const baseY = dir === "down" ? s0.y + h + GAP : dir === "up" ? s0.y - GAP - h : s0.y;
    const blockers = this.live().filter((e) => e.type !== "arrow" && e.type !== "line" && !e.containerId && e.id !== s0.id);
    let x = baseX, y = baseY;
    for (let i = existing; i < existing + 40; i++) {
      const k = i === 0 ? 0 : Math.ceil(i / 2) * (i % 2 === 1 ? 1 : -1);
      x = horizontal ? baseX : baseX + k * (w + SIB);
      y = horizontal ? baseY + k * (h + SIB) : baseY;
      const box: Bounds = [x - 10, y - 10, x + w + 10, y + h + 10];
      if (!blockers.some((b) => boundsIntersect(box, getElementBounds(b)))) break;
    }
    const node = newElement(s0.type, x, y, this.state, {
      width: w,
      height: h,
      strokeColor: s0.strokeColor,
      backgroundColor: s0.backgroundColor,
      fillStyle: s0.fillStyle,
      strokeWidth: s0.strokeWidth,
      strokeStyle: s0.strokeStyle,
      roughness: s0.roughness,
      opacity: s0.opacity,
      roundness: s0.roundness,
      frameId: s0.frameId,
    });
    const OFF = 4;
    const edge = (el: El, d: string): Point =>
      d === "right" ? [el.x + el.width + OFF, el.y + el.height / 2]
      : d === "left" ? [el.x - OFF, el.y + el.height / 2]
      : d === "down" ? [el.x + el.width / 2, el.y + el.height + OFF]
      : [el.x + el.width / 2, el.y - OFF];
    const opposite = { right: "left", left: "right", up: "down", down: "up" }[dir];
    const start = edge(s0, dir), end = edge(node, opposite);
    let arrow = newElement("arrow", start[0], start[1], this.state, {
      strokeColor: s0.strokeColor === "transparent" ? "#1e1e1e" : s0.strokeColor,
      strokeWidth: s0.strokeWidth,
      strokeStyle: "solid",
      roughness: s0.roughness,
      opacity: s0.opacity,
      backgroundColor: "transparent",
      roundness: false,
    });
    arrow = normalizeLinear({
      ...arrow,
      arrowType: "elbow",
      elbowAxis: horizontal ? "x" : "y",
      startArrowhead: null,
      endArrowhead: "arrow",
      points: [[0, 0], [end[0] - start[0], end[1] - start[1]]],
    });
    arrow.startBinding = this.makeBinding(s0, start[0], start[1]);
    arrow.endBinding = this.makeBinding(node, end[0], end[1]);
    const p = this.pendingFlow || { sourceId: s0.id, dir, ids: [], nodeIds: [] };
    p.dir = dir;
    p.ids.push(node.id, arrow.id);
    p.nodeIds.push(node.id);
    this.pendingFlow = p;
    // the source stays selected until Enter confirms
    this.state = { ...this.state, selectedIds: { [s0.id]: true }, tool: "selection" };
    this.elements = [...this.elements, node, arrow];
    this.emit();
    this.scrollIntoView(node.id);
  }
  /** Alt + arrow: move the selection to the linked shape on that side. */
  navigateFlowchart(dir: "up" | "down" | "left" | "right") {
    const sel = this.selected().filter((e) => !e.containerId);
    if (sel.length !== 1) return;
    const src = sel[0];
    const cands = this.linkedNodes(src).map((l) => l.node).filter((n) => this.inDirection(src, n, dir));
    if (!cands.length) return;
    const scx = src.x + src.width / 2, scy = src.y + src.height / 2;
    cands.sort((a, b) => Math.hypot(a.x + a.width / 2 - scx, a.y + a.height / 2 - scy) - Math.hypot(b.x + b.width / 2 - scx, b.y + b.height / 2 - scy));
    const n = cands[0];
    this.set({ selectedIds: { [n.id]: true } });
    const [x1, y1] = this.toScreen(n.x, n.y);
    const [x2, y2] = this.toScreen(n.x + n.width, n.y + n.height);
    if (x1 < 20 || y1 < 80 || x2 > this.width - 20 || y2 > this.height - 80) {
      const z = this.state.zoom;
      this.set({ scrollX: this.width / 2 / z - (n.x + n.width / 2), scrollY: this.height / 2 / z - (n.y + n.height / 2) });
    }
  }

  // ---------- keyboard ----------
  onKeyDown(e: KeyboardEvent) {
    if (isTyping(e.target, e.key)) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    const s = this.state;
    if (e.key === " " && !this.spaceDown) {
      this.spaceDown = true;
      if (this.interactiveCanvas) this.interactiveCanvas.style.cursor = "grab";
      e.preventDefault();
      return;
    }
    if (this.pendingFlow && !(ctrl && e.key.startsWith("Arrow"))) {
      if (e.key === "Enter") return prevent(e, () => this.confirmPendingFlow());
      if (e.key === "Escape") return prevent(e, () => this.cancelPendingFlow());
      if (!["Control", "Meta", "Shift", "Alt"].includes(e.key)) this.cancelPendingFlow();
    }
    if (e.key === "Escape") {
      if (this.dialog || this.menu || this.contextMenu) return this.setUI({ dialog: null, menu: null, contextMenu: null });
      if (this.multiPoint) return this.finishMultiPoint();
      if (this.drag) return this.cancelDrag();
      if (this.sidebar === "find") return this.setUI({ sidebar: null });
      if (s.editingGroupId) return this.set({ editingGroupId: null, selectedIds: {} });
      if (Object.keys(s.selectedIds).length) return this.set({ selectedIds: {} });
      if (s.tool !== "selection") return this.setTool("selection");
      return;
    }
    if (this.dialog) return;
    if (s.viewMode && this.isEditingKey(e, ctrl, k)) return;
    if (e.key === "Enter" && !ctrl) {
      if (this.multiPoint) return this.finishMultiPoint();
      const sel = this.selected();
      if (sel.length === 1 && (sel[0].type === "text" || isContainer(sel[0]))) {
        e.preventDefault();
        return sel[0].type === "text" ? this.startTextEditing(sel[0].id, false) : this.editContainerText(sel[0]);
      }
      return;
    }
    if (ctrl) {
      if (k === "z" && !e.shiftKey) return prevent(e, () => this.undo());
      if ((k === "z" && e.shiftKey) || k === "y") return prevent(e, () => this.redo());
      if (k === "a") return prevent(e, () => this.selectAll());
      if (k === "d") return prevent(e, () => this.duplicateSelected());
      if (k === "c" && e.altKey) return prevent(e, () => this.copyStyles());
      if (k === "v" && e.altKey) return prevent(e, () => this.pasteStyles());
      if (k === "c" && e.shiftKey) return prevent(e, () => this.copyAs("png"));
      if (k === "c") return void this.copy(false);
      if (k === "x") return void this.copy(true);
      if (k === "g" && e.shiftKey) return prevent(e, () => this.ungroup());
      if (k === "g") return prevent(e, () => this.group());
      if (k === "o") return prevent(e, () => this.openDialog("open"));
      if (k === "s" && e.shiftKey) return prevent(e, () => this.openDialog("save", { asNew: true }));
      if (k === "s") return prevent(e, () => (this.currentWorkflow ? this.saveWorkflow() : this.openDialog("save")));
      if (k === "e" && e.shiftKey) return prevent(e, () => this.openDialog("export"));
      if (k === "/" || e.code === "Slash") return prevent(e, () => this.openDialog("command"));
      if (k === "f") return prevent(e, () => this.setUI({ sidebar: "find" }));
      if (k === "k") return prevent(e, () => this.selected().length && this.openDialog("link"));
      if (k === "'" || e.code === "Quote") return prevent(e, () => this.set({ gridMode: !s.gridMode }));
      if (k === "l" && e.shiftKey) return prevent(e, () => this.toggleLock());
      if (k === "=" || k === "+") return prevent(e, () => this.zoomIn());
      if (k === "-") return prevent(e, () => this.zoomOut());
      if (k === "0") return prevent(e, () => this.resetZoom());
      if (e.key.startsWith("Arrow") && !e.shiftKey && !e.altKey) {
        const dir = e.key.slice(5).toLowerCase() as "up" | "down" | "left" | "right";
        return prevent(e, () => this.createFlowchartNode(dir));
      }
      if (e.code === "BracketRight") return prevent(e, () => this.reorder(e.shiftKey ? "front" : "forward"));
      if (e.code === "BracketLeft") return prevent(e, () => this.reorder(e.shiftKey ? "back" : "backward"));
      if (e.shiftKey && (e.code === "Period" || e.code === "Comma")) {
        return prevent(e, () => {
          const up = e.code === "Period";
          const t = this.selected().find((q) => q.type === "text") || (this.selected()[0]?.boundTextId ? this.getEl(this.selected()[0].boundTextId!) : null);
          const cur = t?.fontSize || s.fontSize;
          this.changeProp("fontSize", Math.max(4, Math.round(cur * (up ? 1.1 : 0.9))));
        });
      }
      return;
    }
    if (e.altKey) {
      if (e.key.startsWith("Arrow")) {
        const dir = e.key.slice(5).toLowerCase() as "up" | "down" | "left" | "right";
        return prevent(e, () => this.navigateFlowchart(dir));
      }
      if (e.code === "KeyZ") return prevent(e, () => this.set({ zenMode: !s.zenMode }));
      if (e.code === "KeyR") return prevent(e, () => this.set({ viewMode: !s.viewMode }));
      if (e.code === "Slash") return prevent(e, () => this.set({ showStats: !s.showStats }));
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") return prevent(e, () => this.deleteSelected());
    if (e.key.startsWith("Arrow")) {
      const step = (e.shiftKey ? 5 : 1) * (s.gridMode ? GRID_SIZE : 1);
      const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
      const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      if (this.selected().length) return prevent(e, () => this.nudge(dx, dy));
      return;
    }
    if (e.shiftKey) {
      if (e.code === "Digit1") return prevent(e, () => this.zoomToFit());
      if (e.code === "Digit2") return prevent(e, () => this.zoomToSelection());
      if (e.code === "Digit0") return prevent(e, () => this.resetZoom());
      if (k === "h") return prevent(e, () => this.flip("x"));
      if (k === "v") return prevent(e, () => this.flip("y"));
      if (k === "x") return prevent(e, () => this.toggleDrawToShape());
    }
    if (e.key === "?") return this.openDialog("help");
    if (s.viewMode && !["h", "k"].includes(k)) return;
    const map: Record<string, ToolType> = {
      h: "hand", v: "selection", "1": "selection", r: "rectangle", "2": "rectangle", d: "diamond", "3": "diamond", o: "ellipse", "4": "ellipse",
      a: "arrow", "5": "arrow", l: "line", "6": "line", p: "freedraw", "7": "freedraw", t: "text", "8": "text", "9": "image", e: "eraser", "0": "eraser",
      f: "frame", k: "laser", b: "bucket", n: "sticky",
    };
    if (!e.shiftKey && map[k]) return prevent(e, () => this.setTool(map[k]));
    if (k === "q") return this.set({ toolLocked: !s.toolLocked });
  }
  /** Keys that change the drawing. View mode is read-only, so these are ignored there. */
  private isEditingKey(e: KeyboardEvent, ctrl: boolean, k: string) {
    if (ctrl) {
      if (e.key.startsWith("Arrow")) return true; // add linked shape
      if (e.shiftKey && (e.code === "Period" || e.code === "Comma")) return true; // font size
      const viewing = ["=", "+", "-", "0", "f", "/", "'", "c", "o", "s", "e"];
      if (k === "c" && e.altKey) return false; // copy styles
      return !(viewing.includes(k) || e.code === "Slash" || e.code === "Quote");
    }
    if (e.altKey) return false; // zen / view mode / stats / jump between linked shapes
    if (["Enter", "Delete", "Backspace"].includes(e.key) || e.key.startsWith("Arrow")) return true;
    if (e.shiftKey && ["h", "v", "x"].includes(k)) return true; // flip, draw to shape
    return false;
  }
  toggleDrawToShape() {
    const on = !this.drawToShape;
    if (on) this.setTool("freedraw");
    this.drawToShape = on;
    this.showToast(on ? "Draw to shape is on: rough strokes turn into neat shapes." : "Draw to shape is off.");
  }
  onKeyUp(e: KeyboardEvent) {
    if (e.key === " ") {
      this.spaceDown = false;
      if (this.interactiveCanvas) this.interactiveCanvas.style.cursor = "";
    }
  }
  openDialog(d: DialogName, data: any = null) {
    this.commitTextEditing();
    this.dialog = d;
    this.dialogData = data;
    this.menu = null;
    this.contextMenu = null;
    if (d === "open") this.refreshWorkflows();
    this.emit();
  }

  // ---------- persistence ----------
  scheduleSave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.persist(), 400);
  }
  persist() {
    const live = this.live().filter((e) => !this.isPending(e.id));
    kvSet("current", {
      elements: live,
      appState: { ...pickAppState(this.state), theme: this.state.theme, toolLocked: this.state.toolLocked },
      files: usedFiles(live, this.files),
      workflow: this.currentWorkflow,
      dirty: this.dirty,
      pendingName: this.pendingName,
    });
  }
  async restore() {
    const fromHash = await sceneFromHash();
    const saved = await kvGet<any>("current");
    if (saved?.appState?.theme) this.state = { ...this.state, theme: saved.appState.theme };
    if (fromHash) {
      this.loadScene(fromHash, { workflow: null });
      history.replaceState(null, "", location.pathname);
      this.showToast("Opened the drawing from the shared link.");
    } else if (saved && Array.isArray(saved.elements)) {
      this.elements = saved.elements;
      this.files = saved.files || {};
      this.state = { ...this.state, ...saved.appState, selectedIds: {} };
      this.currentWorkflow = saved.workflow || null;
      this.dirty = !!saved.dirty;
      this.pendingName = saved.pendingName || "";
      this.resetHistory();
    }
    await this.loadLibrary();
    await this.refreshWorkflows();
    this.updateTitle();
    const room = location.hash.match(/#room=([\w-]+)/);
    if (room) this.joinRoom(room[1]);
    this.emit();
  }

  // ---------- live collaboration (between tabs and windows of this browser) ----------
  startRoom() {
    const id = randomId();
    this.joinRoom(id);
    history.replaceState(null, "", `${location.pathname}#room=${id}`);
  }
  roomLink() {
    return this.room ? `${location.origin}${location.pathname}#room=${this.room.id}` : "";
  }
  joinRoom(id: string) {
    if (this.room) this.leaveRoom();
    if (typeof BroadcastChannel === "undefined") return this.showToast("This browser can't share between tabs.");
    const colors = ["#e03131", "#2f9e44", "#1971c2", "#f08c00", "#9c36b5", "#0c8599"];
    const me = randomId();
    const channel = new BroadcastChannel(`craftboard-room-${id}`);
    const name = localStorage.getItem("wb-username") || `Guest ${Math.floor(Math.random() * 900 + 100)}`;
    this.room = { id, channel, name, color: colors[Math.floor(Math.random() * colors.length)], me };
    channel.onmessage = (ev) => this.onRoomMessage(ev.data);
    channel.postMessage({ type: "hello", from: me });
    this.emit();
  }
  leaveRoom() {
    if (!this.room) return;
    this.room.channel.postMessage({ type: "bye", from: this.room.me });
    this.room.channel.close();
    this.room = null;
    this.collaborators = {};
    history.replaceState(null, "", location.pathname);
    this.emit();
  }
  /** Tell the other tabs we are gone (tab closed or reloaded) without leaving the session here. */
  announceLeave() {
    this.room?.channel.postMessage({ type: "bye", from: this.room.me });
  }
  setRoomName(name: string) {
    if (!this.room) return;
    this.room.name = name;
    localStorage.setItem("wb-username", name);
    this.emit();
  }
  private onRoomMessage(m: any) {
    if (!this.room || m.from === this.room.me) return;
    if (m.type === "hello") {
      this.room.channel.postMessage({ type: "scene", from: this.room.me, elements: this.elements, files: this.files });
      return;
    }
    if (m.type === "bye") {
      delete this.collaborators[m.from];
      this.emit();
      return;
    }
    if (m.type === "cursor") {
      this.collaborators[m.from] = { x: m.x, y: m.y, name: m.name, color: m.color, t: Date.now() };
      this.emit();
      return;
    }
    if (m.type === "scene") {
      Object.assign(this.files, m.files || {});
      const local = this.elementMap();
      const merged = new Map<string, El>();
      const order: string[] = [];
      for (const e of m.elements as El[]) {
        const l = local.get(e.id);
        let pick = !l || e.version > l.version ? e : l;
        if (this.editingText && l && l.id === this.editingText.id) pick = l;
        merged.set(e.id, pick);
        order.push(e.id);
      }
      for (const l of this.elements)
        if (!merged.has(l.id)) {
          merged.set(l.id, l);
          order.push(l.id);
        }
      this.elements = order.map((id) => merged.get(id)!);
      this.committed = this.elements;
      this.emit();
      this.scheduleSave();
    }
  }
  private broadcastTimer: any = 0;
  broadcastScene(immediate = false) {
    if (!this.room) return;
    clearTimeout(this.broadcastTimer);
    const send = () => this.room?.channel.postMessage({ type: "scene", from: this.room.me, elements: this.elements, files: this.files });
    if (immediate) send();
    else this.broadcastTimer = setTimeout(send, 50);
  }
  private lastCursor = 0;
  broadcastCursor(x: number, y: number) {
    if (!this.room) return;
    const now = Date.now();
    if (now - this.lastCursor < 40) return;
    this.lastCursor = now;
    this.room.channel.postMessage({ type: "cursor", from: this.room.me, x, y, name: this.room.name, color: this.room.color });
  }

  // ---------- stats ----------
  setElementGeometry(id: string, p: Partial<Pick<El, "x" | "y" | "width" | "height" | "angle">>) {
    const el = this.getEl(id);
    if (!el) return;
    const u: El = { ...el, ...p };
    if (el.points && (p.width !== undefined || p.height !== undefined)) {
      const sx = el.width ? u.width / el.width : 1, sy = el.height ? u.height / el.height : 1;
      u.points = el.points.map((q) => [q[0] * sx, q[1] * sy] as Point);
    }
    if (el.type === "text" && p.height !== undefined && el.height) {
      u.fontSize = (el.fontSize || 20) * (u.height / el.height);
    }
    this.update([u]);
    this.afterTransform([id]);
    this.commit();
  }
}

function prevent(e: KeyboardEvent, fn: () => void) {
  e.preventDefault();
  fn();
}
export function clampZoom(z: number) {
  return Math.max(0.1, Math.min(30, z));
}
function normalizeAngle(a: number) {
  const t = Math.PI * 2;
  return ((a % t) + t) % t;
}
function snapAngle(x0: number, y0: number, x: number, y: number): Point {
  const ang = Math.atan2(y - y0, x - x0);
  const step = Math.PI / 12;
  const s = Math.round(ang / step) * step;
  const d = Math.hypot(x - x0, y - y0);
  return [x0 + Math.cos(s) * d, y0 + Math.sin(s) * d];
}

export const editor = new Editor();
// Development builds only: lets automated tests inspect the editor. Removed from production builds.
if ((import.meta as any).env?.DEV) (window as any).__craftboardEditor = editor;
