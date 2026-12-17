// The GarlicSaves free queue, closed or open.
//
// On 12/12/2026 GarlicSaves closed its free queue until further notice; the
// Priority Queue keeps working. A transfer used to open the PS5 session and
// only learn from GarlicSaves' answer that it cannot get its keys. Now:
//   - a GarlicSaves answer that says the free queue is closed is shown as
//     such;
//   - before a transfer opens the PS5 session, the public statistics are read:
//     a closed free queue with no job in it is closed for good, not full.
//     A Priority Queue member is never stopped.
//   - freeQueueState() tells open, closed and full apart for the live status
//     shown on Download, Upload and Help (free_queue_view.js).
//   - since 15/12/2026 the free queue is open again with 50 jobs a day per
//     user; past that, GarlicSaves' answer is shown as such (DAILY_LIMIT).
// Nothing here sends a free job: the app only stops asking.

const CLOSED = 'GarlicSaves has closed its free queue until further notice. '
  + 'Transfers need a Priority Queue subscription or a jailbroken PS5 as local oracle.';

// Words GarlicSaves (or a proxy in front of it) uses for a closed free queue,
// as opposed to a full or busy one.
const CLOSED_WORDS = /\bsuspend(?:ed|s)?\b|until further notice|free (?:queue|tier|jobs|submissions)[^.]{0,40}\b(?:paused|disabled|unavailable|not available|stopped)\b|(?:priority|supporters?|paid|subscribers?)(?: members)? only|only (?:for )?(?:priority|supporters?|paid|subscribers?)/i;

// GarlicSaves opened the free queue again on 15/12/2026 with a limit of 50
// jobs a day per user. A job past that limit is refused until the next day,
// so the transfer stops with a plain message.
const DAILY_LIMIT = 'You have used your free GarlicSaves jobs for today (50 a day per user). '
  + 'Try again tomorrow, or use a Priority Queue subscription or a jailbroken PS5 as local oracle.';
const DAILY_LIMIT_WORDS = /\b(?:daily|per[- ]day|today|24 ?h(?:ours)?)\b[^\n]{0,60}\b(?:limit|quota|jobs?)\b|\b(?:limit|quota)\b[^\n]{0,60}\b(?:daily|per[- ]day|today|24 ?h(?:ours)?)\b/i;

// Function = Daily Limit Message
function dailyLimitMessage(text) {
  return typeof text === 'string' && DAILY_LIMIT_WORDS.test(text);
}

// Function = Closed Message
function closedMessage(text) {
  return CLOSED_WORDS.test(String(text || ''));
}

// Function = Free Queue State
// 'open', 'closed' (closed and empty: GarlicSaves takes no free jobs),
// 'full' (closed because it is full: it still has jobs in it) or 'unknown'.
function freeQueueState(status) {
  if (!status || typeof status !== 'object' || status.error) return 'unknown';
  if (status.freeQueueClosed === true) return status.freeQueued === 0 ? 'closed' : 'full';
  if (status.freeQueueClosed === false || Number.isSafeInteger(status.freeQueued)) return 'open';
  return 'unknown';
}

// Function = Closed From Stats
// True when the free queue is closed (not merely full).
function closedFromStats(status) {
  return freeQueueState(status) === 'closed';
}

// Function = Priority Active
function priorityActive(account) {
  return account?.state === 'ok' && account.membership?.state === 'active';
}

// Function = Free Queue Gate
// check() → { closed, reason }. Any reading problem lets the transfer go
// on as before: the gate never blocks on a guess.
function createFreeQueueGate({ readStats, readPriority, timeoutMs = 4000 }) {
  const within = promise => Promise.race([
    Promise.resolve().then(promise).catch(() => null),
    new Promise(resolve => setTimeout(() => resolve(null), timeoutMs)),
  ]);
  async function check() {
    const stats = await within(readStats);
    if (!closedFromStats(stats)) return { closed: false, reason: '' };
    const account = await within(readPriority);
    if (priorityActive(account)) return { closed: false, reason: 'priority' };
    return { closed: true, reason: 'stats' };
  }
  return { check };
}

module.exports = { CLOSED, DAILY_LIMIT, dailyLimitMessage, freeQueueState, closedMessage, closedFromStats, priorityActive, createFreeQueueGate };
