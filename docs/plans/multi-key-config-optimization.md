# Spec: Multi-K Configuration Creation & Isolation Optimization

> 状态：已完成（历史归档；Batch 1/2 全部核心能力已落地）
> Target: `osu!mania Skin Editor` (osu!stable compatibility).
> Audience: Coding agents implementing this refactor.

## 0. Hard Invariants (Must Not Violate)

1. **osu!stable target**: All fallback, texture lookup, and collision rules must match osu!stable behavior (not lazer-only behavior).
2. **UI style (`AGENTS.md`)**:
   - Modals, cards, banners: dark background, rounded corners, shadow hierarchy, **NO `1px` white or semi-transparent white border**.
   - Buttons: flat `.btn` / `.btn-primary` / `.btn-secondary` / `.btn-danger`, `border: none`, hover `#ffffff` bg + `#111118` text (`box-shadow: none`), active `scale(0.96)` + `#e2e2e8`, disabled `opacity: 0.45` + `not-allowed`.
3. **Undo/Redo completeness (`AGENTS.md`)**:
   - Every mutation to `maniaSkinConfigurations`, `skinImageStore`, `userReplacedTextures`, `activeEditorKeyCount`, or `ImageLookups` MUST go through `recordSkinUndoBeforeChange` / history transaction.
   - Undo/Redo must keep key pills, param panel, `rawIniTextarea`, texture picker, canvas preview, and exported archive in sync.
4. **Build pipeline**: After modifying `src/js/**`, `src/css/**`, or `src/html/**`, rebuild bundles before running E2E:
   ```bash
   npm run build:css && npm run build:js && npm run build:html
   npm run check
   npx playwright test tests/e2e/missing-key-config.spec.js
   ```

---

## 1. Root-Cause Bug Inventory

| ID | Category | Code Anchor | Root Cause |
|---|---|---|---|
| B1 | Trigger timing | `src/js/parser/beatmap-import.js:181-184`, `src/js/parser/builtin-beatmap.js:319-322`, `src/js/ui/startup-actions.js:159-173`, `src/js/ui/missing-key-config.js:12` | `loadBeatmapDifficulty()` runs before `markStartupBeatmapReady()`. `shouldPromptMissingManiaKeyConfig()` requires `isStartupWorkspaceReady() === true`, so skin-first → beatmap-second silently skips the prompt. |
| B2 | Default workspace pollution | `src/js/parser/beatmap-load.js:29-31` | Switching difficulties in default skin workspace calls `activateEditableDefaultSkinWorkspace(keys)` → `ensureManiaConfigForKeys(keys)`, silently inserting unedited `[Mania]` sections without undo. |
| B3 | Non-stable fallback | `src/js/skin/mania-config.js:8-17` | `getManiaConfigForKeys(keyCount)` borrows the nearest existing K (e.g. 4K for 5K) instead of osu!stable default parameters. |
| B4 | Silent creation on click | `src/js/ui/canvas-interactions.js:188-192` (+ 19 other `ensureManiaConfigForKeys` sites) | `mousedown` mutates `maniaSkinConfigurations` before `recordSkinUndoBeforeChange`, bypassing the declined prompt, skipping key-pill refresh, and omitting `_useDefaultSkinForUnsetManiaTextures`. |
| B5 | Key-count split | `src/js/core/state.js:124-130`, `src/js/ui/param-core.js:440-449`, `src/js/ui/texture-upload.js:109`, `src/js/ui/texture-image-editor-targets.js:171` | Switching key pill in editor changes `activeEditorKeyCount`, but texture upload/edit inside the same modal reads `getActiveKeyCount()` (current beatmap's K), mutating the wrong K. |
| B6 | Hardcoded 4K fallback | `src/js/ui/param-render.js:196`, `src/js/ui/texture-resolve.js:327`, `src/js/ui/texture-control-param.js:197` | Uses `maniaSkinConfigurations.get(4)` instead of `getManiaConfigForKeys(keys)`. |
| B7 | No-`skin.ini` skin wiped | `src/js/ui/missing-key-config.js:56` | Unconditionally sets `_useDefaultSkinForUnsetManiaTextures = true`; for skins without `skin.ini` relying on root `mania-note1.png` etc., confirming creation hides all imported root textures. |
| B8 | Per-K textures clobber all K | `src/js/ui/texture-upload.js:300-364`, `src/js/ui/animation-editor.js:538-547`, `src/js/ui/texture-image-editor-store-serialize.js:93-106` | Editing `StageLeft/Right/Bottom/Hint/Light`, `LightingN/L` overwrites root default files and loops over all `maniaSkinConfigurations` + `globalSkinImageLookups`. |
| B9 | Per-track filename collision across K | `src/js/ui/texture-upload.js:176-188`, `src/js/ui/texture-image-editor-longbody-apply.js:205-207`, `src/js/ui/texture-image-editor-targets.js:63-65` | Auto-generated names (`*_col1`, `longbody-body_col1l`) omit key count, so editing col 1 in 5K overwrites col 1 in 4K. |
| B10 | Missing cross-K reference & KeyImage guard | `src/js/ui/texture-image-editor-state.js:379`, `src/js/ui/texture-image-editor-save-close.js:230-312`, `src/js/ui/canvas-key-image-height.js:576-686` | `collectTexturePathReferences` called without `{ allKeyCounts: true }`; `applyKeyImageTextureEditPipeline` and `handleKeyImageHeightDragEnd` lack `_useDefaultSkinForUnsetManiaTextures` guard, overwriting imported `mania-key*.png`. |
| B11 | Global lookup pollution | `src/js/ui/texture-param-lookup.js:80-87,140-147` | Writes/deletes per-track & per-K keys into `globalSkinImageLookups`, leaking into other K panels via `getTextureParamIniValue()` (`texture-resolve.js:357,383`). |
| B12 | Export vs preview mismatch & collision bug | `src/js/ui/export.js:143-162,201-276`, `src/js/ui/texture-resolve.js:142-150,215-223`, `src/js/ui/texture-project-archive.js:353-360` | (a) `rawIniTextarea` / copy omits `Default_<K>K/`; (b) `hasZipAssetCollision` uses `allowNested=true` (false positives on `4K/mania-note1.png`); (c) `texture-resolve.js` uses lowercase `default_${keys}k/` + unawaited `void ...then(...)` race; (d) `_useDefaultSkinForUnsetManiaTextures` not persisted in editable project manifest. |
| B13 | `ColumnRight` & selection state | `src/js/skin/mania-config.js:66-67`, `src/js/ui/missing-key-config.js:36-102` | `ColumnRight` hardcoded to `19` for all K (breaks coupled `ColumnStart`/`ColumnRight` math in `param-core.js:162-175`); `selectedCanvasElement` not cleared/synced on K creation. |

---

## 2. Implementation Plan (2 Batches, 4 Phases)

### Batch 1: Phase 1 + Phase 2 (UX, Entry Points, State Integrity)

#### Phase 1: Unified Key-Config Creation & Management
1. **Extend `src/js/skin/mania-config.js`**:
   - Add `mapColumnIndex(targetKeys, sourceKeys, col)`:
     - If `targetKeys % 2 === 1 && col === Math.floor(targetKeys / 2)`: return `sourceKeys % 2 === 1 ? Math.floor(sourceKeys / 2) : Math.max(0, Math.floor(sourceKeys / 2) - 1)`.
     - Else map symmetrically by edge distance `d = Math.min(col, targetKeys - 1 - col)` onto `[0, sourceKeys - 1]`.
   - Add `createManiaKeyConfigFromExisting(targetKeys, sourceKeys, options = {})`:
     - Copy scalar/style fields (`HitPosition`, `ScorePosition`, `ComboPosition`, `LightPosition`, `BarLineHeight`, `ShowJudgementLine`, `KeysUnderNotes`, `LightFramePerSecond`, `ComboBurstStyle`, `NoteBodyStyle`, `WidthForNoteHeightScale`, `UpsideDown`, `StageSeparation`, `ColourBarline`, `ColourHold`, `ComboBreakColour`, `FontCombo`, `ComboOverlap`, `FontScore`, `ScoreOverlap`, `SkinVersion`).
     - Map per-column arrays (`ColumnWidth`, `ColumnColour`, `ColourLight`, `ExplosionWidth`, `HoldNoteLightWidth`) via `mapColumnIndex`; map `ColumnSpacing` (length `targetKeys - 1`) and `ColumnLineWidth` (preserve outer borders `[0]` and `[last]`, fill inner from source inner).
     - Keep stage center X aligned with source (clamp `ColumnStart` if overflowing right) and call `syncColumnRightFromLayout(cfg, targetKeys)`.
     - Copy `StageLeft/Right/Bottom/Hint/Light`, `LightingN/L` lookups from source `ImageLookups`.
     - Map per-track lookups (`NoteImage*`, `NoteImage*H/L/T`, `KeyImage*`, `KeyImage*D`) via `mapColumnIndex` using source's effective paths (reference existing paths only, no image duplication).
     - Set `cfg._useDefaultSkinForUnsetManiaTextures = false`.
   - In `createDefaultManiaSkinConfiguration`: keep defaults intact, and in `createMissingManiaKeyConfigFromDefault` call `syncColumnRightFromLayout(cfg, keys)` so `ColumnRight` matches `ColumnStart` + `ColumnWidth`.
2. **Upgrade `src/html/partials/missing-key-config-modal.html` & `src/js/ui/missing-key-config.js`**:
   - Support creation modes:
     - When `maniaSkinConfigurations.size > 0`: radio/option for (1) **Copy & adapt from existing K** (default, source selector defaulting to nearest K) vs (2) **Create from osu!stable default skin** (`_useDefaultSkinForUnsetManiaTextures = true`).
     - When `maniaSkinConfigurations.size === 0` (e.g. no `skin.ini`): (1) **Keep current skin textures + default `[Mania]` params** (default, `_useDefaultSkinForUnsetManiaTextures = false`) vs (2) **Create from osu!stable default skin** (`_useDefaultSkinForUnsetManiaTextures = true`).
   - Add `openAddManiaKeyConfigModal(defaultKeyCount)` for active creation (select any missing K in `1..18`).
   - Add `deleteManiaKeyConfig(keyCount)` (guarded when `maniaSkinConfigurations.size >= 2`, with confirm + `recordSkinUndoBeforeChange` + full UI/canvas/ini refresh).
   - On creation: clear/resync `selectedCanvasElement` and `canvasSelectedCard`.
3. **Add UI entry points**:
   - `src/html/partials/skin-editor-modal.html` & `src/js/ui/param-core.js` (`updateSkinEditorKeyPills`): append `+` button to add a K config, and delete button for active K when `readKeys.length >= 2`.
   - `src/js/ui/param-render.js` (L200–L215): add a "创建 {keys}K 配置" button in the empty `[Mania]` state.
   - Canvas non-blocking banner (when user declines prompt): show compact dark pill `"当前皮肤无 {keys}K 配置 · 创建"` to reopen the modal without switching difficulties.

#### Phase 2: Fix Trigger Timing, Read-Only Fallback & Key-Count Ownership
1. **Fix startup prompt timing**:
   - In `src/js/ui/startup-actions.js` (`markStartupBeatmapReady`), if `isStartupWorkspaceReady() && currentBeatmap`, call `syncMissingManiaKeyConfigPrompt(activeKeys)`.
2. **Default workspace lazy creation**:
   - In `src/js/parser/beatmap-load.js` (L29–L31): do NOT call `ensureManiaConfigForKeys(keys)` on difficulty switch; only update preview key count. Create K lazily on first actual edit inside `recordSkinUndoBeforeChange`.
3. **osu!stable-aligned read-only fallback**:
   - In `src/js/skin/mania-config.js` (`getManiaConfigForKeys`): when `!maniaSkinConfigurations.has(keyCount)`, return a cached read-only default config (`createDefaultManiaSkinConfiguration(keyCount)`) without mutating `maniaSkinConfigurations` and without borrowing nearest K.
4. **Block silent creation on `mousedown` / edits**:
   - `src/js/ui/canvas-interactions.js` (L188–L192): read via `getManiaConfigForKeys(keys)`, never call `ensureManiaConfigForKeys` on `mousedown`.
   - Introduce `requireEditableManiaConfigForKeys(keys)` used by drag-move start, card controls, `onParamChange`, and texture edit/upload:
     - Existing K → return `cfg`.
     - Default workspace → create inside undo transaction & refresh pills.
     - Imported skin missing K → abort mutation and open creation modal.
5. **Split canvas vs editor key count**:
   - Define `getCanvasKeyCount()` (beatmap K, fallback `activeEditorKeyCount`) and `getEditorKeyCount()` (`activeEditorKeyCount` when editor/texture modal is active, else `getCanvasKeyCount()`).
   - Route all modal-originated texture operations (`texture-upload.js`, `texture-image-editor-targets.js`, `texture-existing-picker.js`, `param-core.js:367`) to `getEditorKeyCount()`.
   - Replace hardcoded `maniaSkinConfigurations.get(4)` in `param-render.js:196`, `texture-resolve.js:327`, `texture-control-param.js:197` with `getManiaConfigForKeys(keys) || {}`.

---

### Batch 2: Phase 3 + Phase 4 (Per-K Texture Isolation & Export Consistency)

#### Phase 3: Per-K Texture Isolation & Cross-K Reference Safety
1. **Scope non-per-track Mania textures to target K**:
   - `src/js/ui/texture-upload.js` (L241–L366), `src/js/ui/animation-editor.js` (L523–L550), `src/js/ui/texture-image-editor-store-serialize.js` (L93–L107):
     - For per-K Mania lookups (`StageLeft/Right/Bottom/Hint/Light`, `LightingN/L`, i.e. `!info.isGlobal`): write `ImageLookups` ONLY to target K's `cfg`; never loop all `maniaSkinConfigurations` and never write `globalSkinImageLookups`.
     - If default filename collides with root skin asset or another K, save under `${keys}k_<base>` instead of overwriting root `mania-stage-*.png`.
2. **Namespace per-track generated filenames by K**:
   - `src/js/ui/texture-upload.js` (L168–L190) & `src/js/ui/texture-image-editor-longbody-apply.js` (L205–L207): include `${keys}k_` when multi-K or colliding (e.g. `longbody-body_${keys}k_col${col + 1}l`).
3. **Cross-K reference checks & `KeyImage` guard**:
   - `src/js/ui/texture-image-editor-state.js` (L379) & `src/js/ui/canvas-key-image-height.js` (L576–L577): pass `{ allKeyCounts: true }` to `collectTexturePathReferences`.
   - `src/js/ui/texture-image-editor-save-close.js` (L252–L284) & `src/js/ui/canvas-key-image-height.js` (L643–L686): add `_useDefaultSkinForUnsetManiaTextures` guard forcing independent copy when target default filename exists in `skinImageStore`.
   - `src/js/ui/texture-param-lookup.js` (L80–L87, L140–L147): restrict `globalSkinImageLookups` reads/writes/deletes to `info.isGlobal === true` only.

#### Phase 4: Export, Preview & Project Persistence Alignment
1. **Root-only collision check (`src/js/ui/export.js:143-162,244`)**:
   - Pass `allowNested = false` to `hasZipAssetCollision` in `applyDefaultOnlyManiaExportOverrides` (osu!stable only resolves unmapped default names from skin root).
2. **Unify `Default_${keys}K/` casing & remove async race (`src/js/ui/texture-resolve.js:142-150,215-223`)**:
   - Change `default_${keys}k/` → `Default_${keys}K/`.
   - Remove fire-and-forget `void textureProjectCanvasToBlob(...).then(...)`; instead mark materialized default frames synchronously and let `buildSkinArchiveBlob` encode them during export (eliminating undo/export races).
3. **Preview/export parity & manifest persistence**:
   - Extract `computeDefaultOnlyExportLookupOverrides(zip, cfg, keys)` so `rawIniTextarea` / copy reflects export paths (or annotates pending `Default_<K>K/` materialization).
   - Persist `defaultOnlyManiaKeys: number[]` in `src/js/ui/texture-project-archive.js` (L353–L360) and restore `_useDefaultSkinForUnsetManiaTextures` on re-import.

---

## 3. Verification Matrix (`tests/e2e/missing-key-config.spec.js`)

| # | Test Case | Key Assertions |
|---|---|---|
| T1 | Dual startup order | Skin-first → missing-K beatmap AND beatmap-first → missing-K skin both open `#missingKeyConfigModal`. |
| T2 | Clone from existing K | 4K → 5K/7K: symmetric `ColumnWidth`, synced `ColumnRight`, inherited `HitPosition` & stage/note lookups, zero `Default_5K/` entries on export. |
| T3 | Create from default skin | 5K isolated from root `mania-*`, `Default_5K/` only exported for root-level collisions (subfolder `4K/mania-note1.png` does NOT trigger `Default_5K/`). |
| T4 | Active add & delete K + Undo/Redo | Key pill `+` adds 8K, delete removes 8K; `Ctrl+Z` / `Ctrl+Y` restores pills, params, `rawIniTextarea`, and canvas. |
| T5 | No-`skin.ini` skin | Root `mania-note1.png` remains visible after confirming default mode ("keep skin textures"). |
| T6 | Decline & no silent creation | Click "No" → click canvas track (`mousedown`) → `maniaSkinConfigurations.has(5)` stays `false`; banner button reopens modal. |
| T7 | Editor pill vs beatmap K | On 4K beatmap, switch pill to 5K, edit param + upload texture → only 5K changes, 4K untouched. |
| T8 | Cross-K texture isolation | In 5K: upload `StageLeft`/`StageLight`, edit `KeyImage`, drag key height, apply longbody → 4K/6K/7K textures & lookups unchanged. |
| T9 | Default workspace browsing | In default skin workspace, switch 4K → 5K → 6K without editing → `maniaSkinConfigurations` does NOT accumulate 5K/6K. |
