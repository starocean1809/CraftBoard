import React from "react";
import type { ToolType } from "../editor/types";
import { Icons } from "./icons";
import { useEditor } from "./hooks";
import { MoreToolsMenu } from "./Menus";

type ToolDef = { tool: ToolType; icon: keyof typeof Icons; checkedIcon?: keyof typeof Icons; key?: string; title: string };

export const SHAPE_TOOLS: ToolDef[] = [
  { tool: "selection", icon: "pointer", checkedIcon: "pointerFilled", key: "V", title: "Selection — V or 1" },
  { tool: "rectangle", icon: "rectangle", checkedIcon: "rectangleFilled", key: "R", title: "Rectangle — R or 2" },
  { tool: "diamond", icon: "diamond", checkedIcon: "diamondFilled", key: "D", title: "Diamond — D or 3" },
  { tool: "ellipse", icon: "ellipse", checkedIcon: "ellipseFilled", key: "O", title: "Ellipse — O or 4" },
  { tool: "arrow", icon: "arrow", key: "A", title: "Arrow — A or 5" },
  { tool: "line", icon: "line", key: "L", title: "Line — L or 6" },
  { tool: "freedraw", icon: "pencil", key: "P", title: "Draw — P or 7" },
  { tool: "text", icon: "text", key: "T", title: "Text — T or 8" },
  { tool: "sticky", icon: "note", key: "N", title: "Sticky note — N" },
  { tool: "eraser", icon: "eraser", key: "E", title: "Eraser — E or 0" },
];

function ToolButton({ def, active, onClick, showKey = true }: { def: ToolDef; active: boolean; onClick: () => void; showKey?: boolean }) {
  const I = Icons[(active && def.checkedIcon) || def.icon];
  return (
    <button
      type="button"
      className={"ToolIcon" + (active ? " ToolIcon--checked" : "")}
      title={def.title}
      aria-label={def.title}
      aria-pressed={active}
      data-testid={`toolbar-${def.tool}`}
      onClick={onClick}
    >
      <I size={16} />
      {showKey && def.key && <span className="ToolIcon__keybinding">{def.key}</span>}
    </button>
  );
}

export function DesktopToolbar() {
  const ed = useEditor();
  const s = ed.state;
  const moreActive = ["frame", "embeddable", "laser", "bucket", "lasso"].includes(s.tool) || ed.menu === "more";
  return (
    <section className="App-toolbar island" aria-labelledby="shapes-title">
      <h2 className="visually-hidden" id="shapes-title">
        Shapes
      </h2>
      <button
        type="button"
        className={"ToolIcon ToolIcon__lock" + (s.toolLocked ? " ToolIcon--checked" : "")}
        title="Keep selected tool active after drawing — Q"
        aria-label="Keep selected tool active after drawing"
        onClick={() => ed.set({ toolLocked: !s.toolLocked })}
      >
        {s.toolLocked ? <Icons.lock size={16} /> : <Icons.lockOpen size={16} />}
      </button>
      <div className="App-toolbar__divider" />
      <ToolButton def={{ tool: "hand", icon: "hand", title: "Hand (panning tool) — H" }} active={s.tool === "hand"} onClick={() => ed.setTool("hand")} />
      {SHAPE_TOOLS.map((d) => (
        <ToolButton key={d.tool} def={d} active={s.tool === d.tool} onClick={() => ed.setTool(d.tool)} />
      ))}
      <div className="App-toolbar__divider" />
      <div className="dropdown-anchor">
        <button
          type="button"
          className={"ToolIcon App-toolbar__extra-tools-trigger" + (moreActive ? " ToolIcon--checked" : "")}
          title="More tools"
          aria-label="More tools"
          aria-haspopup="menu"
          aria-expanded={ed.menu === "more"}
          onClick={(e) => {
            e.stopPropagation();
            ed.setUI({ menu: ed.menu === "more" ? null : "more" });
          }}
        >
          <Icons.more size={16} />
        </button>
        {ed.menu === "more" && <MoreToolsMenu mobile={false} />}
      </div>
    </section>
  );
}

const MOBILE_SHAPES: ToolType[] = ["rectangle", "diamond", "ellipse", "line"];

export function MobileToolbar() {
  const ed = useEditor();
  const s = ed.state;
  const [lastShape, setLastShape] = React.useState<ToolType>("rectangle");
  const shapeActive = MOBILE_SHAPES.includes(s.tool);
  const shapeTool = shapeActive ? s.tool : lastShape;
  const shapeDef = SHAPE_TOOLS.find((t) => t.tool === shapeTool)!;
  const moreActive = ["frame", "embeddable", "laser", "bucket", "lasso", "sticky"].includes(s.tool) || ed.menu === "more";
  const b = (tool: ToolType) => SHAPE_TOOLS.find((t) => t.tool === tool)!;
  return (
    <div className="mobile-toolbar island">
      <ToolButton def={{ tool: "hand", icon: "hand", title: "Hand (panning tool)" }} active={s.tool === "hand"} onClick={() => ed.setTool("hand")} showKey={false} />
      <ToolButton def={b("selection")} active={s.tool === "selection"} onClick={() => ed.setTool("selection")} showKey={false} />
      <ToolButton def={b("freedraw")} active={s.tool === "freedraw"} onClick={() => ed.setTool("freedraw")} showKey={false} />
      <ToolButton def={b("eraser")} active={s.tool === "eraser"} onClick={() => ed.setTool("eraser")} showKey={false} />
      <div className="dropdown-anchor">
        <ToolButton
          def={shapeDef}
          active={shapeActive}
          showKey={false}
          onClick={() => {
            if (shapeActive) ed.setUI({ menu: ed.menu === "shapes" ? null : "shapes" });
            else ed.setTool(shapeTool);
          }}
        />
        {ed.menu === "shapes" && (
          <div className="dropdown-menu mobile-shapes-menu" onPointerDown={(e) => e.stopPropagation()}>
            {MOBILE_SHAPES.map((t) => {
              const d = b(t);
              const I = Icons[d.icon];
              return (
                <button
                  key={t}
                  className={"dropdown-menu-item" + (s.tool === t ? " dropdown-menu-item--selected" : "")}
                  onClick={() => {
                    setLastShape(t);
                    ed.setTool(t);
                  }}
                >
                  <span className="dropdown-menu-item__icon">
                    <I size={16} />
                  </span>
                  <span className="dropdown-menu-item__text">{d.title.split(" —")[0]}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      <ToolButton def={b("arrow")} active={s.tool === "arrow"} onClick={() => ed.setTool("arrow")} showKey={false} />
      <ToolButton def={b("text")} active={s.tool === "text"} onClick={() => ed.setTool("text")} showKey={false} />
      <div className="dropdown-anchor">
        <button
          type="button"
          className={"ToolIcon" + (moreActive ? " ToolIcon--checked" : "")}
          aria-label="More tools"
          title="More tools"
          aria-haspopup="menu"
          aria-expanded={ed.menu === "more"}
          onClick={(e) => {
            e.stopPropagation();
            ed.setUI({ menu: ed.menu === "more" ? null : "more" });
          }}
        >
          <Icons.more size={16} />
        </button>
        {ed.menu === "more" && <MoreToolsMenu mobile />}
      </div>
    </div>
  );
}
