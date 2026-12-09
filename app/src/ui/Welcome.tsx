import React from "react";
import { Icons, Logo } from "./icons";
import { kb, useEditor } from "./hooks";

function WelcomeItem({ icon, label, shortcut, onClick, isLink }: { icon: keyof typeof Icons; label: string; shortcut?: string; onClick: () => void; isLink?: boolean }) {
  const I = Icons[icon];
  return (
    <button type="button" className={"welcome-screen-menu-item" + (isLink ? " welcome-screen-menu-item--link" : "")} onClick={onClick}>
      <span className="welcome-screen-menu-item__icon">
        <I size={16} />
      </span>
      <span className="welcome-screen-menu-item__text">{label}</span>
      {shortcut && <span className="welcome-screen-menu-item__shortcut">{kb(shortcut)}</span>}
    </button>
  );
}

export function WelcomeScreen({ mobile }: { mobile: boolean }) {
  const ed = useEditor();
  return (
    <div className={"welcome-screen-center" + (mobile ? " welcome-screen-center--mobile" : "")}>
      <div className="welcome-screen-center__logo">
        <Logo size={40} />
        <span className="welcome-screen-center__wordmark">CRAFTBOARD</span>
      </div>
      <div className="welcome-screen-center__heading">
        Your drawings are saved in your browser's storage.
        <br />
        Save them as workflows to open them again later.
        <br />
        Save your work to a file regularly to keep it safe.
      </div>
      <div className="welcome-screen-menu">
        <WelcomeItem icon="folder" label="Open" shortcut={mobile ? undefined : "Ctrl+O"} onClick={() => ed.openDialog("open")} />
        <WelcomeItem icon="help" label="Help" shortcut={mobile ? undefined : "?"} onClick={() => ed.openDialog("help")} />
        <WelcomeItem icon="users" label="Live collaboration..." onClick={() => ed.openDialog("share")} />
        <WelcomeItem icon="star" label="Saved workflows" isLink onClick={() => ed.setUI({ sidebar: "workflows" })} />
      </div>
    </div>
  );
}

export function WelcomeHints({ compact }: { compact: boolean }) {
  return (
    <>
      <div className="welcome-hint welcome-hint--menu">
        <svg role="img" className="welcome-hint__arrow" width="41" height="94" viewBox="0 0 41 94" fill="none" >
          <path d="M38.5 83.5c-14-2-17.5-5.5-20-9.5-3.5-5.5-5.5-25-3.5-42.5M11.5 21c1-4.5 2-8.5 2.5-11.5 2.5 3.5 5 7 7 10.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M13.5 9.5l-6 11 12-.5z" fill="currentColor" />
        </svg>
        <div className={"welcome-hint__text" + (compact ? " welcome-hint__text--wrap" : "")}>Export, preferences, workflows, ...</div>
      </div>
      <div className="welcome-hint welcome-hint--toolbar">
        <div className="welcome-hint__text">
          Pick a tool &amp;
          <br />
          Start drawing!
        </div>
        <svg role="img" className="welcome-hint__arrow" width="38" height="78" viewBox="0 0 38 78" fill="none">
          <path d="M1 77c14-3 25-8 26.5-19.5 1-8-3.5-20-4.5-31.5-.5-6-.5-11 0-15.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M23 2l-6 13 13-1z" fill="currentColor" />
        </svg>
      </div>
      <div className="welcome-hint welcome-hint--help">
        <div className="welcome-hint__text">
          Shortcuts &amp;
          <br />
          help
        </div>
        <svg role="img" className="welcome-hint__arrow" width="81" height="75" viewBox="0 0 81 75" fill="none">
          <path d="M18 15c12-4 30-6 35 1s0 30 1 47" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M48 60l6.5 13 6.5-13z" fill="currentColor" />
        </svg>
      </div>
    </>
  );
}
