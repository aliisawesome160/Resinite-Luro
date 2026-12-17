// Settings → Oracle → "Set up a jailbroken PS5".
//
// While the GarlicSaves free queue is closed, a jailbroken PS5 is the other way
// to get the keys of a transfer. The test sends the app's own helper
// (poc/local_worker, through LocalHelper) to the PS5's ELF payload listener if
// it is not running yet, then checks its two services:
//   - port 9022: one key request (32 bytes in, 40 bytes out), as a transfer does;
//   - port 9023: the save helper used by Encrypt, Decrypt and Resign.
// Each step comes back as { id, state: 'ok' | 'fail' | 'skip', detail }.
const net = require('node:net');
const crypto = require('node:crypto');

const PPR_PORT = 9022;
const PPR_TIMEOUT_MS = 20000;

// Function = Key Probe
// One PPR request with random values: the answer must be 40 bytes.
function pprProbe(host, port = PPR_PORT, timeoutMs = PPR_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    const chunks = [];
    let size = 0;
    const timer = setTimeout(() => finish(new Error(`no answer within ${Math.round(timeoutMs / 1000)} s`)), timeoutMs);
    function finish(error) {
      clearTimeout(timer);
      socket.destroy();
      if (error) reject(error);
      else resolve(size);
    }
    socket.on('connect', () => socket.write(crypto.randomBytes(32)));
    socket.on('data', chunk => {
      chunks.push(chunk);
      size += chunk.length;
      if (size >= 40) finish(null);
    });
    socket.on('error', error => finish(error));
    socket.on('close', () => {
      if (size >= 40) return;
      finish(new Error(`the helper closed the connection after ${size}/40 bytes`));
    });
  });
}

// Function = Check Local Oracle
async function checkLocalOracle(host, { ensureTransfer, ensureSave, probe = pprProbe } = {}) {
  if (!net.isIPv4(String(host || '').trim())) throw new Error('Type the IPv4 address of the jailbroken PS5, for example 192.168.1.30.');
  const target = host.trim();
  const steps = [];
  const step = async (id, work) => {
    try { steps.push({ id, state: 'ok', detail: String((await work()) ?? '') }); return true; }
    catch (error) { steps.push({ id, state: 'fail', detail: String(error?.message || error) }); return false; }
  };
  const helper = await step('helper', () => ensureTransfer(target, PPR_PORT));
  if (!helper) {
    steps.push({ id: 'keys', state: 'skip', detail: '' }, { id: 'saves', state: 'skip', detail: '' });
    return { host: target, ok: false, steps };
  }
  const keys = await step('keys', async () => `${await probe(target, PPR_PORT)} bytes`);
  await step('saves', () => ensureSave(target));
  // The save helper is a bonus (Encrypt, Decrypt, Resign): transfers only need the keys.
  return { host: target, ok: keys, steps };
}

module.exports = { checkLocalOracle, pprProbe, PPR_PORT };
