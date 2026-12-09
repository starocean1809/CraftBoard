# Third-party notices

CraftBoard's own code is MIT licensed (see `LICENSE`). It bundles or depends on the work below, each under its own license.

## Design credit

CraftBoard's look and workflow are inspired by [Excalidraw](https://github.com/excalidraw/excalidraw) (MIT License, Copyright (c) 2020 Excalidraw). CraftBoard is an independent project: it does not contain Excalidraw's source code and is not affiliated with or endorsed by Excalidraw. "Excalidraw" is used here only to describe compatibility (CraftBoard can open `.excalidraw` JSON files).

## Fonts (in `app/public/fonts/`)

| Font | Author | License | License file |
| --- | --- | --- | --- |
| Excalifont | Excalidraw | SIL Open Font License 1.1 | `app/public/fonts/OFL-Excalifont.txt` |
| Assistant | The Assistant Project Authors | SIL Open Font License 1.1 | `app/public/fonts/OFL-Assistant.txt` |
| Nunito | The Nunito Project Authors | SIL Open Font License 1.1 | `app/public/fonts/OFL-Nunito.txt` |
| Comic Shanns | Shannon Miwa | MIT | `app/public/fonts/LICENSE-ComicShanns.txt` |

The fonts are redistributed unmodified, together with their license files, which are also copied into every build.

## npm libraries (installed by `npm install`, bundled into the build)

| Package | License |
| --- | --- |
| [react](https://github.com/facebook/react), react-dom | MIT, Copyright (c) Facebook, Inc. and its affiliates |
| [roughjs](https://github.com/rough-stuff/rough) | MIT, Copyright (c) 2019 Preet Shihn |
| [perfect-freehand](https://github.com/steveruizok/perfect-freehand) | MIT, Copyright (c) 2021 Stephen Ruiz Ltd |

Build tools (Vite, TypeScript, @vitejs/plugin-react) are used only to build and are not shipped.
