import { execFileSync } from 'node:child_process';
import ts from 'typescript';
import { resolve } from 'node:path';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
const ambrosiaRegistries = {
  getAmbrosiaUpgradeEffects: ['ambrosiaUpgrades', 'ambrosia', 'AmbrosiaUpgradeRewards', 'Ambrosia'],
  getRedAmbrosiaUpgradeEffects: ['redAmbrosiaUpgrades', 'redAmbrosia', 'RedAmbrosiaUpgradeRewards', 'Red Ambrosia'],
  getPurpleAmbrosiaUpgradeEffects: ['purpleAmbrosiaUpgradeData', 'purpleAmbrosia', 'PurpleAmbrosiaUpgradeRewards', 'Purple Ambrosia']
};
const plain = text => text.replace(/num:\(\(([^)]*)\)\)/g, '$1')
  .replace(/<<[^|<>]+\|([^<>]*?)>>?/g, '$1').replace(/<\/?(?:span|i|b)\b[^>]*>/g, '')
  .replace(/<<[^|<>]+\|([^<>]*?)>>?/g, '$1').trim();
function upgradeFormula(member, implementation = member.initializer) {
  const params = implementation.parameters.map(param => param.name.getText());
  const { body } = implementation;
  const expression = !ts.isBlock(body) ? body : body.statements.length === 1 && ts.isReturnStatement(body.statements[0])
    ? body.statements[0].expression : undefined;
  const code = expression ? textOf(expression) : body.getText().replaceAll(String.fromCharCode(13), '').replace(/^ {4}/gm, '');
  return { source: anchor(member), params, code };
}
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
const purpleDescriptions = {
  aries: 'Multiplies bar-point gains. Count the decimal digits in each of the three lifetime Ambrosia totals (regular, Red, and Purple), treating zero as zero digits, and add those counts together.',
  taurus: 'Divides the tax exponent by 1 + purchased level ÷ 10.',
  gemini: 'Adds 50,000 regular bar points and 25 Red bar points per purchased level from the bar-fill rewards that use Gemini.',
  cancer: 'Adds 500 Purple Honey bar points per purchased level for each regular or Red Ambrosia bar filled.',
  leo: 'Adds Ambrosia Luck equal to unassigned Blueberries × purchased level, but only if at least five Blueberries are unassigned.',
  virgo: 'Adds Salvage equal to assigned Blueberries × purchased level.',
  libra: 'Unlocks the Purple Reactor overflow toggle at level 1. Buying Libra does not turn the toggle on.',
  scorpio: 'Multiplies Purple Reactor conversion by 1 + purchased level ÷ 10.',
  sagittarius: 'Unlocks the Horse Shoe Rune at level 1. Each later level adds 10% of that rune’s base levels-per-order-of-magnitude coefficient.',
  capricorn: 'Unlocks the Horse Shoe Talisman at level 1. Each later level adds 10% of the Antiquities rune’s base levels-per-order-of-magnitude coefficient.',
  aquarius: 'Adds one hundredth of the One Mind Octeract upgrade’s Ascension Speed exponent to Infinite Transcription at level 1. The linked calculations show where that exponent is applied.',
  pisces: 'Grants the Platonic Beta rune on Singularity reset once purchased.'
};
const ambrosiaSheets = new Map();
for (const lookupName of ambrosiaLookups) {
  const [registry, namespace, rewardType, currency] = ambrosiaRegistries[lookupName];
  const { group, entries } = registries.get(lookupName);
  const regular = namespace === 'ambrosia';
  for (const [key, effect] of entries) {
    const id = ambrosiaCoverage[group][key];
    const ast = registryEntry(registry, key);
    const translated = translation[namespace].data[key];
    const definition = effect.getSourceFile().statements.find(stmt => stmt.name?.getText() === rewardType);
    const outputs = (definition.members ?? definition.type.members).find(item => item.name?.getText() === key)
      .type.members.map(member => member.name.getText());
    const name = plain(translated.name);
    const description = (namespace === 'purpleAmbrosia' && purpleDescriptions[key]) || plain(Object.entries(translated).filter(([field]) => field === 'description'
      || (key === 'twoMind' && field.startsWith('description'))).map(([, text]) => text).join(' '));
    const upgrade = {
      description, maxLevel: Number(property(ast, 'maxLevel').initializer.getText().replaceAll('_', '')),
      outputs, effect: upgradeFormula(effect), currency,
      cost: { ...upgradeFormula(property(ast, 'costFormula')), mode: regular ? 'next' : 'total' }
    };
    if (regular) {
      const readNumber = field => Number(property(ast, field).initializer.getText().replaceAll('_', ''));
      const redKey = property(ast, 'redAmbrosiaUpgrade')?.initializer.text;
      const enchantment = property(ast, 'purpleAmbrosiaEnchantment').initializer;
      const free = property(enchantment, 'freeLevels');
      upgrade.baseCost = readNumber('costPerLevel');
      upgrade.blueberries = readNumber('blueberryCost');
      upgrade.ignoresExalt = property(ast, 'ignoreEXALT').initializer.kind === ts.SyntaxKind.TrueKeyword;
      upgrade.taxmanGate = property(ast, 'unlockCriterion')?.initializer.text === 'Exalt9x1';
      upgrade.levelSource = anchor(declarations.get('getAmbrosiaUpgradeEffectiveLevels'));
      upgrade.blueberrySource = anchor(declarations.get('getAmbrosiaUpgradeBlueberryCost'));
      upgrade.costRuleSource = anchor(declarations.get('getAmbrosiaUpgradeCostBetween'));
      upgrade.prerequisites = property(ast, 'prerequisites').initializer.elements.map(item => ({
        id: ambrosiaCoverage[group][property(item, 'upgrade').initializer.text],
        level: Number(property(item, 'level').initializer.getText())
      }));
      if (redKey) upgrade.redId = ambrosiaCoverage[redRegistry.group][redKey];
      upgrade.enchantment = {
        type: property(enchantment, 'type').initializer.text,
        purchaseGateSource: anchor(declarations.get('buyPurpleAmbrosiaEnchantmentLevel').body.statements[0]),
        maxLevel: Number(property(enchantment, 'maxLevel').initializer.getText()),
        cost: upgradeFormula(property(enchantment, 'costFormula')),
        ...(free && { effect: upgradeFormula(free, ts.isIdentifier(free.initializer) ? declarations.get(free.initializer.text) : free.initializer) })
      };
    } else {
      upgrade.costRuleSource = anchor(declarations.get(`get${namespace === 'redAmbrosia' ? 'Red' : 'Purple'}AmbrosiaUpgradeCostTNL`));
    }
    if (!name || !description || !Number.isFinite(upgrade.maxLevel) || !outputs.length) throw new Error(`Invalid Ambrosia details for ${key}`);
    ambrosiaSheets.set(id, { name, upgrade, ast });
  }
}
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
    const sheet = ambrosiaSheets.get(id);
    catalogNode(group, key, id, sheet?.name ?? owners[0]?.label ?? short(key.split('.').at(-1)), sheet?.ast ?? ast);
    if (sheet) {
      catalogDetails[id].upgrade = sheet.upgrade;
      if (!base.nodes.some(entry => entry.id === id)) catalogDetails[id].note = sheet.upgrade.description;
    }
  }
}
const cookieResearchAward = declarations.get('awardCubeResearchCookieUpgrade').body.statements[0];
const cookieResearch = indexed.get('player.cubeUpgrades[51]');
for (const entry of declarations.get('cubeResearchIndices').elements) {
  const target = indexed.get(`player.researches[${entry.text}]`);
  edge(cookieResearch, target, cookieResearchAward, 'Immediately maxes this research when Cookie Upgrade Cx1 is bought. The Singularity reset also grants the cookie and these research levels from highest Singularity 100.',
    'conditional', entry, `Sets the research to its normal maximum of ${declarations.get('researchMaxLevels').elements[Number(entry.text)].getText()} levels.`);
}
const challengeCap = source('Challenges.ts').statements.flatMap(ast => ts.isVariableStatement(ast) ? [...ast.declarationList.declarations] : [])
  .find(ast => ast.name.getText() === 'getMaxChallenges').initializer.body.statements.find(ast => ts.isIfStatement(ast) && textOf(ast.expression) === 'i <= 5');
for (let i = 1; i <= 5; i++) {
  const id = node(`transcension-challenge-${i}-cap`, `Challenge ${i} completion cap`, 'Gameplay consumer',
    'The normal Transcension challenge cap can be overridden by the One Challenge Cap Exalt or Research 5×5.', []);
  edge(indexed.get(`player.researches[${65 + i}]`), id, challengeCap, 'Increases the normal completion cap.', 'conditional', undefined,
    'Normal cap = 25 + 5 × L, where L is this research’s level. With One Challenge Cap the limit is 1; otherwise Research 5×5, if owned, replaces this formula with the configured Transcension challenge cap.');
}
const lateResearch = declarations.get('lateResearchMultiplier');
for (const [consumer, target] of [['freeAcceleratorMultiplierStatsProduct', 'researches-accelerator-late'],
  ['freeMultiplierMultiplierStatsProduct', 'researches-multiplier-late'], ['freeAcceleratorBoostMultiplierStatsProduct', 'researches-boost-late']]) {
  function bind(ast) {
    if (ts.isCallExpression(ast) && textOf(ast.expression) === 'lateResearchMultiplier') {
      const indices = [...ast.arguments[0].elements.map(value => Number(value.text)), 200];
      if (indices.length !== 6 || indices.some(i => !Number.isInteger(i))) throw new Error(`Unexpected research bindings: ${ast.getText()}`);
      indices.forEach((i, slot) => edge(indexed.get(`player.researches[${i}]`), target, ast, 'Multiplies one term of the late-research pool.', 'factor', lateResearch.body,
        `Term = 1 + ${[1, 0.8, 0.6, 0.4, 0.2, 0.01][slot]} × L / 100, where L is this research’s level. The game multiplies the six terms.`));
    }
    ts.forEachChild(ast, bind);
  }
  bind(declarations.get(consumer).body);
}
const resetBindings = declarations.get('reincarnationAutomationResearches').expression;
const resetLoop = declarations.get('resetUpgrades').body.statements[0].thenStatement.statements
  .find(ast => ts.isForOfStatement(ast) && textOf(ast.expression) === 'reincarnationAutomationResearches');
for (const row of resetBindings.elements) {
  const [research, upgrade] = row.elements.map(item => item.text);
  edge(indexed.get(`player.researches[${research}]`), indexed.get(`player.upgrades[${upgrade}]`), resetLoop,
    'Reapplies this automation upgrade on Reincarnation-tier resets that call resetUpgrades(3).', 'conditional', row,
    'Sets the automation upgrade flag to the corresponding research level.');
}
const autoChallengeLoop = declarations.get('resourceGain').body.statements
  .find(ast => ts.isForStatement(ast) && textOf(ast).includes('researchAutoChallengeIndices[i]'));
const requirementMultipliers = declarations.get('researchAutoChallengeReqMulti').elements;
for (const [offset, entry] of declarations.get('researchAutoChallengeIndices').elements.entries()) {
  const i = offset + 1;
  const id = node(`auto-challenge-${i}-completions`, `Automatic Challenge ${i} completions`, 'Gameplay consumer',
    'During a Reincarnation Challenge, this can earn Transcension completions without entering the corresponding Transcension Challenge.', []);
  edge(indexed.get(`player.researches[${entry.text}]`), id, autoChallengeLoop, 'Enables this automatic completion check during a Reincarnation Challenge.', 'conditional', entry,
    `Checks affordability against the normal requirement ^ ${requirementMultipliers[offset].text}. The count is limited by affordability, the challenge cap, the highest completions previously earned, and the per-tick completion allowance.`);
}
const exportRate = node('quark-export-rate', 'Quark export rate', 'Gameplay consumer', 'Quarks accrued per hour of export time before the payout applies the global Quark bonus.', ['quarkPerHour']);
const exportLoop = declarations.get('quarkHandler').body.statements.find(ast => ts.isForOfStatement(ast) && textOf(ast.expression) === 'quarkResearches');
for (const entry of declarations.get('quarkResearches').elements) {
  edge(indexed.get(`player.researches[${entry.text}]`), exportRate, exportLoop, 'Adds to the base export rate before the Octeract export multiplier.', 'factor', entry,
    'Adds 1 Quark per hour per research level to the base rate of 5, before the Octeract export multiplier.');
}
const reactorPoints = declarations.get('calculatePurpleReactorAP');
for (const ast of declarations.get('purpleReactorUpgradeData').properties) {
  const apValue = member(ast.initializer, 'apValue');
  const perLevel = member(apValue, 'perLevelAP').getText();
  const atMax = member(apValue, 'maxLevelAP').getText();
  if (perLevel === '0' && atMax === '0') continue;
  edge(catalog['Purple Reactor upgrade'][ast.name.getText()], 'progressive-achievement-purple-honey-upgrades', reactorPoints.body,
    'Contributes to Purple Reactor Achievement Points, rounded down only after summing all upgrades.', 'factor', apValue,
    `Adds ${perLevel} AP per level, plus ${atMax} AP at maximum level, before rounding the total down.`);
}
const individualTalisman = declarations.get('getRuneBonusFromIndividualTalisman');
const metaphysics = individualTalisman.body.statements.find(ast => ts.isIfStatement(ast) && textOf(ast.expression) === "t === 'metaphysics'");
const talismanRuneBonus = node(formulaId('getRuneBonusFromIndividualTalisman'), 'Free rune levels from an individual talisman', 'Gameplay consumer', 'Uses the talisman’s rune coefficient, level, rarity, and applicable bonuses.', ['getRuneBonusFromIndividualTalisman']);
edge(catalog.Talisman.metaphysics, talismanRuneBonus, metaphysics, 'Multiplies the Metaphysics talisman’s free rune level contribution.', 'factor',
  registries.get('getTalismanEffects').entries.get('metaphysics'), 'Inscription factor = 1 + 0.1 × rarity for rarities 0–10, otherwise 1. Signature factor = 1.07 at rarity 6 or higher, otherwise 1. Multiply both factors.');
const potionValue = declarations.get('calculatePotionValue');
for (const [key, resource] of [['offeringPotion', 'Offerings'], ['obtainiumPotion', 'Obtainium']]) {
  const potion = declarations.get('useConsumable');
  let branch = potion.body.statements.find(ast => ts.isIfStatement(ast) && textOf(ast.expression) === "input === 'offeringPotion'");
  if (key === 'obtainiumPotion') branch = branch.elseStatement;
  const id = node(`potion-${slug(resource)}-payout`, `${resource} from potions`, 'Gameplay consumer', `Using the potion credits ${resource}.`, []);
  edge(catalog['Quark Shop'][key], id, branch, `Grants ${resource} when consumed, subject to challenge restrictions.`, 'conditional', potionValue.body,
    'Per potion, evaluate the fast-forward resource formula at 7,200 seconds and multiply by Potion Buff I–III and the Octeract potion efficiency effect. With Taxman’s Last Stand active and at least two completions, manual and automatic use both cap the amount per potion at 100 × current balance + 1.'
    + (key === 'obtainiumPotion' ? ' No Obtainium in Challenge 14: the handler returns before consuming a potion.' : ''));
}
const c15Multiplier = source('Challenges.ts').statements.flatMap(ast => ts.isVariableStatement(ast) ? [...ast.declarationList.declarations] : [])
  .find(ast => ast.name.getText() === 'challenge15ScoreMultiplier').initializer.body;
const c15Live = node('c15-live-score', 'Current C15 score', 'Gameplay consumer', 'The current attempt’s log₁₀(coins earned this Ascension + 1), multiplied by the Campaign, Challenge Hepteract and Platonic OMEGA factors. Separate from the saved best score.', ['calculateChallenge15Score']);
edge(catalog.Forge.challenge, c15Live, c15Multiplier, 'Multiplies the current Challenge 15 score.', 'factor', declarations.get('hepteractEffective').body,
  'Factor = 1 + E / 2,000. With crafted balance B, effective amount E = B through 1,000; above 1,000, E = 1,000 × (B / 1,000) ^ (1/6).');
const bestScoreUpdate = declarations.get('updateAll').body.statements.find(ast => ts.isIfStatement(ast) && textOf(ast).includes('player.challenge15Exponent = calculateChallenge15Score()'));
edge(c15Live, 'src-state-player-challenge15-exponent', bestScoreUpdate, 'Updates the stored best score when the game’s record check succeeds.', 'conditional');
for (const [family, key, note] of [
  ['Achievement reward', 'wowSquareTalisman', 'Tracks the Ascension Count Tier 4 achievement flag. No verified runtime consumer of this reward getter was found.'],
  ['Research', 'researches[80]', 'The tooltip describes a Duplication Rune coefficient bonus. No verified runtime consumer of this research was found at the pinned revision.'],
  ['Research', 'researches[83]', 'The tooltip describes a Superior Intellect Rune EXP bonus. No verified runtime consumer of this research was found at the pinned revision.'],
  ['Golden Quark Shop', 'offeringAutomatic', 'The definition returns unlocked at a positive effective level. The pinned normal shop wiring excludes this entry; no verified gameplay consumer of its effect was found.']
]) catalogDetails[catalog[family][key]].note = note;
const referenceEdges = [...base.edges, ...edges];
const auditedComponents = new Map([
  ['Rune spirit/RuneType.Speed', 'speed-spirit'],
  ['Rune blessing/RuneType.Speed', 'speed-blessing'],
  ['Rune blessing/RuneType.Prism', 'prism-blessing'],
  ['Ant upgrade/AntUpgrades.AntSacrifice', 'ant-sacrifice-upgrade'],
  ['Achievement reward/sacrificeMult', 'ant-sacrifice-achievement'],
  ['Diamond upgrade/upgrades[40]', 'diamond-20']
]);
for (const file of readdirSync(new URL('.', import.meta.url)).filter(name => /^verified-[a-z]+\.json$/.test(name)).sort()) {
  const rows = read(`./${file}`);
  for (const { group, key, label, note, figures, source: usage, formulaSource, unused, target } of rows) {
    const from = catalog[group]?.[key];
    if (!from || !Object.hasOwn(catalogDetails, from)) throw new Error(`${file}: unknown catalog entry ${group} / ${key}`);
    if (unused) {
      if (catalogDetails[from].unusedSource || !usage || label || figures || target) throw new Error(`${file}: invalid no-effect record for ${from}`);
      catalogDetails[from].note = unused;
      catalogDetails[from].unusedSource = usage;
      continue;
    }
    if (!note || !figures || !usage || (!label && !target)) throw new Error(`${file}: incomplete effect for ${from}`);
    const matches = label ? [...known.values()].filter(n => n.label === label && n.id !== from && n.group !== 'Source reference') : [];
    const component = matches.some(n => n.id === 'global-speed-base' || n.id === 'ant-sacrifice-mult') ? auditedComponents.get(`${group}/${key}`) : undefined;
    const to = target ?? component ?? (matches.length === 1 ? matches[0].id : node(`verified-${slug(label)}`, label, 'Gameplay consumer', `See the incoming relationships for how this mechanic is calculated.`, []));
    if (!known.has(to) || from === to || seen.has(`${from}:${to}`)) throw new Error(`${file}: invalid or duplicate effect ${from} → ${to}`);
    seen.add(`${from}:${to}`);
    edges.push({ from, to, kind: 'factor', note, figures, source: usage, ...(formulaSource && { formulaSource }) });
  }
}
const auditPaths = git('ls-tree', '-r', '--name-only', base.revision, '--', 'src').trim().split(/\r?\n/)
  .filter(path => path.endsWith('.ts') && !path.endsWith('.d.ts')).map(path => path.slice(4));
const lookupNames = new Set(registries.keys());
const lookupOwner = (name, key) => catalog[registries.get(name)?.group]?.[key];
const referencePattern = new RegExp(`(?:${[...lookupNames].join('|')})\\s*\\(|player\\.(?:${[...new Set([...indexed.keys()].map(path => path.split(/[.\[]/)[1]))].join('|')})\\b`);
const directAudit = { files: auditPaths.length, references: 0 };
const mappedRanges = new Map();
for (const { from, source } of referenceEdges) {
  const [path, range] = source.split('#L');
  const [start, end = start] = range.split('-L').map(Number);
  const key = `${path}:${from}`;
  if (!mappedRanges.has(key)) mappedRanges.set(key, []);
  mappedRanges.get(key).push([start, end]);
}
for (const path of auditPaths) {
  const text = sources.get(path)?.text ?? git('show', `${base.revision}:src/${path}`);
  if (!referencePattern.test(text)) continue;
  const file = sources.get(path) ?? ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  function scan(ast, context) {
    if (ts.isFunctionDeclaration(ast) && ast.name) context = ast;
    if (ts.isVariableDeclaration(ast) && ast.initializer && (ts.isArrowFunction(ast.initializer) || ts.isFunctionExpression(ast.initializer))) context = ast;
    let from, definition;
    if (ts.isPropertyAccessExpression(ast) || ts.isElementAccessExpression(ast)) {
      from = indexed.get(textOf(ast));
      const parent = ast.parent;
      if (ts.isBinaryExpression(parent) && parent.left === ast && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken) from = undefined;
    } else if (ts.isCallExpression(ast) && ts.isIdentifier(ast.expression) && lookupNames.has(ast.expression.text)) {
      const name = ast.expression.text;
      const match = lookupDefinition(name, ast.arguments[0]);
      if (match.definition) {
        from = lookupOwner(name, match.key);
        definition = match.definition;
      }
    }
    if (from) {
      const label = context?.name?.getText() ?? path.split('/').at(-1);
      const id = `audit-${slug(path)}-${context?.getStart(file) ?? 0}`;
      const line = file.getLineAndCharacterOfPosition(ast.getStart(file)).line;
      const covered = mappedRanges.get(`${path}:${from}`)?.some(([start, end]) => line + 1 >= start && line + 1 <= end);
      if (!covered) {
        node(id, `${short(label)} · ${path.split('/').at(-1)}`, 'Source reference', 'Runtime source location. A reference may implement a gameplay effect, a gate, or display; it does not establish the net effect on its own.', [label, path]);
        const stmt = (() => { let p = ast; while (p.parent && !ts.isStatement(p) && p !== context && !ts.isSourceFile(p.parent)) p = p.parent; return p; })();
        edge(from, id, stmt, `References ${textOf(ast)} here.`, 'source', definition);
        directAudit.references++;
      }
    }
    ts.forEachChild(ast, child => scan(child, context));
  }
  scan(file);
}
const automaticObtainium = 'src-calculate-research-automatic-obtainium';
const automaticObtainiumFormula = declarations.get('calculateResearchAutomaticObtainium');
const generatedLinks = new Map(edges.map(edge => [`${edge.from}:${edge.to}`, edge]));
for (const [target, entries] of Object.entries(read('./research-effects.json'))) {
  for (const [number, [source, note]] of Object.entries(entries)) {
    const from = catalog.Research[`researches[${number}]`];
    const link = generatedLinks.get(`${from}:${target}`);
    if (link?.kind !== 'reads' || !source.startsWith(link.source.split('#')[0] + '#')) {
      throw new Error(`Research effect no longer matches generated read: ${from} → ${target}`);
    }
    Object.assign(link, { kind: 'factor', note, figures: 'L is this research’s purchased level.', source });
    if (target === automaticObtainium) {
      link.note = number === '61' ? 'Unlocks passive Obtainium on normal and offline ticks.' : 'Increases passive Obtainium without unlocking the tick payout on its own.';
      link.figures = `${note} L is this research’s purchased level.`;
      link.formulaSource = anchor(automaticObtainiumFormula);
    }
  }
}
catalogDetails['research-61'].note = 'Unlocks automatic Obtainium during normal play and offline progress. It supplies 0.5 to the payout coefficient at level 1. Challenge 14 disables this income.';
catalogDetails[automaticObtainium] = {
  label: 'Automatic Obtainium',
  aliases: [...known.get(automaticObtainium).aliases, known.get(automaticObtainium).label],
  registrySource: anchor(automaticObtainiumFormula),
  note: 'Calculates passive Obtainium for an elapsed interval. Outside Challenge 14, take the larger of the ordinary and eligible Ant-adjusted values, then multiply by 0.5 × Research 3×11 level + 0.1 × Research 3×12 level + 0.8 × Cube Upgrade 1×3 level. Cube Upgrade 5×7 enables the Ant-adjusted candidate, which uses the Ant Sacrifice multiplier and the Reborn ELO stage modifier.'
};
const automaticTools = declarations.get('automaticTools');
const addObtainium = automaticTools.body.statements.find(ts.isSwitchStatement).caseBlock.clauses
  .find(clause => ts.isCaseClause(clause) && clause.expression.text === 'addObtainium');
edge(automaticObtainium, 'obtainium-balance', addObtainium,
  'Adds the passive payout to your Obtainium balance on eligible ticks.', 'factor', automaticObtainiumFormula,
  'No payout during Challenge 14. While Taxman’s Last Stand is active with at least two completions, the credit per tick cannot exceed 100 × the current Obtainium balance + 1.');
const offlineCap = 'verified-offline-progress-time-cap';
const offlineProgress = declarations.get('runOfflineProgress');
const offlineTime = offlineProgress.body.statements.find(stmt => stmt.declarationList?.declarations[0].name.getText() === 'timeAdd');
const offlineCapDefinition = offlineProgress.body.statements.find(stmt => stmt.declarationList?.declarations[0].name.getText() === 'maximumTimer');
node('offline-simulated-time', 'Offline time simulated', 'Gameplay consumer',
  'Elapsed time processed by the offline simulation, after applying the applicable limit.', ['timeAdd']);
edge(offlineCap, 'offline-simulated-time', offlineTime, 'Limits the elapsed time the offline simulation actually processes.', 'factor', offlineCapDefinition,
  'The game takes the smaller of the time cap and the larger of forced time and wall-clock time since the last offline timestamp. Tips use a separate cap of 10^100 seconds.');
const offlineDescription = 'Adds 4 hours per level to the ordinary offline time cap. The cap is 3 days plus both Research 2×6 and 2×7 bonuses, then multiplied by the Pseudo Coin offline cap factor. This extends the cap, not the speed of offline production. The Tips path uses a separate cap.';
for (const id of ['research-31', 'research-32']) catalogDetails[id].note = offlineDescription;

for (const [number, target, note, figures] of [
  [39, 'src-calculate-global-crystal-multiplier', 'Lets Building Power boost Crystal production.', 'When bought, multiplies Crystal production by the Building Power Coin multiplier raised to 1/50. Otherwise this factor is 1.'],
  [63, 'src-all-base-obtainium-stats-sum', 'Adds 1 base Obtainium per level once the Reincarnation timer reaches 2 seconds.', 'Adds the purchased level at a timer of at least 2 seconds; otherwise adds zero.'],
  [64, 'src-all-base-obtainium-stats-sum', 'Adds 2 base Obtainium per level once the Reincarnation timer reaches 5 seconds.', 'Adds twice the purchased level at a timer of at least 5 seconds; otherwise adds zero.'],
  [95, 'src-all-base-offering-stats-sum', 'Adds 15 base Offerings when purchased.', 'Adds 15 before other Offering multipliers, or zero if unpurchased.'],
  [200, 'src-all-offering-stats-product', 'Increases Offering gain.', 'Multiplies Offering gain by 1 + 0.0001 × purchased level.'],
  [200, 'src-all-tax-exponent-stats-product', 'Lowers the tax exponent.', 'Multiplies the tax exponent by 1 − 0.666 × purchased level / 100,000.'],
  [200, 'src-all-talisman-rune-bonus-stats-sum', 'Increases the multiplier on Talisman-granted Rune levels.', 'Adds 0.004 per full 10,000 purchased levels.'],
  [200, 'src-compute-free-ant-upgrade-levels', 'Grants free Ant Upgrade levels.', 'Adds one free level per full 200 purchased levels, before the Challenge 15 free-level multiplier.']
]) {
  const link = generatedLinks.get(`research-${number}:${target}`);
  if (!link) throw new Error(`Missing Research ${number} effect: ${target}`);
  Object.assign(link, { kind: link.kind === 'reads' ? 'factor' : link.kind, note, figures });
}
const exportCapacity = declarations.get('quarkHandler').body.statements.find(ts.isIfStatement);
edge('research-195', 'src-quark-handler', exportCapacity, 'Extends how long Quark export rewards can accumulate.', 'factor', undefined,
  'Banked time cap = 90,000 seconds + 18,000 seconds (5 hours) per purchased level. This is separate from the export rate bonus.');
generatedLinks.get('research-195:src-misc-quark-timer-max').kind = 'source';
const talismanCap = declarations.get('universalTalismanMaxLevelIncreasers');
edge('research-200', 'verified-talisman-level-cap', talismanCap, 'Raises the level cap of Talismans that use the shared cap bonus.', 'factor', undefined,
  'Adds one to the cap per full 400 purchased Research levels. Does not grant Talisman levels.');
const thousandSuns = catalog.Achievement['AchievementId.ThousandSuns'];
const thousandSunsDefinition = catalogDetails[thousandSuns].registrySource;
edges.push({ from: 'research-200', to: thousandSuns, kind: 'conditional', note: 'Meets the Thousand Suns achievement’s research requirement at exactly 100,000 purchased levels.',
  figures: 'The achievement checks Research 8×25 level = 100,000. Its visibility condition is tracked separately.', source: thousandSunsDefinition });
const researchStats = source('Statistics.ts');
function researchStatLine(line) {
  const pos = researchStats.getPositionOfLineAndCharacter(line - 1, 0);
  const end = researchStats.getPositionOfLineAndCharacter(line, 0);
  return researchStats.text.slice(pos, end);
}
for (const [number, target, line, note, figures] of [
  [17, 'researches-16-17', 4830, 'Increases the shared multiplier for free Accelerator Boosts.', 'Adds the purchased level / 20 to the factor shared with Research 1×16.'],
  [119, 'wow-cubes-gain', 739, 'Increases projected Wow Cube gain.', 'Multiplies projected Wow Cube gain by 1 + purchased level / 1,000.'],
  [120, 'wow-cubes-gain', 740, 'Increases projected Wow Cube gain.', 'Multiplies projected Wow Cube gain by 1 + purchased level / 200.']
]) {
  if (!known.has(target) || !researchStatLine(line).includes(`player.researches[${number}]`)) {
    throw new Error(`Missing Research ${number} formula for ${target}`);
  }
  edges.push({ from: `research-${number}`, to: target, kind: 'factor', note, figures, source: `Statistics.ts#L${line}` });
}
const researchIds = new Set(Object.values(catalog.Research));
const researchGameplay = new Map([...researchIds].map(id => [id, []]));
for (const link of [...base.edges, ...edges]) {
  if (!researchIds.has(link.from) || link.kind === 'source' || (link.kind === 'reads' && !link.figures)) continue;
  researchGameplay.get(link.from).push(link);
}
for (const id of researchIds) {
  const detail = catalogDetails[id];
  if (detail.note || detail.unusedSource) continue;
  const links = researchGameplay.get(id);
  if (!links.length) throw new Error(`No gameplay description for ${id}`);
  detail.note = links.map(link => {
    const label = catalogDetails[link.to]?.label ?? known.get(link.to).label;
    const text = link.note.replace(/\bL\b/g, 'purchased level');
    const figures = link.figures?.replace(/\bL is (?:the level of this Research|this research’s (?:purchased )?level)\./gi, '').trim()
      .replace(/\bL\b/g, 'purchased level');
    return `${label}: ${text}${figures && links.length === 1 ? ` ${figures}` : ''}`;
  }).join(' ');
}
const singularityPerks = {};
const addPerk = declarations.get('addCodeSingularityPerkBonus');
const perkUnlock = declarations.get('getLastUpgradeInfo');
const perkGroup = 'Singularity perk';
for (const entry of declarations.get('singularityPerks').elements) {
  const key = property(entry, 'ID').initializer.text;
  const translationKey = property(entry, 'name').initializer.text;
  const label = translationKey.split('.').reduce((value, part) => value?.[part], translation);
  const rawLevels = property(entry, 'levels').initializer;
  const array = ts.isIdentifier(rawLevels) ? declarations.get(rawLevels.text) : rawLevels;
  const levels = array.elements.map(value => Number(textOf(value).replaceAll('_', '')));
  if (Object.hasOwn(singularityPerks, key) || typeof label !== 'string' || !label || !levels.length
    || levels.some((level, i) => !Number.isInteger(level) || level <= (levels[i - 1] ?? 0))) {
    throw new Error(`Invalid Singularity perk definition: ${key}`);
  }
  const isAdd = key === 'itAllAddsUp';
  const id = isAdd ? formulaId('addCodeSingularityPerkBonus') : `singularity-perk-${slug(key)}`;
  const thresholds = `Unlocks at highest Singularity ${levels[0]}.${levels.length > 1 ? ` Higher tiers: ${levels.slice(1).join(', ')}.` : ''}`;
  const note = isAdd
    ? `${thresholds} Each tier makes the Add special action refill faster, reduces rewards per use, and increases the time it can bank. The tier is based on the highest Singularity reached, not the current run.`
    : `${thresholds} These are the in-game perk milestones; downstream effects are not mapped on this entry.`;
  node(id, label, perkGroup, note, [key]);
  const original = known.get(id);
  singularityPerks[key] = id;
  catalogDetails[id] = { label, group: perkGroup, note, registrySource: anchor(entry),
    aliases: [...new Set([...original.aliases, original.label, key, translationKey])] };
  edge('highest-singularity-count', id, perkUnlock, 'Highest Singularity reached determines which perk tier has been unlocked.',
    'conditional', array);
  if (!isAdd) continue;
  const runtimeLevels = addPerk.body.statements[0].declarationList.declarations[0].initializer;
  if (textOf(runtimeLevels) !== textOf(array)) throw new Error('Add perk milestones differ between registry and runtime');
  const outputs = new Map([
    [formulaId('addCodeBonuses'), ['Divides the Quark reward and Calculator timer rewards per Add use.',
      'Divide by 1 + 0.2 × T, where T is the number of unlocked perk tiers. At Singularity 10 the divisor is 1.2; at Singularity 240 it is 4.']],
    [formulaId('allAddCodeTimerStatsProduct'), ['Shortens the refill interval for one Add use.',
      'Multiply the refill interval by 1 / (1 + 0.2 × T), where T is the number of unlocked perk tiers.']],
    [formulaId('allAddCodeCapacityStatsSum'), ['Increases how much time Add can bank before it stops accumulating uses.',
      'Adds 1,440 seconds × T to base banked-time capacity before other capacity multipliers, where T is the number of unlocked perk tiers.']]
  ]);
  for (const [target, [note, figures]] of outputs) {
    const use = edges.find(relationship => relationship.from === id && relationship.to === target);
    if (!use) throw new Error(`Missing runtime Add perk consumer: ${target}`);
    Object.assign(use, { note, figures, formulaSource: anchor(addPerk) });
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
for (const { registrySource, unusedSource } of Object.values(catalogDetails)) {
  includeExcerpt(registrySource);
  if (unusedSource) includeExcerpt(unusedSource);
}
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
for (const { upgrade } of Object.values(catalogDetails)) {
  if (!upgrade) continue;
  for (const reference of [upgrade.effect.source, upgrade.cost.source, upgrade.costRuleSource,
    upgrade.levelSource, upgrade.blueberrySource, upgrade.enchantment?.purchaseGateSource,
    upgrade.enchantment?.cost.source, upgrade.enchantment?.effect?.source]) {
    if (reference) includeExcerpt(reference);
  }
}
for (const [id, owner] of inputLinks) {
  const upgrade = catalogDetails[owner];
  if (!upgrade?.upgrade) continue;
  const effect = known.get(id);
  const output = effect.label.split(' · ').at(-1);
  effect.aliases = [...new Set([...effect.aliases, effect.label])];
  effect.label = `${upgrade.label} · ${output}`;
  effect.group = upgrade.group.replace(/upgrade$/, 'effect');
  effect.upgradeOwner = owner;
  effect.note = `This is one output of ${upgrade.label}. Its upgrade page shows the effect formula and purchase costs; the links below show where this output is used.`;
}
const redirects = Object.fromEntries([...indexed, ['player.quarksThisSingularity', 'quarks-earned-this-singularity']]
  .map(([path, target]) => [`src-state-${slug(path)}`, target]).filter(([id]) => !known.has(id)));
const extra = { revision: base.revision, sections: Object.fromEntries(Object.entries(config).map(([section, names]) => [section, names.map(formulaId)])), ambrosiaCoverage, singularityPerks, catalog, catalogDetails, redirects, directAudit, nodes, edges, excerpts, definitions, excerptLicense };
createGraph({ ...base, nodes: [...base.nodes, ...nodes], edges: allEdges, catalogDetails, redirects, excerpts, definitions });
const target = new URL('../docs/source-mechanics.json', import.meta.url);
const output = JSON.stringify(extra, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8').replaceAll('\r\n', '\n') !== output) throw new Error('Generated source graph is stale');
} else writeFileSync(target, output);
console.log(`${Object.keys(extra.sections).length} sections, ${nodes.length} source nodes, ${edges.length} source relationships, ${Object.keys(excerpts).length} excerpts`);
