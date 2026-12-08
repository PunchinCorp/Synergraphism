from pathlib import Path
import json
import sys

site = Path(__file__).resolve().parents[1] / 'docs'
output = Path(sys.argv[1])
html = (site / 'index.html').read_text(encoding='utf-8')
css = (site / 'style.css').read_text(encoding='utf-8')
model = (site / 'graph.mjs').read_text(encoding='utf-8')
app = (site / 'app.mjs').read_text(encoding='utf-8')
base = json.loads((site / 'mechanics.json').read_text(encoding='utf-8'))
extra = json.loads((site / 'source-mechanics.json').read_text(encoding='utf-8'))
if base['revision'] != extra['revision']:
    raise SystemExit('Mechanics source revisions differ')
for key in ('nodes', 'edges'):
    base[key].extend(extra[key])
for key in ('excerpts', 'definitions', 'excerptLicense', 'catalogDetails', 'redirects'):
    base[key] = extra[key]
data = json.dumps(base, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
style_tag = '<link rel="stylesheet" href="./style.css">'
script_tag = '<script type="module" src="./app.mjs"></script>'
app_import = "import { createGraph, diagramScale, kinds, sourceURL, stepDiagramScale, zoomScroll } from './graph.mjs';"
if any(html.count(tag) != 1 for tag in (style_tag, script_tag)) or app.count(app_import) != 1:
    raise SystemExit('The site entry points changed; update the preview exporter.')
script = model + '\n' + app.replace(app_import, '', 1)
if '</script' in script.lower() or '</style' in css.lower():
    raise SystemExit('Unsafe inline closing tag in a site asset.')
html = html.replace(style_tag, f'<style>\n{css}</style>')
html = html.replace(script_tag, f'<script id="mechanics-data" type="application/json">{data}</script>\n<script type="module">\n{script}</script>')
html = html.replace(' <a href="./mechanics.json">Read the graph data</a>.', '')
output.write_text(html, encoding='utf-8')
print(output.resolve())
