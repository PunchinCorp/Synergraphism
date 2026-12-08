import json
from collections import defaultdict
from pathlib import Path
import re
import subprocess
import sys

project = Path(__file__).resolve().parents[1]
game = Path(sys.argv[1])
data = json.loads((project / 'docs/mechanics.json').read_text(encoding='utf-8'))
coverage = (project / 'STATISTICS-COVERAGE.md').read_text(encoding='utf-8')
revision = data['revision']
files = {}


def source(path):
    if path not in files:
        files[path] = subprocess.check_output(['git', '-C', str(game), 'show', f'{revision}:src/{path}']).decode('utf-8').splitlines()
    return files[path]


extra = json.loads((project / 'docs/source-mechanics.json').read_text(encoding='utf-8'))
if extra['revision'] != revision:
    raise SystemExit('Mechanics source revisions differ')
data['nodes'].extend(extra['nodes'])
data['edges'].extend(extra['edges'])
references = {edge['source'] for edge in data['edges']}
references.update(edge['formulaSource'] for edge in data['edges'] if 'formulaSource' in edge)
references.update(extra['definitions'].values())
references.update(row['registrySource'] for row in extra['catalogDetails'].values())
references.update(row['unusedSource'] for row in extra['catalogDetails'].values() if 'unusedSource' in row)
for reference in sorted(references):
    match = re.fullmatch(r'([\w/-]+\.ts)#L([1-9]\d*)(?:-L([1-9]\d*))?', reference)
    if not match:
        raise SystemExit(f'Malformed anchor: {reference}')
    path, start, end = match.groups()
    if not 1 <= int(start) <= int(end or start) <= len(source(path)):
        raise SystemExit(f'Out-of-range anchor: {reference}')

stats = '\n'.join(source('Statistics.ts')).split('export const loadStatisticsUpdate', 1)[1].split('const backgroundColors', 1)[0]
expected = re.findall(r"case '([^']+)':", stats)
rows = re.findall(r'^\| \[`([^`]+)`\]\([^\n]+\) \| ([^|]+) \|$', coverage, re.M)
actual = sorted(name for name, _ in rows)
if sorted(expected) != actual:
    raise SystemExit('Coverage rows do not match the pinned Stats for Nerds sections')
source_sections = {name for name, status in rows if status.startswith('Source mapped')}
if source_sections != set(extra['sections']):
    raise SystemExit('Source-mapped coverage rows do not match the generated sections')
statuses = [status for _, status in rows]
print(f'{len(data["nodes"])} nodes, {len(data["edges"])} edges, {len(references)} valid source anchors')
print(f'{len(rows)} coverage rows: {sum(s.startswith("Core") for s in statuses)} curated, {len(source_sections)} source mapped, {statuses.count("Queued")} queued')

outgoing = defaultdict(list)
for edge in data['edges']:
    outgoing[edge['from']].append(edge)
print('Catalog coverage (entries / mapped gameplay / cited no-effect / unresolved / with figures):')
unresolved = []
for family, entries in sorted(extra['catalog'].items()):
    ids = list(entries.values())
    mapped = sum(any(edge['kind'] != 'source' for edge in outgoing[id_]) for id_ in ids)
    dispositions = {key: extra['catalogDetails'][id_]['note'] for key, id_ in entries.items()
                    if extra['catalogDetails'][id_].get('unusedSource')}
    figured = sum(any(edge.get('figures') for edge in outgoing[id_]) for id_ in ids)
    gaps = [key for key, id_ in entries.items() if key not in dispositions
            and not any(edge['kind'] != 'source' for edge in outgoing[id_])]
    unresolved.extend(f'{family} / {key}' for key in gaps)
    print(f'  {family}: {len(ids)} / {mapped} / {len(dispositions)} / {len(gaps)} / {figured}')
    for key, note in dispositions.items():
        print(f'    {key}: {note}')
if unresolved:
    raise SystemExit('Unresolved catalog entries:\n' + '\n'.join(unresolved))
