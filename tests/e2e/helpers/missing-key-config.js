const { SKIN, gotoApp } = require('./app');

function extractManiaSection(iniText, keys) {
  const chunks = String(iniText || '').split(/\r?\n(?=\[Mania\])/i);
  return chunks.find((chunk) => new RegExp(`^Keys:\\s*${keys}\\s*$`, 'm').test(chunk)) || '';
}

async function boot(page) {
  return gotoApp(page, {
    readyFn: () => (
      typeof startFromBuiltinBeatmap === 'function' &&
      typeof syncMissingManiaKeyConfigPrompt === 'function' &&
      typeof isDefaultSkinLoaded !== 'undefined' &&
      isDefaultSkinLoaded === true
    ),
    timeout: 60000
  });
}

module.exports = {
  SKIN,
  extractManiaSection,
  boot
};
