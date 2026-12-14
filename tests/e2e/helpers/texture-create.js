const { expect } = require('@playwright/test');
const {
  SKIN,
  OPAQUE_TAIL_SKIN,
  MINIMAL_BEATMAP,
  bootWithWorkspace
} = require('./app');

async function boot(page, skinPath = SKIN) {
  return bootWithWorkspace(page, {
    skinPath,
    beatmapPath: MINIMAL_BEATMAP,
    beatmapFirst: false,
    readyFn: () => typeof textureImageEditorUi !== 'undefined' && typeof createSolidShapeTexture === 'function',
    waitMs: 250,
    logConsole: true
  });
}

async function referenceCreatedTextureInMenu(page, texturePath, paramKey = 'StageLeft') {
  await page.click('.texture-image-tab[data-tab-id="menu"]');
  const pathInput = page.locator(`#param-card-${paramKey} .texture-path-input`);
  await pathInput.fill(texturePath);
  await pathInput.press('Tab');
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.mouse.move(8, 8);
  await page.waitForTimeout(280);
  await page.waitForFunction(({ key }) => {
    const card = document.getElementById(`param-card-${key}`);
    const button = card && card.querySelector('.texture-edit-main-btn');
    return button && button.classList.contains('has-modes');
  }, { key: paramKey });
}

async function openCreatedTextureEditMenu(page, paramKey = 'StageLeft') {
  const button = page.locator(`#param-card-${paramKey} .texture-edit-main-btn`);
  await expect(button).toHaveClass(/has-modes/);
  const menu = page.locator(`#param-card-${paramKey} .texture-edit-mode-menu`);
  await button.hover();
  await expect(menu).toBeVisible();
  return menu;
}

module.exports = {
  SKIN,
  OPAQUE_TAIL_SKIN,
  MINIMAL_BEATMAP,
  boot,
  referenceCreatedTextureInMenu,
  openCreatedTextureEditMenu
};
