const { defineConfig } = require('@playwright/test');

const ELECTRON_SPECS = [
  '**/electron-agent-bridge.spec.js',
  '**/unsaved-exit-desktop.spec.js',
  '**/phase6-security-transcode.spec.js'
];
const PERF_SPECS = ['**/phase3-perf-regression.spec.js'];

module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  workers: process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) : 4,
  use: {
    baseURL: 'http://127.0.0.1:8765',
    headless: true,
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome'
  },
  projects: [
    {
      name: 'browser',
      testIgnore: [...ELECTRON_SPECS, ...PERF_SPECS]
    },
    {
      name: 'electron',
      testMatch: ELECTRON_SPECS
    },
    {
      name: 'perf',
      testMatch: PERF_SPECS
    }
  ],
  webServer: {
    command: 'node tools/static-server.cjs',
    url: 'http://127.0.0.1:8765/index.html',
    reuseExistingServer: true,
    timeout: 120000
  }
});
