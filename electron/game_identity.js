(function(root) {
  // File paths can contain more than one title ID. Never guess between games.
  function pathId(relative) {
    const ids = new Set(Array.from(String(relative).matchAll(/(?:^|[^a-z0-9])((?:PPSA|CUSA)\d{5})(?=$|[^a-z0-9])/gi),
      match=>match[1].toUpperCase()));
    return ids.size === 1 ? [...ids][0] : '';
  }

  function displayName(name) {
    const title = name.trim().replace(/^resident evil\b/i,'Resident Evil')
      .replace(/^Resident Evil requiem\b/i,'Resident Evil Requiem')
      .replace(/^Resident Evil 7 biohazard\b/i,'Resident Evil 7 Biohazard');
    const regional = /^BIOHAZARD (?:RE:)?(2|3|4|7|VILLAGE|requiem)\b/i.exec(title);
    if (!regional) return title;
    const part = regional[1].toLowerCase();
    const game = part==='village' ? 'Village' : part==='requiem' ? 'Requiem' : part;
    return 'Resident Evil '+game+' ('+title+')';
  }

  function fileGame(workspace, filename) {
    if (!workspace || workspace.batchError) return 'Unknown title';
    const saves = workspace.saves || [];
    const save = saves.length>1
      ? saves.find(s=>s.label && filename.startsWith(s.label+'/'))
      : saves[0] || workspace;
    if (!save?.titleId) return 'Unknown title';
    return (save.gameName || 'Unknown title')+' ('+save.titleId+')';
  }

  const api={pathId,displayName,fileGame};
  if(typeof module==='object') module.exports=api;
  else root.GameIdentity=api;
})(globalThis);

