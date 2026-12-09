import { test, expect } from '@playwright/test';

test.describe('左侧边栏整栏折叠与「详情」整体折叠 (Left Sidebar & Details Group Fold)', () => {
  test('支持无卡片「详情」大项整体折叠（含谱面/皮肤/信息与星数）、左上角整栏收起、持久化与中英文同步', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/index.html');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(() => (
      typeof window.setLeftInfoPanelCollapsed === 'function' &&
      typeof window.setLeftDetailsFolded === 'function'
    ));

    // 先载入内置谱面与默认皮肤
    await page.click('#startupUseBuiltinBeatmapBtn');
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => typeof isStartupWorkspaceReady === 'function' && isStartupWorkspaceReady());

    const panel = page.locator('#leftInfoPanel');
    const mainArea = page.locator('#playerMainArea');
    const content = page.locator('#leftInfoContent');
    const toggleBtn = page.locator('#leftInfoPanel #leftPanelToggleBtn');
    const topBarToggleBtn = page.locator('#canvasTopBar #leftPanelToggleBtn');
    const detailsGroup = page.locator('#leftDetailsGroup');
    const detailsToggle = page.locator('#leftDetailsToggle');
    const detailsBody = page.locator('#leftDetailsBody');
    const detailsTitle = detailsToggle.locator('.left-group-title');
    const statsTag = page.locator('#statsPanel .info-section-tag');
    const starLabel = page.locator('#statsPanel .diff-stat-card', { has: page.locator('#stat-stars') }).locator('.diff-stat-lbl');
    const starVal = page.locator('#stat-stars');
    const canvasWrapper = page.locator('#canvasWrapper');
    const rightRail = page.locator('#stageNavRail');

    // 1. 校验结构：左上角折叠按钮在左侧栏内、无多余卡片壳、仅有一个「详情」可折叠大项、包含谱面/皮肤/信息与星数
    await expect(topBarToggleBtn).toHaveCount(0);
    await expect(page.locator('.left-section-toggle')).toHaveCount(0);
    await expect(toggleBtn).toBeVisible();
    await expect(toggleBtn).toHaveClass(/is-expanded/);
    await expect(detailsToggle).toBeVisible();
    await expect(detailsTitle).toHaveText('详情');
    await expect(detailsToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(detailsBody).toHaveAttribute('aria-hidden', 'false');
    await expect(statsTag).toHaveText('信息');
    await expect(starLabel).toHaveText('星数');
    await expect(starVal).toHaveText(/^\d+\.\d{2}★$/);

    const styleAudit = await page.evaluate(() => {
      const p = getComputedStyle(document.getElementById('leftInfoPanel'));
      const c = getComputedStyle(document.getElementById('leftInfoContent'));
      const g = getComputedStyle(document.getElementById('leftDetailsGroup'));
      const gt = getComputedStyle(document.getElementById('leftDetailsToggle'));
      const gb = getComputedStyle(document.getElementById('leftDetailsBody'));
      const tb = getComputedStyle(document.getElementById('leftPanelToggleBtn'));
      const w = getComputedStyle(document.getElementById('canvasWrapper'));
      return {
        panelDuration: parseFloat(p.transitionDuration),
        contentDuration: parseFloat(c.transitionDuration),
        detailsDuration: parseFloat(gb.transitionDuration),
        wrapperDuration: parseFloat(w.transitionDuration),
        groupBg: g.backgroundColor,
        groupBorder: g.borderTopWidth,
        toggleBtnBorder: tb.borderTopWidth,
        detailsToggleBorder: gt.borderTopWidth
      };
    });
    expect(styleAudit.panelDuration).toBeGreaterThan(0);
    expect(styleAudit.contentDuration).toBeGreaterThan(0);
    expect(styleAudit.detailsDuration).toBeGreaterThan(0);
    expect(styleAudit.wrapperDuration).toBeGreaterThan(0);
    expect(styleAudit.groupBg).toBe('rgba(0, 0, 0, 0)');
    expect(styleAudit.groupBorder).toBe('0px');
    expect(styleAudit.toggleBtnBorder).toBe('0px');
    expect(styleAudit.detailsToggleBorder).toBe('0px');

    const expandedPanelBox = await panel.boundingBox();
    const expandedCanvasBox = await canvasWrapper.boundingBox();
    expect(Math.round(expandedPanelBox.width)).toBe(220);
    expect((await detailsBody.boundingBox()).height).toBeGreaterThan(240);

    await page.screenshot({ path: 'test-results/left-info-panel-expanded.png' });

    // 2. 点击「详情」整体平滑折叠（一次折叠谱面、皮肤、信息三项，左侧栏宽度保持 220px）
    await detailsToggle.click();
    await expect(detailsGroup).toHaveClass(/is-folded/);
    await expect(detailsToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(detailsBody).toHaveAttribute('aria-hidden', 'true');
    await expect(panel).not.toHaveClass(/collapsed/);

    await page.waitForTimeout(380);
    expect(Math.round((await panel.boundingBox()).width)).toBe(220);
    expect(Math.round((await detailsBody.boundingBox()).height)).toBe(0);

    await detailsToggle.hover();
    await expect(detailsToggle).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(detailsToggle).toHaveCSS('color', 'rgb(17, 17, 24)');
    await expect(detailsToggle).toHaveCSS('border-top-width', '0px');

    await page.mouse.move(640, 24);
    await page.waitForTimeout(180);
    await page.screenshot({ path: 'test-results/left-info-panel-folded-inside.png' });

    // 3. 点击左上角折叠按钮 -> 整栏收窄为 46px 对称纵栏，画布扩大并居中
    await toggleBtn.click();
    await expect(panel).toHaveClass(/collapsed/);
    await expect(mainArea).toHaveClass(/left-panel-collapsed/);
    await expect(toggleBtn).not.toHaveClass(/is-expanded/);
    await expect(content).toHaveAttribute('aria-hidden', 'true');

    await page.waitForTimeout(420);
    const collapsedPanelBox = await panel.boundingBox();
    const rightRailBox = await rightRail.boundingBox();
    const collapsedCanvasBox = await canvasWrapper.boundingBox();
    expect(Math.round(collapsedPanelBox.width)).toBe(46);
    expect(Math.round(collapsedPanelBox.width)).toBe(Math.round(rightRailBox.width));
    expect(collapsedCanvasBox.width).toBeGreaterThan(expandedCanvasBox.width);

    await page.mouse.move(640, 24);
    await page.waitForTimeout(120);
    await page.screenshot({ path: 'test-results/left-info-panel-collapsed.png' });

    // 4. 视图折叠状态不污染皮肤撤回栈
    await expect(page.locator('#canvasUndoBtn')).toBeDisabled();

    // 5. 中英文文案与无障碍属性同步（含 Details 与 Star rating）
    await page.evaluate(() => window.I18n.setLanguage('en'));
    await expect(toggleBtn).toHaveAttribute('title', 'Expand sidebar');
    await expect(detailsTitle).toHaveText('Details');
    await expect(detailsToggle).toHaveAttribute('title', 'Expand details');
    await expect(statsTag).toHaveText('Info');
    await expect(starLabel).toHaveText('Star rating');

    await page.evaluate(() => window.I18n.setLanguage('zh-CN'));
    await expect(detailsTitle).toHaveText('详情');
    await expect(detailsToggle).toHaveAttribute('title', '展开详情');

    // 6. 刷新后整栏与「详情」折叠状态各自独立持久化恢复
    await toggleBtn.click();
    await page.waitForTimeout(360);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(() => typeof window.isLeftDetailsFolded === 'function');
    expect(await page.evaluate(() => window.isLeftInfoPanelCollapsed())).toBe(false);
    expect(await page.evaluate(() => window.isLeftDetailsFolded())).toBe(true);
    await expect(detailsGroup).toHaveClass(/is-folded/);
    expect(Math.round((await detailsBody.boundingBox()).height)).toBe(0);
  });
});
