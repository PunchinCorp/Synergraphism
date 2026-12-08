import { execFileSync } from 'node:child_process';
import ts from 'typescript';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { createGraph } from '../docs/graph.mjs';

const game = resolve(process.argv[2] ?? '../synergism');
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const base = read('../docs/mechanics.json');
const config = read('./source-sections.json');
const git = (...args) => execFileSync('git', ['-C', game, ...args], { encoding: 'utf8', maxBuffer: 10_000_000 });
const sources = new Map();
function source(path) {
  if (!sources.has(path)) {
    const text = git('show', `${base.revision}:src/${path}`);
    const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
    if (file.parseDiagnostics.length) throw new Error(`Parse errors in ${path}`);
    sources.set(path, file);
  }
  return sources.get(path);
}
const paths = ['Statistics.ts', 'Calculate.ts', 'Tax.ts', 'Synergism.ts', 'Runes.ts', 'ImportExport.ts', 'Helper.ts', 'Talismans.ts', 'Quark.ts', 'Reset.ts', 'Shop.ts', 'singularity.ts', 'Octeracts.ts', 'BlueberryUpgrades.ts', 'PurpleAmbrosiaUpgrades.ts', 'RedAmbrosiaUpgrades.ts', 'Purple.ts', 'Hepteracts.ts', 'Achievements.ts', 'RuneSpirits.ts', 'SingularityChallenges.ts', 'Levels.ts', 'Features/Ants/AntUpgrades/data/data.ts', 'Features/Ants/AntSacrifice/Rewards/Offerings/calculate-offerings.ts', 'Features/Ants/AntSacrifice/Rewards/Obtainium/calculate-obtainium.ts'];
const runtimeConsumers = {
  resourceGain: 'tick-production',
  calculateAntSacrificeOffering: 'ant-sac-offerings',
  calculateAntSacrificeObtainium: 'ant-sac-obtainium',
  calculateResearchAutomaticObtainium: 'src-calculate-research-automatic-obtainium',
  gainAmbrosia: 'src-gain-ambrosia',
  reactPurpleReactants: 'src-react-purple-reactants',
  runPurpleReactor: 'src-run-purple-reactor',
  calculateRedAmbrosiaReactantCapacity: 'src-calculate-red-ambrosia-reactant-capacity',
  getGoldenQuarkCost: 'src-get-golden-quark-cost'
};
const declarations = new Map();
for (const path of paths) {
  for (const stmt of source(path).statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name && stmt.body) declarations.set(stmt.name.text, stmt);
    if (ts.isVariableStatement(stmt)) for (const decl of stmt.declarationList.declarations) {
      if (ts.isIdentifier(decl.name) && decl.initializer) declarations.set(decl.name.text, decl.initializer);
    }
  }
}
const known = new Map(base.nodes.map(n => [n.id, n]));
const registries = new Map([
  ['getShopUpgradeEffects', ['shopUpgrades', 'effects', 'Quark Shop']],
  ['getGQUpgradeEffect', ['goldenQuarkUpgrades', 'effect', 'Golden Quark Shop']],
  ['getOcteractUpgradeEffect', ['octeractUpgrades', 'effect', 'Octeract upgrade']],
  ['getAmbrosiaUpgradeEffects', ['ambrosiaUpgrades', 'effects', 'Ambrosia upgrade']],
  ['getPurpleAmbrosiaUpgradeEffects', ['purpleAmbrosiaUpgradeData', 'effects', 'Purple Ambrosia upgrade']],
  ['getRedAmbrosiaUpgradeEffects', ['redAmbrosiaUpgrades', 'effects', 'Red Ambrosia upgrade']],
  ['getPurpleReactorUpgradeEffects', ['purpleReactorUpgradeData', 'effects', 'Purple Reactor upgrade']],
  ['getRuneEffects', ['runes', 'effects', 'Rune']],
  ['getTalismanEffects', ['talismans', 'effects', 'Talisman']],
  ['getAntUpgradeEffect', ['antUpgradeData', 'effect', 'Ant upgrade']],
  ['getRuneSpiritEffect', ['runeSpirits', 'effects', 'Rune spirit']],
  ['getSingularityChallengeEffect', ['singularityChallengeData', 'effect', 'Exalt']],
  ['getHepteractEffects', ['hepteracts', 'EFFECTS', 'Forge']],
  ['getAchievementReward', ['achRewards', null, 'Achievement reward']],
  ['getLevelReward', ['synergismLevelRewards', 'effect', 'Progression']]
].map(([lookupName, [registry, member, group]]) => {
  const entries = new Map();
  for (const entry of declarations.get(registry).properties) {
    if (!entry.name || !entry.initializer) continue;
    const key = ts.isComputedPropertyName(entry.name) ? entry.name.expression.getText()
      : ts.isStringLiteralLike(entry.name) ? entry.name.text : entry.name.getText();
    const definition = member ? entry.initializer.properties?.find(property => property.name?.getText() === member) : entry;
    if (definition) entries.set(key, definition);
  }
  return [lookupName, { group, entries }];
}));
const symbolIds = new Map();
for (const node of base.nodes) for (const alias of node.aliases) {
  if (!symbolIds.has(alias)) symbolIds.set(alias, node.id);
  else if (symbolIds.get(alias) !== node.id) symbolIds.set(alias, null);
}
for (const [name, id] of Object.entries(runtimeConsumers)) symbolIds.set(name, id);
const nodes = [], edges = [];
const curatedEdges = new Map(base.edges.map(e => [`${e.from}:${e.to}`, e]));
const seen = new Set(curatedEdges.keys());
const words = name => name.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/([a-z\d])([A-Z])/g, '$1 $2');
const slug = name => words(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const formulaId = name => symbolIds.get(name) || `src-${slug(name)}`;
const short = name => words(name).replace(/^calculate /, '').replace(/^all /, '').replace(/^./, c => c.toUpperCase());
const compact = text => text.replace(/\s+/g, ' ').trim();
const textOf = ast => compact(ast.getText());
const labelLimit = text => text.length > 66 ? `${text.slice(0, 65)}…` : text;
function node(id, label, group, note, aliases) {
  if (!known.has(id)) {
    const entry = { id, label: labelLimit(label), group, note, aliases };
    known.set(id, entry);
    nodes.push(entry);
  }
  return id;
}
function anchor(ast) {
  const file = ast.getSourceFile();
  const line = p => file.getLineAndCharacterOfPosition(p).line + 1;
  const a = line(ast.getStart(file)), b = line(ast.getEnd() - 1);
  return `${file.fileName}#L${a}${a === b ? '' : `-L${b}`}`;
}
function edge(from, to, ast, note, kind = 'factor', definition, figures) {
  const key = `${from}:${to}`;
  if (from === to || seen.has(key)) return;
  seen.add(key);
  edges.push({ from, to, kind, note, source: anchor(ast), ...(definition && { formulaSource: anchor(definition) }), ...(figures && { figures }) });
}
function lookupDefinition(name, arg) {
  const registry = registries.get(name);
  if (!registry || !arg) return {};
  const key = ts.isStringLiteralLike(arg) ? arg.text : ts.isPropertyAccessExpression(arg) ? arg.getText() : null;
  return { key, group: registry.group, definition: registry.entries.get(key) };
}
const inputLinks = new Map();
const functionEffects = new Map([
  ['calculateSingularityDebuff', ['Singularity Penalties', 'Singularity', declarations.get('calculateSingularityDebuff')]],
  ['calculateEventBuff', ['Event Buffs', 'Event', declarations.get('calculateEventBuff'), 'Event.ts#L188-L190']]
]);
const named = new Set(Object.values(config).flat().concat(Object.keys(runtimeConsumers)));
for (const name of named) {
  const ast = declarations.get(name);
  if (!ast) throw new Error(`Missing pinned declaration: ${name}`);
  node(formulaId(name), name === 'allMiscStats' ? 'Miscellaneous statistics' : short(name), 'Source formula', `${name} · ${anchor(ast)}. Explore the input links for the exact expressions.`, [name]);
}
const lookup = /^(?:get\w*Effect\w*|getAchievementReward|getLevelReward|calculateEventBuff|calculateSingularityDebuff|actualGQUpgradeTotalLevels)$/;
const infrastructure = new Set(['Number', 'String', 'Boolean', 'parseInt', 'parseFloat']);
function stateRoot(ast) {
  for (let x = ast; ts.isPropertyAccessExpression(x) || ts.isElementAccessExpression(x); x = x.expression) {
    if (ts.isIdentifier(x.expression) && ['player', 'G', 'PCoinUpgradeEffects'].includes(x.expression.text)) return true;
  }
  return false;
}
function attach(root, id) {
  let found = 0;
  function follow(ast, conditional = false, evidence = ast) {
    if (ts.isConditionalExpression(ast) || ts.isIfStatement(ast)) {
      for (const x of ast.getChildren().filter(x => !ts.isToken(x))) follow(x, true, ast);
      return;
    }
    if (ts.isBinaryExpression(ast) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(ast.operatorToken.kind)) {
      follow(ast.left, true, ast);
      follow(ast.right, true, ast);
      return;
    }
    if (ts.isCallExpression(ast) && ts.isIdentifier(ast.expression)) {
      const name = ast.expression.text;
      if (!infrastructure.has(name)) {
        const direct = lookup.test(name);
        const args = ast.arguments.map(textOf);
        const signature = direct ? `${name}(${args.join(', ')})` : name;
        const shown = direct ? args.map(a => a.replace(/^['"]|['"]$/g, '')).join(' · ') || short(name) : short(name);
        const from = direct ? `src-effect-${slug(signature)}` : formulaId(name);
        node(from, shown, direct ? 'Source effect' : 'Source helper', direct ? `Effect lookup: ${signature}.` : `Calls ${name} in the game source.`, [name, signature]);
        const callable = functionEffects.get(name);
        const { key, group, definition } = callable
          ? { key: name, group: callable[1], definition: callable[2] }
          : lookupDefinition(name, ast.arguments[0]);
        if (definition && !inputLinks.has(from)) {
          const candidates = base.nodes.filter(entry => entry.group === group && entry.aliases.includes(key));
          const owner = candidates.length === 1 ? candidates[0].id : node(
            `src-mechanic-${slug(name)}-${slug(key)}`, callable?.[0] ?? short(key.split('.').at(-1)), group,
            `Game definition for ${key}. The linked effects show where the game uses it.`, [key]
          );
          inputLinks.set(from, owner);
          edge(owner, from, definition, `Defines ${shown} in the game source.`, 'reads');
        }
        const curated = curatedEdges.get(`${inputLinks.get(from)}:${id}`);
        const figures = curated?.source === anchor(evidence) ? curated.figures : undefined;
        edge(from, id, evidence, textOf(evidence), conditional ? 'conditional' : 'factor', definition, figures);
        found++;
      }
      for (const arg of ast.arguments) follow(arg, conditional, evidence === ast ? arg : evidence);
      return;
    }
    if ((ts.isPropertyAccessExpression(ast) || ts.isElementAccessExpression(ast)) && stateRoot(ast) && !(ts.isCallExpression(ast.parent) && ast.parent.expression === ast)) {
      const path = textOf(ast);
      if (ts.isElementAccessExpression(ast) && !ts.isStringLiteralLike(ast.argumentExpression) && !ts.isNumericLiteral(ast.argumentExpression)) follow(ast.argumentExpression, conditional);
      const from = symbolIds.get(path) || `src-state-${slug(path)}`;
      node(from, path.replace(/^player\./, ''), 'Source state', `Reads ${path}.`, [path]);
      edge(from, id, evidence, textOf(evidence), conditional ? 'conditional' : 'reads');
      found++;
      return;
    }
    if (ts.isIdentifier(ast) && named.has(ast.text) && !ts.isPropertyAccessExpression(ast.parent)) {
      edge(formulaId(ast.text), id, evidence, `Passes ${ast.text} as a calculation.`, conditional ? 'conditional' : 'factor');
      found++;
    }
    ts.forEachChild(ast, x => follow(x, conditional, evidence === ast ? x : evidence));
  }
  if (ts.isObjectLiteralExpression(root) && id === 'src-all-misc-stats') {
    const lines = root.properties.find(p => p.name?.getText() === 'lines')?.initializer;
    for (const row of lines.elements) {
      const name = row.properties.find(p => p.name?.getText() === 'i18n').initializer.text;
      const stat = row.properties.find(p => p.name?.getText() === 'stat').initializer;
      const item = node(`src-misc-${slug(name)}`, words(name), 'Display statistic', textOf(stat), [name]);
      attach(stat, item);
      edge(item, id, stat, 'Displayed in the miscellaneous section.', 'reads');
    }
  } else {
    for (const parameter of root.parameters ?? []) if (parameter.initializer) follow(parameter.initializer, true);
    follow(root.body ?? root);
  }
  if (!found && !edges.some(e => e.to === id)) {
    const expr = root.body ?? root;
    const literal = node(`src-constant-${id}`, 'Fixed source value', 'Source constant', textOf(expr), []);
    edge(literal, id, expr, textOf(expr));
  }
}
for (const name of named) attach(declarations.get(name), formulaId(name));
const selectedConsumers = [
  ['calculateQuarkMultiplier', 'src-quark-gain', 'Apply global multiplier to quark gain', 'Quark.ts', 88],
  ['calculateGoldenQuarks', 'src-singularity-gq-grant', 'Golden Quark grant on Singularity', 'Reset.ts', 1052],
  ['calculatePowderConversion', 'overflux-powder', 'Overflux Powder', 'Calculate.ts', 1922],
  ['calculateFreeShopInfinityUpgrades', 'src-infinity-shop-free-levels', 'Free Infinity Shop levels', 'Shop.ts', 215]
];
for (const [name, id, label, path, number] of selectedConsumers) {
  const file = source(path);
  let match;
  function find(ast) {
    if (ts.isCallExpression(ast) && ts.isIdentifier(ast.expression) && ast.expression.text === name
      && file.getLineAndCharacterOfPosition(ast.getStart(file)).line + 1 === number) match = ast;
    ts.forEachChild(ast, find);
  }
  find(file);
  if (!match) throw new Error(`Consumer moved: ${name} at ${path}:${number}`);
  node(id, label, 'Gameplay consumer', `Game code uses ${name} here.`, []);
  edge(formulaId(name), id, match, compact(file.text.split(/\r?\n/)[number - 1]));
}
const allEdges = [...base.edges, ...edges];
const excerpts = {};
const definitions = {};
const sourceLines = new Map();
function includeExcerpt(reference) {
  if (Object.hasOwn(excerpts, reference)) return;
  const [, path, start, end = start] = /^([\w/-]+\.ts)#L(\d+)(?:-L(\d+))?$/.exec(reference);
  if (!sourceLines.has(path)) {
    sourceLines.set(path, (sources.get(path)?.text ?? git('show', `${base.revision}:src/${path}`)).split(/\r?\n/));
  }
  const lines = sourceLines.get(path);
  if (+start < 1 || +end < +start || +end > lines.length) throw new Error(`Invalid source range: ${reference}`);
  excerpts[reference] = lines.slice(+start - 1, +end).join('\n').trimEnd();
  if (!excerpts[reference].trim()) throw new Error(`Empty source range: ${reference}`);
}
const registryCall = /\b(\w+)\(\s*(?:(['"])(\w+)\2|([A-Z]\w*\.\w+))(?=\s*[,)])/g;
for (const relationship of allEdges) {
  includeExcerpt(relationship.source);
  if (relationship.formulaSource) {
    const input = known.get(relationship.from);
    const implementation = functionEffects.get(input.aliases[0])?.[3] ?? relationship.formulaSource;
    includeExcerpt(implementation);
    relationship.formulaSource = implementation;
    continue;
  }
  const input = known.get(relationship.from);
  const matches = new Set();
  for (const [, name, , quoted, computed] of excerpts[relationship.source].matchAll(registryCall)) {
    const registry = registries.get(name);
    const key = quoted ?? computed;
    if (registry?.group === input.group && input.aliases.includes(key) && registry.entries.has(key)) {
      matches.add(anchor(registry.entries.get(key)));
    }
  }
  if (matches.size === 1) {
    const [reference] = matches;
    includeExcerpt(reference);
    definitions[`${relationship.from}:${relationship.to}`] = reference;
  }
}
const excerptLicense = git('show', `${base.revision}:LICENSE`).replaceAll('\r\n', '\n').trimEnd();
const extra = { revision: base.revision, sections: Object.fromEntries(Object.entries(config).map(([section, names]) => [section, names.map(formulaId)])), nodes, edges, excerpts, definitions, excerptLicense };
createGraph({ ...base, nodes: [...base.nodes, ...nodes], edges: allEdges, excerpts, definitions });
const target = new URL('../docs/source-mechanics.json', import.meta.url);
const output = JSON.stringify(extra, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8').replaceAll('\r\n', '\n') !== output) throw new Error('Generated source graph is stale');
} else writeFileSync(target, output);
console.log(`${Object.keys(extra.sections).length} sections, ${nodes.length} source nodes, ${edges.length} source relationships, ${Object.keys(excerpts).length} excerpts`);
