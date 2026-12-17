const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const {displayName}=require('./game_identity.js');
const dataDir=process.versions.electron ? require('./paths.cjs').dataDir : path.join(__dirname,'..','data');

const titles = new Map();

// Function = Read List
// Packaged builds carry the lists gzipped (build/after_pack.cjs); a source
// checkout reads the plain .tsv.
function readList(filename, dir = dataDir) {
  const plain = path.join(dir, filename);
  if (fs.existsSync(plain)) return fs.readFileSync(plain, 'utf8');
  return zlib.gunzipSync(fs.readFileSync(`${plain}.gz`)).toString('utf8');
}

for (const filename of ['PS5_Titles.tsv', 'PS4_Titles.tsv']) {
  const contents = readList(filename);
  for (const line of contents.split(/\r?\n/).slice(1)) {
    const [titleId, , name] = line.split('\t', 3);
    if (titleId && name) titles.set(titleId.split('_', 1)[0].toUpperCase(), titleId.startsWith('PPSA') ? displayName(name) : name);
  }
}

function titleName(titleId) {
  return titles.get(String(titleId || '').trim().toUpperCase().replace(/^((?:PPSA|CUSA)\d{5})_\d{2}$/,'$1')) || 'Unknown title';
}

function supported(id) {
  if (!/^PPSA\d{5}$/.test(id)) return false;
  const game=titleName(id);
  if (game==='Grand Theft Auto VI') return true;
  return /^Resident Evil\b/i.test(game) && !/demo|trial|maiden|resistance|re:verse/i.test(game);
}

function consoleSaves(entries) {
  return entries.filter(e=>e.kind==='save' && supported(e.title));
}
module.exports = { titleName, readList, supported, consoleSaves };
