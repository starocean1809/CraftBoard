import React, { useMemo } from "react";
import { Icons } from "./icons";
import { useEditor } from "./hooks";
import { exportToSvg } from "../editor/renderer";
import { WorkflowList } from "./Dialogs";
import type { LibraryItem } from "../editor/types";

function LibraryThumb({ item }: { item: LibraryItem }) {
  const ed = useEditor();
  const src = useMemo(() => {
    try {
      const svg = exportToSvg(item.elements, item.elements, { background: false, dark: false, scale: 1, padding: 6, viewBackgroundColor: "#fff", files: ed.files });
      return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    } catch {
      return "";
    }
  }, [item, ed.files]);
  return <img src={src} alt="" draggable={false} />;
}

export function Sidebar() {
  const ed = useEditor();
  const tab = ed.sidebar;
  if (!tab) return null;
  const close = () => ed.setUI({ sidebar: null });
  return (
    <aside className="sidebar island" onPointerDown={(e) => e.stopPropagation()}>
      <div className="sidebar__header">
        <div className="sidebar__tabs" role="tablist">
          <button role="tab" aria-selected={tab === "library"} className={tab === "library" ? "active" : ""} onClick={() => ed.setUI({ sidebar: "library" })}>
            Library
          </button>
          <button role="tab" aria-selected={tab === "workflows"} className={tab === "workflows" ? "active" : ""} onClick={() => ed.setUI({ sidebar: "workflows" })}>
            Workflows
          </button>
          <button role="tab" aria-selected={tab === "find"} className={tab === "find" ? "active" : ""} onClick={() => ed.setUI({ sidebar: "find" })}>
            Search
          </button>
        </div>
        <button className="icon-button" aria-label="Close" onClick={close}>
          <Icons.close size={18} />
        </button>
      </div>
      <div className="sidebar__body">
        {tab === "library" && (
          <>
            <button className="button button--primary sidebar__add" disabled={!ed.selected().length} onClick={() => ed.addToLibrary()}>
              <Icons.plus size={16} /> Add selection to library
            </button>
            {!ed.library.length ? (
              <div className="sidebar__empty">
                <Icons.library size={28} />
                <p>No items added yet...</p>
                <p className="muted">Select items on canvas to add them here, then click an item to put a copy back on the canvas.</p>
              </div>
            ) : (
              <div className="library-grid">
                {ed.library.map((item) => (
                  <div key={item.id} className="library-item">
                    <button className="library-item__thumb" title="Add to canvas" onClick={() => ed.insertLibraryItem(item.id)}>
                      <LibraryThumb item={item} />
                    </button>
                    <button className="library-item__remove" aria-label="Remove from library" onClick={() => ed.removeLibraryItem(item.id)}>
                      <Icons.close size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {tab === "workflows" && (
          <>
            <div className="sidebar__row">
              <button className="button button--primary" onClick={() => (ed.currentWorkflow ? ed.saveWorkflow() : ed.openDialog("save"))} disabled={!ed.live().length}>
                <Icons.save size={16} /> {ed.currentWorkflow ? "Save changes" : "Save current"}
              </button>
              <button className="button" onClick={() => ed.openFromFile()}>
                <Icons.folder size={16} /> Open file
              </button>
            </div>
            {ed.currentWorkflow && (
              <p className="muted sidebar__current">
                Editing <b>{ed.currentWorkflow.name}</b>
                {ed.dirty ? " · unsaved changes" : " · saved"}
              </p>
            )}
            <WorkflowList compact />
          </>
        )}
        {tab === "find" && <FindPanel />}
      </div>
    </aside>
  );
}

function FindPanel() {
  const ed = useEditor();
  const results = ed.searchHighlights.map((id) => ed.getEl(id)).filter(Boolean);
  return (
    <div className="find-panel">
      <div className="find-panel__input">
        <Icons.search size={16} />
        <input autoFocus placeholder="Find text on canvas..." value={ed.searchQuery} onChange={(e) => ed.search(e.target.value)} />
      </div>
      {ed.searchQuery.trim() && (
        <div className="muted find-panel__count">
          {results.length} result{results.length === 1 ? "" : "s"}
        </div>
      )}
      <div className="find-panel__list">
        {results.map((el) => (
          <button key={el!.id} className="find-panel__item" onClick={() => ed.focusElement(el!.id)}>
            {el!.type === "frame" ? <Icons.frame size={14} /> : <Icons.text size={14} />}
            <span>{(el!.type === "frame" ? el!.name : el!.text)?.slice(0, 80)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
