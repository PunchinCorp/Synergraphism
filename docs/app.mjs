import { createGraph, diagramScale, kinds, sourceURL, stepDiagramScale, zoomScroll } from './graph.mjs';

const $ = id => document.getElementById(id);
const svgNS = 'http://www.w3.org/2000/svg';
const make = (tag, text = '', className = '') => {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
};
const svg = (tag, props = {}, text = '') => {
  const el = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(props)) el.setAttribute(key, value);
  if (text) el.textContent = text;
  return el;
};

async function loadData() {
  const inline = $('mechanics-data');
  if (inline) return JSON.parse(inline.textContent);
  const [base, source] = await Promise.all(['./mechanics.json', './source-mechanics.json'].map(async path => {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Data request failed (${response.status})`);
    return response.json();
  }));
  if (base.revision !== source.revision) throw new Error('Mechanics source revisions differ');
  return { ...base, nodes: [...base.nodes, ...source.nodes], edges: [...base.edges, ...source.edges], catalogDetails: source.catalogDetails, redirects: source.redirects, excerpts: source.excerpts, definitions: source.definitions, excerptLicense: source.excerptLicense };
}

async function start() {
  const data = await loadData();
  const graph = createGraph(data);
  const diagram = $('diagram');
  const search = $('search');
  const results = $('results');
  const filters = $('catalog-filters');
  const expanded = new Set();
  let filter = 'all';
  let matches = [];
  let selected;
  let depth = 1;
  const viewport = $('viewport');
  let zoom = 1;
  let fitting = false;
  let canvas = { width: 1, height: 1, focusY: 0 };

  function fitScale() {
    const style = getComputedStyle(viewport);
    const availableHeight = viewport.offsetHeight - parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth);
    return diagramScale(canvas.width, canvas.height, viewport.offsetWidth, availableHeight);
  }

  function applyZoom(scale, preserveCenter = false) {
    const { clientWidth, clientHeight, scrollLeft, scrollTop } = viewport;
    const old = diagram.getBoundingClientRect();
    zoom = scale;
    diagram.setAttribute('width', Math.max(1, Math.floor(canvas.width * zoom)));
    diagram.setAttribute('height', Math.max(1, Math.floor(canvas.height * zoom)));
    const size = diagram.getBoundingClientRect();
    if (preserveCenter && old.width && old.height) {
      viewport.scrollLeft = zoomScroll(scrollLeft, clientWidth, viewport.clientWidth, old.width, size.width, true);
      viewport.scrollTop = zoomScroll(scrollTop, clientHeight, viewport.clientHeight, old.height, size.height);
    } else {
      viewport.scrollLeft = (size.width - viewport.clientWidth) / 2;
      viewport.scrollTop = fitting ? 0 : canvas.focusY * zoom - viewport.clientHeight / 2;
    }
    $('zoom-level').textContent = `${Math.round(zoom * 100)}%`;
    $('zoom-out').disabled = zoom <= Math.min(0.2, fitScale());
    $('zoom-in').disabled = zoom >= 2.5;
    $('zoom-fit').setAttribute('aria-pressed', String(fitting));
  }

  function stepZoom(direction) {
    const minimum = Math.min(0.2, zoom, fitScale());
    fitting = false;
    applyZoom(stepDiagramScale(zoom, direction, minimum), true);
  }

  function link(node, className) {
    const a = make('a', node.label, className);
    a.href = `#${node.id}`;
    if (node.id === selected) a.setAttribute('aria-current', 'location');
    return a;
  }

  function catalog() {
    const sections = graph.browse(search.value, filter);
    matches = sections.flatMap(section => section.nodes);
    $('result-count').textContent = `${matches.length.toLocaleString()} ${matches.length === 1 ? 'mechanic' : 'mechanics'}`;
    const items = nodes => nodes.map(node => {
      const item = link(node, 'result');
      item.append(make('small', node.group));
      return item;
    });
    if (!matches.length) {
      results.replaceChildren(make('p', 'No matching mechanics.', 'empty'));
      if (filter !== 'all') {
        const clear = make('button', 'Search all categories', 'catalog-clear');
        clear.type = 'button';
        clear.addEventListener('click', () => {
          filters.querySelector('[value="all"]').checked = true;
          filter = 'all';
          catalog();
          search.focus();
        });
        results.append(clear);
      }
    } else if (search.value.trim()) {
      results.replaceChildren(...items(matches));
    } else if (filter !== 'all') {
      const groups = new Map();
      for (const node of matches) {
        if (!groups.has(node.group)) groups.set(node.group, []);
        groups.get(node.group).push(node);
      }
      results.replaceChildren(...[...groups].flatMap(([group, nodes]) => [
        ...(groups.size > 1 ? [make('h3', group, 'catalog-group-label')] : []), ...items(nodes)
      ]));
    } else {
      results.replaceChildren(...sections.map(section => {
        const details = make('details', '', 'catalog-category');
        const summary = make('summary', section.label);
        summary.append(make('span', section.nodes.length.toLocaleString(), 'catalog-category-count'));
        details.append(summary);
        const update = () => {
          if (details.open) {
            expanded.add(section.id);
            if (details.childElementCount === 1) details.append(...items(section.nodes));
          } else expanded.delete(section.id);
        };
        details.open = expanded.has(section.id);
        update();
        details.addEventListener('toggle', update);
        return details;
      }));
    }
    results.scrollTop = 0;
  }

  function relationshipSource(reference) {
      const source = make('a', reference.replace('#', ' · '), 'source');
      source.href = sourceURL(data.revision, reference);
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      return source;
  }

  function edgeItem(edge, otherKey) {
    const { figures, excerpt, formulaSource, formulaExcerpt } = graph.calculation(edge);
    const item = make('li');
    item.append(link(graph.byId.get(edge[otherKey]), 'edge-link'), make('span', kinds[edge.kind], `tag ${edge.kind}`), make('p', edge.note));
    if (figures) item.append(make('p', figures, 'figures'));
    const details = make('details', '', 'relationship-code');
    details.append(make('summary', formulaExcerpt ? 'Source calculation and usage' : 'Source excerpt'));
    for (const [reference, text] of [[formulaSource, formulaExcerpt], [edge.source, excerpt]]) {
      if (!reference) continue;
      details.append(relationshipSource(reference));
      if (text) {
        const block = make('pre');
        block.append(make('code', text.trimStart()));
        details.append(block);
      }
    }
    item.append(details);
    return item;
  }

  function edgeList(target, edges, otherKey) {
    const items = edges.map(edge => edgeItem(edge, otherKey));
    target.replaceChildren(...(items.length ? items : [make('li', 'None mapped in this graph.', 'empty')]));
  }

  function showUpgrade(node) {
    const panel = $('upgrade-details');
    panel.replaceChildren();
    const upgrade = node.upgrade;
    panel.hidden = !upgrade;
    if (!upgrade) return;
    const add = (title, ...content) => {
      const field = make('dd');
      field.append(...content);
      panel.append(make('dt', title), field);
    };
    const cite = (reference, label) => {
      const anchor = relationshipSource(reference);
      anchor.textContent = label;
      return anchor;
    };
    const formula = ({ code, source }, label) => {
      const block = make('pre', '', 'upgrade-formula');
      block.append(make('code', code));
      return [block, cite(source, label)];
    };
    const { effect, cost, currency, enchantment } = upgrade;
    const regular = cost.mode === 'next';
    const level = effect.params[0];
    const outputs = upgrade.outputs.map(key => key.replace(/([a-z])([A-Z])/g, '$1 $2')).join(', ');
    const inputs = [`${level} is the ${regular ? 'effective' : 'purchased'} level.`];
    if (effect.params.includes('key')) inputs.push(`The key selects an output: ${upgrade.outputs.join(', ')}.`);
    else inputs.push(`Output${upgrade.outputs.length === 1 ? '' : 's'}: ${outputs}.`);
    add('Effect formula', make('p', inputs.join(' ')), ...formula(effect, 'Effect source'));
    const price = regular
      ? `Cost in ${currency} for the next bought level. ${cost.params[0]} = current bought level; ${cost.params[1]} = ${upgrade.baseCost}. For multiple levels, add the cost at each intervening level, starting at the current level.`
      : `Total ${currency} spent to reach ${cost.params[0]} bought levels from zero. To buy one more level, subtract the current total from the total at the next level.`;
    add('Purchase cost', make('p', `Maximum purchased level: ${upgrade.maxLevel}. ${price}`),
      ...formula(cost, 'Cost formula source'), ' · ', cite(upgrade.costRuleSource, 'Purchase calculation'));
    if (!regular) return;
    const free = enchantment.type === 'freeLevels';
    const effective = make('p', 'Effective level = purchased level + Red free levels + Purple free levels. ');
    effective.append(upgrade.redId ? 'Red free levels come from ' : 'This upgrade has no Red free levels. ');
    if (upgrade.redId) effective.append(link(graph.byId.get(upgrade.redId)), '. ');
    effective.append(free ? 'Purple free levels apply only while the upgrade is active (at least one level bought and not suppressed). ' : 'This enchantment does not add levels. ');
    effective.append(upgrade.ignoresExalt ? 'No Ambrosia Upgrades and Sadistic Prequel do not suppress this upgrade. ' : 'Effective level is zero during No Ambrosia Upgrades and Sadistic Prequel. ');
    if (upgrade.taxmanGate) effective.append('Requires at least one Taxman’s Last Stand completion. ');
    add('Effective levels', effective, cite(upgrade.levelSource, 'Level calculation'));
    if (upgrade.prerequisites.length) {
      const list = make('ul');
      for (const { id, level: required } of upgrade.prerequisites) {
        const item = make('li');
        item.append(link(graph.byId.get(id)), ` — ${required} purchased levels`);
        list.append(item);
      }
      add('Prerequisites', list);
    }
    add('Blueberries', make('p', free ? `First level costs ${upgrade.blueberries} Blueberries; no further Blueberry charge for additional levels.`
      : `First level costs max(0, ${upgrade.blueberries} − enchantment level) Blueberries; no further Blueberry charge for additional levels.`),
      cite(upgrade.blueberrySource, 'Blueberry cost source'));
    const gate = make('p', 'Buying enchantment levels requires one Taxman’s Last Stand completion. ');
    gate.append(cite(enchantment.purchaseGateSource, 'Unlock requirement source'));
    const enchantmentParts = [gate, make('p', `${free ? 'Adds free levels' : 'Reduces the Blueberry charge'}. Maximum enchantment level: ${enchantment.maxLevel}. The formula below is total Purple Ambrosia investment at ${enchantment.cost.params[0]} enchantment levels; the next level costs the difference between totals.`),
      ...formula(enchantment.cost, 'Enchantment cost source')];
    if (free) enchantmentParts.push(make('p', `${enchantment.effect.params[0]} = enchantment level. Free levels:`), ...formula(enchantment.effect, 'Free-level definition'));
    add('Purple enchantment', ...enchantmentParts);
  }

  function showDetails(id) {
    const { description, effects, sourceMapped } = graph.describe(id);
    const node = graph.byId.get(id);
    const { registrySource, unusedSource, upgradeOwner, upgrade } = node;
    $('summary').textContent = upgrade?.description ?? description;
    if (upgrade && description !== upgrade.description && !description.startsWith('Game definition for ')) $('summary').append(make('p', description));
    showUpgrade(node);
    for (const [reference, label] of [[registrySource, 'Game definition'], [unusedSource, 'Audit evidence']]) {
      if (!reference) continue;
      const source = relationshipSource(reference);
      source.textContent = label;
      $('summary').append(' ', source);
    }
    const origin = $('effect-origin');
    origin.replaceChildren();
    const parent = upgradeOwner ?? (node.group === 'Source effect'
      ? graph.incoming.get(id).find(edge => edge.kind === 'reads')?.from
      : undefined);
    origin.hidden = !parent;
    if (parent) origin.append('Part of: ', link(graph.byId.get(parent)));
    const label = sourceMapped ? 'Where the source uses it' : effects.some(edge => edge.kind === 'source') ? 'Effects and source references' : 'What it affects';
    $('effects-label').textContent = label;
    $('outgoing-title').textContent = label;
    const summary = $('effect-summary');
    summary.replaceChildren();
    if (!effects.length) {
      summary.textContent = 'No downstream effects mapped in this graph.';
      return;
    }
    const limit = 4;
    const list = make('ul', '', 'effect-preview');
    const ranked = [...effects].sort((a, b) => Number(Boolean(b.figures)) - Number(Boolean(a.figures)));
    list.append(...ranked.slice(0, limit).map(edge => edgeItem(edge, 'to')));
    summary.append(list);
    if (effects.length > limit) {
      const rest = make('details', '', 'effect-remainder');
      rest.append(make('summary', `${effects.length - limit} more relationships`));
      const remaining = make('ul', '', 'effect-preview');
      remaining.append(...ranked.slice(limit).map(edge => edgeItem(edge, 'to')));
      rest.append(remaining);
      summary.append(rest);
    }
  }

  function draw() {
    const { upstream, downstream } = graph.neighborhood(selected, depth);
    const layers = new Map([[0, [selected]]]);
    for (const [rows, sign] of [[upstream, -1], [downstream, 1]]) {
      for (const { id, distance } of rows) {
        const key = distance * sign;
        if (!layers.has(key)) layers.set(key, []);
        layers.get(key).push(id);
      }
    }
    const columns = Math.max(1, ...layers.keys(), ...[...layers.keys()].map(n => -n));
    const box = 206, gap = 52, row = 50, padding = 16;
    const width = 2 * padding + (columns * 2 + 1) * box + columns * 2 * gap;
    const height = 60 + Math.max(2, ...[...layers.values()].map(list => list.length)) * row;
    const coords = new Map();
    const centerList = Math.max(1, layers.get(-1)?.length ?? 0, layers.get(1)?.length ?? 0);
    for (const [col, ids] of layers) {
      const x = padding + (col + columns) * (box + gap);
      const offset = col === 0 ? Math.min(3, (centerList - 1) / 2) * row : 0;
      ids.forEach((id, i) => coords.set(`${col}/${id}`, { x, y: 62 + i * row + offset }));
    }
    diagram.setAttribute('viewBox', `0 0 ${width} ${height}`);
    canvas = { width, height, focusY: coords.get(`0/${selected}`).y };
    const defs = svg('defs');
    for (const kind of Object.keys(kinds)) {
      const marker = svg('marker', { id: `arrow-${kind}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' });
      marker.append(svg('path', { d: 'M 0 1 L 10 5 L 0 9 z', class: `arrow ${kind}` }));
      defs.append(marker);
    }
    diagram.replaceChildren(defs);
    for (const col of [-2, -1, 0, 1, 2]) {
      if (Math.abs(col) > columns) continue;
      const names = { '-2': 'UPSTREAM · 2 HOPS', '-1': 'INPUTS', 0: 'SELECTED', 1: 'EFFECTS', 2: 'DOWNSTREAM · 2 HOPS' };
      diagram.append(svg('text', { x: padding + (col + columns) * (box + gap), y: 22, class: 'column-label' }, names[col]));
      for (const id of layers.get(col) ?? []) {
        for (const edge of graph.outgoing.get(id)) {
          const a = coords.get(`${col}/${id}`);
          const b = coords.get(`${col + 1}/${edge.to}`);
          if (!b) continue;
          const start = a.x + box;
          const mid = (start + b.x) / 2;
          const path = svg('path', { d: `M ${start} ${a.y} C ${mid} ${a.y} ${mid} ${b.y} ${b.x} ${b.y}`, class: `wire ${edge.kind}`, 'marker-end': `url(#arrow-${edge.kind})` });
          path.append(svg('title', {}, `${kinds[edge.kind]}: ${edge.note}`));
          diagram.append(path);
        }
      }
    }
    for (const [col, ids] of layers) {
      for (const id of ids) {
        const node = graph.byId.get(id);
        const { x, y } = coords.get(`${col}/${id}`);
        const group = svg('g', { class: `graph-node${col === 0 ? ' selected' : ''}`, transform: `translate(${x},${y - 21})` });
        group.append(svg('title', {}, `${node.label}\n${graph.describe(id).description}`), svg('rect', { width: box, height: 42, rx: 4 }));
        const text = svg('text', { x: 10, y: 16, class: 'node-name' }, node.label);
        group.append(text, svg('text', { x: 10, y: 32, class: 'node-group' }, node.group));
        if (col === 0) diagram.append(group);
        else {
          const a = svg('a', { href: `#${id}`, 'aria-label': `Explore ${node.label}` });
          a.append(group);
          diagram.append(a);
        }
        if (text.getComputedTextLength() > box - 20) {
          let name = node.label;
          while (name && text.getComputedTextLength() > box - 20) {
            name = name.slice(0, -1);
            text.textContent = `${name.trimEnd()}…`;
          }
        }
      }
    }
    applyZoom(fitting ? fitScale() : zoom);
  }

  function selectFromHash() {
    selected = graph.resolveNodeId(location.hash.slice(1)) ?? data.defaultNode;
    const node = graph.byId.get(selected);
    $('title').textContent = node.label;
    $('group').textContent = node.group;
    showDetails(selected);
    for (const shortcut of document.querySelectorAll('.quicklinks a')) {
      if (shortcut.hash === `#${selected}`) shortcut.setAttribute('aria-current', 'location');
      else shortcut.removeAttribute('aria-current');
    }
    for (const item of results.querySelectorAll('.result')) {
      if (item.hash === `#${selected}`) item.setAttribute('aria-current', 'location');
      else item.removeAttribute('aria-current');
    }
    draw();
    edgeList($('incoming'), graph.incoming.get(selected), 'from');
    const { effects, references } = graph.describe(selected);
    edgeList($('outgoing'), effects, 'to');
    const referencePanel = $('outgoing-references');
    referencePanel.hidden = !references.length;
    referencePanel.open = false;
    edgeList($('reference-list'), references, 'to');
  }

  for (const { id, label } of [{ id: 'all', label: 'All' }, ...graph.browse('')]) {
    const option = make('label', '', 'catalog-filter');
    const input = make('input', '', 'sr-only');
    input.type = 'radio';
    input.name = 'mechanic-category';
    input.value = id;
    input.checked = id === filter;
    option.append(input, make('span', label));
    filters.append(option);
  }
  filters.addEventListener('change', event => {
    filter = event.target.value;
    catalog();
  });
  search.addEventListener('input', catalog);
  search.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !search.value.trim()) return;
    const [first] = matches;
    if (!first) return;
    event.preventDefault();
    location.hash = first.id;
    $('title').focus({ preventScroll: true });
  });
  $('zoom-in').addEventListener('click', () => stepZoom(1));
  $('zoom-out').addEventListener('click', () => stepZoom(-1));
  $('zoom-reset').addEventListener('click', () => {
    fitting = false;
    applyZoom(1, true);
  });
  $('zoom-fit').addEventListener('click', () => {
    fitting = true;
    applyZoom(fitScale());
  });
  window.addEventListener('resize', () => {
    if (fitting) applyZoom(fitScale());
  });
  $('depth').addEventListener('change', event => {
    depth = Number(event.target.value);
    draw();
  });
  $('explorer').addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const a = event.target.closest('a[href^="#"]');
    if (a) $('title').focus({ preventScroll: true });
  });
  window.addEventListener('hashchange', selectFromHash);
  $('revision').href = `https://github.com/Pseudo-Corp/SynergismOfficial/tree/${data.revision}`;
  $('revision').textContent = `v${data.version} · ${data.revision.slice(0, 7)}`;
  $('excerpt-license-text').textContent = data.excerptLicense ?? '';
  $('excerpt-license').hidden = !data.excerptLicense;
  $('explorer').hidden = false;
  $('loading').hidden = true;
  selectFromHash();
  catalog();
}

start().catch(error => {
  $('explorer').hidden = true;
  $('loading').hidden = false;
  $('loading').textContent = 'Could not load the graph. Serve this directory over HTTP or open it on GitHub Pages.';
  console.error(error);
});
