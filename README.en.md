[中文](README.md) | [English](README.en.md)

# osu!mania Skin Editor

**osu!mania Skin Editor** is a visual editor for osu!mania skin creators and players. Import a skin and a beatmap, then preview and tweak `skin.ini` parameters and textures in a rendering environment that closely matches osu!stable — and export a ready-to-import `.osk` skin package.

[Use Online](https://osu-mania-skin-editor.pages.dev/) · [Download Windows Portable](https://github.com/BJZM/osu-mania-skin-editor/releases) · [Report an Issue](https://github.com/BJZM/osu-mania-skin-editor/issues)

![version](https://img.shields.io/badge/version-0.5.6-blue)
![license](https://img.shields.io/badge/license-MIT-green)
![platform](https://img.shields.io/badge/platform-Web%20%7C%20Windows-lightgrey)

---

## About

This project was built entirely through vibe coding: code, documentation, and assets were all generated and iterated with AI assistance — even the GitHub uploads were handled by an agent. The author is a complete amateur.

## Overview

osu!mania Skin Editor moves the traditional "swap textures → launch game → check → repeat" workflow into a visual canvas. After importing a skin and a beatmap, any change to `skin.ini` parameters, texture replacements, or column layout is immediately reflected in the preview — so you can compare and fine-tune everything before exporting.

**Good for:**

- Adjusting columns, notes, long notes, hit text, and HUD elements on top of an existing skin.
- Quickly validating texture dimensions, naming, and display while creating a personal mania skin.
- Diagnosing skin issues by cross-referencing osu!stable's texture scaling and sizing rules.

All parsing, editing, and packaging happens locally by default. Your skins, beatmaps, and textures are never uploaded to a server.

## Screenshots

| Real-Time Playfield & Column Editing | Visual `skin.ini` Settings |
| :---: | :---: |
| ![Real-Time Playfield & Column Editing](docs/screenshots/01-canvas-column-selected.png) | ![Visual skin.ini Settings](docs/screenshots/04-detailed-settings.png) |

| Texture Mapping & Import | Built-In Texture Editor |
| :---: | :---: |
| ![Texture Mapping & Import](docs/screenshots/05-texture-mapper.png) | ![Built-In Texture Editor](docs/screenshots/06-image-editor.png) |

| Non-Gameplay Scene Preview & Element Locator (Results Screen) |
| :---: |
| ![Results Screen Preview](docs/screenshots/07-ranking-element-selected.png) |

## Features

### Real-Time Preview & Playback

- Import `.osz` / `.zip` / `.osu` beatmaps, switch difficulties, and play them on the canvas.
- Import `.osk` / `.zip` skins and modify them while preserving the original skin structure.
- Renders an osu!stable-style playfield: columns, notes, long notes, key lighting, hit text, combo, score, and health bar.
- Supports storyboards, background images, and video. The desktop build runs fully offline; videos unsupported by the browser are automatically transcoded for playback.
- Play / pause, timeline scrubbing, volume, scroll speed, background dim, and fullscreen preview.

### Visual `skin.ini` Editor

- Reads `[Mania]` section parameters; sliders, input fields, and per-key settings update the canvas instantly.
- Drag hit-text and combo-number elements directly on the canvas to reposition them.
- Built-in judgment showcase: preview 300MAX / 300 / 200 / 100 / 50 and Miss combo-break recovery.
- Undo, redo, and reset-to-default for easy before/after comparison.

### Canvas Drag & Column Layout

- Drag column widths, column spacing, and element positions directly on the canvas.
- Set background color and opacity per column, or apply a value to all columns at once.
- Adjust `KeyImage` height per column to fix the alignment between the key background and long notes.

### Combo Burst

- Combo burst images appear as a dedicated texture entry in the texture mapper and support batch upload, reordering, and saving as a consecutively numbered `comboburst-mania-0…` sequence.
- Multi-image preview cycles each image left → right before moving to the next.
- `ComboBurstStyle` can be set per key count (4K, 7K, etc.); `ComboBurstRandom` toggles sequential vs. random selection — both found under "Other Options" on the Mania page.
- Missing combo burst textures in an imported skin are not substituted with the game's default; clearing them produces no default fallback on export.

### Texture Replacement & Editing

- Import standard 1× and `@2x` HD textures, as well as multi-frame animation sequences.
- Import dialog shows the expected export filename and specification to reduce naming mistakes.
- Built-in crop, transparent canvas expansion, and stretch-fix tools.
- One-click long-note body generation: auto-generates a full LN body texture from the tail and a target height; can be applied per column or to all columns.

### Export

- Export as `.osk` for direct import into osu!, or as `.zip` for archiving and inspection.
- Only modified textures and parameters are written; unedited content is preserved as-is.
- Switch between the original skin and the edited result in the preview at any time before exporting.

### Built-In Texture Reference Guide

- The Help dialog organizes texture scaling and sizing rules by category: notes, long notes, stage, lighting, HUD, `@2x`, and more.
- Search by texture name or keyword to quickly confirm how a texture behaves in osu!stable.
- Rules are based on osu!stable's 480p layout and 768p texture baseline.

## Usage

| Item | Detail |
| --- | --- |
| Skin format | `.osk` / `.zip` |
| Beatmap format | `.osz` / `.zip` / `.osu` |
| Run mode | Browser (online), Windows portable, or from source |
| Compatibility target | osu!stable mania skin parsing and rendering behavior |
| Data handling | All processing is local by default; nothing is uploaded |

### Online

Open <https://osu-mania-skin-editor.pages.dev/> — no installation required. Skins and beatmaps are processed entirely in the browser and never leave your machine.

### Windows Portable

Download the latest `osu-mania-skin-editor-*-x64.exe` from [Releases](https://github.com/BJZM/osu-mania-skin-editor/releases) and run it. No installation needed; works fully offline.

### Run from Source

Requires Node.js.

```powershell
npm install
npm run serve
```

Then open `http://127.0.0.1:8765/`.

Or launch as a desktop window directly:

```powershell
npm install
npm run desktop
```

Build the Windows portable package:

```powershell
npm install
npm run dist:win
```

The output is placed at `dist/osu-mania-skin-editor-0.5.6-x64.zip` (extracted zip, recommended for fast startup) and `dist/osu-mania-skin-editor-0.5.6-x64.exe` (single-file portable).

## Feedback & Support

The current release is `v0.5.6` and will continue to be iterated. For bugs or feature requests, please open a [GitHub Issue](https://github.com/BJZM/osu-mania-skin-editor/issues).

The **Help** button inside the editor provides a quick texture-rule reference. The **About** button shows the version, license, and third-party notices.

## License

- Source code written for this project is released under the [MIT License](LICENSE), copyright `BJZM`.
- Third-party components, referenced source code, and game assets are attributed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- `docs/lazer-reference/` contains excerpts from [ppy/osu](https://github.com/ppy/osu), used under the MIT license with original copyright headers retained.
- Beatmap parsing uses the project's own `parseOsuBeatmap` by default. Storyboard / video stable-event decoding behavior was cross-referenced against [kionell/osu-parsers](https://github.com/kionell/osu-parsers) (MIT); an optional `BeatmapDecoder` entry point is preserved in the code but the library is not bundled.
- JSZip and UTIF.js in `vendor/` are used under the MIT license.
- Inline SVG icons from [Feather Icons](https://github.com/feathericons/feather) (MIT).
- Video fallback transcoding uses the bundled [BtbN FFmpeg Builds](https://github.com/BtbN/FFmpeg-Builds) `n8.1.3-16-ge0a878dd70` Windows x64 LGPL shared build; output is VP8/WebM. The component is used under **LGPL-3.0-or-later** — dynamic libraries and the standalone process are replaceable. See `vendor/ffmpeg-lgpl-win64/NOTICE.md` for details.
- Default textures and three sets of hitsounds in `assets/default_skin/` originate from the osu! default skin, copyright ppy Pty Ltd, and are **not** covered by this project's MIT license. Non-commercial use only. See `assets/default_skin/NOTICE.md`.
- osu! and osu!mania are trademarks of ppy Pty Ltd. This project is an unofficial third-party tool and is not affiliated with or endorsed by ppy Pty Ltd.
