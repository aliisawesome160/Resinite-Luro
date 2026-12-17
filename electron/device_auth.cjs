const { fetchRemote } = require('./proxy.cjs');

function apiOrigin(serverUrl) {
  const origin = String(serverUrl || '').trim().replace(/\/+$/, '');
  if (origin !== 'https://garlicsaves.com') throw Error('Use the official GarlicSaves service.');
  return origin;
}

async function responseJson(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`GarlicSaves returned an invalid response (${response.status})`);
  }
}

async function authorizeDevice({
  serverUrl,
  proxyUrl = '',
  name = 'GarlicTransfer installation',
  onPending,
  openExternal,
  onBrowserOpenFailed,
  fetchImpl = (url, options) => fetchRemote(url, options, proxyUrl),
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  signal,
  timeoutMs = 10 * 60 * 1000,
}) {
  const origin = apiOrigin(serverUrl);
  const createdResponse = await fetchImpl(`${origin}/api/v1/device/code`, {
    method: 'POST', redirect:'error', signal:AbortSignal.any([AbortSignal.timeout(20000), ...(signal ? [signal] : [])]),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ name: String(name).slice(0, 64) }),
  });
  const created = await responseJson(createdResponse);
  if (!createdResponse.ok) throw new Error(created.error || 'Could not start installation authorization');
  if (!created.device_code || !created.user_code || !created.verification_uri) {
    throw new Error('GarlicSaves returned an incomplete authorization request');
  }
  const verificationUrl = new URL(created.verification_uri);
  if (verificationUrl.origin !== origin || verificationUrl.username || verificationUrl.password) {
    throw new Error('GarlicSaves returned an unsafe authorization URL');
  }
  const pending = {
    userCode: created.user_code,
    verificationUri: created.verification_uri,
    expiresIn: created.expires_in,
  };
  if (onPending) await onPending(pending);
  if (openExternal) {
    try { await openExternal(pending.verificationUri); }
    catch (error) {
      // Opening a browser is optional: the user can approve the same code by
      // copying the link. Keep polling instead of failing the authorization.
      if (onBrowserOpenFailed) await onBrowserOpenFailed(pending, error);
    }
  }

  const deadline = Date.now() + Math.min(timeoutMs, (Number(created.expires_in) || 600) * 1000);
  const interval = Math.max(3000, Number(created.interval || 3) * 1000);
  while (Date.now() < deadline) {
    await sleep(Math.min(interval, deadline - Date.now()));
    signal?.throwIfAborted();
    if (Date.now() >= deadline) break;
    const response = await fetchImpl(`${origin}/api/v1/device/token`, {
      method: 'POST', redirect:'error', signal:AbortSignal.any([AbortSignal.timeout(20000), ...(signal ? [signal] : [])]),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ device_code: created.device_code }),
    });
    if (response.status === 429) continue;
    const result = await responseJson(response);
    if (response.status === 202 && result.status === 'authorization_pending') continue;
    if (!response.ok) throw new Error(result.error || 'Installation authorization failed');
    if (result.status !== 'authorized' || !result.worker_key || !result.installation_id) {
      throw new Error('GarlicSaves returned incomplete installation credentials');
    }
    return {
      workerKey: result.worker_key,
      installationId: result.installation_id,
      authorizedUser: result.username || '',
    };
  }
  throw new Error('Installation authorization expired; try again');
}

module.exports = { authorizeDevice };
