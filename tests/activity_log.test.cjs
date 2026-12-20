const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
require('../electron/activity_log.js');
const { ActivityLog } = globalThis;

test('activity lines respect the size limit without splitting a Unicode character', () => {
  const prefix = 'x'.repeat(4094);
  assert.equal(ActivityLog.line(prefix + 'ab'), prefix + 'ab\n');
  assert.equal(ActivityLog.line(prefix + 'abc'), prefix + 'a\u2026\n');
  assert.equal(ActivityLog.line(prefix + '\u{1F4BE}abc'), prefix + '\u2026\n');
  assert.equal(ActivityLog.line(0), '0\n');
});

test('keeping shortened log lines does not keep their megabyte source strings alive', () => {
  // Isolate heap measurements from the test runner and the DOM fixtures.
  const sample = String.raw`
    require('./electron/activity_log.js');
    const { ActivityLog } = globalThis;
    const lines = [];
    function measure() {
      global.gc();
      return process.memoryUsage().heapUsed;
    }
    const before = measure();
    for (let i = 0; i < 32; i++) {
      const message = String(i) + 'x'.repeat(1024 * 1024);
      lines.push(ActivityLog.line(message));
      lines.push(ActivityLog.line(message.slice(0, 512)));
    }
    const retained = measure() - before;
    // Keep the lines reachable through both GC and measurement.
    console.log(JSON.stringify({ retained, characters: lines.join('').length }));
  `;
  const { retained, characters } = JSON.parse(execFileSync(process.execPath,
    ['--expose-gc', '-e', sample], { encoding: 'utf8' }));
  assert.equal(characters, 32 * (4097 + 513));
  // Allow ample runtime overhead, but not one 1 MiB source per pair.
  assert.ok(retained < 8 * 1024 * 1024, 'Log retained ' + retained + ' bytes');
});
