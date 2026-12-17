# JavaScript Module Index

All files are classic scripts loaded in order from `index.html`. They share the
global scope for `file://` compatibility; keep definitions and load-time calls
ordered according to the groups below.

## Core

- `core/i18n-dictionary.js`: Chinese UI source phrases, English terminology and dynamic-message patterns.
- `core/i18n.js`: language preference, DOM translation, language selector and missing-translation reporting.
- `core/constants.js`: DOM-free shared constants and enums (`LML`, `NOTE_BODY_STYLE`, layout defaults, judgement sequence and timing constants).
- `core/stage-layout.js`: 480p stage width, track limits and clamping.
- `core/state.js`: canvas references, mutable runtime state and audio/image holders.
- `core/bootstrap.js`: exposes `window.APP_INFO` and loads core default skin assets before UI scripts finish.

## Skin

- `skin/skin-ini-keys.js`: official wiki `skin.ini` section/key whitelist and unified `parseManiaImageKeySlot` parser (`window.SkinIniKeys`).
- `skin/skin-ini.js`: `skin.ini` parser and font-prefix rules (`window.SkinIni`).
- `skin/mania-config.js`: Mania config defaults, reads and per-column lookups.
- `skin/parameter-schema-*.js`: parameter metadata grouped by editor tab.
- `skin/parameter-schema.js`: combined parameter schema and texture-name helper.
- `skin/texture-lookup-map.js`: parameter key to skin lookup mapping.

## Parser

- `parser/beatmap-format.js`: `BeatmapDecoder` and native `.osu` parser.
- `parser/storyboard.js`: stable `.osu` / `.osb` storyboard and video event parsing.
- `parser/zip-timing.js`: zip lookup, background and TimingPoints/barlines.
- `parser/beatmap-load.js`: difficulty loading and active note construction.
- `parser/beatmap-import.js`: `.osz` / `.osu` import events.
- `parser/skin-assets.js`: image stores, default skin and frame lookup.
- `parser/skin-hitsound-assets.js`: read-only hitsound catalog and archive filename rules.
- `parser/default-skin-hitsounds.js`: Legacy default hitsound loading, catalog and byte lookup.
- `parser/tiff.js`: TIFF compatibility decoding.
- `parser/skin-import.js`: `.osk` import and texture registration.

## Render

- `render/effects.js`: combo-break render entry.
- `render/fonts.js`: skin digit lookup and text rendering.
- `render/textures.js`: note, key and lighting texture resolution.
- `render/combo.js`: combo rendering.
- `render/comboburst-assets.js`: current-workspace combo burst image set resolution without imported-skin default fallback.
- `render/comboburst.js`: combo milestone selection, side/random behavior and Canvas rendering.
- `render/storyboard-assets.js`: storyboard image/video loading and playback lifecycle.
- `render/storyboard.js`: storyboard command evaluation and Canvas rendering.
- `render/storyboard-composite.js`: throttled offscreen composition for video and heavy storyboards.
- `render/hold-note-geometry.js`: stable hold-note anchor geometry, body texture drawing and hold-note batch rendering.
- `render/frame-playfield.js`: track background, column lines, barlines and judgement line.
- `render/frame-judgement.js`: judgement animation trigger factory.
- `render/frame-key-images.js`: key image and pressed-state drawing factory.
- `render/frame-notes.js`: note/hold-head drawing, preview dummy notes, ordered note index and hit cursor helpers.
- `render/frame-stage-light.js`: stage-light column rendering.
- `render/frame-lighting.js`: LightingN and LightingL effect rendering.
- `render/frame.js`: main Canvas frame orchestration and HUD layering.
- `render/judgements.js`: judgement preview and animations.
- `render/hud.js`: score, accuracy and health display.
- `render/diagnostics.js`: debug rendering, state sync and canvas sizing.
- `render/stage-ui-shared.js`: shared image readiness, blank/alpha probing, WeakMap tint cache, store texture lookup and geometry helpers for stage preview screens.
- `render/song-select-layout.js`: osu!stable song-select carousel geometry and layout metrics.
- `render/song-select-catalog.js`: beatmap grouping, sorting, search filtering and metadata rows for song select.
- `render/song-select-paint-carousel.js`: Canvas drawing for song-select background, mode flash, flyer stars, thumbnails, difficulty stars and carousel cards.
- `render/song-select-paint-chrome.js`: Canvas drawing for song-select top wedge, beatmap info, group/sort dropdowns, tabs and search bar.
- `render/song-select-paint.js`: Canvas drawing for song-select footer, full-screen skin frame composition and top-level paint orchestration.
- `render/song-select-mods-model.js`: mania 3-row 14-slot Mod definitions, conflict state machine and score multiplier calculation.
- `render/song-select-mods.js`: Canvas drawing for mania Mod selection overlay and tooltips.
- `render/song-select-mode.js`: osu!stable mode selection overlay drawing.
- `render/song-select-input.js`: mouse, wheel, drag and scoped capture-phase keyboard input routing for song select.
- `render/song-select-preview.js`: song-select lazy default UI textures, debounced difficulty loading and animation loop.
- `render/pause-paint.js`: pause/fail overlay and button Canvas drawing.
- `render/pause-preview.js`: on-demand pause/fail hover animation loop and gameplay snapshot synchronization.

- `render/ranking-paint.js`: two-page ranking screen Canvas drawing (`window.RankingPaint`).
- `render/ranking-preview.js`: ranking screen pagination, hover animation and snapshot sync (`window.RankingPreview`).

## UI

- `ui/feedback.js`: loading overlay, toasts and slider feedback.
- `ui/layout.js`: sidebar and beatmap statistics layout.
- `ui/transport.js`: playback, seeking, volume and speed.
- `ui/hitsound-playback.js`: beatmap/skin/default hitsound resolution, Web Audio preload and synchronized mixing.
- `ui/ui-sound-playback.js`: unified UI SFX fallback/debounce player, scene looping BGM fade-in/fade-out and window focus fade.
- `ui/hitsound-editor.js`: detailed-settings hitsound window, default fallback display, replacement overlay and undo-aware export.
- `ui/comboburst-editor.js`: texture-mapping combo burst item, multi-image import menu, numbered image maintenance, undo-aware writes and left/right loop preview.
- `ui/canvas-element-index.js`: selectable canvas element bounds index.
- `ui/canvas-editor.js`: selected canvas element card synchronization.
- `ui/ini-export.js`: generated `skin.ini` text.
- `ui/param-core.js`: parameter mutation and editor tabs.
- `ui/texture-resolve.js`: texture aliases and fallback candidates.
- `ui/texture-control-thumbnails.js`: thumbnail rendering and animation playback.
- `ui/texture-control-score-percent.js`: accuracy-bar transparent padding controls.
- `ui/texture-control-param.js`: single texture parameter control.
- `ui/texture-control-track-group.js`: per-track texture parameter grouping.
- `ui/texture-control-font-glyph.js`: font glyph preview blocks.
- `ui/texture-control-colours.js`: per-track colour manager.
- `ui/texture-controls.js`: category expansion helper.
- `ui/texture-solid-shape-geometry.js`: solid texture dimension validation, colour/shape normalizers and vector path/arrow drawing.
- `ui/texture-solid-shape-factory.js`: 8-SEDT pixel-boundary stroke rasterizer and solid shape canvas factory.
- `ui/param-render-controls.js`: parameter card builders by control type (number, boolean, select, colour, array, texture, text).
- `ui/param-render.js`: parameter panel renderer, font glyph blocks and category sections.
- `ui/texture-project-archive.js`: editable texture project manifest, hidden source snapshots and archive restore.
- `ui/export.js`: texture upload entry and editable/release skin export modes.
- `ui/history-slices.js`: snapshot cloning helpers and ordered undo/reset history slice registry (`registerHistorySlice` / `resetHistorySlices`).
- `ui/history.js`: snapshot orchestration, undo/redo, history transactions, mutation event subscription (`onSkinHistoryMutation`) and default skin reset.
- `ui/editor-card-controls.js`: selected-card controls and quick actions.
- `ui/editor-dialog.js`: editor shell and initialization coordinator.
- `ui/animation-editor.js`: multi-frame texture editor.
- `ui/texture-upload.js`: single texture upload flow.
- `ui/texture-image-editor-create-state.js`: solid texture creator state, baseline dirty tracking, corner limits and preview rendering.
- `ui/texture-image-editor-create-inputs.js`: solid texture creator form input sync and DOM event bindings.
- `ui/texture-image-editor-create.js`: solid texture creator tab management and save controller.
- `ui/texture-image-editor-save-close.js`: KeyImage/standard/long-body save pipelines, target refresh and single-texture reset.
- `ui/texture-image-editor-window.js`: texture editor history/import sync, open/close lifecycle and floating window drag/docking.
- `ui/texture-image-editor-*.js`: live texture crop, transform, long-body, history,
  KeyImage grouping and serialization modules.
- `ui/texture-image-editor.js`: texture image editor state and DOM initialization.
- `ui/canvas-key-image-height.js`: KeyImage height baselines, magnet and persistence.
- `ui/canvas-interactions.js`: canvas selection and drag behavior.
- `ui/shortcuts.js`: keyboard shortcuts.
- `ui/scene-layer-catalog.js`: declarative 5-scene layer catalog, search filtering, and normalized canvas highlight rect resolution.
- `ui/left-info-panel.js`: collapsible left sidebar, top-row expandable layer search bar, and details/layers section fold state machine.
- `ui/left-layer-panel.js`: left sidebar compact layer tree renderer, shared highlight overlay, and bidirectional canvas/editor sync.
- `ui/app-shell.js`: final startup wiring.
- `ui/agent-session-config-hitsounds.js`: Agent session config parameter patch/reset and hitsound operations.
- `ui/agent-session-textures.js`: Agent session texture inspect, upload, edit, stretch-fix, create and long-body automation.
- `ui/agent-session-preview-export.js`: Agent session preview capture, validation and package export.
- `ui/agent-session.js`: semantic Agent session core, revision checks, transaction undo and local Agent Bridge dispatch.
- `ui/stage-view-tabs.js`: right-hand vertical stage view rail (`gameplay`, `song-select`, `pause`, `fail`) and view lifecycle coordination.
