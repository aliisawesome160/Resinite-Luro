(function expose(root, build) {
  const api = build();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DownloadSearch = api;
})(typeof window === 'object' ? window : globalThis, function build() {
  // Inventories are replaced on refresh. Keep only the current search and its results.
  function createSearch({ local = false } = {}) {
    let source, owners, rows, index, previous, results;
    return (items, query, users) => {
      if (items !== source || users !== owners) {
        source = items;
        owners = users;
        rows = local ? items : items.filter(entry => entry.kind === 'save');
        index = previous = results = undefined;
      }
      const text = String(query || '').trim().toLowerCase();
      if (!text) return rows;
      if (text === previous) return results;
      if (!index) {
        const names = new Map();
        for (const user of users || []) {
          const id = String(user.id).toLowerCase();
          if (!names.has(id)) names.set(id, []);
          names.get(id).push(user.name);
        }
        index = rows.map(item => {
          const entry = local ? item.entry : item;
          const owner = String(entry.owner || '').toLowerCase();
          const parts = [entry.name, entry.title, entry.id, entry.owner, ...(names.get(owner) || [])];
          for (const file of (local ? [item.file] : entry.files || [])) parts.push(file.file, file.path);
          return parts.filter(value => value != null).join(' ').toLowerCase();
        });
      }
      const terms = text.split(/\s+/);
      previous = text;
      results = rows.filter((_, i) => terms.every(term => index[i].includes(term)));
      return results;
    };
  }

  return { createSearch };
});
