// ============================================================================
// effects.js - 连击中断预览等渲染状态入口
// 依赖：core/state.js
// ============================================================================

        const COMBO_BREAK_PREVIEW_DURATION_MS = 2500;
        const GAMEPLAY_COMBO_BREAK_SOUND_MIN_COMBO = 20;

        function playGameplayComboBreakSound(prevCombo, options = {}) {
            const comboCount = Number(prevCombo) || 0;
            if (!options.force && comboCount < GAMEPLAY_COMBO_BREAK_SOUND_MIN_COMBO) return;
            if (typeof playUiSound === 'function') {
                void playUiSound('combobreak', {
                    allowBeatmap: true,
                    debounceMs: 120,
                    tag: 'gameplay-combobreak'
                });
            }
        }

        function triggerComboBreakPreview() {
            const now = performance.now();
            const prevCombo = (comboAnimState.lastCombo > 0) ? comboAnimState.lastCombo : 100;
            comboAnimState.breakStartTime = now;
            comboAnimState.breakCount = prevCombo;
            comboAnimState.lastCombo = 0;
            testComboBreakUntil = now + COMBO_BREAK_PREVIEW_DURATION_MS;
            playGameplayComboBreakSound(prevCombo, { force: true });
            drawFrame();
        }