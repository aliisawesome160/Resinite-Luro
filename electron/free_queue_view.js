// The GarlicSaves free queue, closed or open.
//
// - The card on Download, Upload and Help follows the statistics live (read
//   every 5 seconds by the main process): "The GarlicSaves free queue is
//   closed" while it is closed and empty, GarlicSaves is the oracle and this
//   account has no Priority Queue; "… is open again" once it reopens, until
//   hidden. Its buttons open the Priority Queue card, the jailbroken PS5
//   assistant or the Help answer.
// - A status line in each card and in the Help answer says whether the free
//   queue is closed, open or full right now, with the time it was checked.
// - The assistant "Set up a jailbroken PS5" (Settings → Oracle): it tests the
//   PS5 (local_oracle_check.cjs) and, once the keys answer, switches
//   the app to that local oracle.
(function (root, build) {
  const api = build(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GarlicFreeQueueView = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  const uiText = root?.GarlicI18n?.t || ((source, ...values) => (typeof source === 'string' ? source
    : source.reduce((text, part, index) => text + part + (index < values.length ? values[index] : ''), '')));

  // Function = State
  // The same rule as the main process (free_queue.cjs, freeQueueState).
  function state(status) {
    if (!status || typeof status !== 'object' || status.error) return 'unknown';
    if (status.freeQueueClosed === true) return status.freeQueued === 0 ? 'closed' : 'full';
    if (status.freeQueueClosed === false || Number.isSafeInteger(status.freeQueued)) return 'open';
    return 'unknown';
  }

  // Function = Closed For Account
  // Closed for this account: closed and empty, and no Priority Queue.
  function closedForAccount(status, priorityActive = false) {
    return !priorityActive && state(status) === 'closed';
  }

  // Function = Status Text
  function statusText(detail, language = 'en') {
    const date = new Date(detail?.at || 0);
    const time = Number.isFinite(date.getTime()) && date.getTime() > 0
      ? date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
    const queued = Number.isSafeInteger(detail?.queued) ? detail.queued : 0;
    switch (detail?.state) {
      case 'closed': return time ? uiText`Closed right now (checked at ${time})` : uiText('Closed right now');
      case 'open': return time ? uiText`Open right now (checked at ${time})` : uiText('Open right now');
      case 'full': {
        // Since 15/12/2026 a full free queue closes for a cooldown and reopens by itself.
        const minutes = Number.isSafeInteger(detail?.reopenIn) && detail.reopenIn > 0 ? Math.max(1, Math.round(detail.reopenIn / 60)) : 0;
        if (minutes) return time ? uiText`Full right now, ${queued} jobs waiting; it reopens in about ${minutes} min (checked at ${time})` : uiText`Full right now, ${queued} jobs waiting; it reopens in about ${minutes} min`;
        return time ? uiText`Full right now, ${queued} jobs waiting (checked at ${time})` : uiText`Full right now, ${queued} jobs waiting`;
      }
      default: return detail ? uiText('Not known: the GarlicSaves statistics did not answer.') : uiText('Not checked yet.');
    }
  }

  // Function = Paint Status
  function paintStatus(document, detail) {
    const language = document.documentElement?.lang || 'en';
    for (const line of document.querySelectorAll('[data-free-queue-status]')) {
      const known = ['open', 'closed', 'full'].includes(detail?.state) ? detail.state : 'unknown';
      line.dataset.state = known;
      let label = line.querySelector('.free-queue-status-label');
      let value = line.querySelector('.free-queue-status-value');
      if (!label || !value) {
        label = document.createElement('strong');
        label.className = 'free-queue-status-label';
        value = document.createElement('span');
        value.className = 'free-queue-status-value';
        const dot = document.createElement('span');
        dot.className = 'free-queue-status-dot';
        dot.setAttribute('aria-hidden', 'true');
        line.replaceChildren(dot, label, value);
      }
      label.textContent = uiText('GarlicSaves free queue:');
      value.textContent = statusText(detail, language);
    }
  }

  // Function = Show Cards
  // mode: 'closed' (warning), 'open' (open again) or '' (hidden).
  function showCards(document, mode) {
    const show = mode === true ? 'closed' : mode || '';
    for (const card of document.querySelectorAll('[data-free-queue]')) {
      card.hidden = !show;
      card.dataset.state = show || 'hidden';
      card.classList.toggle('guide-warning', show === 'closed');
      card.classList.toggle('free-queue-open', show === 'open');
      for (const part of card.querySelectorAll('[data-free-queue-when]')) part.hidden = part.dataset.freeQueueWhen !== show;
    }
  }

  // Function = Seen Closed
  // Remembered between launches, so "open again" also shows after a restart.
  // Kept in memory too when the page has no storage.
  const SEEN_KEY = 'gte.freeQueueSeenClosed';
  let seenInMemory = false;
  function storage(document) {
    try { return document?.defaultView?.localStorage || root?.localStorage || null; } catch { return null; }
  }
  function seenClosed(document) {
    try { if (storage(document)?.getItem(SEEN_KEY) === '1') return true; } catch { /* storage off */ }
    return seenInMemory;
  }
  function setSeenClosed(document, value) {
    seenInMemory = Boolean(value);
    try {
      if (value) storage(document)?.setItem(SEEN_KEY, '1');
      else storage(document)?.removeItem(SEEN_KEY);
    } catch { /* storage off */ }
  }

  // Function = Open Page
  function openPage(document, page) {
    document.querySelector(`.nav-item[data-page="${page}"]`)?.click();
  }

  // Function = Step Labels
  function stepTitle(id) {
    return {
      helper: uiText('Helper sent to the PS5 and running'),
      keys: uiText('Transfer keys (port 9022)'),
      saves: uiText('Encrypt, Decrypt and Resign (port 9023)'),
    }[id] || id;
  }

  // Function = Render Steps
  function renderSteps(document, list, result) {
    const marks = { ok: '✓', fail: '✕', skip: '·' };
    list.replaceChildren();
    for (const step of result?.steps || []) {
      const row = document.createElement('li');
      row.className = `network-check-item is-${step.state === 'skip' ? 'info' : step.state}`;
      const mark = document.createElement('span');
      mark.className = 'network-check-mark';
      mark.textContent = marks[step.state] || '·';
      mark.setAttribute('aria-hidden', 'true');
      const text = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = stepTitle(step.id);
      text.append(title);
      const detail = step.state === 'skip' ? uiText('Not tested: the helper is not running.')
        : step.state === 'fail' ? step.detail : '';
      if (detail) {
        const line = document.createElement('p');
        line.textContent = detail;
        text.append(line);
      }
      row.append(mark, text);
      list.append(row);
    }
  }

  // Function = Wire Assistant
  function wireAssistant(document, api = root?.saveTransfer) {
    const dialog = document.getElementById('localOracleDialog');
    const open = document.getElementById('localOracleSetupBtn');
    if (!dialog || dialog.dataset.wired) return null;
    dialog.dataset.wired = '1';
    const input = document.getElementById('localOracleHost');
    const test = document.getElementById('localOracleTestBtn');
    const use = document.getElementById('localOracleUseBtn');
    const remote = document.getElementById('localOracleRemoteBtn');
    const list = document.getElementById('localOracleResults');
    const status = document.getElementById('localOracleStatus');
    const oracleHost = document.getElementById('oracleHost');
    const remoteBox = document.getElementById('useRemoteOracle');
    let tested = '';

    const show = () => {
      if (!input.value && oracleHost?.value && oracleHost.value !== '192.168.0.125') input.value = oracleHost.value;
      list.replaceChildren();
      status.textContent = '';
      use.disabled = true;
      tested = '';
      if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
      else dialog.setAttribute('open', '');
      input.focus();
    };
    const close = () => (typeof dialog.close === 'function' ? dialog.close() : dialog.removeAttribute('open'));
    // The Oracle choice saves like a click on its box, then Save settings.
    const apply = remoteOn => {
      if (!remoteOn && oracleHost) {
        oracleHost.value = tested;
        oracleHost.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
        oracleHost.dispatchEvent(new document.defaultView.Event('change', { bubbles: true }));
      }
      if (remoteBox && remoteBox.checked !== remoteOn) {
        remoteBox.checked = remoteOn;
        remoteBox.dispatchEvent(new document.defaultView.Event('change', { bubbles: true }));
      }
      document.getElementById('settingsSave')?.click();
    };

    open?.addEventListener('click', show);
    document.getElementById('localOracleClose')?.addEventListener('click', close);
    input.addEventListener('input', () => { use.disabled = true; tested = ''; });
    input.addEventListener('keydown', event => { if (event.key === 'Enter') test.click(); });
    test.addEventListener('click', async () => {
      if (typeof api?.localOracleTest !== 'function') return;
      const host = input.value.trim();
      test.disabled = true;
      use.disabled = true;
      test.setAttribute('aria-busy', 'true');
      status.textContent = uiText('Sending the helper and testing the PS5… this can take 30 seconds.');
      try {
        const result = await api.localOracleTest(host);
        renderSteps(document, list, result);
        tested = result.ok ? result.host : '';
        use.disabled = !result.ok;
        status.textContent = result.ok ? uiText('This PS5 makes transfer keys. Click “Use this PS5 for keys”.')
          : uiText('The PS5 did not answer. Check that its ELF payload listener runs (port 9021) and that it is on this network.');
      } catch (error) {
        list.replaceChildren();
        status.textContent = uiText`Could not test the PS5: ${uiText(error.message)}`;
      } finally {
        test.disabled = false;
        test.removeAttribute('aria-busy');
      }
    });
    use.addEventListener('click', () => {
      if (!tested) return;
      apply(false);
      close();
    });
    remote.addEventListener('click', () => {
      apply(true);
      close();
    });
    return { show, close };
  }

  // Function = Wire
  function wire(document = root?.document, api = root?.saveTransfer) {
    if (!document || document.body?.dataset.freeQueueWired) return false;
    document.body.dataset.freeQueueWired = '1';
    const assistant = wireAssistant(document, api);
    let detail = null;
    const remoteBox = document.getElementById('useRemoteOracle');
    const update = () => {
      const remote = remoteBox ? remoteBox.checked : true;
      let mode = '';
      if (detail?.closed) {
        setSeenClosed(document, true);
        mode = 'closed';
      } else if (detail?.state === 'open' && seenClosed(document)) {
        mode = 'open';
      }
      // A jailbroken PS5 as oracle does not use GarlicSaves: no card.
      showCards(document, remote ? mode : '');
      paintStatus(document, detail);
    };
    document.addEventListener('garlic-free-queue', event => {
      detail = event.detail || null;
      update();
    });
    remoteBox?.addEventListener('change', update);
    document.addEventListener('click', event => {
      const action = event.target?.closest?.('[data-free-queue-action]')?.dataset.freeQueueAction;
      if (!action) return;
      if (action === 'priority') {
        openPage(document, 'settings');
        document.getElementById('priorityCard')?.scrollIntoView?.({ block: 'start' });
      } else if (action === 'local') {
        openPage(document, 'settings');
        assistant?.show();
      } else if (action === 'help') {
        openPage(document, 'help');
        const answer = document.getElementById('faqFreeQueue');
        if (answer) { answer.open = true; answer.scrollIntoView?.({ block: 'start' }); }
      } else if (action === 'dismiss') {
        setSeenClosed(document, false);
        update();
      }
    });
    paintStatus(document, detail);
    return true;
  }

  if (root?.document) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', () => wire(), { once: true });
    else wire();
  }
  return { state, closedForAccount, statusText, paintStatus, wire, wireAssistant, renderSteps, showCards };
});
