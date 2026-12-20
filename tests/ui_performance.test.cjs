const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

function app(t, overrides = {}) {
  const dom = new JSDOM(fs.readFileSync('electron/index.html', 'utf8'), {
    url: 'https://localhost/', runScripts: 'outside-only',
  });
  const {window} = dom;
  const {document} = window;
  t.after(() => window.close());
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new window.Event('close'));
  };
  window.saveTransfer = {
    onEvent: () => {}, getSettings: async () => ({uiLayout: 'classic', output: 'test'}),
    getSkins: async () => ({skins: [], warnings: []}), version: async () => '0.8.2',
    checkForUpdates: async () => ({currentVersion: '0.8.2'}), ...overrides,
  };
  window.saveEditor = {onEvent: () => {}};
  for (const script of document.querySelectorAll('script[src]')) {
    const name = script.getAttribute('src');
    const source = fs.readFileSync('electron/' + name, 'utf8');
    new vm.Script(source, { filename: name }).runInContext(dom.getInternalVMContext());
  }
  return { window, document, by: id => document.getElementById(id) };
}

const settle = () => new Promise(resolve => setImmediate(resolve));

test('Select visible includes only matches, with no hidden tree rendered in classic mode', async t => {
  const requests = [];
  const { window, by } = app(t, { select: async ids => requests.push([...ids]) });
  await settle();
  const entries = ['Resident Evil Requiem', 'Grand Theft Auto VI', 'Resident Evil Village']
    .map((name, i) => ({ kind: 'save', name, id: i + 1, title: 'PPSA1000' + i, owner: 'test', size: 100 }));
  window.receiveTransferEvent({ type: 'entries', entries });
  window.receiveTransferEvent({ type: 'ready', message: 'Ready' });
  const search = by('saveSearch');
  search.value = 'rEQuiem';
  search.dispatchEvent(new window.Event('input'));
  assert.equal(by('entries').rows.length, 1);
  assert.equal(by('cmpRemoteTree').querySelectorAll('.cmp-branch').length, 0);
  by('selectAllEntries').click();
  assert.match(by('entryCount').textContent, /Selected 1/);
  by('downloadSelectedBtn').click();
  assert.deepEqual(requests, [[1]]);
});

test('local search indexes individual files and invalidates when the user list changes', () => {
  const search = require('../electron/download_search.js').createSearch({local: true});
  const entry = {id: 41, title: 'PPSA10000', name: 'Example game', owner: 'ABCD'};
  const rows = ['alpha','beta'].map(file => ({entry, file: {file, path: 'test/' + file}}));
  const users = [{id: 'abcd', name: 'Player'}];
  const result = search(rows, 'player  ALPHA', users);
  assert.deepEqual(result, [rows[0]]);
  assert.equal(search(rows, 'player  alpha', users), result);
  assert.deepEqual(search(rows, 'player', []), []);
  assert.deepEqual(search([rows[1]], 'alpha', users), []);
  assert.equal(search(rows, '', users), rows);
});

test('a completed download shares one read across the editor and the library', async t => {
  const owner = '1234567890abcdef', title = 'PPSA01547', name = 'Example game';
  const files = ['one', 'two'].map(file => ({file, size: 100, modifiedAt: 10}));
  const entry = {id: 1, owner, title, name, kind: 'save', storage: true, localSource: 'pc', files};
  let reads = 0;
  const { window, by } = app(t, { storageInventory: async () => {
    reads++;
    return { root: 'test', entries: [entry], users: [{id: owner, name: 'Test'}] };
  } });
  await settle();
  const send = window.receiveTransferEvent;
  send({ type: 'ready', message: 'Ready' });
  send({ type: 'downloaded', entryIds: [1], published: [{ account: owner, title, files: ['one','two'] }], message: 'Downloaded' });
  send({ type: 'entries', entries: [entry] });
  send({ type: 'ready', message: 'Ready' });
  await settle();
  assert.equal(reads, 1);
  assert.equal(by('arrivalFiles').children.length, 2);
  assert.equal(by('classicLibraryTree').querySelectorAll('.cmp-file').length, 2);
});

test('overlapping backup refreshes ignore stale responses and errors', async t => {
  const { window, by } = app(t);
  const pending = [];
  window.luroVault = {list: () => new Promise((resolve, reject) => pending.push({resolve, reject}))};
  const refresh = by('vaultRefresh').onclick;
  const first = refresh(), second = refresh(), latest = refresh();
  pending[2].resolve([{game: 'Latest', date: 1, title: 'PPSA12345'}]);
  await latest;
  pending[1].resolve([{game: 'Old', date: 0, title: 'PPSA12345'}]);
  pending[0].reject(new Error('Old error'));
  await Promise.all([first, second]);
  assert.equal(by('vaultItems').children.length, 1);
  assert.equal(by('vaultItems').querySelector('strong').textContent, 'Latest');
  assert.match(by('vaultNote').textContent, /^1 backup/);
});

test('the UI bounds both logs and preserves live progress while trimming old rows', t => {
  const { window, by } = app(t);
  for (const id of ['log', 'mySavesLog']) {
    const log = by(id);
    const live = window.document.createTextNode('in progress');
    window.ActivityLog.addRow(log, live);
    for (let i = 0; i < 2000; i++) window.ActivityLog.append(log, 'row ' + i, live);
    assert.equal(log.childNodes.length, 500);
    assert.equal(log.firstChild, live);
    assert.equal(log.lastChild.data.trim(), 'row 1999');
    window.ActivityLog.append(log, 'x'.repeat(50000));
    assert.equal(live.isConnected, false);
    assert.equal(log.lastChild.length, 4097);
  }
});

test('invalid edits remain reachable across searches and closing releases the editor', async t => {
  const { window, document, by } = app(t, {confirm: async () => true});
  await settle();
  const fields = ['First','Second'].map((label, id) =>
    ({ id, label, group: label, detail: 'Example', value: 2, min: 0, max: 10 }));
  const open = () => window.GameForm.open({fields, game: 'Test'}, 'test', {path: 'example'},
    () => {}, () => {}, () => {});
  open();
  const search = document.querySelector('#gameNav input');
  function enter(input, value) {
    input.value = value;
    input.dispatchEvent(new window.Event('input'));
  }
  enter(by('gameCards').querySelector('input'), '12');
  enter(search, 'second');
  assert.equal(by('gameApply').disabled, true);
  assert.equal(by('gameCards').querySelector('.invalid'), null);
  assert.equal(by('gameShowInvalid').hidden, false);
  by('gameShowInvalid').click();
  const invalid = by('gameCards').querySelector('[aria-invalid="true"]');
  assert.ok(invalid);
  assert.equal(document.activeElement, invalid);
  enter(invalid, '3');
  assert.equal(by('gameApply').disabled, false);
  assert.equal(by('gameShowInvalid').hidden, true);
  by('gameUndo').click();
  by('gameClose').click();
  assert.equal(by('gameCards').children.length, 0);
  assert.equal(by('gameApply').onclick, null);
  assert.equal(search.oninput, null);
  open();
  assert.equal(by('gameCards').querySelector('input').value, '2');
  assert.equal(by('gameApply').disabled, true);
});

test('switching layouts releases the hidden save tree and keeps the current filter', async t => {
  const owner = '1234567890abcdef';
  const files = Array.from({length: 40}, (_, i) => ({file: 'slot-' + i, size: 100}));
  const entry = {id: 1, owner, title: 'PPSA01547', name: 'Example', kind: 'save', files};
  const {window, by} = app(t, {
    getSkins: async () => ({skins: [{id:'alternate', name:'Alternate'}], warnings: []}),
    getSkinMascot: async () => ({}),
    saveSettings: async () => {},
    storageInventory: async () => ({root:'test', entries:[entry], users:[]}),
  });
  await settle();
  await window.loadSaveStorage();
  const classic = by('classicLibraryTree'), alternate = by('cmpLibraryTree');
  assert.equal(classic.querySelectorAll('.cmp-file').length, 40);
  async function choose(layout) {
    by('uiLayout').value = layout;
    by('uiLayout').dispatchEvent(new window.Event('change'));
    await settle();
  }
  await choose('alternate');
  assert.equal(alternate.querySelectorAll('.cmp-file').length, 40);
  assert.equal(classic.childElementCount, 0);
  by('mySavesSearch').value = 'slot-39';
  by('mySavesSearch').dispatchEvent(new window.Event('input'));
  await choose('classic');
  assert.equal(alternate.childElementCount, 0);
  assert.equal(classic.querySelectorAll('.cmp-file').length, 1);
  assert.match(classic.textContent, /slot-39/);
});

test('the tree creates file actions only when the menu opens', async t => {
  const { window, by } = app(t);
  await settle();
  const tree = window.CmpSkin.createTree(by('classicLibraryTree'));
  const file = {file: 'sample', size: 100};
  let builds = 0;
  const library = window.SaveTreeBridge.library({
    layout: { setLibrary: data => tree.render(data) }, isBusy: () => false,
    getActions: () => { builds++; return [{id: 'select', label: 'Select save', run() {}}]; },
  });
  const saves = [{ entry: { owner:'test', id:1, title:'PPSA12345' }, file }];
  library.render({ saves, users: [], busy:false });
  library.render({ saves, users: [], busy:false, selected:saves[0] });
  assert.equal(builds, 0);
  by('classicLibraryTree').querySelector('.cmp-file-actions').click();
  assert.ok(builds > 0);
});

test('backup lookups reject stale folders, unknown IDs and switched storage', async t => {
  const path = require('node:path');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'luro-list-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  const list = require('../electron/luro_backups.cjs').createBackupList();
  const base = path.join(root, 'Luro Backups', 'abcdef123456', '0000000000000001', 'PPSA10000');
  for(let i=0; i<17; i++) fs.mkdirSync(path.join(base, 'save-' + i), {recursive:true});
  const items = await list.list(root);
  assert.equal(items.length, 17);
  const [record] = items;
  assert.equal((await list.lookup(root,record.id)).dir,record.dir);
  await assert.rejects(list.lookup(root, 'missing'));
  await assert.rejects(list.lookup(root + '-another', record.id));
  fs.rmdirSync(record.dir);
  await assert.rejects(list.lookup(root,record.id));
  assert.equal((await list.list(root)).length, 16);
});

test('loading titles does not read either catalog until a matching platform is requested', () => {
  const path = require('node:path');
  const reads = [];
  const module = {exports:{}};
  function readFileSync(file, ...args) {
    reads.push(path.basename(file));
    return fs.readFileSync(file, ...args);
  }
  const load = name => name === 'node:fs' ? {...fs, readFileSync}
    : name === './game_identity.js' ? require('../electron/game_identity.js') : require(name);
  vm.runInNewContext(fs.readFileSync('electron/titles.cjs', 'utf8'), {
    module, require:load, __dirname:path.resolve('electron'), process:{versions:{}},
  });
  const {titleName} = module.exports;
  assert.equal(titleName(''), 'Unknown title');
  assert.deepEqual(reads, []);
  assert.equal(titleName('PPSA01547'), 'Grand Theft Auto VI');
  titleName('PPSA30803');
  assert.deepEqual(reads, ['PS5_Titles.tsv']);
  assert.equal(titleName('CUSA00001_00'), 'THE PLAYROOM');
  assert.deepEqual(reads, ['PS5_Titles.tsv', 'PS4_Titles.tsv']);
});
