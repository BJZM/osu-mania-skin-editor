// ============================================================================
// stage-ui-shared.js - 场景预览（选歌 / 暂停 / 失败）共享的贴图、像素探测、乘色缓存与几何辅助模块
// ============================================================================

(function (window) {
    'use strict';

    const blankCache = new WeakMap();
    const opaqueBoxCache = new WeakMap();
    const opaqueRightCache = new WeakMap();
    const darkTexCache = new WeakMap();
    const alphaGridCache = new WeakMap();
    const tintBySource = new WeakMap();
    const flatTintCache = new Map();

    function isImageReady(image) {
        if (!image || !(image.width > 0) || !(image.height > 0)) return false;
        return image.complete === undefined ? true : !!image.complete;
    }

    function probePixels(image, maxDim) {
        if (!isImageReady(image)) return null;
        try {
            const limit = maxDim > 0 ? maxDim : 256;
            const scale = Math.min(1, limit / Math.max(image.width, image.height));
            const cw = Math.max(1, Math.round(image.width * scale));
            const ch = Math.max(1, Math.round(image.height * scale));
            const probe = document.createElement('canvas');
            probe.width = cw;
            probe.height = ch;
            const g = probe.getContext('2d');
            if (!g) return null;
            g.drawImage(image, 0, 0, cw, ch);
            return { cw: cw, ch: ch, data: g.getImageData(0, 0, cw, ch).data };
        } catch (err) {
            return null;
        }
    }

    // 皮肤常以多像素全透明 PNG 显式屏蔽默认元件，与“未提供贴图”区分。
    function isBlankImage(image) {
        if (!image) return false;
        if (image._isTransparent1x1 || image._isBlankPlaceholder) return true;
        if (!isImageReady(image)) return false;
        if (blankCache.has(image)) return blankCache.get(image);
        const probed = probePixels(image, 512);
        let blank = false;
        if (probed) {
            const data = probed.data;
            blank = true;
            for (let i = 3; i < data.length; i += 4) {
                if (data[i] > 2) {
                    blank = false;
                    break;
                }
            }
        }
        blankCache.set(image, blank);
        return blank;
    }

    function isSuppressedBlank(image) {
        if (!image) return false;
        if (image._isTransparent1x1 || image._isBlankPlaceholder) return true;
        if (isImageReady(image) && image.width <= 1 && image.height <= 1) return true;
        return !!(isImageReady(image) && isBlankImage(image));
    }

    function sdBox(image) {
        if (!image || !(image.width > 1) || !(image.height > 1)) return null;
        if (isBlankImage(image)) return null;
        const div = image._is2x ? 2 : 1;
        return { w: image.width / div, h: image.height / div };
    }

    function usable(image) {
        return !!sdBox(image);
    }

    function oversized(image, slotW, slotH) {
        const box = sdBox(image);
        if (!box) return false;
        return box.w > slotW * 2.5 || box.h > slotH * 2.5;
    }

    function opaqueBoxSd(image) {
        const box = sdBox(image);
        if (!box) return null;
        if (opaqueBoxCache.has(image)) return opaqueBoxCache.get(image);
        let result = { x: 0, y: 0, w: box.w, h: box.h };
        const probed = probePixels(image, 256);
        if (probed) {
            const cw = probed.cw;
            const ch = probed.ch;
            const data = probed.data;
            let minX = cw;
            let minY = ch;
            let maxX = -1;
            let maxY = -1;
            for (let y = 0; y < ch; y++) {
                for (let x = 0; x < cw; x++) {
                    if (data[(y * cw + x) * 4 + 3] > 12) {
                        if (x < minX) minX = x;
                        if (x > maxX) maxX = x;
                        if (y < minY) minY = y;
                        if (y > maxY) maxY = y;
                    }
                }
            }
            if (maxX >= minX && maxY >= minY) {
                result = {
                    x: box.w * (minX / cw),
                    y: box.h * (minY / ch),
                    w: box.w * ((maxX - minX + 1) / cw),
                    h: box.h * ((maxY - minY + 1) / ch)
                };
            }
        }
        opaqueBoxCache.set(image, result);
        return result;
    }

    function opaqueRightSd(image) {
        const box = sdBox(image);
        if (!box) return null;
        if (opaqueRightCache.has(image)) return opaqueRightCache.get(image);
        let rightSd = box.w;
        try {
            const cw = Math.min(512, Math.max(1, image.width));
            const ch = Math.min(128, Math.max(1, image.height));
            const probe = document.createElement('canvas');
            probe.width = cw;
            probe.height = ch;
            const g = probe.getContext('2d');
            if (g) {
                g.drawImage(image, 0, 0, cw, ch);
                const data = g.getImageData(0, 0, cw, ch).data;
                let found = -1;
                for (let x = cw - 1; x >= 0 && found < 0; x--) {
                    for (let y = 0; y < ch; y++) {
                        if (data[(y * cw + x) * 4 + 3] > 12) {
                            found = x;
                            break;
                        }
                    }
                }
                if (found >= 0) rightSd = box.w * ((found + 1) / cw);
            }
        } catch (err) {
            rightSd = box.w;
        }
        opaqueRightCache.set(image, rightSd);
        return rightSd;
    }

    function getAlphaGrid(image) {
        if (!isImageReady(image)) return null;
        if (alphaGridCache.has(image)) return alphaGridCache.get(image);
        const gw = 64;
        const gh = 64;
        let grid = null;
        try {
            const c = document.createElement('canvas');
            c.width = gw;
            c.height = gh;
            const g = c.getContext('2d');
            if (g) {
                g.drawImage(image, 0, 0, gw, gh);
                const data = g.getImageData(0, 0, gw, gh).data;
                grid = new Uint8Array(gw * gh);
                for (let i = 0; i < gw * gh; i++) grid[i] = data[i * 4 + 3];
            }
        } catch (err) {
            grid = null;
        }
        alphaGridCache.set(image, grid);
        return grid;
    }

    function isOpaqueCoverAt(image, drawX, drawY, drawW, drawH, targetX, targetY) {
        if (!image || !(drawW > 0) || !(drawH > 0)) return false;
        const u = (targetX - drawX) / drawW;
        const v = (targetY - drawY) / drawH;
        if (u < 0 || u > 1 || v < 0 || v > 1) return false;
        const grid = getAlphaGrid(image);
        if (!grid) return false;
        const gx = Math.min(63, Math.max(0, Math.floor(u * 64)));
        const gy = Math.min(63, Math.max(0, Math.floor(v * 64)));
        return grid[gy * 64 + gx] > 40;
    }

    function textureLuminance(image) {
        if (!usable(image)) return 1;
        if (darkTexCache.has(image)) return darkTexCache.get(image);
        const probed = probePixels(image, 96);
        let avg = 1;
        if (probed) {
            const data = probed.data;
            let lumSum = 0;
            let weightSum = 0;
            for (let i = 0; i < data.length; i += 4) {
                const a = data[i + 3] / 255;
                if (a <= 0.15) continue;
                const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
                lumSum += lum * a;
                weightSum += a;
            }
            if (weightSum > 0) avg = lumSum / weightSum;
        }
        darkTexCache.set(image, avg);
        return avg;
    }

    function isDarkTexture(image) {
        return usable(image) && textureLuminance(image) < 0.42;
    }

    function isLightColor(css) {
        if (!css) return false;
        let r = 0;
        let g = 0;
        let b = 0;
        const rgb = String(css).match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        if (rgb) {
            r = Number(rgb[1]);
            g = Number(rgb[2]);
            b = Number(rgb[3]);
        } else {
            const hex = String(css).replace('#', '').trim();
            if (hex.length === 3) {
                r = parseInt(hex[0] + hex[0], 16);
                g = parseInt(hex[1] + hex[1], 16);
                b = parseInt(hex[2] + hex[2], 16);
            } else if (hex.length >= 6) {
                r = parseInt(hex.slice(0, 2), 16);
                g = parseInt(hex.slice(2, 4), 16);
                b = parseInt(hex.slice(4, 6), 16);
            } else {
                return false;
            }
        }
        return (0.299 * r + 0.587 * g + 0.114 * b) / 255 >= 0.58;
    }

    // 按贴图对象建立 WeakMap，切换皮肤释放原图时自动回收对应的乘色缓存。
    function tinted(source, color, w, h) {
        const cw = Math.max(1, Math.round(w));
        const ch = Math.max(1, Math.round(h));
        const key = color + '|' + cw + '|' + ch;
        let bucket = flatTintCache;
        if (source && (typeof source === 'object' || typeof source === 'function')) {
            bucket = tintBySource.get(source);
            if (!bucket) {
                bucket = new Map();
                tintBySource.set(source, bucket);
            }
        }
        const cached = bucket.get(key);
        if (cached) return cached;

        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const g = canvas.getContext('2d');
        if (source) {
            g.drawImage(source, 0, 0, cw, ch);
            g.globalCompositeOperation = 'multiply';
            g.fillStyle = color;
            g.fillRect(0, 0, cw, ch);
            g.globalCompositeOperation = 'destination-in';
            g.drawImage(source, 0, 0, cw, ch);
        } else {
            g.fillStyle = color;
            g.fillRect(0, 0, cw, ch);
        }
        if (bucket.size >= 24) {
            const oldest = bucket.keys().next().value;
            if (oldest !== undefined) bucket.delete(oldest);
        }
        bucket.set(key, canvas);
        return canvas;
    }

    function pickAnimFrame(frames, timeMs) {
        if (!frames || !frames.length) return null;
        if (frames.length === 1) return frames[0];
        if (typeof selectSkinAnimationFrame === 'function' && typeof getSkinAnimationFramerate === 'function') {
            return selectSkinAnimationFrame(frames, timeMs, getSkinAnimationFramerate(frames.length));
        }
        const general = (typeof currentSkinMetadata !== 'undefined' && currentSkinMetadata && currentSkinMetadata.general)
            ? currentSkinMetadata.general
            : null;
        const rawFps = general ? parseFloat(general.AnimationFramerate) : NaN;
        const fps = (Number.isFinite(rawFps) && rawFps > 0) ? rawFps : frames.length;
        const idx = Math.floor(Math.max(0, timeMs || 0) / 1000 * Math.max(1, fps)) % frames.length;
        return frames[idx] || frames[0];
    }

    function resolveFromStore(store, name, timeMs) {
        if (!store) return null;
        let img = null;
        if (typeof getSkinAnimationFramesFromStore === 'function') {
            img = pickAnimFrame(getSkinAnimationFramesFromStore(store, name, true), timeMs);
        } else if (typeof getSkinAnimationFromStore === 'function') {
            img = getSkinAnimationFromStore(store, name);
        } else {
            img = store.get(name + '.png') || store.get(name);
        }
        return isImageReady(img) ? img : null;
    }

    function getTexture(name, timeMs, fallbackMap) {
        if (typeof skinImageStore !== 'undefined' && skinImageStore) {
            const userImg = resolveFromStore(skinImageStore, name, timeMs);
            if (userImg) return userImg;
        }
        if (typeof defaultSkinImageStore !== 'undefined' && defaultSkinImageStore) {
            const defImg = resolveFromStore(defaultSkinImageStore, name, timeMs);
            if (defImg) return defImg;
        }
        if (fallbackMap) {
            const cached = fallbackMap.get(name);
            if (isImageReady(cached)) return cached;
        }
        return null;
    }

    function hasAnimatedTexture(name) {
        if (typeof getSkinAnimationFramesFromStore !== 'function') return false;
        if (typeof skinImageStore !== 'undefined' && skinImageStore) {
            const userFrames = getSkinAnimationFramesFromStore(skinImageStore, name, true);
            if (userFrames && userFrames.length > 0) return userFrames.length > 1;
        }
        if (typeof defaultSkinImageStore !== 'undefined' && defaultSkinImageStore) {
            const defFrames = getSkinAnimationFramesFromStore(defaultSkinImageStore, name, true);
            if (defFrames && defFrames.length > 1) return true;
        }
        return false;
    }

    function hasUserTextureEntry(name) {
        if (typeof skinImageStore === 'undefined' || !skinImageStore) return false;
        if (typeof getSkinAnimationFramesFromStore === 'function') {
            const frames = getSkinAnimationFramesFromStore(skinImageStore, name, true);
            return !!(frames && frames.length > 0 && isImageReady(frames[0]));
        }
        return false;
    }

    function hasCustomTexture(name) {
        if (typeof skinImageStore === 'undefined' || !skinImageStore) return false;
        if (typeof getSkinAnimationFramesFromStore === 'function') {
            const frames = getSkinAnimationFramesFromStore(skinImageStore, name, true);
            return !!(frames && frames.length > 0 && isImageReady(frames[0]) && frames[0].width > 1);
        }
        return false;
    }

    function hitContains(rect, point) {
        if (!rect || !point) return false;
        return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
    }

    function localPoint(canvas, event) {
        if (!canvas) return { x: -1000, y: -1000 };
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return { x: -1000, y: -1000 };
        return {
            x: (event.clientX - rect.left) * (canvas.width / rect.width),
            y: (event.clientY - rect.top) * (canvas.height / rect.height)
        };
    }

    function font(ctx, weight, px, minPx, includeYaHei) {
        const size = Math.max(minPx || 0, Math.round(px));
        ctx.font = includeYaHei
            ? (weight + ' ' + size + 'px Torus, "Segoe UI", "Microsoft YaHei", sans-serif')
            : (weight + ' ' + size + 'px Torus, "Segoe UI", sans-serif');
    }

    function roundRect(ctx, x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
    }

    function ellipsis(ctx, text, maxWidth) {
        const value = String(text || '');
        if (ctx.measureText(value).width <= maxWidth) return value;
        let cut = value;
        while (cut.length > 1 && ctx.measureText(cut + '…').width > maxWidth) cut = cut.slice(0, -1);
        return cut + '…';
    }

    function drawCover(ctx, image, x, y, w, h) {
        if (!image || !(image.width > 0)) return false;
        const scale = Math.max(w / image.width, h / image.height);
        const dw = image.width * scale;
        const dh = image.height * scale;
        ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
        return true;
    }

    function wrapLines(ctx, text, maxWidth) {
        const lines = [];
        let line = '';
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            const test = line + ch;
            if (line && ctx.measureText(test).width > maxWidth) {
                const spaceIdx = line.lastIndexOf(' ');
                if (spaceIdx > 0 && ch !== ' ' && /[a-zA-Z0-9.]/.test(ch)) {
                    lines.push(line.slice(0, spaceIdx));
                    line = line.slice(spaceIdx + 1) + ch;
                } else {
                    lines.push(line);
                    line = ch === ' ' ? '' : ch;
                }
            } else {
                line = test;
            }
        }
        if (line) lines.push(line);
        return lines;
    }

    window.StageUiShared = Object.freeze({
        isImageReady: isImageReady,
        probePixels: probePixels,
        isBlankImage: isBlankImage,
        isSuppressedBlank: isSuppressedBlank,
        sdBox: sdBox,
        usable: usable,
        oversized: oversized,
        opaqueBoxSd: opaqueBoxSd,
        opaqueRightSd: opaqueRightSd,
        getAlphaGrid: getAlphaGrid,
        isOpaqueCoverAt: isOpaqueCoverAt,
        textureLuminance: textureLuminance,
        isDarkTexture: isDarkTexture,
        isLightColor: isLightColor,
        tinted: tinted,
        pickAnimFrame: pickAnimFrame,
        getTexture: getTexture,
        hasAnimatedTexture: hasAnimatedTexture,
        hasUserTextureEntry: hasUserTextureEntry,
        hasUserTexture: hasUserTextureEntry,
        hasCustomTexture: hasCustomTexture,
        hitContains: hitContains,
        localPoint: localPoint,
        font: font,
        roundRect: roundRect,
        ellipsis: ellipsis,
        drawCover: drawCover,
        wrapLines: wrapLines
    });
})(window);
