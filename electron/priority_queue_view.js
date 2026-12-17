// The GarlicSaves Priority Queue card in Settings: whether this account has
// priority, its plan, how many days are left, when it ends or renews, and the
// buttons that open the GarlicSaves pages in a window of the app (get or renew
// priority, manage or cancel it on the account page). Same information as the
// supporter card of the GarlicTransfer-iOS port (SupporterMembershipCard.swift).
(function (root, build) {
  const api = build();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GarlicPriorityView = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const plain = (source, ...values) => (typeof source === 'string' ? source
    : source.reduce((text, part, index) => text + part + (index < values.length ? values[index] : ''), ''));

  // Function = Element
  function el(document, tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  // Function = Date Text
  // withTime: a 24-hour pass ends at an hour, in local time.
  function dateText(value, language, withTime = false) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    const format = withTime ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' };
    try { return new Intl.DateTimeFormat(language || undefined, format).format(date); }
    catch { return date.toISOString().slice(0, withTime ? 16 : 10).replace('T', ' '); }
  }

  // Function = Row
  function row(document, label, value, className) {
    const item = el(document, 'div', `priority-row${className ? ` ${className}` : ''}`);
    item.append(el(document, 'span', 'priority-row-label', label), el(document, 'strong', 'priority-row-value', value));
    return item;
  }

  // Function = Benefits
  // As the GarlicSaves priority page says (December 2026).
  function benefits(document, t, muted, info) {
    const list = el(document, 'ul', `priority-benefits${muted ? ' muted' : ''}`);
    const items = [t('Your jobs go through the priority queue, even when the free queue is full or closed'),
      info?.allowance ? t`Up to ${info.allowance.limit} successful API jobs, PPR included; failed jobs do not count`
        : t('Only successful API jobs count; the keys of a transfer or a pairing (PPR) are one job'),
      t('At most 15 jobs a minute')];
    for (const text of items) list.append(el(document, 'li', '', text));
    return list;
  }

  // Function = Offer
  // The three GarlicSaves plans, as the priority page shows them since
  // 16/12/2026: Good, Better (the most popular), Best.
  function offer(document, t) {
    const plans = el(document, 'div', 'priority-plans');
    const plan = (tier, name, price, period, detail, featured) => {
      const box = el(document, 'div', `priority-plan${featured ? ' featured' : ''}`);
      const head = el(document, 'div', 'priority-plan-head');
      head.append(el(document, 'span', 'priority-plan-tier', tier));
      if (featured) head.append(el(document, 'span', 'priority-plan-tag', t('Most popular')));
      const cost = el(document, 'div', 'priority-plan-cost');
      cost.append(el(document, 'strong', 'priority-plan-price', price), el(document, 'span', 'priority-plan-period', period));
      box.append(head, el(document, 'span', 'priority-plan-name', name), cost, el(document, 'small', 'priority-plan-detail', detail));
      return box;
    };
    plans.append(
      plan(t('Good'), t('24-hour pass'), '$3', t('one time'), t('Up to 100 successful API jobs during 24 hours, PPR included. No renewal, not refundable.')),
      plan(t('Better'), t('Unlimited for 30 days'), '$5', t('for 30 days'), t('Unlimited successful API jobs, about $0.17 a day. As a subscription or once.'), true),
      plan(t('Best'), t('Supporter for 65 days'), '$10', t('for 65 days'), t('60 days plus 5 bonus days: everything in Better, a Supporter Discord role and closer support.')),
    );
    return plans;
  }

  // Function = Meter
  // The big figure of an active plan: jobs left (24-hour pass, single-use
  // pack), else hours (24-hour pass) or days left, with a bar.
  function meter(document, t, info) {
    const box = el(document, 'div', 'priority-meter');
    const allowance = info.allowance;
    let value, label, fraction, level = 'ok';
    if (allowance) {
      value = allowance.remaining;
      label = allowance.remaining === 1 ? t('API job left') : t('API jobs left');
      fraction = allowance.remaining / allowance.limit;
      if (allowance.remaining === 0) level = 'out';
      else if (allowance.remaining <= Math.max(3, Math.ceil(allowance.limit / 10))) level = 'low';
    } else if (info.state !== 'active') {
      value = '0';
      label = t('Access has ended');
      fraction = 0;
      level = 'out';
    } else if (info.plan === 'dayPass' && Number.isSafeInteger(info.hoursLeft)) {
      value = info.hoursLeft;
      label = info.hoursLeft === 1 ? t('hour left') : t('hours left');
      fraction = info.timeFraction;
    } else if (info.daysLeft !== null && info.daysLeft !== undefined) {
      value = info.daysLeft;
      label = info.daysLeft === 1 ? t('day left') : t('days left');
      fraction = info.timeFraction;
      if (info.daysLeft <= 3) level = 'low';
    } else return null;
    box.dataset.level = level;
    box.append(el(document, 'strong', 'priority-meter-value', String(value)), el(document, 'span', 'priority-meter-label', label));
    if (typeof fraction === 'number') {
      const bar = el(document, 'div', 'priority-bar');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
      const fill = el(document, 'span', 'priority-bar-fill');
      fill.style.width = `${Math.round(fraction * 100)}%`;
      bar.append(fill);
      box.append(bar);
    }
    if (allowance) box.append(el(document, 'small', 'priority-meter-sub', t`${allowance.used} of ${allowance.limit} used`));
    return box;
  }

  // Function = Plan Name
  function planName(t, plan) {
    return plan === 'monthly' ? t('Monthly plan') : plan === 'oneTime' ? t('One-time plan')
      : plan === 'dayPass' ? t('24-hour pass') : plan === 'supporter' ? t('Supporter for 65 days')
        : plan === 'singleUse' ? t('Single-use pack') : t('Priority plan');
  }

  // Function = Renewal Note
  function renewalNote(t, info) {
    if (info.usedUp) return t('Every job of this plan is used. Get another one on GarlicSaves to have priority again.');
    if (info.state === 'expired') return t('Priority has ended. Renew it on GarlicSaves to get priority again.');
    if (info.plan === 'dayPass') return t('A 24-hour pass does not renew. Get another one when it ends or its jobs run out.');
    if (info.plan === 'supporter') return t('The Supporter plan does not renew. Renew it before the end date to keep priority.');
    if (info.plan === 'oneTime') return t('This plan does not renew. Renew it before the end date to keep priority.');
    if (info.plan === 'singleUse') return t('A single-use pack ends when its jobs run out. Get another plan on GarlicSaves then.');
    if (info.autoRenew === true) return t('Your plan renews automatically. Manage or cancel opens your GarlicSaves account, where you can cancel it; priority stays until the end date.');
    if (info.autoRenew === false) return t('Automatic renewal is off. Priority stays until the end date.');
    return t('GarlicSaves did not say whether the plan renews. Check it in your GarlicSaves account.');
  }

  // Function = Error Text
  // Messages of priority_queue.cjs, translated.
  function errorText(t, error) {
    const text = String(error || '');
    const http = text.match(/^GarlicSaves account status is not available \(HTTP (\d{3})\)\.$/);
    if (http) return t`GarlicSaves account status is not available (HTTP ${http[1]}).`;
    if (text === 'GarlicSaves sent account details this app does not understand.') return t('GarlicSaves sent account details this app does not understand.');
    if (text === 'GarlicSaves did not answer in time.') return t('GarlicSaves did not answer in time.');
    return text || t('GarlicSaves did not answer. Try again in a moment.');
  }

  // Function = Render
  // status: { state: 'loading' | 'unauthorized' | 'rejected' | 'unavailable' | 'ok', ... }
  function render(card, status, options = {}) {
    const document = card.ownerDocument;
    const t = options.t || plain;
    const language = options.language || document.documentElement.lang || undefined;
    const body = card.querySelector('#priorityBody');
    const get = card.querySelector('#priorityGetBtn');
    const manage = card.querySelector('#priorityManageBtn');
    const info = status?.state === 'ok' ? status.membership || { state: 'none' } : null;
    const state = info ? info.state : status?.state || 'loading';
    card.dataset.priority = state;
    const badge = (text, kind) => el(document, 'p', `priority-badge priority-badge-${kind}`, text);
    const parts = [];
    if (state === 'loading') parts.push(badge(t('Checking your GarlicSaves account…'), 'muted'));
    else if (state === 'unauthorized') {
      parts.push(badge(t('Not signed in'), 'muted'),
        el(document, 'p', 'card-hint', t('Authorize this installation in Oracle to see your priority status here. You can still get priority on GarlicSaves.')),
        offer(document, t), benefits(document, t, true));
    } else if (state === 'rejected') {
      parts.push(badge(t('Key refused'), 'warn'),
        el(document, 'p', 'card-hint', t('GarlicSaves refused this installation\'s key. Authorize this installation again in Oracle.')));
    } else if (state === 'unavailable') {
      parts.push(badge(t('Status unavailable'), 'warn'), el(document, 'p', 'card-hint', errorText(t, status.error)));
    } else if (state === 'none') {
      parts.push(badge(t('Not taken'), 'muted'),
        el(document, 'p', 'card-hint', t('This account has no priority: its GarlicSaves jobs use the free queue (50 a day per user), and wait while it is full or closed.')),
        offer(document, t), benefits(document, t, true));
    } else {
      const active = state === 'active';
      parts.push(badge(info.usedUp ? t('Jobs used up') : active ? t('Priority active') : t('Priority expired'), active ? 'ok' : 'warn'));
      const summary = el(document, 'div', 'priority-summary');
      const big = meter(document, t, info);
      if (big) summary.append(big);
      const rows = el(document, 'div', 'priority-rows');
      rows.append(row(document, t('Plan'), planName(t, info.plan)));
      if (status.username) {
        const account = row(document, t('Account'), status.username);
        account.querySelector('.priority-row-value').dataset.youtubePrivate = '';
        rows.append(account);
      }
      if (info.expiresAt) rows.append(row(document, active ? t('Ends on') : t('Ended on'), dateText(info.expiresAt, language, info.plan === 'dayPass')));
      if (!['oneTime', 'singleUse', 'dayPass', 'supporter'].includes(info.plan) && (info.plan === 'monthly' || info.autoRenew !== null)) {
        const value = info.autoRenew === true ? t('On') : info.autoRenew === false ? t('Off') : t('Not verified');
        rows.append(row(document, t('Automatic renewal'), value, info.autoRenew === true ? 'on' : ''));
      }
      if (active && info.nextRenewal) rows.append(row(document, t('Next renewal'), dateText(info.nextRenewal, language)));
      summary.append(rows);
      const note = el(document, 'p', 'priority-note');
      note.append(el(document, 'span', 'priority-note-icon', 'i'), el(document, 'span', '', renewalNote(t, info)));
      if (big?.dataset.level === 'low' && info.allowance) note.dataset.level = 'low';
      parts.push(summary, note, benefits(document, t, !active, info));
    }
    if (status?.checked) parts.push(el(document, 'p', 'priority-checked', t`Checked at ${dateText(status.checked, language)} ${new Date(status.checked).toLocaleTimeString(language || undefined, { hour: '2-digit', minute: '2-digit' })}`));
    body.replaceChildren(...parts);
    if (get) {
      const renew = state === 'expired' || (state === 'active' && (['oneTime', 'dayPass', 'supporter', 'singleUse'].includes(info.plan) || info.autoRenew === false));
      get.textContent = renew ? t('Renew priority') : t('Get priority');
      get.hidden = state === 'active' && !renew;
    }
    if (manage) manage.hidden = !['active', 'expired', 'rejected', 'unavailable'].includes(state);
    return state;
  }

  // Function = Wire
  // api: { priorityStatus(), priorityOpen(kind) }. The open promise ends when
  // the GarlicSaves window closes; the card then reads the status again.
  function wire(card, api, options = {}) {
    if (!card || !api || card.dataset.wired) return null;
    card.dataset.wired = '1';
    const t = options.t || plain;
    const note = card.querySelector('#priorityStatus');
    const buttons = ['#priorityGetBtn', '#priorityManageBtn', '#priorityRefreshBtn'].map(selector => card.querySelector(selector));
    let reading = null;
    async function refresh() {
      if (reading) return reading;
      buttons[2] && (buttons[2].disabled = true);
      reading = (async () => {
        try {
          let status;
          try { status = await api.priorityStatus(); } catch (error) { status = { state: 'unavailable', error: error.message }; }
          // The GarlicSaves statistics panel follows it (free queue or yours).
          try { options.onStatus?.(status); } catch {}
          return render(card, status, options);
        } finally { reading = null; if (buttons[2]) buttons[2].disabled = false; }
      })();
      return reading;
    }
    async function open(kind) {
      if (note) note.textContent = t('GarlicSaves is open in a window. Close it when you are done to update the status here.');
      try {
        await api.priorityOpen(kind);
        if (note) note.textContent = '';
      } catch (error) {
        if (note) note.textContent = t`Could not open GarlicSaves: ${error.message}`;
      }
      await refresh();
    }
    buttons[0]?.addEventListener('click', () => open('get'));
    buttons[1]?.addEventListener('click', () => open('manage'));
    buttons[2]?.addEventListener('click', () => refresh());
    render(card, { state: 'loading' }, options);
    return { refresh, open };
  }

  return { render, wire, dateText };
});
