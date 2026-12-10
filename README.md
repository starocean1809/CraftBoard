# CraftBoard

A hand-drawn style whiteboard that runs entirely on your own computer. Sketch diagrams, flowcharts and wireframes, then save them as **workflows** you can open again any time. No account, no cloud, no tracking: your drawings never leave your machine.

![CraftBoard with a small flowchart](docs/screenshots/drawing.png)

## Features

- **Hand-drawn shapes:** rectangles, diamonds, ellipses, arrows, lines, free drawing, text, sticky notes, frames, images and web embeds.
- **Saved workflows:** save the current drawing under a name (Ctrl+S), and reopen, rename or delete it later from the *Saved workflows* panel. Workflows are stored in your browser on this computer.
- **Full styling panel:** stroke and fill colours, stroke width and style, sloppiness, rounded edges, arrow types and heads, fonts, sizes, opacity.
- **Editing tools:** grouping, layers, flip, duplicate, copy/paste styles, lasso selection, bucket fill, laser pointer, eraser, snap to grid, arrow binding, tool lock, undo/redo.
- **Diagram helpers:** Mermaid to diagram, text to diagram, draw to shape, shape library, find on canvas, command palette.
- **Views:** light and dark theme, minimap, zen mode, view mode, zoom to fit or selection.
- **Files:** save and open `.craftboard` files, open `.excalidraw` JSON files, export to PNG or SVG, copy to clipboard as PNG or SVG.
- **Live collaboration between tabs:** open the session link in another window or tab of the same browser to draw together in real time.
- **Works offline:** all fonts are bundled and the app makes no network requests.

| Welcome screen | Styling panel | Saved workflows |
| --- | --- | --- |
| ![Welcome screen](docs/screenshots/welcome.png) | ![Styling panel](docs/screenshots/editing.png) | ![Saved workflows panel](docs/screenshots/workflows.png) |

## Install

### Option 1: Windows, one file, nothing to install (for everyone)

1. **[Download CraftBoard.bat](https://github.com/starocean1809/CraftBoard/raw/main/CraftBoard.bat)** (about 0.4 MB). If your browser asks, choose *Keep*.
2. Double-click `CraftBoard.bat`.
   - If Windows shows *"Windows protected your PC"*, click **More info**, then **Run anyway**. This appears for any downloaded script that isn't signed.
3. CraftBoard opens in your web browser at `http://localhost:5178/`. Keep the small black window open while you draw. Close it to stop CraftBoard.

That's all. The first start unpacks the app (a few seconds) into `%LOCALAPPDATA%\CraftBoard`; later starts are instant. It only uses PowerShell, which every Windows 10 and 11 PC already has.

**Where are my drawings?** In your browser's storage for `http://localhost:5178/`. Use the same browser each time to see your saved workflows, and use *Save to...* now and then to keep a copy as a file. Clearing the browser's site data for localhost removes them.

**Uninstall:** delete `CraftBoard.bat` and the folder `%LOCALAPPDATA%\CraftBoard`.

### Option 2: build from source (for developers)

You need [Node.js](https://nodejs.org/) 18 or newer.

```bash
git clone https://github.com/starocean1809/CraftBoard.git
cd CraftBoard/app
npm install
npm run dev         # development server with hot reload, prints its address
npm run build       # type-check and build the static site into app/dist
npm run preview     # serve the built site
```

`app/dist` is a plain static site, so you can host it on any web server or static host (GitHub Pages, Netlify, nginx, ...). It uses relative paths and works from a sub-folder.

To serve a build on Windows without Node, use the same tiny server the launcher uses:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File launcher\serve.ps1 -Root app\dist
```

### Build the one-file launcher yourself (Windows)

After `npm run build` in `app`, run this from the repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File launcher\build-launcher.ps1
```

It writes `CraftBoard.bat` (about 0.4 MB): the launcher text from `launcher/launcher_header.bat`, followed by a base64 zip of `launcher/serve.ps1`, `app/dist` and the license files. Commit the rebuilt `CraftBoard.bat` so the download link above serves the new version.

## Project layout

```
app/                 React + TypeScript source (Vite)
  src/editor/        canvas engine: elements, rendering (rough.js), storage, Mermaid import
  src/ui/            toolbar, menus, dialogs, panels
  public/fonts/      bundled fonts and their licenses
launcher/            Windows launcher: local server, header and build script
docs/screenshots/    images used in this README
CraftBoard.bat       the ready-to-run Windows launcher (built from the above)
```

## Keyboard shortcuts

Press `?` in the app for the full list. The tool keys are shown on the toolbar: `V` select, `R` rectangle, `D` diamond, `O` ellipse, `A` arrow, `L` line, `P` draw, `T` text, `N` sticky note, `E` eraser.

## License

CraftBoard is released under the [MIT License](LICENSE). Bundled fonts and libraries keep their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

CraftBoard's look and workflow are inspired by [Excalidraw](https://github.com/excalidraw/excalidraw) (MIT). CraftBoard is an independent project and is not affiliated with or endorsed by Excalidraw.
