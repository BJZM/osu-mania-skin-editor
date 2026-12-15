const { test, expect } = require('@playwright/test');
const { BEATMAP } = require('./helpers/app');

test.describe('选歌卡片文字与星星颜色编辑与显示 (SongSelectActiveText / SongSelectInactiveText)', () => {
  test('详细设置编辑、osu!stable 默认/自定义渲染、恢复默认与撤回重做一致', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof isStartupWorkspaceReady === 'function' && typeof SongSelectPreview !== 'undefined');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    // 切换到选歌页面并先测 osu!stable 默认渲染（未配置时选中纯黑、未选中纯白）
    await page.click('#tabViewSongSelect');
    await expect(page.locator('#songSelectCanvas')).toBeVisible();
    await page.waitForFunction(() => {
      const c = document.getElementById('songSelectCanvas');
      return !!c && c.width > 0 && c.height > 0;
    });

    const sampleStars = () => page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1366;
      canvas.height = 768;
      const ctx = canvas.getContext('2d');

      const whiteCard = document.createElement('canvas');
      whiteCard.width = 690;
      whiteCard.height = 85;
      const wc = whiteCard.getContext('2d');
      wc.fillStyle = '#ffffff';
      wc.fillRect(0, 0, 690, 85);

      const whiteStar = document.createElement('canvas');
      whiteStar.width = 32;
      whiteStar.height = 32;
      const ws = whiteStar.getContext('2d');
      ws.fillStyle = '#ffffff';
      ws.fillRect(0, 0, 32, 32);

      const m = SongSelectLayout.metrics(1366, 768, { w: 690, h: 85, opaqueW: 690 });
      const activeRaw = currentSkinMetadata.colours && currentSkinMetadata.colours.SongSelectActiveText;
      const inactiveRaw = currentSkinMetadata.colours && currentSkinMetadata.colours.SongSelectInactiveText;
      const toCss = (raw) => {
        if (!raw) return null;
        const p = String(raw).split(',').slice(0, 3).map((n) => parseInt(n.trim(), 10));
        return p.some(Number.isNaN) ? null : `rgb(${p.join(',')})`;
      };

      const placements = [
        {
          index: 0,
          y: 200,
          h: m.panelH,
          row: {
            kind: 'diff',
            key: 'sel',
            title: 'Selected Song',
            artist: 'Artist',
            creator: 'Mapper',
            version: '4K Normal',
            keys: 4,
            stars: 5.0
          }
        },
        {
          index: 1,
          y: 340,
          h: m.panelH,
          row: {
            kind: 'diff',
            key: 'unsel',
            title: 'Unselected Song',
            artist: 'Artist',
            creator: 'Mapper',
            version: '4K Hard',
            keys: 4,
            stars: 5.0
          }
        }
      ];

      SongSelectPaintCarousel.drawCarousel(ctx, {
        width: 1366,
        height: 768,
        metrics: m,
        placements,
        selectedKey: 'sel',
        expandedSetId: null,
        hoverIndex: -1,
        activeText: toCss(activeRaw),
        inactiveText: toCss(inactiveRaw),
        skinVersion: 2.7,
        customButton: false,
        getTexture: (name) => {
          if (name === 'menu-button-background') return whiteCard;
          if (name === 'star') return whiteStar;
          return null;
        }
      });

      const sampleStarCenter = (place, selected) => {
        const x = SongSelectLayout.panelLeft(m, place.y + place.h / 2, {
          expandedMember: true,
          selected,
          hover: false
        });
        const thumbH = Math.min(m.thumbH, place.h - 2 * m.s);
        const thumbW = Math.min(m.thumbW, thumbH * (115 / 85));
        const textX = x + m.thumbInset + thumbW + 10 * m.s;
        const sx = Math.round(textX + 8 * m.s);
        const sy = Math.round(place.y + place.h - 24 * m.s + 8 * m.s);
        const d = ctx.getImageData(sx, sy, 1, 1).data;
        return { r: d[0], g: d[1], b: d[2] };
      };

      return {
        selectedStar: sampleStarCenter(placements[0], true),
        unselectedStar: sampleStarCenter(placements[1], false)
      };
    });

    // 1. 默认未配置时：选中卡片星星为纯黑 (0,0,0)，未选中卡片星星为纯白 (255,255,255)
    const defaultStars = await sampleStars();
    expect(defaultStars.selectedStar.r).toBeLessThan(15);
    expect(defaultStars.selectedStar.g).toBeLessThan(15);
    expect(defaultStars.selectedStar.b).toBeLessThan(15);
    expect(defaultStars.unselectedStar.r).toBeGreaterThan(240);
    expect(defaultStars.unselectedStar.g).toBeGreaterThan(240);
    expect(defaultStars.unselectedStar.b).toBeGreaterThan(240);

    // 2. 打开详细设置 -> 基础设置 -> 选歌界面颜色
    await page.click('#openSkinEditorBtn');
    await expect(page.locator('#skinEditorModal')).toHaveClass(/active/);
    await page.click('#skinEditorTabs .tab-btn[data-tab="general"]');

    const activeCard = page.locator('#param-card-SongSelectActiveText');
    const inactiveCard = page.locator('#param-card-SongSelectInactiveText');
    await expect(activeCard).toBeVisible();
    await expect(inactiveCard).toBeVisible();

    const activeText = activeCard.locator('.color-text');
    const activeReset = activeCard.locator('.param-color-reset-btn');
    const inactivePicker = inactiveCard.locator('input[type="color"]');
    const inactiveText = inactiveCard.locator('.color-text');
    const inactiveReset = inactiveCard.locator('.param-color-reset-btn');

    await expect(activeText).toHaveValue('');
    await expect(activeReset).toBeDisabled();
    await expect(inactiveText).toHaveValue('');
    await expect(inactiveReset).toBeDisabled();

    // 初始默认皮肤不应在 skin.ini 写出 [Colours]
    const initialIni = await page.evaluate(() => generateSkinIniText());
    expect(initialIni).not.toContain('[Colours]');

    // 3. 输入非法文本应被拦截且不产生脏状态
    await activeText.fill('not-a-color');
    await activeText.dispatchEvent('change');
    await expect(activeText).toHaveValue('');
    await expect(activeReset).toBeDisabled();

    // 4. 分别修改选中色（纯红 255,0,0）与未选中色（通过取色器设为纯绿 #00ff00）
    await activeText.fill('255, 0, 0');
    await activeText.dispatchEvent('change');
    await expect(activeText).toHaveValue('255,0,0');
    await expect(activeReset).toBeEnabled();

    await inactivePicker.fill('#00ff00');
    await expect(inactiveText).toHaveValue('0,255,0');
    await expect(inactiveReset).toBeEnabled();

    // 验证 skin.ini 导出与画布显示同步生效
    const customIni = await page.evaluate(() => generateSkinIniText());
    expect(customIni).toContain('[Colours]');
    expect(customIni).toContain('SongSelectActiveText: 255,0,0');
    expect(customIni).toContain('SongSelectInactiveText: 0,255,0');

    const customStars = await sampleStars();
    expect(customStars.selectedStar.r).toBeGreaterThan(240);
    expect(customStars.selectedStar.g).toBeLessThan(20);
    expect(customStars.selectedStar.b).toBeLessThan(20);
    expect(customStars.unselectedStar.g).toBeGreaterThan(240);
    expect(customStars.unselectedStar.r).toBeLessThan(20);
    expect(customStars.unselectedStar.b).toBeLessThan(20);

    // 5. 点击「恢复默认」清除 SongSelectActiveText（必须独立成为一步撤回）
    await activeReset.click();
    await expect(activeText).toHaveValue('');
    await expect(activeReset).toBeDisabled();
    const afterResetStars = await sampleStars();
    expect(afterResetStars.selectedStar.r).toBeLessThan(15);
    expect(afterResetStars.selectedStar.g).toBeLessThan(15);
    expect(afterResetStars.selectedStar.b).toBeLessThan(15);

    const afterResetIni = await page.evaluate(() => generateSkinIniText());
    expect(afterResetIni).not.toContain('SongSelectActiveText');
    expect(afterResetIni).toContain('SongSelectInactiveText: 0,255,0');

    // 6. 撤回 1 次：恢复 SongSelectActiveText: 255,0,0
    await page.evaluate(() => performSkinUndo());
    await expect(page.locator('#param-card-SongSelectActiveText .color-text')).toHaveValue('255,0,0');
    await expect(page.locator('#param-card-SongSelectActiveText .param-color-reset-btn')).toBeEnabled();
    const afterUndo1 = await sampleStars();
    expect(afterUndo1.selectedStar.r).toBeGreaterThan(240);

    // 7. 重做 1 次：再次回到默认未设置状态
    await page.evaluate(() => performSkinRedo());
    await expect(page.locator('#param-card-SongSelectActiveText .color-text')).toHaveValue('');
    await expect(page.locator('#param-card-SongSelectActiveText .param-color-reset-btn')).toBeDisabled();

    // 8. 恢复未选中色默认后，[Colours] 应彻底消失
    await page.locator('#param-card-SongSelectInactiveText .param-color-reset-btn').click();
    await expect(page.locator('#param-card-SongSelectInactiveText .color-text')).toHaveValue('');
    const cleanIni = await page.evaluate(() => generateSkinIniText());
    expect(cleanIni).not.toContain('[Colours]');

    expect(errors).toEqual([]);
  });
});
