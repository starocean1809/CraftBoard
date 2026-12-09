import type { AppState, El, FileData, LibraryItem, SceneData, Workflow } from "./types";
import { PERSISTED_APP_KEYS, randomId } from "./constants";

const DB_NAME = "whiteboard-db";
const DB_VERSION = 1;
let dbPromise: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains("kv")) d.createObjectStore("kv");
        if (!d.objectStoreNames.contains("workflows")) d.createObjectStore("workflows", { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const t = d.transaction(store, mode);
        const r = fn(t.objectStore(store));
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      }),
  );
}

export const kvGet = <T = any>(key: string) => tx<T>("kv", "readonly", (s) => s.get(key) as IDBRequest<T>).catch(() => undefined as T);
export const kvSet = (key: string, value: any) => tx("kv", "readwrite", (s) => s.put(value, key)).catch(() => undefined);

export async function listWorkflows(): Promise<Workflow[]> {
  try {
    const all = await tx<Workflow[]>("workflows", "readonly", (s) => s.getAll() as IDBRequest<Workflow[]>);
    return all.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}
export const getWorkflow = (id: string) => tx<Workflow>("workflows", "readonly", (s) => s.get(id) as IDBRequest<Workflow>);
export const putWorkflow = (w: Workflow) => tx("workflows", "readwrite", (s) => s.put(w));
export const deleteWorkflow = (id: string) => tx("workflows", "readwrite", (s) => s.delete(id));

export function pickAppState(s: AppState): Partial<AppState> {
  const out: any = {};
  for (const k of PERSISTED_APP_KEYS) out[k] = s[k];
  return out;
}

export function usedFiles(elements: El[], files: Record<string, FileData>) {
  const out: Record<string, FileData> = {};
  for (const el of elements) if (el.type === "image" && el.fileId && files[el.fileId] && !el.isDeleted) out[el.fileId] = files[el.fileId];
  return out;
}

export function serializeScene(elements: El[], appState: AppState, files: Record<string, FileData>): SceneData {
  const live = elements.filter((e) => !e.isDeleted);
  return { type: "craftboard", version: 2, elements: live, appState: pickAppState(appState), files: usedFiles(live, files) };
}

/** Accepts our own format and the common open whiteboard JSON format (type "excalidraw"). */
export function parseScene(text: string): SceneData {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.elements)) throw new Error("This file doesn't contain a drawing.");
  const elements: El[] = data.elements
    .filter((e: any) => e && !e.isDeleted && e.type)
    .map((e: any) => normalizeImported(e));
  const files: Record<string, FileData> = {};
  if (data.files) for (const k in data.files) {
    const f = data.files[k];
    files[k] = { id: f.id || k, dataURL: f.dataURL, mimeType: f.mimeType || "image/png" };
  }
  const app: any = {};
  if (data.appState) {
    for (const k of PERSISTED_APP_KEYS) if (data.appState[k] !== undefined) app[k] = data.appState[k];
    if (data.appState.viewBackgroundColor) app.viewBackgroundColor = data.appState.viewBackgroundColor;
    if (typeof data.appState.zoom === "object" && data.appState.zoom?.value) app.zoom = data.appState.zoom.value;
    if (typeof app.roundness !== "boolean") delete app.roundness;
  }
  return { type: "craftboard", version: 2, elements, appState: app, files };
}

function normalizeImported(e: any): El {
  const el: any = { ...e };
  el.angle = el.angle || 0;
  el.groupIds = el.groupIds || [];
  el.frameId = el.frameId ?? null;
  el.locked = !!el.locked;
  el.link = el.link ?? null;
  el.opacity = el.opacity ?? 100;
  el.roughness = el.roughness ?? 1;
  el.strokeWidth = el.strokeWidth ?? 2;
  el.strokeStyle = el.strokeStyle || "solid";
  el.fillStyle = el.fillStyle || "solid";
  el.strokeColor = el.strokeColor || "#1e1e1e";
  el.backgroundColor = el.backgroundColor || "transparent";
  el.seed = el.seed || Math.floor(Math.random() * 2 ** 31);
  el.version = el.version || 1;
  if (typeof el.roundness !== "boolean") el.roundness = !!el.roundness;
  if (el.type === "magicframe") el.type = "frame";
  if (el.type === "iframe") el.type = "embeddable";
  if (el.type === "arrow" || el.type === "line") {
    if (!el.arrowType) el.arrowType = el.elbowed ? "elbow" : el.roundness ? "round" : "sharp";
    if (el.startBinding && el.startBinding.fx === undefined) el.startBinding = null;
    if (el.endBinding && el.endBinding.fx === undefined) el.endBinding = null;
    el.startArrowhead = el.startArrowhead ?? null;
    el.endArrowhead = el.endArrowhead ?? null;
  }
  if (el.type === "text") {
    el.fontSize = el.fontSize || 20;
    el.fontFamily = [1, 2, 3, 4, 5, 6, 7].includes(el.fontFamily) ? el.fontFamily : 1;
    el.textAlign = el.textAlign || "left";
    el.text = el.originalText ?? el.text ?? "";
  }
  if (Array.isArray(el.boundElements)) {
    const t = el.boundElements.find((b: any) => b.type === "text");
    if (t) el.boundTextId = t.id;
  }
  delete el.boundElements;
  return el as El;
}

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function saveFileToDisk(json: string, name: string) {
  const w = window as any;
  if (w.showSaveFilePicker) {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName: `${name}.craftboard`,
        types: [{ description: "CraftBoard drawing", accept: { "application/json": [".craftboard", ".whiteboard", ".excalidraw", ".json"] } }],
      });
      const wr = await handle.createWritable();
      await wr.write(json);
      await wr.close();
      return true;
    } catch (e: any) {
      if (e?.name === "AbortError") return false;
    }
  }
  downloadBlob(new Blob([json], { type: "application/json" }), `${name}.craftboard`);
  return true;
}

export function openFilePicker(accept: string, multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files || []));
    input.click();
  });
}

export function fileToDataURL(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

export async function loadLibrary(): Promise<LibraryItem[]> {
  return (await kvGet<LibraryItem[]>("library")) || [];
}
export const saveLibrary = (items: LibraryItem[]) => kvSet("library", items);

export const newWorkflowId = () => "wf_" + randomId();

// ---- share links (scene inside the URL) ----
async function compress(text: string): Promise<string> {
  const CS = (window as any).CompressionStream;
  let bytes: Uint8Array;
  if (CS) {
    const stream = new Blob([text]).stream().pipeThrough(new CS("deflate"));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  } else bytes = new TextEncoder().encode(text);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return (CS ? "z" : "p") + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function decompress(s: string): Promise<string> {
  const mode = s[0];
  const b64 = s.slice(1).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  if (mode === "z") {
    const DS = (window as any).DecompressionStream;
    const stream = new Blob([bytes]).stream().pipeThrough(new DS("deflate"));
    return await new Response(stream).text();
  }
  return new TextDecoder().decode(bytes);
}
export async function sceneToLink(scene: SceneData) {
  const enc = await compress(JSON.stringify(scene));
  return `${location.origin}${location.pathname}#json=${enc}`;
}
export async function sceneFromHash(): Promise<SceneData | null> {
  const m = location.hash.match(/#json=([^&]+)/);
  if (!m) return null;
  try {
    return parseScene(await decompress(m[1]));
  } catch {
    return null;
  }
}
