const fs = require('node:fs/promises');
const path = require('node:path');
const { createReadStream } = require('node:fs');
const { createHash } = require('node:crypto');

async function sha(file) {
  if (!(await fs.lstat(file)).isFile()) throw Error('Expected a regular save image.');
  const hash = createHash('sha256');
  for await (const bytes of createReadStream(file)) hash.update(bytes);
  return hash.digest('hex');
}

// Windows-protected records are written only by the main process after both jobs.
function receipts(directory, protection) {
  function identity(record, name, digest) {
    return JSON.stringify([record.console, record.user, record.account, record.title,
      record.snapshot, name, record.files[name], digest]);
  }
  function fileFor(value) {
    return path.join(directory, createHash('sha256').update(value).digest('hex') + '.bin');
  }
  async function remember(record, name, digest) {
    if (!Object.hasOwn(record.files, name) || !/^[a-f0-9]{64}$/.test(digest)) throw Error('Invalid result.');
    const value = identity(record, name, digest);
    await fs.mkdir(directory, {recursive:true});
    await fs.writeFile(fileFor(value), protection.encryptString(value), {mode:0o600});
  }
  async function verify(record) {
    const changed = [];
    for (const [name, digest] of Object.entries(record.current)) {
      if (record.files[name] === digest) continue;
      const value = identity(record, name, digest);
      const data = await fs.readFile(fileFor(value));
      if (protection.decryptString(data) !== value) throw Error('Result does not match.');
      changed.push(name);
    }
    return changed;
  }
  return {remember, verify};
}

function checkStage(record, manifest) {
  const entries = Object.values(manifest);
  const prefix = '/user/home/' + record.user + '/savedata_prospero/' + record.title + '/';
  const expected = new Map(Object.entries(record.current));
  if (entries.length !== 1 || !expected.size) throw Error('Unexpected transfer selection.');
  for (const item of entries[0].files) {
    if (item.path !== prefix + item.file || !expected.has(item.file) ||
        item.sha256 !== expected.get(item.file)) throw Error('Staged save changed. Transfer stopped.');
    expected.delete(item.file);
  }
  if (expected.size) throw Error('Incomplete transfer. No save sent.');
}

async function processReturn({run, unpack, inspect, recheck, remember, signal}) {
  const encrypted = await run('encrypt');
  signal.throwIfAborted();
  const image = await unpack(encrypted, 'encrypted');
  await inspect(image);
  const signed = await run('resign', image);
  signal.throwIfAborted();
  const result = await unpack(signed, 'signed');
  await inspect(result);
  const digest = await sha(result);
  await recheck();
  signal.throwIfAborted();
  await remember(digest);
  return {output:result, archivePath:signed.output, platform:'ps5', operation:'resign', signed:true};
}
module.exports = {receipts, checkStage, processReturn, sha};
