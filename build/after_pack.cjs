// electron-builder afterPack hook: smaller downloads and installs.
//
// - Windows: Electron 33 and later ship the DirectX shader compiler
//   (dxcompiler.dll, dxil.dll, about 25 MB) for WebGPU. The app draws no
//   WebGPU content and Chromium only loads them when a page asks for WebGPU,
//   so they are left out.
// - All systems: the PS4/PS5 title lists (6.8 MB of text) are stored gzipped
//   (about 2 MB); electron/titles.cjs reads either form.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const WEBGPU_ONLY = ['dxcompiler.dll', 'dxil.dll'];
const TITLE_LISTS = ['PS4_Titles.tsv', 'PS5_Titles.tsv'];

// Function = Resources Folder
function resourcesDir(context) {
  if (context.electronPlatformName === 'darwin' || context.electronPlatformName === 'mas') {
    const app = fs.readdirSync(context.appOutDir).find(name => name.endsWith('.app'));
    return path.join(context.appOutDir, app, 'Contents', 'Resources');
  }
  return path.join(context.appOutDir, 'resources');
}

// Function = Gzip Title Lists
// Node writes no file name and a zero date in the gzip header, so the same
// list always gives the same bytes (the macOS universal merge needs that).
function gzipTitleLists(dataDir) {
  for (const name of TITLE_LISTS) {
    const plain = path.join(dataDir, name);
    if (!fs.existsSync(plain)) continue;
    fs.writeFileSync(`${plain}.gz`, zlib.gzipSync(fs.readFileSync(plain), { level: 9 }));
    fs.rmSync(plain);
  }
}

async function afterPack(context) {
  if (context.electronPlatformName === 'win32') {
    for (const name of WEBGPU_ONLY) {
      const file = path.join(context.appOutDir, name);
      if (fs.existsSync(file)) fs.rmSync(file);
    }
  }
  gzipTitleLists(path.join(resourcesDir(context), 'data'));
  if (context.electronPlatformName === 'win32') require('./inventory.cjs').writeInventory(context.appOutDir);
}

module.exports = afterPack;
module.exports.default = afterPack;
module.exports.WEBGPU_ONLY = WEBGPU_ONLY;
module.exports.gzipTitleLists = gzipTitleLists;
