// Release notes in the update window.
//
// The update window used to print the whole GitHub release body as plain
// text, with the Markdown marks (#, **, -) shown as they are. Notes are now
// rendered; when the body has an "In short" section, it opens on it, with a
// button for the rest.
//
// The renderer builds DOM nodes only (no innerHTML): headings, paragraphs,
// lists (one nested level), code, bold, italic and links. Links open in the
// browser through openLink; only http and https links are kept.
(function (root, build) {
  const api = build();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GarlicReleaseNotes = api;
})(typeof window === 'object' ? window : globalThis, function build() {
  const SUMMARY = /^#{1,4}\s*(?:in short|summary|en bref)\s*$/i;
  // Sections that are not about the version itself.
  const TRAILERS = /^#{1,4}\s*(?:credits|thanks|support the people behind it|sources)\b/i;

  // Function = Summary
  // The "In short" section, or the notes without their credits.
  function summary(markdown) {
    const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
    const start = lines.findIndex(line => SUMMARY.test(line.trim()));
    if (start >= 0) {
      const level = lines[start].trim().match(/^#+/)[0].length;
      const body = [];
      for (const line of lines.slice(start + 1)) {
        const heading = line.trim().match(/^(#{1,6})\s/);
        if (heading && heading[1].length <= level) break;
        body.push(line);
      }
      return body.join('\n').trim();
    }
    return main(markdown);
  }

  // Function = Main Notes
  // Everything before the credits (or a horizontal rule that leads to them).
  function main(markdown) {
    const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
    const end = lines.findIndex(line => TRAILERS.test(line.trim()) || /^(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim()));
    return (end >= 0 ? lines.slice(0, end) : lines).join('\n').trim();
  }

  // Function = Inline Text
  function inline(document, text, openLink) {
    const out = document.createDocumentFragment();
    const pattern = /(`[^`]+`)|(\*\*[^*]+\*\*|(?<!\w)__[^_]+__(?!\w))|(\*[^*\s][^*]*\*|(?<!\w)_[^_\s][^_]*_(?!\w))|(\[[^\]]+\]\((?:[^()\s]|\([^()\s]*\))+\))/g;
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      if (match.index > last) out.append(document.createTextNode(text.slice(last, match.index)));
      const token = match[0];
      if (match[1]) {
        const code = document.createElement('code');
        code.textContent = token.slice(1, -1);
        out.append(code);
      } else if (match[2]) {
        const strong = document.createElement('strong');
        strong.append(inline(document, token.slice(2, -2), openLink));
        out.append(strong);
      } else if (match[3]) {
        const em = document.createElement('em');
        em.append(inline(document, token.slice(1, -1), openLink));
        out.append(em);
      } else {
        const [, label, url] = token.match(/^\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)$/);
        if (/^https?:\/\//i.test(url)) {
          const link = document.createElement('a');
          link.href = url;
          link.rel = 'noopener noreferrer';
          link.append(inline(document, label, openLink));
          link.addEventListener('click', event => {
            event.preventDefault();
            openLink?.(url);
          });
          out.append(link);
        } else {
          out.append(inline(document, label, openLink));
        }
      }
      last = match.index + token.length;
    }
    if (last < text.length) out.append(document.createTextNode(text.slice(last)));
    return out;
  }

  // Function = Render
  // Writes the Markdown into container as DOM nodes.
  function render(container, markdown, { openLink } = {}) {
    const document = container.ownerDocument;
    const nodes = [];
    const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
    let paragraph = [];
    let list = null; // { element, ordered, item }
    const flush = () => {
      if (paragraph.length) {
        const p = document.createElement('p');
        p.append(inline(document, paragraph.join(' '), openLink));
        nodes.push(p);
        paragraph = [];
      }
    };
    const closeList = () => { list = null; };
    for (let index = 0; index < lines.length; index++) {
      const raw = lines[index];
      const line = raw.trim();
      if (line.startsWith('```')) {
        flush(); closeList();
        const code = [];
        for (index++; index < lines.length && !lines[index].trim().startsWith('```'); index++) code.push(lines[index]);
        const pre = document.createElement('pre');
        pre.textContent = code.join('\n');
        nodes.push(pre);
        continue;
      }
      if (!line) { flush(); closeList(); continue; }
      const heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        flush(); closeList();
        // Headings start at h3 inside the dialog.
        const element = document.createElement(`h${Math.min(6, heading[1].length + 2)}`);
        element.append(inline(document, heading[2].replace(/\s+#+\s*$/, ''), openLink));
        nodes.push(element);
        continue;
      }
      if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) { flush(); closeList(); nodes.push(document.createElement('hr')); continue; }
      const item = raw.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
      if (item) {
        flush();
        const nested = item[1].replace(/\t/g, '    ').length >= 2 && list?.item;
        const ordered = /\d/.test(item[2]);
        let parent;
        if (nested) {
          parent = list.item.querySelector(':scope > ul, :scope > ol');
          if (!parent) { parent = document.createElement(ordered ? 'ol' : 'ul'); list.item.append(parent); }
        } else {
          if (!list || list.ordered !== ordered) {
            list = { element: document.createElement(ordered ? 'ol' : 'ul'), ordered, item: null };
            nodes.push(list.element);
          }
          parent = list.element;
        }
        const li = document.createElement('li');
        li.append(inline(document, item[3], openLink));
        parent.append(li);
        if (!nested) list.item = li;
        continue;
      }
      if (list?.item && /^\s{2,}\S/.test(raw)) {
        // Continuation of the last list item.
        list.item.append(document.createTextNode(' '), inline(document, line, openLink));
        continue;
      }
      closeList();
      paragraph.push(line);
    }
    flush();
    container.replaceChildren(...nodes);
    return container;
  }

  // Function = Show Notes
  // The summary, rendered, and a button that shows the rest.
  function show(container, markdown, { text: t = value => value, openLink } = {}) {
    const document = container.ownerDocument;
    const full = main(markdown);
    const short = summary(markdown);
    if (!full) {
      container.textContent = t('No release notes were provided for this version.');
      return container;
    }
    render(container, short || full, { openLink });
    if (short && short !== full) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'link-button release-notes-more';
      more.textContent = t('Show all release notes');
      more.addEventListener('click', () => render(container, full, { openLink }));
      container.append(more);
    }
    return container;
  }

  return { summary, main, render, show };
});
