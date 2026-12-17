// ============================================================================
// state.js - 全局状态、DOM 引用与动画时钟
// 依赖：core/constants.js、core/stage-layout.js
// ============================================================================

(function (window) {
        'use strict';

        let isSkinLoading = false; // 皮肤加载状态标记

        let skinImageStore = new Map();
        let skinFallbackImageStore = new Map();
        let skinHitsoundCatalog = new Map();
        let skinHitsoundSummary = {
            groupCount: 0,
            fileCount: 0,
            selectedFileCount: 0
        };
        // 详细设置里的皮肤音效替换先作为虚拟覆盖层保存，导出时才写入 ZIP。
        // 这样撤回、复原初始皮肤与导出后继续撤回都不会破坏导入的原始资源。
        let skinHitsoundReplacements = new Map();
        let defaultSkinImageStore = new Map();
        let defaultSkinFallbackStore = new Map();
        let isDefaultSkinLoaded = false;
        let maniaSkinConfigurations = new Map();
        let globalSkinImageLookups = new Map();
        // skin.ini [General] Version 的全局快照（默认 2.7，即支持 @2x 与现代 Mania 排版的版本）。
        // 必须声明在脚本顶层：parseSkinIniLazer 负责写入，getManiaSkinConfig 与 renderer.js
        // 的 ColumnLineWidth 着色逻辑都要读取它（此前它是 parseSkinIniLazer 内的局部 let，
        // 导致「配置表为空时」渲染直接抛 ReferenceError: globalSkinVersion is not defined）。
        let globalSkinVersion = 2.7;
        let activeSkinBlobUrls = [];

        // ===== 可视化皮肤编辑器 & skin.ini 参数配置全局状态 =====
        let currentSkinZip = null;
        let currentSkinFileName = 'Custom_Mania_Skin';
        let currentSkinMetadata = {
            general: {
                Name: 'Custom Mania Skin',
                Author: 'Unknown',
                Version: 'latest',
                AnimationFramerate: -1,
                CursorRotate: 0,
                CursorExpand: 1,
                CursorCentre: 1,
                ComboBurstRandom: 0,
            },
            colours: {},
            fonts: {},
            rawSections: {},
            rawIniText: ''
        };
        let userReplacedTextures = new Map();
        // 记录从贴图库删除的资源文件名；导出时据此移除原始包条目，并允许撤销恢复。
        let deletedSkinTexturePaths = new Set();
        // 记录通过创建贴图功能生成的纯色贴图参数；支持在全部贴图区域对其进行二次编辑
        let createdSkinTextureParams = new Map();
        // score-percent 首次被编辑器改写前保留可见百分号字形；用于在透明垫片模式下
        // 重新开启百分号时恢复同一套皮肤的原始字形，而不是退化成固定占位图。
        let scorePercentSourceImages = new Map();
        let initialSkinSnapshot = null;
        let canvasEditMode = true;
        let selectedCanvasElement = null;
        let canvasInteractiveElements = [];
        let isDraggingCanvasElement = false;
        let canvasDragState = null;
        let selectionAnimStartTime = 0;
        let closingCanvasSelection = null;
        let canvasCardHideTimer = 0;
        let currentTrackDragMode = 'auto'; // 'auto' | 'width' | 'spacing'
        let activeEditorTab = 'mania';
        let activeEditorKeyCount = 4;
        function getCanvasKeyCount() {
            if (currentBeatmap && currentBeatmap.keys) return currentBeatmap.keys;
            if (currentBeatmap && currentBeatmap.difficulty && currentBeatmap.difficulty.circleSize) return Math.round(currentBeatmap.difficulty.circleSize);
            if (activeEditorKeyCount) return activeEditorKeyCount;
            if (maniaSkinConfigurations.size > 0) return maniaSkinConfigurations.keys().next().value || 4;
            return 4;
        }
        function isKeyCountModalActive() {
            if (typeof document === 'undefined') return false;
            const skinModal = document.getElementById('skinEditorModal');
            const textureModal = document.getElementById('textureImageEditorModal');
            return !!(
                (skinModal && skinModal.classList.contains('active') && !skinModal.classList.contains('is-closing')) ||
                (textureModal && textureModal.classList.contains('active') && !textureModal.classList.contains('is-closing'))
            );
        }
        function getEditorKeyCount() {
            if (isKeyCountModalActive() && activeEditorKeyCount) {
                return activeEditorKeyCount;
            }
            return getCanvasKeyCount();
        }
        function getActiveKeyCount() {
            return getCanvasKeyCount();
        }
        let paramSearchQuery = '';
        let isFontsAdvancedExpanded = false;
        // 参数面板「分类折叠」状态：key = `${tab}::${category}`，只记忆用户手动折叠过的分类
        let collapsedParamCategories = new Set();
        let targetTextureUploadKey = null;
        let targetTextureUploadFilename = null;
        let targetTextureUploadParamKey = null;
        let targetTextureUploadColIndex = null;
        let targetTextureUploadKeyCount = null;
        let openAnimTextureEditor = null;
        let closeAnimTextureEditor = null;
        let textureUploadUi = null;
        let testHoldingUntil = 0;
        let testComboBreakUntil = 0;
        // 按键发光 (StageLight) 预览：> performance.now() 期间强制所有轨道视为「按下」，
        // 便于在参数面板里直接看到 ColourLight 的颜色效果（发光只在按住时可见）。
        let testLightUntil = 0;


        // 判定提示演示状态与参数
        let isPreviewJudgementActive = false;
        let judgementPreviewIndex = 0;
        let lastPreviewTickTime = 0;
        let previewSimCombo = 100;
        let previewSavedCombo = 0;
        let previewBreakResumeTime = 0;
        let playbackBreakResumeTime = 0;
        let playbackSavedCombo = 0;

        // 连击提示图仅控制编辑器内预览；osu!stable 的游戏内总开关无法由皮肤控制。
        let isComboburstPreviewEnabled = false;

        // osu! wiki 规范: [Fonts] 及 Mania 模式数字贴图与重叠量配置
        let skinFontsConfig = {
            scorePrefix: 'score',
            scoreOverlap: 0,
            comboPrefix: 'combo',
            comboOverlap: 0,
            hitCirclePrefix: 'default',
            hitCircleOverlap: -2,
            hasExplicitScoreOverlap: false,
            hasExplicitComboOverlap: false,
            hasExplicitComboPrefix: false
        };

        let beatmaps = [];
        let currentBeatmap = null;
        let currentTimingPoints = [];
        let currentManiaScrollState = null;
        let enableStoryboard = true;
        let enableVideo = true;
        let ignoreBeatmapHitsounds = false;
        let activeNotes = [];
        let isPreviewMode = false;
        let musicVolume = 0.8;
        let effectVolume = 0.8;
        let musicMuted = false;
        let effectMuted = false;
        let audio = new Audio();
        let audioBlobUrl = null;
        let hasBeatmapAudioSource = false;
        let virtualPlaybackTimeSec = 0;
        let virtualPlaybackLastPerfMs = 0;
        let virtualPlaybackDurationSec = 0;

        // osu!stable / lazer 常用默认流速为 24 (范围 1~40)
        let scrollSpeed = 24;
        let isPlaying = false;
        let animationId;
        let judgements = [];
        let activeExplosions = [];

        // ===== 画布特效动画时钟（暂停即冻结）=====
        // 打击特效 (LightingN/L) 这类「演出型」动画原先用 performance.now() 计时，
        // 于是暂停后它仍会继续播放并在 ~200ms 内消失 —— 想点选/调宽度时特效已经没了。
        // 改为一条「只在播放时前进」的虚拟时钟：
        //   · 播放中 / 纯皮肤预览模式 → 与真实时间同速前进
        //   · 暂停时 → 完全冻结，特效定格在暂停那一刻，方便在画布上选中
        let effectAnimClockMs = 0;
        let effectAnimClockLastReal = performance.now();
        function updateEffectAnimClock() {
            const now = performance.now();
            let dt = now - effectAnimClockLastReal;
            effectAnimClockLastReal = now;
            if (!(dt > 0)) dt = 0;
            if (dt > 250) dt = 250; // 后台标签页 / 卡顿造成的跳变做钳制，避免动画瞬移
            if (isPlaying || isPreviewMode) effectAnimClockMs += dt;
            return effectAnimClockMs;
        }

        let debugMode = false;

        let comboAnimState = {
            lastCombo: 0,
            incStartTime: -1000,
            breakStartTime: -1000,
            breakCount: 0,
            holdColourActive: false,
            holdColourCurrent: { r: 255, g: 255, b: 255, a: 255 },
            holdColourFrom: { r: 255, g: 255, b: 255, a: 255 },
            holdColourTarget: { r: 255, g: 255, b: 255, a: 255 },
            holdColourTransitionStartTime: -1000,
        };

        let canvasBgImage = new Image();
        let hasCanvasBg = false;

        const ui = {
            osz: document.getElementById('oszInput'), osk: document.getElementById('oskInput'),
            oszWrapper: document.getElementById('oszWrapper'), oskWrapper: document.getElementById('oskWrapper'),
            oszFileName: document.getElementById('oszFileName'),
            oskFileName: document.getElementById('oskFileName'),
            diff: document.getElementById('diffSelect'),
            diffBtn: document.getElementById('diffSelectBtn'),
            diffLabel: document.getElementById('diffSelectLabel'),
            diffMenu: document.getElementById('diffMenu'),
            diffDropdown: document.getElementById('diffDropdownWrapper'),
            speedRange: document.getElementById('speedRange'), speedText: document.getElementById('speedText'),
            dimRange: document.getElementById('dimRange'), dimText: document.getElementById('dimText'),
            sidebarResizer: document.getElementById('sidebarResizer'),
            bg: document.getElementById('bg-image'), bgOverlay: document.getElementById('bg-overlay'),
            stats: {
                diff: document.getElementById('stat-diff'), stars: document.getElementById('stat-stars'),
                keys: document.getElementById('stat-keys'),
                time: document.getElementById('stat-time'), notes: document.getElementById('stat-notes'),
                holds: document.getElementById('stat-holds')
            },
            // 播放器控制器组件
            playerControls: document.getElementById('playerControls'),
            progressRange: document.getElementById('progressRange'),
            currentTimeText: document.getElementById('currentTimeText'),
            remainTimeText: document.getElementById('remainTimeText'),
            playPauseBtn: document.getElementById('playPauseBtn'),
            volumeRange: document.getElementById('volumeRange'),
            volumeText: document.getElementById('volumeText'),
            volumeMuteBtn: document.getElementById('volumeMuteBtn'),
            effectsVolumeRange: document.getElementById('effectsVolumeRange'),
            effectsVolumeText: document.getElementById('effectsVolumeText'),
            effectsVolumeMuteBtn: document.getElementById('effectsVolumeMuteBtn'),
            // 加载与通知组件
            loadingOverlay: document.getElementById('loadingOverlay'),
            loadingTitle: document.getElementById('loadingTitle'),
            loadingPercent: document.getElementById('loadingPercent'),
            progressBarFill: document.getElementById('progressBarFill'),
            loadingFileText: document.getElementById('loadingFileText'),
            toastContainer: document.getElementById('toastContainer'),
            canvasWrapper: document.getElementById('canvasWrapper'),
            fullscreenBtn: document.getElementById('fullscreenBtn')
        };
        let prevCanvasBgImage = null;
        let bgFadeStartTime = 0;
        let bgDim = 80; // 背景暗化百分比 (0 ~ 100)，默认 80%
        let pageBgUrl = null;
        let loadedOszForBg = false;

        function formatPlayerTime(seconds) {
            if (!seconds || isNaN(seconds) || seconds < 0) return '00:00';
            const s = Math.floor(seconds);
            const m = Math.floor(s / 60);
            const remSec = s % 60;
            return `${String(m).padStart(2, '0')}:${String(remSec).padStart(2, '0')}`;
        }
        function formatFontPrefix(prefix) {
            if (!prefix) return '';
            const p = prefix.trim();
            if (p.endsWith('-') || p.endsWith('/')) return p;
            return p + '-';
        }

        const api = {
            ui,
            getCanvasKeyCount,
            isKeyCountModalActive,
            getEditorKeyCount,
            getActiveKeyCount,
            updateEffectAnimClock,
            formatPlayerTime,
            formatFontPrefix
        };
        Object.assign(window, api);

        const mutableBindings = {
            isSkinLoading: [() => isSkinLoading, (v) => { isSkinLoading = v; }],
            skinImageStore: [() => skinImageStore, (v) => { skinImageStore = v; }],
            skinFallbackImageStore: [() => skinFallbackImageStore, (v) => { skinFallbackImageStore = v; }],
            skinHitsoundCatalog: [() => skinHitsoundCatalog, (v) => { skinHitsoundCatalog = v; }],
            skinHitsoundSummary: [() => skinHitsoundSummary, (v) => { skinHitsoundSummary = v; }],
            skinHitsoundReplacements: [() => skinHitsoundReplacements, (v) => { skinHitsoundReplacements = v; }],
            defaultSkinImageStore: [() => defaultSkinImageStore, (v) => { defaultSkinImageStore = v; }],
            defaultSkinFallbackStore: [() => defaultSkinFallbackStore, (v) => { defaultSkinFallbackStore = v; }],
            isDefaultSkinLoaded: [() => isDefaultSkinLoaded, (v) => { isDefaultSkinLoaded = v; }],
            maniaSkinConfigurations: [() => maniaSkinConfigurations, (v) => { maniaSkinConfigurations = v; }],
            globalSkinImageLookups: [() => globalSkinImageLookups, (v) => { globalSkinImageLookups = v; }],
            globalSkinVersion: [() => globalSkinVersion, (v) => { globalSkinVersion = v; }],
            activeSkinBlobUrls: [() => activeSkinBlobUrls, (v) => { activeSkinBlobUrls = v; }],
            currentSkinZip: [() => currentSkinZip, (v) => { currentSkinZip = v; }],
            currentSkinFileName: [() => currentSkinFileName, (v) => { currentSkinFileName = v; }],
            currentSkinMetadata: [() => currentSkinMetadata, (v) => { currentSkinMetadata = v; }],
            userReplacedTextures: [() => userReplacedTextures, (v) => { userReplacedTextures = v; }],
            deletedSkinTexturePaths: [() => deletedSkinTexturePaths, (v) => { deletedSkinTexturePaths = v; }],
            createdSkinTextureParams: [() => createdSkinTextureParams, (v) => { createdSkinTextureParams = v; }],
            scorePercentSourceImages: [() => scorePercentSourceImages, (v) => { scorePercentSourceImages = v; }],
            initialSkinSnapshot: [() => initialSkinSnapshot, (v) => { initialSkinSnapshot = v; }],
            canvasEditMode: [() => canvasEditMode, (v) => { canvasEditMode = v; }],
            selectedCanvasElement: [() => selectedCanvasElement, (v) => { selectedCanvasElement = v; }],
            canvasInteractiveElements: [() => canvasInteractiveElements, (v) => { canvasInteractiveElements = v; }],
            isDraggingCanvasElement: [() => isDraggingCanvasElement, (v) => { isDraggingCanvasElement = v; }],
            canvasDragState: [() => canvasDragState, (v) => { canvasDragState = v; }],
            selectionAnimStartTime: [() => selectionAnimStartTime, (v) => { selectionAnimStartTime = v; }],
            closingCanvasSelection: [() => closingCanvasSelection, (v) => { closingCanvasSelection = v; }],
            canvasCardHideTimer: [() => canvasCardHideTimer, (v) => { canvasCardHideTimer = v; }],
            currentTrackDragMode: [() => currentTrackDragMode, (v) => { currentTrackDragMode = v; }],
            activeEditorTab: [() => activeEditorTab, (v) => { activeEditorTab = v; }],
            activeEditorKeyCount: [() => activeEditorKeyCount, (v) => { activeEditorKeyCount = v; }],
            paramSearchQuery: [() => paramSearchQuery, (v) => { paramSearchQuery = v; }],
            isFontsAdvancedExpanded: [() => isFontsAdvancedExpanded, (v) => { isFontsAdvancedExpanded = v; }],
            collapsedParamCategories: [() => collapsedParamCategories, (v) => { collapsedParamCategories = v; }],
            targetTextureUploadKey: [() => targetTextureUploadKey, (v) => { targetTextureUploadKey = v; }],
            targetTextureUploadFilename: [() => targetTextureUploadFilename, (v) => { targetTextureUploadFilename = v; }],
            targetTextureUploadParamKey: [() => targetTextureUploadParamKey, (v) => { targetTextureUploadParamKey = v; }],
            targetTextureUploadColIndex: [() => targetTextureUploadColIndex, (v) => { targetTextureUploadColIndex = v; }],
            targetTextureUploadKeyCount: [() => targetTextureUploadKeyCount, (v) => { targetTextureUploadKeyCount = v; }],
            openAnimTextureEditor: [() => openAnimTextureEditor, (v) => { openAnimTextureEditor = v; }],
            closeAnimTextureEditor: [() => closeAnimTextureEditor, (v) => { closeAnimTextureEditor = v; }],
            textureUploadUi: [() => textureUploadUi, (v) => { textureUploadUi = v; }],
            testHoldingUntil: [() => testHoldingUntil, (v) => { testHoldingUntil = v; }],
            testComboBreakUntil: [() => testComboBreakUntil, (v) => { testComboBreakUntil = v; }],
            testLightUntil: [() => testLightUntil, (v) => { testLightUntil = v; }],
            isPreviewJudgementActive: [() => isPreviewJudgementActive, (v) => { isPreviewJudgementActive = v; }],
            judgementPreviewIndex: [() => judgementPreviewIndex, (v) => { judgementPreviewIndex = v; }],
            lastPreviewTickTime: [() => lastPreviewTickTime, (v) => { lastPreviewTickTime = v; }],
            previewSimCombo: [() => previewSimCombo, (v) => { previewSimCombo = v; }],
            previewSavedCombo: [() => previewSavedCombo, (v) => { previewSavedCombo = v; }],
            previewBreakResumeTime: [() => previewBreakResumeTime, (v) => { previewBreakResumeTime = v; }],
            playbackBreakResumeTime: [() => playbackBreakResumeTime, (v) => { playbackBreakResumeTime = v; }],
            playbackSavedCombo: [() => playbackSavedCombo, (v) => { playbackSavedCombo = v; }],
            isComboburstPreviewEnabled: [() => isComboburstPreviewEnabled, (v) => { isComboburstPreviewEnabled = v; }],
            skinFontsConfig: [() => skinFontsConfig, (v) => { skinFontsConfig = v; }],
            beatmaps: [() => beatmaps, (v) => { beatmaps = v; }],
            currentBeatmap: [() => currentBeatmap, (v) => { currentBeatmap = v; }],
            currentTimingPoints: [() => currentTimingPoints, (v) => { currentTimingPoints = v; }],
            currentManiaScrollState: [() => currentManiaScrollState, (v) => { currentManiaScrollState = v; }],
            enableStoryboard: [() => enableStoryboard, (v) => { enableStoryboard = v; }],
            enableVideo: [() => enableVideo, (v) => { enableVideo = v; }],
            ignoreBeatmapHitsounds: [() => ignoreBeatmapHitsounds, (v) => { ignoreBeatmapHitsounds = Boolean(v); }],
            activeNotes: [() => activeNotes, (v) => { activeNotes = v; }],
            isPreviewMode: [() => isPreviewMode, (v) => { isPreviewMode = v; }],
            musicVolume: [() => musicVolume, (v) => { musicVolume = v; }],
            effectVolume: [() => effectVolume, (v) => { effectVolume = v; }],
            musicMuted: [() => musicMuted, (v) => { musicMuted = v; }],
            effectMuted: [() => effectMuted, (v) => { effectMuted = v; }],
            audio: [() => audio, (v) => { audio = v; }],
            audioBlobUrl: [() => audioBlobUrl, (v) => { audioBlobUrl = v; }],
            hasBeatmapAudioSource: [() => hasBeatmapAudioSource, (v) => { hasBeatmapAudioSource = v; }],
            virtualPlaybackTimeSec: [() => virtualPlaybackTimeSec, (v) => { virtualPlaybackTimeSec = v; }],
            virtualPlaybackLastPerfMs: [() => virtualPlaybackLastPerfMs, (v) => { virtualPlaybackLastPerfMs = v; }],
            virtualPlaybackDurationSec: [() => virtualPlaybackDurationSec, (v) => { virtualPlaybackDurationSec = v; }],
            scrollSpeed: [() => scrollSpeed, (v) => { scrollSpeed = v; }],
            isPlaying: [() => isPlaying, (v) => { isPlaying = v; }],
            animationId: [() => animationId, (v) => { animationId = v; }],
            judgements: [() => judgements, (v) => { judgements = v; }],
            activeExplosions: [() => activeExplosions, (v) => { activeExplosions = v; }],
            effectAnimClockMs: [() => effectAnimClockMs, (v) => { effectAnimClockMs = v; }],
            effectAnimClockLastReal: [() => effectAnimClockLastReal, (v) => { effectAnimClockLastReal = v; }],
            debugMode: [() => debugMode, (v) => { debugMode = v; }],
            comboAnimState: [() => comboAnimState, (v) => { comboAnimState = v; }],
            canvasBgImage: [() => canvasBgImage, (v) => { canvasBgImage = v; }],
            hasCanvasBg: [() => hasCanvasBg, (v) => { hasCanvasBg = v; }],
            prevCanvasBgImage: [() => prevCanvasBgImage, (v) => { prevCanvasBgImage = v; }],
            bgFadeStartTime: [() => bgFadeStartTime, (v) => { bgFadeStartTime = v; }],
            bgDim: [() => bgDim, (v) => { bgDim = v; }],
            pageBgUrl: [() => pageBgUrl, (v) => { pageBgUrl = v; }],
            loadedOszForBg: [() => loadedOszForBg, (v) => { loadedOszForBg = v; }]
        };
        for (const [key, [get, set]] of Object.entries(mutableBindings)) {
            const desc = { get, set, configurable: true, enumerable: true };
            Object.defineProperty(api, key, desc);
            Object.defineProperty(window, key, desc);
        }
        window.CoreState = Object.freeze(api);
})(window);
