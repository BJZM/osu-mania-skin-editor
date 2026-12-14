// ============================================================================
// parameter-schema.js - skin.ini 可视化参数元数据
// 依赖：core/state.js、skin/mania-config.js
// ============================================================================

(function (window) {
        'use strict';

        function getManiaNoteTextureName(keys, lookup, columnIndex, out) {
            if (out) { out.explicit = false; out.explicitValue = ''; out.matchedKey = ''; }
            const mCfg = maniaSkinConfigurations.get(keys) || getManiaConfigForKeys(keys);
            const searchKeys = buildPerTrackTextureSearchKeys(lookup, columnIndex);
            const hit = findExplicitImageLookupValue(mCfg, searchKeys);
            if (hit) {
                if (out) { out.explicit = true; out.explicitValue = hit.value; out.matchedKey = hit.matchedKey; }
                return hit.value;
            }
            const fc = computeFallbackColumnIndex(keys, columnIndex | 0);
            return defaultFilenameForLookup(lookup, fc) || '';
        }

        const SKIN_INI_PARAM_SCHEMA = [
            ...window.ParameterSchemaMania.SKIN_INI_PARAM_SCHEMA_MANIA,
            ...window.ParameterSchemaTextures.SKIN_INI_PARAM_SCHEMA_TEXTURES,
            ...window.ParameterSchemaPageTextures.SKIN_INI_PARAM_SCHEMA_PAGE_TEXTURES,
            ...window.ParameterSchemaFonts.SKIN_INI_PARAM_SCHEMA_FONTS,
            ...window.ParameterSchemaGeneral.SKIN_INI_PARAM_SCHEMA_GENERAL,
        ];

        const api = Object.freeze({
            getManiaNoteTextureName,
            SKIN_INI_PARAM_SCHEMA
        });
        window.ParameterSchema = api;
        Object.assign(window, api);
})(window);
