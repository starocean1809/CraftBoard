import { useEffect, useState, useSyncExternalStore } from "react";
import { editor } from "../editor/editor";

export function useEditor() {
  useSyncExternalStore(editor.subscribe, editor.getSnapshot);
  return editor;
}

export function useViewport() {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return { ...size, isMobile: size.w <= 600, compact: size.w < 1024 };
}

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const CTRL = isMac ? "Cmd" : "Ctrl";
export const kb = (s: string) => s.replace(/Ctrl/g, CTRL);
