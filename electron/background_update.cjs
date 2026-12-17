const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { spawn } = require('node:child_process');
const { compareVersions, isUpdateUrl } = require('./updates.cjs');
const { fetchRemote } = require('./proxy.cjs');
const MAX_BYTES = 1024 * 1024 * 1024;
// What each install kind downloads (see updates.cjs installKind).
const KINDS = {
  installer: { asset: /\.exe$/i, file: 'update.exe' },
  portable: { asset: /\.exe$/i, file: 'update.exe' },
  appimage: { asset: /\.AppImage$/i, file: 'update.AppImage' },
};

// The renderer never supplies an executable path, digest, or installer arguments.
async function stageUpdate(update, root, { proxyUrl = '', fetchImpl = fetchRemote } = {}) {
  const kind = KINDS[update.installKind || 'installer'];
  if (!update.updateAvailable || !update.backgroundInstall || !kind || !isUpdateUrl(update.downloadUrl)
      || !kind.asset.test(update.assetName) || !/^sha256:[a-f0-9]{64}$/i.test(update.assetDigest)
      || !Number.isSafeInteger(update.assetSize) || update.assetSize <= 0 || update.assetSize > MAX_BYTES) {
    throw new Error('A verified update package is not available.');
  }
  await fsp.mkdir(root, { recursive: true });
  const directory = await fsp.mkdtemp(path.join(root, 'pending-'));
  const filename = path.join(directory, kind.file);
  try {
    const response = await fetchImpl(update.downloadUrl, {
      credentials: 'omit', signal: AbortSignal.timeout(20 * 60 * 1000),
    }, proxyUrl);
    if (!response.ok || !response.body) throw new Error('Update download failed: HTTP ' + response.status);
    const finalUrl = new URL(response.url || update.downloadUrl);
    if (finalUrl.protocol !== 'https:' || !['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(finalUrl.hostname)) {
      await response.body.cancel();
      throw new Error('Untrusted update download location.');
    }
    let received = 0;
    const hash = createHash('sha256');
    const verify = new Transform({ transform(chunk, encoding, done) {
      received += chunk.length;
      if (received > update.assetSize) return done(new Error('Update exceeds expected size.'));
      hash.update(chunk); done(null, chunk);
    } });
    await pipeline(Readable.fromWeb(response.body), verify, fs.createWriteStream(filename, { flags: 'wx' }));
    if (received !== update.assetSize || hash.digest('hex') !== update.assetDigest.slice(7).toLowerCase()) {
      throw new Error('Update checksum or size mismatch.');
    }
    await fsp.writeFile(path.join(directory, 'version.json'), JSON.stringify({ version: update.latestVersion }), { flag: 'wx' });
    return { directory, filename, version: update.latestVersion, digest: update.assetDigest.slice(7).toLowerCase(), kind: update.installKind || 'installer' };
  } catch (error) {
    await fsp.rm(directory, { recursive: true, force: true });
    throw error;
  }
}

// Windows batch file that replaces the portable exe once this copy has
// closed (the portable launcher keeps the exe locked until then), then
// starts the new one.
function portableScript(source, target) {
  for (const value of [source, target]) {
    if (/["%^&|<>\r\n]/.test(value)) throw new Error('The portable exe path contains characters that cannot be updated automatically.');
  }
  return [
    '@echo off',
    'setlocal',
    `set "SRC=${source}"`,
    `set "DST=${target}"`,
    'for /L %%i in (1,1,90) do (',
    '  copy /Y "%SRC%" "%DST%" >nul 2>&1 && goto installed',
    '  ping -n 2 127.0.0.1 >nul',
    ')',
    'exit /b 1',
    ':installed',
    'start "" "%DST%"',
    '(goto) 2>nul & del "%~f0"',
    '',
  ].join('\r\n');
}

// Recheck the staged package before installing it: NSIS setup, portable exe
// or AppImage.
function launchUpdate(staged, { spawnImpl = spawn, env = process.env } = {}) {
  const hash = createHash('sha256');
  const fd = fs.openSync(staged.filename, 'r');
  try {
    const buffer = Buffer.alloc(1024 * 1024);
    let n;
    while ((n = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) hash.update(buffer.subarray(0, n));
  } finally { fs.closeSync(fd); }
  if (hash.digest('hex') !== staged.digest) throw new Error('Staged update checksum mismatch.');
  const kind = staged.kind || 'installer';
  let child;
  if (kind === 'portable') {
    const target = env.PORTABLE_EXECUTABLE_FILE;
    if (!target) throw new Error('The portable exe was not found.');
    const script = path.join(path.dirname(staged.filename), 'install-portable-update.cmd');
    fs.writeFileSync(script, portableScript(staged.filename, target));
    child = spawnImpl('cmd.exe', ['/d', '/c', script], { detached: true, stdio: 'ignore', windowsHide: true, shell: false });
  } else if (kind === 'appimage') {
    // Linux lets a running AppImage be replaced: write the new one next to
    // it, swap it in, and start it once this copy has closed.
    const target = env.APPIMAGE;
    if (!target) throw new Error('The AppImage was not found.');
    const next = `${target}.update`;
    fs.copyFileSync(staged.filename, next);
    fs.chmodSync(next, 0o755);
    fs.renameSync(next, target);
    child = spawnImpl('/bin/sh', ['-c', 'sleep 2; exec "$0"', target], { detached: true, stdio: 'ignore', shell: false });
  } else {
    child = spawnImpl(staged.filename, ['--updated', '/S', '--force-run'], {
      detached: true, stdio: 'ignore', windowsHide: true, shell: false,
    });
  }
  child.on('error', error => console.error('Could not start update installer:', error.message));
  child.unref();
}

// Successful restart is the cleanup signal. Keep recent attempts for a day.
async function cleanUpdates(root, version) {
  const entries = await fsp.readdir(root, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^pending-[A-Za-z0-9]+$/.test(entry.name)) continue;
    const directory = path.join(root, entry.name);
    try {
      const files = await fsp.readdir(directory,{withFileTypes:true});
      if (files.some(f=>!f.isFile() || !['update.exe','update.AppImage','version.json','install-portable-update.cmd'].includes(f.name))) continue;
      const age = Date.now() - (await fsp.stat(directory)).mtimeMs;
      const stale = age > 24*60*60*1000;
      let complete = false;
      try {
        const marker = JSON.parse(await fsp.readFile(path.join(directory,'version.json'),'utf8'));
        complete = compareVersions(version,marker.version) >= 0;
      } catch (error) {
        if (error.code !== 'ENOENT' && !(error instanceof SyntaxError) && error.message !== 'Invalid release version.') throw error;
      }
      if (!complete && !stale) continue;
      for (const f of files) await fsp.unlink(path.join(directory,f.name));
      await fsp.rmdir(directory);
    } catch (error) { console.warn('Update cleanup deferred:', error.message); }
  }
}
module.exports = { stageUpdate, launchUpdate, cleanUpdates, portableScript };
