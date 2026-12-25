const root = 'https://github.com/Pseudo-Corp/SynergismOfficial';
const isRevision = value => /^[a-f0-9]{40}$/.test(value);
const isSource = value => /^[\w/-]+\.ts#L[1-9]\d*(?:-L[1-9]\d*)?$/.test(value);
const normalize = value => value.toLowerCase().replace(/(\d)\s*[×x]\s*(?=\d)/g, '$1x').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const kinds = { factor: 'Formula input', conditional: 'Conditional', penalty: 'Penalty', reads: 'Reads value', source: 'Source reference' };
const sourceGroups = new Set(['Source formula', 'Source helper', 'Source state', 'Source effect', 'Source constant', 'Display statistic', 'Gameplay consumer']);
const genericNote = /^Supplies (?:an input to the ant formulas|resource-specific (?:multiplier )?effects)\.$/;
const browseCategories = [
  ['upgrades', 'Upgrades & shops', /upgrade$|shop$/i],
  ['research', 'Research', /^Research$/],
  ['achievements', 'Achievements', /achievement/i],
  ['runes', 'Runes & talismans', /^(Rune|Talisman)/],
  ['progression', 'Challenges & progression', /^(Challenge|Corruption|Exalt|Progression|Singularity|Gate)/],
  ['stats', 'Resources & mechanics', /^(?!Source|Display|Mechanic input|State)/],
  ['source', 'Source internals', /.*/]
];
const browseCategory = node => browseCategories.find(([, , pattern]) => pattern.test(node.group))[0];
const naturalSort = new Intl.Collator('en', { numeric: true });

export function diagramScale(width, height, availableWidth, availableHeight) {
  return Math.min(1, availableWidth / width, availableHeight / height);
}

export function stepDiagramScale(scale, direction, minimum = 0.2) {
  return Math.max(minimum, Math.min(2.5, scale * (direction > 0 ? 1.25 : 0.8)));
}

export function zoomScroll(scroll, oldView, newView, oldSize, newSize, centered = false) {
  const margin = (view, size) => centered ? Math.max(0, (view - size) / 2) : 0;
  const position = (scroll + oldView / 2 - margin(oldView, oldSize)) / oldSize;
  return Math.max(0, Math.min(newSize - newView, position * newSize + margin(newView, newSize) - newView / 2));
}

export function sourceURL(revision, reference) {
  if (!isRevision(revision) || !isSource(reference)) throw new Error('Invalid source reference');
  return `${root}/blob/${revision}/src/${reference}`;
}

export function createGraph(data) {
  if (!isRevision(data.revision)) throw new Error('Invalid source revision');
  const nodes = data.nodes.map(node => ({ ...node, ...data.catalogDetails?.[node.id] }));
  const categories = new Map(browseCategories.map(([id]) => [id, []]));
  for (const node of nodes) categories.get(browseCategory(node)).push(node);
  for (const entries of categories.values()) entries.sort((a, b) => naturalSort.compare(a.group, b.group) || naturalSort.compare(a.label, b.label));
  const byId = new Map();
  for (const node of nodes) {
    if (!/^[a-z][a-z0-9-]*$/.test(node.id) || byId.has(node.id) || !node.label || !node.group || !node.note || !Array.isArray(node.aliases)) {
      throw new Error(`Invalid or duplicate node: ${node.id}`);
    }
    byId.set(node.id, node);
  }
  if (!byId.has(data.defaultNode)) throw new Error('Missing default node');
  const redirects = new Map(Object.entries(data.redirects ?? {}));
  for (const [from, to] of redirects) {
    if (!/^[a-z][a-z0-9-]*$/.test(from) || byId.has(from) || !byId.has(to)) throw new Error(`Invalid node redirect: ${from}`);
  }
  const incoming = new Map(data.nodes.map(n => [n.id, []]));
  const outgoing = new Map(data.nodes.map(n => [n.id, []]));
  const seen = new Set();
  for (const edge of data.edges) {
    const key = `${edge.from}:${edge.to}`;
    if (!byId.has(edge.from) || !byId.has(edge.to) || edge.from === edge.to || seen.has(key) || !Object.hasOwn(kinds, edge.kind) || !edge.note || !isSource(edge.source)) {
      throw new Error(`Invalid or duplicate relationship: ${key}`);
    }
    seen.add(key);
    incoming.get(edge.to).push(edge);
    outgoing.get(edge.from).push(edge);
  }

  function walk(start, adjacency, nextKey, depth) {
    const found = new Map([[start, 0]]);
    const queue = [start];
    for (const current of queue) {
      const distance = found.get(current) + 1;
      if (distance > depth) continue;
      for (const edge of adjacency.get(current)) {
        const next = edge[nextKey];
        if (found.has(next)) continue;
        found.set(next, distance);
        queue.push(next);
      }
    }
    return queue.slice(1).map(id => ({ id, distance: found.get(id) }));
  }

  return {
    byId, incoming, outgoing,
    resolveNodeId(id) {
      return byId.has(id) ? id : redirects.get(id);
    },
    calculation(edge) {
      const formulaSource = edge.formulaSource ?? data.definitions?.[`${edge.from}:${edge.to}`];
      return {
        figures: edge.figures,
        excerpt: data.excerpts?.[edge.source],
        formulaSource,
        formulaExcerpt: formulaSource ? data.excerpts?.[formulaSource] : undefined
      };
    },
    describe(id) {
      const node = byId.get(id);
      const links = outgoing.get(id);
      const isReference = edge => edge.kind === 'source' || (edge.kind === 'reads' && !edge.figures);
      const references = node.group === 'Research' ? links.filter(isReference) : [];
      const effects = node.group === 'Research' ? links.filter(edge => !isReference(edge)) : links;
      const first = effects[0];
      const description = first && genericNote.test(node.note)
        ? `${node.group}. In ${byId.get(first.to).label}: ${first.note}`
        : node.note;
      return { description, effects, references, sourceMapped: sourceGroups.has(node.group) || Boolean(node.upgradeOwner) };
    },
    neighborhood(id, depth) {
      return { upstream: walk(id, incoming, 'from', depth), downstream: walk(id, outgoing, 'to', depth) };
    },
    browse(query, filter = 'all') {
      if (query.trim()) {
        const matches = this.search(query).filter(node => filter === 'all' || browseCategory(node) === filter);
        return matches.length ? [{ id: 'matches', label: 'Search results', nodes: matches }] : [];
      }
      return browseCategories.filter(([id]) => (filter === 'all' || filter === id) && categories.get(id).length)
        .map(([id, label]) => ({ id, label, nodes: categories.get(id) }));
    },
    search(query) {
      const text = normalize(query);
      const words = text ? text.split(' ') : [];
      return nodes.map(node => {
        const names = [node.label, node.id, ...node.aliases].map(normalize);
        const full = [...names, normalize(node.group)].join(' ');
        const rank = !text ? 0 : names.includes(text) ? 0 : names.some(name => name.startsWith(text)) ? 1 : 2;
        return { node, rank, matches: words.every(word => full.includes(word)) };
      }).filter(row => row.matches).sort((a, b) => a.rank - b.rank || a.node.label.localeCompare(b.node.label)).map(row => row.node);
    }
  };
}
