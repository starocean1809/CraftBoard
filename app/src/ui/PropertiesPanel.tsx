import React, { useEffect, useRef, useState } from "react";
import type { Arrowhead, El, ElementType } from "../editor/types";
import { BG_PICKS, FONT_FAMILIES, FONT_SIZES, PALETTE, STROKE_PICKS } from "../editor/constants";
import { Icons } from "./icons";
import { useEditor } from "./hooks";

const SHAPES: ElementType[] = ["rectangle", "diamond", "ellipse"];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="panel-section">
      <legend>{title}</legend>
      {children}
    </fieldset>
  );
}

function Btn({ active, title, onClick, children, disabled }: { active?: boolean; title: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" className={"panel-btn" + (active ? " active" : "")} title={title} aria-label={title} aria-pressed={!!active} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

function Swatch({ color, active, onClick, big, title }: { color: string; active?: boolean; onClick: () => void; big?: boolean; title?: string }) {
  return (
    <button
      type="button"
      className={"color-swatch" + (big ? " color-swatch--big" : "") + (active ? " active" : "") + (color === "transparent" ? " is-transparent" : "")}
      style={{ "--swatch-color": color } as React.CSSProperties}
      title={title || color}
      aria-label={title || color}
      onClick={onClick}
    />
  );
}

export function ColorPopover({ value, onChange, onClose, kind, style }: { value: string; onChange: (c: string) => void; onClose: () => void; kind: "stroke" | "background" | "canvas"; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hex, setHex] = useState(value === "transparent" ? "" : value.replace("#", ""));
  useEffect(() => setHex(value === "transparent" ? "" : value.replace("#", "")), [value]);
  useEffect(() => {
    const on = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const t = setTimeout(() => window.addEventListener("pointerdown", on), 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointerdown", on);
    };
  }, [onClose]);
  const hues = ["transparent", "white", "gray", "bronze", "red", "pink", "grape", "violet", "blue", "cyan", "teal", "green", "yellow", "orange", "black"];
  const shadeIdx = kind === "stroke" ? 4 : kind === "canvas" ? 0 : 1;
  const currentHue = Object.keys(PALETTE).find((h) => PALETTE[h].includes(value));
  return (
    <div className="color-popover island" ref={ref} style={style} onPointerDown={(e) => e.stopPropagation()}>
      <div className="color-popover__title">Colors</div>
      <div className="color-popover__grid">
        {hues
          .filter((h) => (kind === "stroke" ? h !== "transparent" : true))
          .map((h) => {
            const shades = PALETTE[h];
            const c = shades.length > 1 ? shades[Math.min(shadeIdx, shades.length - 1)] : shades[0];
            return <Swatch key={h} color={c} active={currentHue === h} onClick={() => onChange(c)} title={h} />;
          })}
      </div>
      {currentHue && PALETTE[currentHue].length > 1 && (
        <>
          <div className="color-popover__title">Shades</div>
          <div className="color-popover__grid">
            {PALETTE[currentHue].map((c) => (
              <Swatch key={c} color={c} active={c === value} onClick={() => onChange(c)} />
            ))}
          </div>
        </>
      )}
      <div className="color-popover__title">Hex code</div>
      <div className="color-popover__hex">
        <span>#</span>
        <input
          value={hex}
          spellCheck={false}
          onChange={(e) => {
            const v = e.target.value.replace(/[^0-9a-f]/gi, "").slice(0, 8);
            setHex(v);
            if (v.length === 3 || v.length === 6 || v.length === 8) onChange("#" + v.toLowerCase());
          }}
        />
        <label className="color-popover__native" title="Pick any colour">
          <Icons.palette size={16} />
          <input type="color" value={value.startsWith("#") && value.length === 7 ? value : "#000000"} onChange={(e) => onChange(e.target.value)} />
        </label>
      </div>
    </div>
  );
}

function ColorRow({ picks, value, onChange, kind }: { picks: string[]; value: string; onChange: (c: string) => void; kind: "stroke" | "background" }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="color-row">
      {picks.map((c) => (
        <Swatch key={c} color={c} active={c === value} onClick={() => onChange(c)} />
      ))}
      <div className="color-row__divider" />
      <div className="dropdown-anchor">
        <Swatch color={value} big active={open} onClick={() => setOpen(!open)} title={kind === "stroke" ? "Stroke colour" : "Background colour"} />
        {open && <ColorPopover value={value} onChange={onChange} onClose={() => setOpen(false)} kind={kind} />}
      </div>
    </div>
  );
}

const HEADS: { v: Arrowhead; icon: keyof typeof Icons; label: string }[] = [
  { v: null, icon: "headNone", label: "None" },
  { v: "arrow", icon: "headArrow", label: "Arrow" },
  { v: "bar", icon: "headBar", label: "Bar" },
  { v: "dot", icon: "headDot", label: "Dot" },
  { v: "circle_outline", icon: "headCircle", label: "Circle" },
  { v: "triangle", icon: "headTriangle", label: "Triangle" },
  { v: "triangle_outline", icon: "headTriangleOutline", label: "Triangle (outline)" },
  { v: "diamond", icon: "headDiamond", label: "Diamond" },
  { v: "diamond_outline", icon: "headDiamondOutline", label: "Diamond (outline)" },
];

function HeadPicker({ which, value }: { which: "start" | "end"; value: Arrowhead }) {
  const ed = useEditor();
  const [open, setOpen] = useState(false);
  const cur = HEADS.find((h) => h.v === value) || HEADS[0];
  const I = Icons[cur.icon];
  return (
    <div className="dropdown-anchor">
      <Btn title={which === "start" ? "Start arrowhead" : "End arrowhead"} onClick={() => setOpen(!open)} active={open}>
        <span style={{ display: "flex", transform: which === "start" ? "scaleX(-1)" : undefined, opacity: value ? 1 : 0.4 }}>
          <I size={16} />
        </span>
      </Btn>
      {open && (
        <div className="head-popover island" onPointerDown={(e) => e.stopPropagation()}>
          {HEADS.map((h) => {
            const HI = Icons[h.icon];
            return (
              <Btn
                key={String(h.v)}
                title={h.label}
                active={h.v === value}
                onClick={() => {
                  ed.setArrowhead(which, h.v);
                  setOpen(false);
                }}
              >
                <span style={{ display: "flex", transform: which === "start" ? "scaleX(-1)" : undefined }}>
                  <HI size={16} />
                </span>
              </Btn>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FontMore({ value }: { value: number }) {
  const ed = useEditor();
  const [open, setOpen] = useState(false);
  return (
    <div className="dropdown-anchor">
      <Btn title="More fonts" active={value > 3 || open} onClick={() => setOpen(!open)}>
        <Icons.text size={16} />
      </Btn>
      {open && (
        <div className="font-popover island" onPointerDown={(e) => e.stopPropagation()}>
          {Object.entries(FONT_FAMILIES).map(([id, f]) => (
            <button
              key={id}
              className={"dropdown-menu-item" + (Number(id) === value ? " dropdown-menu-item--selected" : "")}
              style={{ fontFamily: f.css }}
              onClick={() => {
                ed.changeProp("fontFamily", Number(id));
                setOpen(false);
              }}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PropertiesPanel({ mobile = false }: { mobile?: boolean }) {
  const ed = useEditor();
  const s = ed.state;
  const sel = ed.selected();
  const tool = s.tool;
  let types = new Set<string>();
  if (sel.length) {
    sel.forEach((e) => {
      types.add(e.type);
      if (e.boundTextId) types.add("boundtext");
    });
  } else if (["rectangle", "diamond", "ellipse", "arrow", "line", "freedraw", "text", "frame", "embeddable", "sticky", "bucket"].includes(tool)) {
    types.add(tool === "sticky" ? "rectangle" : tool === "bucket" ? "rectangle" : tool);
  }
  if (ed.editingText) {
    const t = ed.getEl(ed.editingText.id);
    if (t) {
      types = new Set(["text"]);
      if (t.containerId) types.add("boundtext");
    }
  }
  if (!types.size) return null;
  const has = (...t: string[]) => t.some((x) => types.has(x));
  const onlyImages = sel.length > 0 && sel.every((e) => e.type === "image");
  const first: Partial<El> = sel[0] || {};
  const textEl: El | undefined = sel.find((e) => e.type === "text") || (sel[0]?.boundTextId ? ed.getEl(sel[0].boundTextId) : undefined) || (ed.editingText ? ed.getEl(ed.editingText.id) : undefined);
  const v = <K extends keyof El & keyof typeof s>(k: K): any => (sel.length && first[k] !== undefined ? first[k] : s[k]);
  const showBg = has(...SHAPES, "line", "embeddable") && !(first.type === "frame");
  const bg = v("backgroundColor");
  const showStroke = !onlyImages && !has("frame");
  const showStrokeWidth = has(...SHAPES, "arrow", "line", "freedraw", "embeddable");
  const showStrokeStyle = has(...SHAPES, "arrow", "line", "embeddable");
  const showSloppiness = has(...SHAPES, "arrow", "line");
  const showEdges = has("rectangle", "diamond", "embeddable");
  const showText = has("text", "boundtext");
  const arrowSel = has("arrow");
  const linear = sel.find((e) => e.type === "arrow" || e.type === "line");
  const arrowType = linear?.arrowType || s.arrowType;
  const fs = textEl?.fontSize ?? s.fontSize;
  const ff = textEl?.fontFamily ?? s.fontFamily;
  const ta = textEl?.textAlign ?? s.textAlign;

  return (
    <div className={"properties-panel island" + (mobile ? " properties-panel--mobile" : "")} onPointerDown={(e) => e.stopPropagation()}>
      <div className="panelColumn">
        {showStroke && (
          <Section title="Stroke">
            <ColorRow picks={STROKE_PICKS} value={showText && !sel.length ? s.strokeColor : sel.length && sel[0].type === "rectangle" && sel[0].strokeColor === "transparent" && textEl ? textEl.strokeColor : v("strokeColor")} onChange={(c) => ed.changeProp("strokeColor", c)} kind="stroke" />
          </Section>
        )}
        {showBg && (
          <Section title="Background">
            <ColorRow picks={BG_PICKS} value={bg} onChange={(c) => ed.changeProp("backgroundColor", c)} kind="background" />
          </Section>
        )}
        {showBg && bg !== "transparent" && (
          <Section title="Fill">
            <div className="buttonList">
              <Btn title="Hachure" active={v("fillStyle") === "hachure"} onClick={() => ed.changeProp("fillStyle", "hachure")}>
                <Icons.fillHachure size={16} />
              </Btn>
              <Btn title="Cross-hatch" active={v("fillStyle") === "cross-hatch"} onClick={() => ed.changeProp("fillStyle", "cross-hatch")}>
                <Icons.fillCross size={16} />
              </Btn>
              <Btn title="Solid" active={v("fillStyle") === "solid"} onClick={() => ed.changeProp("fillStyle", "solid")}>
                <Icons.fillSolid size={16} />
              </Btn>
              <Btn title="Zigzag" active={v("fillStyle") === "zigzag"} onClick={() => ed.changeProp("fillStyle", "zigzag")}>
                <Icons.fillZigzag size={16} />
              </Btn>
            </div>
          </Section>
        )}
        {showStrokeWidth && (
          <Section title="Stroke width">
            <div className="buttonList">
              <Btn title="Thin" active={v("strokeWidth") === 1} onClick={() => ed.changeProp("strokeWidth", 1)}>
                <Icons.strokeThin size={16} />
              </Btn>
              <Btn title="Bold" active={v("strokeWidth") === 2} onClick={() => ed.changeProp("strokeWidth", 2)}>
                <Icons.strokeBold size={16} />
              </Btn>
              <Btn title="Extra bold" active={v("strokeWidth") === 4} onClick={() => ed.changeProp("strokeWidth", 4)}>
                <Icons.strokeExtra size={16} />
              </Btn>
            </div>
          </Section>
        )}
        {showStrokeStyle && (
          <Section title="Stroke style">
            <div className="buttonList">
              <Btn title="Solid" active={v("strokeStyle") === "solid"} onClick={() => ed.changeProp("strokeStyle", "solid")}>
                <Icons.styleSolid size={16} />
              </Btn>
              <Btn title="Dashed" active={v("strokeStyle") === "dashed"} onClick={() => ed.changeProp("strokeStyle", "dashed")}>
                <Icons.styleDashed size={16} />
              </Btn>
              <Btn title="Dotted" active={v("strokeStyle") === "dotted"} onClick={() => ed.changeProp("strokeStyle", "dotted")}>
                <Icons.styleDotted size={16} />
              </Btn>
            </div>
          </Section>
        )}
        {showSloppiness && (
          <Section title="Sloppiness">
            <div className="buttonList">
              <Btn title="Architect" active={v("roughness") === 0} onClick={() => ed.changeProp("roughness", 0)}>
                <Icons.slopArchitect size={16} />
              </Btn>
              <Btn title="Artist" active={v("roughness") === 1} onClick={() => ed.changeProp("roughness", 1)}>
                <Icons.slopArtist size={16} />
              </Btn>
              <Btn title="Cartoonist" active={v("roughness") === 2} onClick={() => ed.changeProp("roughness", 2)}>
                <Icons.slopCartoonist size={16} />
              </Btn>
            </div>
          </Section>
        )}
        {showEdges && (
          <Section title="Edges">
            <div className="buttonList">
              <Btn title="Sharp" active={!v("roundness")} onClick={() => ed.changeProp("roundness", false)}>
                <Icons.edgeSharp size={16} />
              </Btn>
              <Btn title="Round" active={!!v("roundness")} onClick={() => ed.changeProp("roundness", true)}>
                <Icons.edgeRound size={16} />
              </Btn>
            </div>
          </Section>
        )}
        {arrowSel && (
          <Section title="Arrow type">
            <div className="buttonList">
              <Btn title="Sharp arrow" active={arrowType === "sharp"} onClick={() => ed.setArrowType("sharp")}>
                <Icons.arrowSharp size={16} />
              </Btn>
              <Btn title="Curved arrow" active={arrowType === "round"} onClick={() => ed.setArrowType("round")}>
                <Icons.arrowRound size={16} />
              </Btn>
              <Btn title="Elbow arrow" active={arrowType === "elbow"} onClick={() => ed.setArrowType("elbow")}>
                <Icons.arrowElbow size={16} />
              </Btn>
            </div>
          </Section>
        )}
        {has("line") && !arrowSel && sel.length > 0 && (
          <Section title="Line type">
            <div className="buttonList">
              <Btn title="Straight" active={arrowType !== "round"} onClick={() => ed.setArrowType("sharp")}>
                <Icons.arrowSharp size={16} />
              </Btn>
              <Btn title="Curved" active={arrowType === "round"} onClick={() => ed.setArrowType("round")}>
                <Icons.arrowRound size={16} />
              </Btn>
            </div>
          </Section>
        )}
        {arrowSel && (
          <Section title="Arrowheads">
            <div className="buttonList">
              <HeadPicker which="start" value={linear ? linear.startArrowhead ?? null : s.startArrowhead} />
              <HeadPicker which="end" value={linear ? linear.endArrowhead ?? null : s.endArrowhead} />
            </div>
          </Section>
        )}
        {showText && (
          <>
            <Section title="Font family">
              <div className="buttonList">
                <Btn title="Hand-drawn" active={ff === 1} onClick={() => ed.changeProp("fontFamily", 1)}>
                  <Icons.fontHand size={16} />
                </Btn>
                <Btn title="Normal" active={ff === 2} onClick={() => ed.changeProp("fontFamily", 2)}>
                  <Icons.fontNormal size={16} />
                </Btn>
                <Btn title="Code" active={ff === 3} onClick={() => ed.changeProp("fontFamily", 3)}>
                  <Icons.fontCode size={16} />
                </Btn>
                <div className="buttonList__divider" />
                <FontMore value={ff} />
              </div>
            </Section>
            <Section title="Font size">
              <div className="buttonList">
                {(Object.keys(FONT_SIZES) as (keyof typeof FONT_SIZES)[]).map((k) => (
                  <Btn key={k} title={{ S: "Small", M: "Medium", L: "Large", XL: "Very large" }[k]} active={Math.round(fs) === FONT_SIZES[k]} onClick={() => ed.changeProp("fontSize", FONT_SIZES[k])}>
                    <span className="panel-btn__letter">{k}</span>
                  </Btn>
                ))}
              </div>
            </Section>
            <Section title="Text align">
              <div className="buttonList">
                <Btn title="Left" active={ta === "left"} onClick={() => ed.changeProp("textAlign", "left")}>
                  <Icons.alignTextLeft size={16} />
                </Btn>
                <Btn title="Center" active={ta === "center"} onClick={() => ed.changeProp("textAlign", "center")}>
                  <Icons.alignTextCenter size={16} />
                </Btn>
                <Btn title="Right" active={ta === "right"} onClick={() => ed.changeProp("textAlign", "right")}>
                  <Icons.alignTextRight size={16} />
                </Btn>
              </div>
            </Section>
          </>
        )}
        <Section title="Opacity">
          <OpacitySlider value={v("opacity")} onChange={(o) => ed.changeProp("opacity", o)} />
        </Section>
        <Section title="Layers">
          <div className="buttonList">
            <Btn title="Send to back — Ctrl+Shift+[" onClick={() => ed.reorder("back")}>
              <Icons.sendToBack size={16} />
            </Btn>
            <Btn title="Send backward — Ctrl+[" onClick={() => ed.reorder("backward")}>
              <Icons.sendBackward size={16} />
            </Btn>
            <Btn title="Bring forward — Ctrl+]" onClick={() => ed.reorder("forward")}>
              <Icons.bringForward size={16} />
            </Btn>
            <Btn title="Bring to front — Ctrl+Shift+]" onClick={() => ed.reorder("front")}>
              <Icons.bringToFront size={16} />
            </Btn>
          </div>
        </Section>
        {sel.length > 1 && (
          <Section title="Align">
            <div className="buttonList buttonList--wrap">
              <Btn title="Align left" onClick={() => ed.align("left")}>
                <Icons.alignLeft size={16} />
              </Btn>
              <Btn title="Center horizontally" onClick={() => ed.align("hcenter")}>
                <Icons.alignHCenter size={16} />
              </Btn>
              <Btn title="Align right" onClick={() => ed.align("right")}>
                <Icons.alignRight size={16} />
              </Btn>
              <Btn title="Distribute horizontally" onClick={() => ed.distribute("x")} disabled={sel.length < 3}>
                <Icons.distributeH size={16} />
              </Btn>
              <Btn title="Align top" onClick={() => ed.align("top")}>
                <Icons.alignTop size={16} />
              </Btn>
              <Btn title="Center vertically" onClick={() => ed.align("vcenter")}>
                <Icons.alignVCenter size={16} />
              </Btn>
              <Btn title="Align bottom" onClick={() => ed.align("bottom")}>
                <Icons.alignBottom size={16} />
              </Btn>
              <Btn title="Distribute vertically" onClick={() => ed.distribute("y")} disabled={sel.length < 3}>
                <Icons.distributeV size={16} />
              </Btn>
            </div>
          </Section>
        )}
        {sel.length > 0 && (
          <Section title="Actions">
            <div className="buttonList buttonList--wrap">
              <Btn title="Duplicate — Ctrl+D" onClick={() => ed.duplicateSelected()}>
                <Icons.duplicate size={16} />
              </Btn>
              <Btn title="Delete" onClick={() => ed.deleteSelected()}>
                <Icons.trash size={16} />
              </Btn>
              {sel.length > 1 && !sel.every((e) => e.groupIds.length && e.groupIds[e.groupIds.length - 1] === sel[0].groupIds[sel[0].groupIds.length - 1]) && (
                <Btn title="Group selection — Ctrl+G" onClick={() => ed.group()}>
                  <Icons.group size={16} />
                </Btn>
              )}
              {sel.some((e) => e.groupIds.length) && (
                <Btn title="Ungroup selection — Ctrl+Shift+G" onClick={() => ed.ungroup()}>
                  <Icons.ungroup size={16} />
                </Btn>
              )}
              {sel.length === 1 && (
                <Btn title="Link — Ctrl+K" onClick={() => ed.openDialog("link")} active={!!sel[0].link}>
                  <Icons.link size={16} />
                </Btn>
              )}
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}

function OpacitySlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  return (
    <div className="range-wrapper">
      <input
        type="range"
        min={0}
        max={100}
        step={10}
        value={local}
        className="range-input"
        style={{ "--range-pct": `${local}%` } as React.CSSProperties}
        onChange={(e) => {
          setLocal(Number(e.target.value));
          onChange(Number(e.target.value));
        }}
      />
      <div className="range-labels">
        <span>0</span>
        <span>100</span>
      </div>
    </div>
  );
}
