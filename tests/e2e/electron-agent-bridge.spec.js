const { test, expect } = require('@playwright/test');
const { _electron: electron } = require('playwright');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const MINIMAL_BEATMAP = path.join(ROOT, 'samples', 'beatmaps', 'minimal-4k.osu');

async function waitForDiscovery(discoveryPath, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const text = await fs.readFile(discoveryPath, 'utf8');
      return JSON.parse(text);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error(`Timed out waiting for ${discoveryPath}`);
}

async function invokeBridge(discovery, method, params = {}) {
  const response = await fetch(`${discovery.url}/invoke`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${discovery.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ method, params })
  });
  const payload = await response.json();
  expect(response.ok, JSON.stringify(payload)).toBe(true);
  expect(payload.ok).toBe(true);
  return payload.result;
}

test('Electron Agent Bridge exposes the live renderer session over loopback', async () => {
  const userDataDir = await fs.mkdtemp(
    path.join(os.tmpdir(), 'osu-mania-skin-editor-electron-')
  );
  const discoveryPath = path.join(userDataDir, 'temp-agent-bridge.json');
  await fs.rm(discoveryPath, { force: true });
  const env = {
    ...process.env,
    OSU_SKIN_EDITOR_BRIDGE_DISCOVERY_PATH: discoveryPath
  };
  delete env.ELECTRON_RUN_AS_NODE;

  let app = null;
  try {
    app = await electron.launch({
      args: [`--user-data-dir=${userDataDir}`, '.'],
      cwd: ROOT,
      env
    });
    const page = await app.firstWindow();
    await page.waitForFunction(() => window.skinAgentSession);
    await page.setInputFiles('#oszInput', MINIMAL_BEATMAP);
    await page.waitForFunction(
      () => Array.isArray(beatmaps) && beatmaps.length > 0,
      null,
      { timeout: 30000 }
    );
    await page.evaluate(async () => {
      await skinAgentSession.openSkin({
        source: 'default',
        confirmReset: true,
        keyCount: 4
      });
    });

    const discovery = await waitForDiscovery(discoveryPath);
    expect(discovery.protocolVersion).toBe(1);
    expect(discovery.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(discovery.token.length).toBeGreaterThan(20);

    const description = await invokeBridge(discovery, 'skin_describe');
    expect(description.ready).toBe(true);
    expect(description.keyCount).toBe(4);
    expect(description.revision).toBeGreaterThan(0);
    expect(description.textures.some((item) => item.paramKey === 'NoteImage0')).toBe(true);

    const preview = await invokeBridge(discovery, 'skin_preview', { state: 'idle' });
    expect(preview.mimeType).toBe('image/png');
    expect(preview.imageBase64.length).toBeGreaterThan(100);

    const iniResult = await invokeBridge(discovery, 'skin_ini_get');
    expect(iniResult.ok).toBe(true);
    expect(iniResult.text).toContain('[Mania]');

    const hitsoundsResult = await invokeBridge(discovery, 'skin_hitsound_list');
    expect(hitsoundsResult.ok).toBe(true);
    expect(hitsoundsResult.total).toBeGreaterThan(0);

    const undoResult = await invokeBridge(discovery, 'skin_undo');
    expect(undoResult.ok).toBe(true);

    const inspectResult = await invokeBridge(discovery, 'texture_inspect', { paramKey: 'NoteImage0' });
    expect(inspectResult.ok).toBe(true);
    expect(inspectResult.paramKey).toBe('NoteImage0');

    const blankResult = await invokeBridge(discovery, 'texture_set_blank', { paramKey: 'StageHint' });
    expect(blankResult.ok).toBe(true);
    expect(blankResult.isBlank).toBe(true);

    const createResult = await invokeBridge(discovery, 'texture_create', {
      paramKey: 'KeyImage0',
      width: 128,
      height: 64,
      shape: 'rectangle'
    });
    expect(createResult.ok).toBe(true);
    expect(createResult.path).toBeTruthy();

    const invalidTokenResponse = await fetch(`${discovery.url}/invoke`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer invalid',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ method: 'skin_describe', params: {} })
    });
    expect(invalidTokenResponse.status).toBe(401);
  } finally {
    if (app) {
      await app.evaluate(({ BrowserWindow }) => {
        for (const win of BrowserWindow.getAllWindows()) win.destroy();
      }).catch(() => {});
      await app.close().catch(() => {});
    }
    await fs.rm(discoveryPath, { force: true });
    await fs.rm(userDataDir, {
      recursive: true,
      force: true,
      maxRetries: 3,
      retryDelay: 100
    }).catch(() => {});
  }
});
