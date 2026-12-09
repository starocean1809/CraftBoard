import React from "react";

type P = { size?: number; strokeWidth?: number; className?: string; style?: React.CSSProperties };

const make =
  (children: React.ReactNode, opts: { fill?: boolean; viewBox?: string; sw?: number } = {}) =>
  ({ size = 16, strokeWidth, className, style }: P) =>
    (
      <svg
        aria-hidden="true"
        focusable="false"
        role="img"
        viewBox={opts.viewBox || "0 0 24 24"}
        width={size}
        height={size}
        className={className}
        style={style}
        fill={opts.fill ? "currentColor" : "none"}
        stroke={opts.fill ? "none" : "currentColor"}
        strokeWidth={strokeWidth ?? opts.sw ?? 1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    );

export const Icons = {
  menu: make(<path d="M4 6h16M4 12h16M4 18h16" />),
  lockOpen: make(
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <circle cx="12" cy="16" r="1" />
      <path d="M8 11V7a4 4 0 0 1 8 0" />
    </>,
  ),
  lock: make(
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <circle cx="12" cy="16" r="1" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>,
  ),
  hand: make(
    <>
      <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12" />
      <path d="M11 5.5v-2a1.5 1.5 0 1 1 3 0V12" />
      <path d="M14 5.5a1.5 1.5 0 0 1 3 0V12" />
      <path d="M17 7.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2h.208a6 6 0 0 1-5.012-2.7L7 19c-.312-.479-1.407-2.388-3.286-5.728a1.5 1.5 0 0 1 .536-2.022a1.867 1.867 0 0 1 2.28.28L8 13" />
    </>,
  ),
  pointer: make(
    <>
      <path d="M6 6l4.153 11.793a.365.365 0 0 0 .331.207a.366.366 0 0 0 .332-.207L13 13l4.787-1.994a.355.355 0 0 0 .213-.323a.355.355 0 0 0-.213-.323L6 6z" />
      <path d="M13.5 13.5L18 18" />
    </>,
  ),
  pointerFilled: make(
    <>
      <path d="M6 6l4.153 11.793a.365.365 0 0 0 .331.207a.366.366 0 0 0 .332-.207L13 13l4.787-1.994a.355.355 0 0 0 .213-.323a.355.355 0 0 0-.213-.323L6 6z" fill="currentColor" />
      <path d="M13.5 13.5L18 18" />
    </>,
  ),
  rectangle: make(<rect x="4" y="4" width="16" height="16" rx="2" />),
  rectangleFilled: make(<rect x="4" y="4" width="16" height="16" rx="2" fill="currentColor" />),
  diamond: make(<path d="M10.5 20.4l-6.9-6.9c-.781-.781-.781-2.219 0-3l6.9-6.9c.781-.781 2.219-.781 3 0l6.9 6.9c.781.781.781 2.219 0 3l-6.9 6.9c-.781.781-2.219.781-3 0z" />),
  diamondFilled: make(<path d="M10.5 20.4l-6.9-6.9c-.781-.781-.781-2.219 0-3l6.9-6.9c.781-.781 2.219-.781 3 0l6.9 6.9c.781.781.781 2.219 0 3l-6.9 6.9c-.781.781-2.219.781-3 0z" fill="currentColor" />),
  ellipse: make(<circle cx="12" cy="12" r="9" />),
  ellipseFilled: make(<circle cx="12" cy="12" r="9" fill="currentColor" />),
  arrow: make(<path d="M5 12h14M13 18l6-6M13 6l6 6" />),
  line: make(<path d="M4.167 12h15.666" />),
  pencil: make(
    <>
      <path d="M4 20h4L18.5 9.5a2.828 2.828 0 1 0-4-4L4 16v4" />
      <path d="M13.5 6.5l4 4" />
    </>,
  ),
  text: make(
    <>
      <path d="M4 20h3M14 20h7M6.9 15h6.9M10.2 6.3L16 20M5 20l6-16h2l7 16" />
    </>,
  ),
  note: make(
    <>
      <path d="M13 20l7-7M13 20v-6a1 1 0 0 1 1-1h6V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7" />
      <path d="M8 9h6M8 12.5h3" />
    </>,
  ),
  eraser: make(
    <>
      <path d="M19 20H8.5l-4.21-4.3a1 1 0 0 1 0-1.41l10-10a1 1 0 0 1 1.41 0l5 5a1 1 0 0 1 0 1.41L11.5 20" />
      <path d="M18 13.3L11.7 7" />
    </>,
  ),
  more: make(
    <>
      <circle cx="12" cy="5" r="1" fill="currentColor" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
      <circle cx="12" cy="19" r="1" fill="currentColor" />
    </>,
  ),
  image: make(
    <>
      <path d="M15 8h.01" />
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M4 15l4-4a3 5 0 0 1 3 0l5 5" />
      <path d="M14 14l1-1a3 5 0 0 1 3 0l2 2" />
    </>,
  ),
  frame: make(<path d="M4 7h16M4 17h16M7 4v16M17 4v16" />),
  embed: make(<path d="M7 8l-4 4l4 4M17 8l4 4l-4 4M14 4l-4 16" strokeWidth={0} style={{ display: "none" }} />),
  code: make(<path d="M7 8l-4 4l4 4M17 8l4 4l-4 4" />),
  codeSlash: make(<path d="M7 8l-4 4l4 4M17 8l4 4l-4 4M14 4l-4 16" />),
  shapes: make(
    <>
      <circle cx="9" cy="9" r="5.5" />
      <rect x="10" y="10" width="10" height="10" rx="2" />
    </>,
  ),
  laser: make(
    <>
      <path d="M4 20l7-7" />
      <path d="M13 7l1-3M17 11l3-1M16.5 7.5l2-2M14 11l2.5 2.5M11 8l-2.5-2.5" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    </>,
  ),
  bucket: make(
    <>
      <path d="M5 16l1.465 1.638a2 2 0 1 1-3.015.099L5 16z" />
      <path d="M13.737 9.737c2.299-2.3 3.23-5.095 2.081-6.245c-1.15-1.15-3.945-.217-6.244 2.082c-2.3 2.299-3.231 5.095-2.082 6.244c1.15 1.15 3.946.218 6.245-2.081z" />
      <path d="M7.492 11.818c.362.362.768.676 1.208.934l6.895 4.047c1.078.557 2.255-.075 3.692-1.512c1.437-1.437 2.07-2.614 1.512-3.692c-.372-.718-1.72-3.017-4.047-6.895a6.015 6.015 0 0 0-.934-1.208" />
    </>,
  ),
  lasso: make(
    <>
      <path d="M4.028 13.252C3.371 12.28 3 11.172 3 10c0-3.866 4.03-7 9-7s9 3.134 9 7s-4.03 7-9 7c-1.913 0-3.686-.464-5.144-1.255" />
      <path d="M5 15m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0" />
      <path d="M5 17c0 1.42.316 2.805 1 4" />
    </>,
  ),
  brain: make(
    <>
      <path d="M15.5 13a3.5 3.5 0 0 0-3.5 3.5v1a3.5 3.5 0 0 0 7 0v-1.8M8.5 13a3.5 3.5 0 0 1 3.5 3.5v1a3.5 3.5 0 0 1-7 0v-1.8" />
      <path d="M17.5 16a3.5 3.5 0 0 0 0-7H17" />
      <path d="M19 9.3V6.5a3.5 3.5 0 0 0-7 0M6.5 16a3.5 3.5 0 0 1 0-7H7" />
      <path d="M5 9.3V6.5a3.5 3.5 0 0 1 7 0v10" />
    </>,
  ),
  mermaid: make(<path d="M4 5c0 6 3 8 8 8s8-2 8-8c-2 0-5 1-8 4c-3-3-6-4-8-4zM12 13v6" fill="currentColor" stroke="none" />, { fill: true }),
  wand: make(
    <>
      <path d="M6 21L21 6l-3-3L3 18l3 3M15 6l3 3M9 3a2 2 0 0 0 2 2a2 2 0 0 0-2 2a2 2 0 0 0-2-2a2 2 0 0 0 2-2M19 13a2 2 0 0 0 2 2a2 2 0 0 0-2 2a2 2 0 0 0-2-2a2 2 0 0 0 2-2" />
    </>,
  ),
  folder: make(<path d="M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2" />),
  download: make(<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 11l5 5l5-5M12 4v12" />),
  exportImage: make(
    <>
      <path d="M15 8h.01M12 20H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v5" />
      <path d="M4 15l4-4c.928-.893 2.072-.893 3 0l4 4" />
      <path d="M14 14l1-1c.617-.593 1.328-.793 2.009-.598M19 16v6M22 19l-3 3l-3-3" />
    </>,
  ),
  users: make(
    <>
      <circle cx="9" cy="7" r="4" />
      <path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.13a4 4 0 0 1 0 7.75M21 21v-2a4 4 0 0 0-3-3.85" />
    </>,
  ),
  bolt: make(<path d="M13 3v7h6l-8 11v-7H5l8-11" />),
  search: make(
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M21 21l-6-6" />
    </>,
  ),
  help: make(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 17v.01M12 13.5a1.5 1.5 0 0 1 1-1.5a2.6 2.6 0 1 0-3-4" />
    </>,
  ),
  trash: make(<path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />),
  github: make(<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2c2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2a4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6c-.6.6-.6 1.2-.5 2V21" />),
  star: make(<path d="M12 17.75l-6.172 3.245l1.179-6.873l-5-4.867l6.9-1l3.086-6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873z" />),
  book: make(<path d="M3 19a9 9 0 0 1 9 0a9 9 0 0 1 9 0M3 6a9 9 0 0 1 9 0a9 9 0 0 1 9 0M3 6v13M12 6v13M21 6v13" />),
  chat: make(<path d="M3 20l1.3-3.9A9 8 0 1 1 7.7 19L3 20" />),
  login: make(<path d="M15 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-2M21 12H8l3-3M11 15l-3-3" />),
  sliders: make(<path d="M4 6h8M16 6h4M14 4v4M4 12h2M10 12h10M8 10v4M4 18h11M19 18h1M17 16v4" />),
  sun: make(
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M3 12h1M12 3v1M20 12h1M12 20v1M5.6 5.6l.7.7M18.4 5.6l-.7.7M17.7 17.7l.7.7M6.3 17.7l-.7.7" />
    </>,
  ),
  moon: make(<path d="M12 3c.132 0 .263 0 .393 0a7.5 7.5 0 0 0 7.92 12.446a9 9 0 1 1-8.313-12.454z" />),
  monitor: make(<path d="M3 5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5zM7 20h10M9 16v4M15 16v4" />),
  chevronRight: make(<path d="M9 6l6 6l-6 6" />),
  chevronDown: make(<path d="M6 9l6 6l6-6" />),
  caretUp: make(<path d="M6 15l6-6l6 6z" fill="currentColor" />, { fill: true }),
  plus: make(<path d="M12 5v14M5 12h14" />),
  minus: make(<path d="M5 12h14" />),
  zoomFit: make(
    <>
      <path d="M4 8V6a2 2 0 0 1 2-2h2M4 16v2a2 2 0 0 0 2 2h2" />
      <circle cx="12" cy="12" r="3" />
      <path d="M14.2 14.2L17 17" />
    </>,
  ),
  zoomReset: make(
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M21 21l-6-6M7 10h6" />
    </>,
  ),
  map: make(<path d="M3 7l6-3l6 3l6-3v13l-6 3l-6-3l-6 3V7M9 4v13M15 7v13" />),
  undo: make(<path d="M9 14l-4-4l4-4M5 10h11a4 4 0 1 1 0 8h-1" />),
  redo: make(<path d="M15 14l4-4l-4-4M19 10H8a4 4 0 1 0 0 8h1" />),
  shield: make(<path d="M12 2l8 3v6c0 5-3.4 9.4-8 11c-4.6-1.6-8-6-8-11V5l8-3zm-3.5 10l2.5 2.5l4.5-4.5" fill="currentColor" stroke="none" />, { fill: true }),
  shieldCheck: make(
    <>
      <path d="M12 3a12 12 0 0 0 8.5 3A12 12 0 0 1 12 21A12 12 0 0 1 3.5 6A12 12 0 0 0 12 3" fill="currentColor" stroke="currentColor" />
      <path d="M9 12l2 2l4-4" stroke="#fff" strokeWidth={2} />
    </>,
  ),
  sidebar: make(
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M15 4v16" />
    </>,
  ),
  share: make(
    <>
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="6" r="3" />
      <circle cx="18" cy="18" r="3" />
      <path d="M8.7 10.7l6.6-3.4M8.7 13.3l6.6 3.4" />
    </>,
  ),
  gift: make(
    <>
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5a2.5 2.5 0 0 1 0 5" />
    </>,
  ),
  close: make(<path d="M18 6L6 18M6 6l12 12" />),
  copy: make(
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </>,
  ),
  duplicate: make(
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2M14 11v6M11 14h6" />
    </>,
  ),
  link: make(<path d="M9 15l6-6M11 6l.463-.536a5 5 0 0 1 7.071 7.072L18 13M13 18l-.397.534a5.068 5.068 0 0 1-7.127 0a4.972 4.972 0 0 1 0-7.071L6 11" />),
  group: make(
    <>
      <path d="M4 4h1M4 8V4M8 4h1M20 4h-1M20 4v4M20 20v-4M20 20h-4M4 20v-4M4 20h4" />
      <rect x="7" y="7" width="7" height="7" rx="1" />
      <rect x="11" y="11" width="6" height="6" rx="1" />
    </>,
  ),
  ungroup: make(
    <>
      <rect x="4" y="4" width="8" height="8" rx="1" />
      <rect x="12" y="12" width="8" height="8" rx="1" strokeDasharray="2 2" />
    </>,
  ),
  sendToBack: make(<path d="M12 5v10M8 11l4 4l4-4M5 19h14" />),
  sendBackward: make(<path d="M12 5v14M8 15l4 4l4-4" />),
  bringForward: make(<path d="M12 19V5M8 9l4-4l4 4" />),
  bringToFront: make(<path d="M12 19V9M8 13l4-4l4 4M5 5h14" />),
  alignLeft: make(<path d="M4 4v16M8 8h12v3H8zM8 14h7v3H8z" />),
  alignRight: make(<path d="M20 4v16M4 8h12v3H4zM9 14h7v3H9z" />),
  alignHCenter: make(<path d="M12 4v16M6 8h12v3H6zM8.5 14h7v3h-7z" />),
  alignTop: make(<path d="M4 4h16M8 8h3v12H8zM14 8h3v7h-3z" />),
  alignBottom: make(<path d="M4 20h16M8 4h3v12H8zM14 9h3v7h-3z" />),
  alignVCenter: make(<path d="M4 12h16M8 6h3v12H8zM14 8.5h3v7h-3z" />),
  distributeH: make(<path d="M4 4v16M20 4v16M10 7h4v10h-4z" />),
  distributeV: make(<path d="M4 4h16M4 20h16M7 10h10v4H7z" />),
  flipH: make(<path d="M12 3v18M16 7l4 10h-4zM8 7L4 17h4z" />),
  flipV: make(<path d="M3 12h18M7 8l10-4v4zM7 16l10 4v-4z" />),
  check: make(<path d="M5 12l5 5L20 7" />),
  palette: make(
    <>
      <path d="M12 21a9 9 0 0 1 0-18c4.97 0 9 3.582 9 8c0 1.06-.474 2.078-1.318 2.828c-.844.75-1.989 1.172-3.182 1.172H14a2 2 0 0 0-1 3.75A1.3 1.3 0 0 1 12 21" />
      <circle cx="7.5" cy="10.5" r="1" />
      <circle cx="12" cy="7.5" r="1" />
      <circle cx="16.5" cy="10.5" r="1" />
    </>,
  ),
  edit: make(<path d="M7 7H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-1M20.385 6.585a2.1 2.1 0 0 0-2.97-2.97L9 12v3h3l8.385-8.415zM16 5l3 3" />),
  library: make(<path d="M4 4h4v16H4zM10 4h4v16h-4zM16.5 4.5l3.8 1l-3.6 14l-3.8-1z" />),
  grid: make(<path d="M4 4h16v16H4zM4 9.33h16M4 14.66h16M9.33 4v16M14.66 4v16" />),
  eye: make(
    <>
      <circle cx="12" cy="12" r="2" />
      <path d="M22 12c-2.667 4.667-6 7-10 7s-7.333-2.333-10-7c2.667-4.667 6-7 10-7s7.333 2.333 10 7" />
    </>,
  ),
  zen: make(<path d="M12 3a9 9 0 1 0 9 9M12 3v4M12 17v4M3 12h4" />),
  magnet: make(<path d="M4 13V5a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v8a3 3 0 0 0 6 0V5a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v8a8 8 0 0 1-16 0M4 8h5M15 8h4" />),
  stats: make(<path d="M3 13a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM15 9a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1zM9 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1z" />),
  save: make(<path d="M6 4h10l4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M12 14m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M14 4v4H8V4" />),
  filePlus: make(<path d="M14 3v4a1 1 0 0 0 1 1h4M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2zM12 11v6M9 14h6" />),
  clock: make(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 3" />
    </>,
  ),
  // property panel glyphs
  strokeThin: make(<path d="M4 12h16" strokeWidth={1.25} />, { sw: 1.25 }),
  strokeBold: make(<path d="M4 12h16" strokeWidth={2.5} />, { sw: 2.5 }),
  strokeExtra: make(<path d="M4 12h16" strokeWidth={3.75} />, { sw: 3.75 }),
  styleSolid: make(<path d="M5 12h14" strokeWidth={2} />, { sw: 2 }),
  styleDashed: make(<path d="M5 12h2M11 12h2M17 12h2" strokeWidth={2} />, { sw: 2 }),
  styleDotted: make(<path d="M4 12h.01M8 12h.01M12 12h.01M16 12h.01M20 12h.01" strokeWidth={2} />, { sw: 2 }),
  slopArchitect: make(<path d="M4 15c3-3 5-5 8-5s5 1.5 8 4" strokeWidth={1.5} />, { sw: 1.5 }),
  slopArtist: make(<path d="M3 15c2-4 4-5 6-3s3 2 5-1s5-1 7 2" strokeWidth={1.5} />, { sw: 1.5 }),
  slopCartoonist: make(<path d="M3 16c2-6 5-7 7-4s3 1 4-2s4-3 7 3M5 13c2-3 4-4 6-2" strokeWidth={1.5} />, { sw: 1.5 }),
  edgeSharp: make(<path d="M6 18V6h12" strokeDasharray="2 2" />),
  edgeRound: make(<path d="M6 18V10a4 4 0 0 1 4-4h8" strokeDasharray="2 2" />),
  fillHachure: make(
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 12l8-8M4 20l16-16M12 20l8-8" />
    </>,
  ),
  fillCross: make(
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 12l8-8M4 20l16-16M12 20l8-8M12 4l8 8M4 4l16 16M4 12l8 8" />
    </>,
  ),
  fillSolid: make(<rect x="4" y="4" width="16" height="16" rx="2" fill="currentColor" />),
  fillZigzag: make(
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 9l4-4l4 4l4-4l4 4M4 15l4-4l4 4l4-4l4 4" />
    </>,
  ),
  arrowSharp: make(<path d="M6 18L18 6M18 6h-6M18 6v6" />),
  arrowRound: make(<path d="M6 18c0-7 4-11 12-12M18 6l-5-1M18 6l-2 5" />),
  arrowElbow: make(<path d="M5 18h7V8h7M16 5l3 3l-3 3" />),
  headNone: make(<path d="M5 12h14M3 9l3 6M6 9l-3 6" strokeWidth={1.25} />),
  headArrow: make(<path d="M4 12h16M15 7l5 5l-5 5" />),
  headTriangle: make(<path d="M4 12h11M15 7l5 5l-5 5z" fill="currentColor" />),
  headTriangleOutline: make(<path d="M4 12h11M15 7l5 5l-5 5z" />),
  headDot: make(
    <>
      <path d="M4 12h12" />
      <circle cx="17" cy="12" r="3" fill="currentColor" />
    </>,
  ),
  headCircle: make(
    <>
      <path d="M4 12h10" />
      <circle cx="17" cy="12" r="3" />
    </>,
  ),
  headBar: make(<path d="M4 12h15M19 7v10" />),
  headDiamond: make(<path d="M4 12h8M12 12l4-4l4 4l-4 4z" fill="currentColor" />),
  headDiamondOutline: make(<path d="M4 12h8M12 12l4-4l4 4l-4 4z" />),
  alignTextLeft: make(<path d="M4 8h16M4 12h10M4 16h14" />),
  alignTextCenter: make(<path d="M4 8h16M7 12h10M5 16h14" />),
  alignTextRight: make(<path d="M4 8h16M10 12h10M6 16h14" />),
  fontHand: make(<path d="M4 20h4L18.5 9.5a2.828 2.828 0 1 0-4-4L4 16v4M13.5 6.5l4 4" />),
  fontNormal: make(<path d="M7 20V8a5 5 0 0 1 10 0v12M7 13h10" />),
  fontCode: make(<path d="M7 8l-4 4l4 4M17 8l4 4l-4 4M14 4l-4 16" />),
  fontMore: make(<path d="M4 20h3M14 20h7M6.9 15h6.9M10.2 6.3L16 20M5 20l6-16h2l7 16M9 4h6" />),
};

export function Logo({ size = 40 }: { size?: number }) {
  // An original mark: a tilted board with a pen stroke.
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label="CraftBoard logo">
      <g transform="rotate(-8 20 20)">
        <rect x="2" y="5" width="36" height="30" rx="7" fill="#6965db" />
        <rect x="6.5" y="9.5" width="27" height="21" rx="4" fill="#a5a3f0" />
      </g>
      <path d="M10 26c3.5-7 7-9.5 9.5-6s5 1.5 10-6" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}
