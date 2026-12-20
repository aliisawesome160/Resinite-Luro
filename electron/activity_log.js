// Keep the latest activity in the UI. A live transfer row stays visible while it is updated.
(function (root) {
  const maxRows = 500, maxLength = 4096;
  const pendingScroll = new WeakSet();

  function line(message) {
    const text = String(message);
    // Join copies the line in V8. A slice plus a newline can keep the entire
    // source buffer alive, even for a short line split from a large batch.
    if (text.length <= maxLength) return [text, '\n'].join('');
    let end = maxLength - 1;
    const last = text.charCodeAt(end - 1);
    if (last >= 0xd800 && last <= 0xdbff) end--;
    return [text.slice(0, end), '\u2026\n'].join('');
  }

  function addRow(log, row, pinned) {
    log.appendChild(row);
    while (log.childNodes.length > maxRows) {
      const first = log.firstChild;
      (first === pinned ? first.nextSibling : first).remove();
    }
  }

  function append(log, message, pinned) {
    const view = log.ownerDocument.defaultView;
    const follow = !pendingScroll.has(log) && log.scrollHeight - log.clientHeight - log.scrollTop <= 8;
    addRow(log, log.ownerDocument.createTextNode(line(message)), pinned);
    if (!follow) return;
    if (!view?.requestAnimationFrame) {
      log.scrollTop = log.scrollHeight;
      return;
    }
    pendingScroll.add(log);
    view.requestAnimationFrame(() => {
      pendingScroll.delete(log);
      log.scrollTop = log.scrollHeight;
    });
  }

  root.ActivityLog = { line, addRow, append };
})(globalThis);
