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
paths.push('Research.ts', 'Cubes.ts', 'Platonic.ts', 'Upgrades.ts', 'Variables.ts', 'Tesseracts.ts', 'RuneBlessings.ts',
  'Features/Ants/AntUpgrades/lib/free-levels.ts', 'Synthesis.ts');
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
  ['getRuneBlessingEffect', ['runeBlessings', 'effects', 'Rune blessing']],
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
const translation = JSON.parse(git('show', `${base.revision}:translations/en.json`));
const catalog = {}, catalogDetails = {};
const indexed = new Map();
function catalogNode(group, key, id, label, ast, aliases = []) {
  node(id, label, group, `An entry in the game's ${group.toLowerCase()} catalog. See its definition and mapped relationships below.`, []);
  const original = known.get(id);
  const entries = catalog[group] ??= {};
  if (Object.hasOwn(entries, key) || catalogDetails[id]) throw new Error(`Duplicate catalog identity: ${group} ${key} ${id}`);
  entries[key] = id;
  catalogDetails[id] = {
    label, group, registrySource: anchor(ast), aliases: [...new Set([...original.aliases, original.label, key, ...aliases])]
  };
  return id;
}
function indexCatalog(field, index, group, label, ast, id, aliases = []) {
  const key = `${field}[${index}]`;
  const path = `player.${key}`;
  const matched = base.nodes.find(entry => entry.aliases.includes(key) || entry.aliases.includes(path));
  indexed.set(path, catalogNode(group, key, matched?.id ?? id, label, ast, [path, ...aliases]));
}
const grid = (i, width) => `${Math.floor((i - 1) / width) + 1}×${(i - 1) % width + 1}`;
declarations.get('researchMaxLevels').elements.slice(1).forEach((ast, offset) => {
  const i = offset + 1;
  indexCatalog('researches', i, 'Research', `Research ${grid(i, 25)}`, ast, `research-${i}`, [`Research ${i}`]);
});
declarations.get('cubeMaxLevel').elements.forEach((ast, offset) => {
  const i = offset + 1;
  const cookie = translation.cubes.upgradeDescriptions[i]?.match(/^\[(Cx\d+)\]/)?.[1];
  indexCatalog('cubeUpgrades', i, 'Cube upgrade', `Cube Upgrade ${grid(i, 10)}`, ast, `cube-upgrade-${i}`,
    [`Cube Upgrade ${i}`, ...(cookie ? [`Cube Upgrade ${cookie}`, cookie] : [])]);
});
const namedPlatonics = { 5: 'platonic-alpha', 10: 'platonic-beta', 15: 'omega' };
for (const ast of declarations.get('platUpgradeBaseCosts').properties) {
  const i = Number(ast.name.getText());
  if (!Number.isInteger(i) || i < 1) throw new Error(`Unknown Platonic upgrade: ${ast.name.getText()}`);
  const id = namedPlatonics[i] ?? (i === 19 ? 'platonic-upgrade-19' : `platonic-${grid(i, 5).replace('×', 'x')}`);
  const name = namedPlatonics[i] && known.get(id).label.replace(/^Platonic /, '');
  indexCatalog('platonicUpgrades', i, 'Platonic upgrade', `Platonic Upgrade ${grid(i, 5)}${name ? ` · ${name}` : ''}`,
    ast, id, [`Platonic Upgrade ${i}`]);
}
const member = (object, key) => object.properties.find(p => p.name?.getText() === key)?.initializer;
const upgradeRequirements = declarations.get('upgradeRequirements').elements;
for (const category of declarations.get('categoryData').properties) {
  const categoryName = category.name.expression.name.text;
  const group = `${categoryName} upgrade`;
  const ranges = member(category.initializer, 'upgradeIds');
  let position = 0;
  function addRange(ast) {
    if (ts.isCallExpression(ast) && ast.expression.getText() === 'intervalToArray') {
      const [start, end] = ast.arguments[0].elements.map(value => Number(value.getText()));
      for (let i = start; i <= end; i++) {
        const coordinate = grid(++position, 5);
        const aliases = [`${categoryName} Upgrade ${i}`];
        if (categoryName === 'Diamond') aliases.push(`Prestige Upgrade ${position}`, `Prestige Upgrade ${coordinate}`);
        indexCatalog('upgrades', i, group, `${categoryName} Upgrade ${coordinate}`, upgradeRequirements[i], `upgrade-${i}`, aliases);
      }
      return;
    }
    ts.forEachChild(ast, addRange);
  }
  addRange(ranges);
}
let globalsObject = declarations.get('createGlobals').body;
while (ts.isParenthesizedExpression(globalsObject) || ts.isSatisfiesExpression(globalsObject) || ts.isAsExpression(globalsObject)) {
  globalsObject = globalsObject.expression;
}
member(globalsObject, 'crystalUpgradesCost').elements.slice(0, 5).forEach((ast, i) => {
  indexCatalog('crystalUpgrades', i, 'Crystal upgrade', `Crystal Upgrade ${i + 1}`, ast, `crystal-upgrade-${i + 1}`);
});
member(globalsObject, 'constUpgradeCosts').elements.slice(1).forEach((ast, offset) => {
  const i = offset + 1;
  indexCatalog('constantUpgrades', i, 'Constant upgrade', `Constant Upgrade ${i}`, ast, `constant-upgrade-${i}`);
});
const blessingCalculations = [...declarations].filter(([name, ast]) => name.endsWith('TesseractBlessing') && ast.getSourceFile().fileName === 'Tesseracts.ts');
for (const [name, ast] of blessingCalculations) {
  const path = ast.getText().match(/\bplayer\.tesseractBlessings\.(\w+)/)?.[0];
  if (!path) throw new Error(`Missing blessing balance for ${name}`);
  const key = path.split('.').at(-1);
  const id = catalogNode('Tesseract blessing', key, `tesseract-blessing-${slug(key)}`, short(name).replace(' Tesseract Blessing', ' Tesseract Blessing balance'), ast, [path]);
  indexed.set(path, id);
}
function lookupDefinition(name, arg) {
  const registry = registries.get(name);
  if (!registry || !arg) return {};
  const key = ts.isStringLiteralLike(arg) ? arg.text : ts.isPropertyAccessExpression(arg) ? arg.getText() : null;
  return { key, group: registry.group, definition: registry.entries.get(key) };
}
const inputLinks = new Map();
const ambrosiaLookups = ['getAmbrosiaUpgradeEffects', 'getRedAmbrosiaUpgradeEffects', 'getPurpleAmbrosiaUpgradeEffects'];
const ambrosiaConsumers = [
  'awardAmbrosiaBarFills', 'awardRedAmbrosiaBarFills', 'calculatePurpleReactantRecipe',
  'calculatePurpleReactantConversion', 'isPurpleReactorOverflowEnabled', 'calculatePurpleOverflowResolution',
  'calculateRedAmbrosiaCubes', 'calculateRedAmbrosiaObtainium', 'calculateRedAmbrosiaOffering',
  'calculateSingularityReductions', 'speedRuneOOMIncrease', 'duplicationRuneOOMIncrease',
  'prismRuneOOMIncrease', 'thriftRuneOOMIncrease', 'superiorIntellectOOMIncrease',
  'infiniteAscentOOMIncrease', 'antiquitiesOOMIncrease', 'horseShoeOOMIncrease'
];
const functionEffects = new Map([
  ['calculateSingularityDebuff', ['Singularity Penalties', 'Singularity', declarations.get('calculateSingularityDebuff')]],
  ['calculateEventBuff', ['Event Buffs', 'Event', declarations.get('calculateEventBuff'), 'Event.ts#L188-L190']]
]);
const named = new Set(Object.values(config).flat().concat(Object.keys(runtimeConsumers), ambrosiaConsumers,
  blessingCalculations.map(([name]) => name), ['calculateGlobalCrystalMultiplier', 'calculateCrystalExponent', 'crystalUpgrade3Base',
    'calculateGlobalConstantMultiplier', 'computeFreeAntUpgradeLevels', 'firstFiveFreeLevels', 'runeEXPMult',
    'allOfferingStatsProduct', 'allObtainiumStatsProduct', 'antSpeedStatsProduct', 'firstFiveRuneEffectivenessStatsProduct']));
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
      const from = indexed.get(path) || symbolIds.get(path) || `src-state-${slug(path)}`;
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
for (const [name, id] of [['allWowCubeStatsProduct', 'wow-cubes-gain'], ['allTesseractStatsProduct', 'tesseracts-gain']]) {
  function linkConstant(ast) {
    if (ts.isElementAccessExpression(ast) && textOf(ast) === 'player.constantUpgrades[10]') {
      edge(indexed.get(textOf(ast)), id, ast.parent.parent.parent, 'Enables the Constant-balance bonus when purchased.', 'conditional', undefined,
        'Factor = 1 + 0.01 × log₄(Constant balance + 1) when owned, or 1× otherwise.');
    }
    ts.forEachChild(ast, linkConstant);
  }
  linkConstant(declarations.get(name).body);
}
const property = (object, name) => object?.properties?.find(entry => entry.name?.getText() === name);
const registryEntry = (registry, name) => property(declarations.get(registry), name)?.initializer;
function attachConsumer(id, label, ast) {
  if (!ast) throw new Error(`Missing pinned consumer: ${id}`);
  node(id, label, 'Gameplay consumer', `Game calculation at ${anchor(ast)}.`, []);
  attach(ast.initializer ?? ast, id);
}
for (const group of ['Offering', 'Obtainium', 'Cubes', 'Speed', 'Quark', 'AmbrosiaLuck', 'RedAmbrosiaLuck', 'AmbrosiaGeneration']) {
  attachConsumer(`ambrosia-shop-${slug(group)}-levels`, `Free Quark Shop levels: ${words(group)}`,
    property(registryEntry('shopUpgradeTypeInfo', `[ShopUpgradeGroups.${group}]`), 'bonusLevels'));
}
attachConsumer('ambrosia-accumulator-levels', 'Accumulator daily free levels and cap',
  registryEntry('dailyOcteractFreeUpgradeTable', 'octeractAscensionsOcteractGain'));
attachConsumer('ambrosia-horseshoe-rune-unlock', 'Horse Shoe Rune unlock',
  property(registryEntry('runes', '[RuneType.HorseShoe]'), 'isUnlocked'));
attachConsumer('ambrosia-horseshoe-talisman-unlock', 'Horse Shoe Talisman unlock',
  property(registryEntry('talismans', 'horseShoe'), 'isUnlocked'));
const piscesReset = declarations.get('singularity').body.statements.find(statement => ts.isIfStatement(statement)
  && textOf(statement.expression) === "getPurpleAmbrosiaUpgradeEffects('pisces', 'platonicBetaAtStart')");
attachConsumer('ambrosia-pisces-reset', 'Platonic Beta grant on Singularity reset', piscesReset);

const ambrosiaCoverage = {};
for (const lookupName of ambrosiaLookups) {
  const { group, entries } = registries.get(lookupName);
  ambrosiaCoverage[group] = Object.fromEntries([...entries].map(([key]) => {
    const existing = [...known.values()].filter(entry => entry.group === group && entry.aliases.includes(key));
    if (existing.length > 1) throw new Error(`Ambiguous ${group}: ${key}`);
    const id = existing[0]?.id ?? node(`src-mechanic-${slug(lookupName)}-${slug(key)}`, short(key), group,
      `Game definition for ${key}. The linked effects show where the game uses it.`, [key]);
    return [key, id];
  }));
}
const blueRegistry = registries.get(ambrosiaLookups[0]);
const redRegistry = registries.get(ambrosiaLookups[1]);
for (const key of blueRegistry.entries.keys()) {
  const binding = property(registryEntry('ambrosiaUpgrades', key), 'redAmbrosiaUpgrade');
  if (!binding) continue;
  const redKey = binding.initializer.text;
  const effect = redRegistry.entries.get(redKey);
  if (!effect) throw new Error(`Unknown Red Ambrosia free-level upgrade: ${redKey}`);
  edge(ambrosiaCoverage[redRegistry.group][redKey], ambrosiaCoverage[blueRegistry.group][key], binding,
    'Adds free levels to this Ambrosia upgrade; the game reads this assignment when calculating its effective level.',
    'factor', effect);
}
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
const ap = node('achievement-points', 'Achievement Points', 'Progression', 'Total AP combines the fixed points of earned achievements and the calculated awards from progressive achievements.', ['AP', 'achievementPoints']);
const apLevel = node('achievement-level', 'Achievement Level', 'Progression', 'Your level is calculated from total Achievement Points. The rate changes at level 50.', ['achievementLevel']);
edge(ap, apLevel, declarations.get('updateAchievementLevel'), 'Total AP sets your level.', 'factor', undefined,
  'With A total AP, level = floor(A / 50) below 2,500 AP, and 50 + floor((A − 2,500) / 100) otherwise.');
const achievementEnum = source('Achievements.ts').statements.find(ast => ts.isEnumDeclaration(ast) && ast.name.text === 'AchievementId');
const achievementIds = new Map(achievementEnum.members.map(ast => [`AchievementId.${ast.name.text}`, Number(ast.initializer.text)]));
const flags = new Map();
function fixedAchievement(ast) {
  const key = member(ast, 'id').getText();
  const index = achievementIds.get(key);
  if (!Number.isInteger(index) || flags.has(key)) throw new Error(`Invalid achievement ID ${key}`);
  const description = translation.achievements.descriptions[index];
  const title = description?.split(':')[0] ?? short(key.split('.').at(-1));
  const id = catalogNode('Achievement', key, `achievement-${index}`, title, ast, [`Achievement ${index}`, key.split('.').at(-1)]);
  flags.set(key, id);
  if (description) known.get(id).note = description.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').trim();
  const points = member(ast, 'pointValue').getText();
  edge(id, ap, declarations.get('grantAchievement'), 'Added once when this achievement is earned.', 'conditional', ast, `+${points} AP.`);
}
for (const group of declarations.get('groupedAchievements').elements) for (const tier of member(group, 'tiers').elements) fixedAchievement(tier);
for (const ast of declarations.get('ungroupedAchievements').elements) fixedAchievement(ast);
for (const ast of declarations.get('progressiveAchievements').properties) {
  const key = ast.name.getText();
  const title = translation.achievements.progressiveAchievements[key]?.name?.replace(/^Progressive Achievement - /, '') ?? short(key);
  const id = catalogNode('Progressive achievement', key, `progressive-achievement-${slug(key)}`, title, ast);
  const points = member(ast.initializer, 'pointsAwarded');
  const input = member(ast.initializer, 'updateValue');
  known.get(id).note = `Progressive AP from ${title.toLowerCase()}. The source definition shows what the game measures and how it converts that value to points.`;
  edge(id, ap, points, 'Contributes the result of its points formula to total AP.', 'factor', input,
    `AP calculation: ${textOf(points)}. Input measurement: ${textOf(input)}.`);
}
const rewardRegistry = registries.get('getAchievementReward');
for (const [key, ast] of rewardRegistry.entries) {
  const owners = [...known.values()].filter(entry => entry.group === rewardRegistry.group && entry.aliases.includes(key));
  const owner = owners[0]?.id ?? `src-mechanic-get-achievement-reward-${slug(key)}`;
  catalogNode(rewardRegistry.group, key, owner, owners[0]?.label ?? short(key), ast);
  function linkFlag(expr) {
    if (ts.isElementAccessExpression(expr) && expr.expression.getText() === 'player.achievements') {
      const id = flags.get(expr.argumentExpression.getText());
      if (!id) throw new Error(`Unresolved achievement flag: ${expr.getText()}`);
      edge(id, owner, expr, 'The reward calculation reads this achievement’s earned flag.', 'conditional', ast);
    }
    ts.forEachChild(expr, linkFlag);
  }
  linkFlag(ast);
}
const buildingNames = source('tabs/buildings.ts').statements.flatMap(ast => ts.isVariableStatement(ast) ? [...ast.declarationList.declarations] : [])
  .find(ast => ast.name.getText() === 'tesseractNames').initializer.elements;
const constant = node('constant-balance', 'Constant', 'Resource', 'Generated by Dots. Spent on Constant Upgrades.', ['player.ascendShards', 'ascendShards']);
const buildingProduction = declarations.get('calculateTesseractBuildingProduction');
const tick = declarations.get('resourceGain');
const tierLoop = tick.body.statements.find(ast => ts.isForStatement(ast) && ast.getText().includes('calculateTesseractBuildingProduction'));
const payout = tick.body.statements.find(ast => ts.isExpressionStatement(ast) && ast.getText().startsWith('player.ascendShards = player.ascendShards.add('));
let lowerTier = constant;
for (const [offset, name] of buildingNames.entries()) {
  const tier = offset + 1;
  const key = `ascendBuilding${tier}`;
  const id = catalogNode('Tesseract building', key, `tesseract-building-${tier}`, name.text, name, [`Tesseract Building ${tier}`, `player.${key}`]);
  known.get(id).note = `Tier ${tier} Tesseract building. Buying it spends Wow! Tesseracts; opening Tesseracts awards blessings instead.`;
  edge(id, lowerTier, tier === 1 ? payout : tierLoop, tier === 1 ? 'Produces Constant.' : `Produces generated copies of ${known.get(lowerTier).label}.`, 'factor', buildingProduction,
    'Production per game second = (owned + generated) × 0.05 × the global Constant production multiplier. Each tick adds that rate × elapsed game seconds.');
  lowerTier = id;
}
const refinery = node('src-calculate-refinery-alchemy-exponent', 'Refinery Alchemy exponent', 'Gameplay consumer',
  'Raises (1 + owned and generated Refineries) to this exponent to obtain the coin multiplier.', ['calculateRefineryAlchemyExponent']);
const refineryFormula = declarations.get('calculateRefineryAlchemyExponent');
for (const [offset, coefficient] of declarations.get('refineryAlchemyExponents').elements.entries()) {
  edge(`upgrade-${106 + offset}`, refinery, refineryFormula.body, 'Adds a term to the Refinery Alchemy exponent if purchased.', 'conditional', coefficient,
    `Adds ${coefficient.text} × (1 + the Conversion Exponent achievement bonus) to the exponent.`);
}
for (const ast of declarations.get('updateAll').body.statements) {
  if (!ts.isIfStatement(ast)) continue;
  const number = Number(ast.expression.getText().match(/^player\.upgrades\[(\d+)\] > 0\.5$/)?.[1]);
  if (!(number >= 101 && number <= 120)) continue;
  if (number <= 105) {
    const [from, to] = [['Alchemies', 'Coin Mints'], ['Coin Mints', 'Printers'], ['Printers', 'Investments'], ['Investments', 'Workers'], ['Workers', 'Alchemies']][number - 101];
    const id = node(`generation-${slug(to)}`, `Generated ${to}`, 'Gameplay consumer', `Generation can add ${to} without purchasing them.`, []);
    edge(`upgrade-${number}`, id, ast, `Enables ${from} to generate ${to}.`, 'conditional', undefined,
      `Each update adds ${number === 105 ? 'owned' : 'owned + generated'} ${from}.`);
  } else if (number >= 111) {
    const isDiamond = number <= 115;
    const id = node(isDiamond ? 'mythos-to-diamond-generation' : 'particle-to-mythos-generation',
      isDiamond ? 'Augments to generated Diamond buildings' : 'Protons to generated Mythos buildings', 'Gameplay consumer',
      isDiamond ? 'Converts Augments into generated Diamond buildings.' : 'Converts Protons into generated Mythos buildings.', []);
    const coefficient = isDiamond ? '0.08' : '0.05';
    const payout = declarations.get('updateAll').body.statements.find(stmt => ts.isIfStatement(stmt)
      && stmt.expression.getText() === (isDiamond ? 'b !== 0' : 'c !== 0'));
    edge(`upgrade-${number}`, id, ast, 'Raises the generation conversion exponent if purchased.', 'conditional', payout,
      `Adds ${coefficient} × (1 + the Conversion Exponent achievement bonus) to the exponent. Each update adds (1 + owned + generated ${isDiamond ? 'Augments' : 'Protons'}) raised to that total exponent if it is nonzero.`);
  }
}
const synthesisConsumers = {
  redAmbrosiaReduction: ['getSynthesisRedAmbrosiaCost', 'Red Ambrosia cost per craft', '(2,500 − L) × Purple Gem discount factor × Bar Dependence discount factor; L is the purchased upgrade level.'],
  purpleHoneyReduction: ['getSynthesisPurpleHoneyCost', 'Purple Honey cost per craft', '(500 − L) × Purple Gem discount factor × Bar Dependence discount factor; L is the purchased upgrade level.'],
  subatomicShavings: ['craftPurpleAmbrosia', 'Quarks from Synthesis', 'Base Quarks = amount crafted × purchased upgrade level; the Quark award then applies the global gain bonus.'],
  exceptionalLieGroup: ['craftPurpleAmbrosia', 'Octeract production time from Synthesis', 'Octeract timer seconds added = amount crafted × purchased upgrade level.']
};
for (const ast of declarations.get('synthesisUpgradeData').properties) {
  const key = ast.name.getText();
  const [fn, label, figures] = synthesisConsumers[key];
  const id = catalogNode('Synthesis upgrade', key, `synthesis-${slug(key)}`, translation.purpleReactor.synthesis.upgrades[key].name, ast);
  known.get(id).note = `Upgrade level is the highest level whose cumulative cost fits the currency invested in this upgrade, capped at ${member(ast.initializer, 'maxLevel').getText()}. Its effect returns that level unchanged.`;
  const consumer = node(`synthesis-use-${slug(key)}`, label, 'Gameplay consumer', figures, [fn]);
  const usage = declarations.get(fn).body.statements.find(stmt => stmt.getText().includes(`getSynthesisUpgradeEffect('${key}')`));
  edge(id, consumer, usage, `Changes ${label.toLowerCase()}.`, 'factor', member(ast.initializer, 'effect'), figures);
}
for (const [name, { group, entries }] of registries) {
  if (name === 'getAchievementReward') continue;
  for (const [key, ast] of entries) {
    const owners = [...known.values()].filter(entry => entry.group === group && entry.aliases.includes(key));
    if (owners.length > 1) throw new Error(`Ambiguous catalog owner: ${group} ${key}`);
    const id = owners[0]?.id ?? `src-mechanic-${slug(name)}-${slug(key)}`;
    catalogNode(group, key, id, owners[0]?.label ?? short(key.split('.').at(-1)), ast);
  }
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
for (const { registrySource } of Object.values(catalogDetails)) includeExcerpt(registrySource);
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
const redirects = Object.fromEntries([...indexed, ['player.quarksThisSingularity', 'quarks-earned-this-singularity']]
  .map(([path, target]) => [`src-state-${slug(path)}`, target]).filter(([id]) => !known.has(id)));
const extra = { revision: base.revision, sections: Object.fromEntries(Object.entries(config).map(([section, names]) => [section, names.map(formulaId)])), ambrosiaCoverage, catalog, catalogDetails, redirects, nodes, edges, excerpts, definitions, excerptLicense };
createGraph({ ...base, nodes: [...base.nodes, ...nodes], edges: allEdges, catalogDetails, redirects, excerpts, definitions });
const target = new URL('../docs/source-mechanics.json', import.meta.url);
const output = JSON.stringify(extra, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8').replaceAll('\r\n', '\n') !== output) throw new Error('Generated source graph is stale');
} else writeFileSync(target, output);
console.log(`${Object.keys(extra.sections).length} sections, ${nodes.length} source nodes, ${edges.length} source relationships, ${Object.keys(excerpts).length} excerpts`);
