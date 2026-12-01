#!/usr/bin/env python3
"""Build the deployable dashboard: inlines src/ into one file, dashboard/index.html.
Run:  python build.py      (needs only the Python standard library)
Edit the files in src/ (template.html, css/styles.css, js/*.js), then run this.
If ai_service/forecast_output.json exists, it is inlined too (the AI panel reads it)."""
import json, os
ROOT = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(ROOT, *a)
JS_ORDER = ['config.js', 'icons.js', 'engine.js', 'source-fake.js', 'render.js', 'fx.js', 'main.js']

def read(p):
    with open(p, encoding='utf-8') as f: return f.read()

tpl = read(P('src', 'template.html'))
css = read(P('src', 'css', 'styles.css'))
js = '\n'.join(read(P('src', 'js', f)) for f in JS_ORDER)
js = js.replace('</script', '<\\/script')
forecast_path = P('ai_service', 'forecast_output.json')
if os.path.exists(forecast_path):
    fc = json.dumps(json.load(open(forecast_path)), separators=(',', ':'))
    js = 'window.FORECAST = ' + fc + ';\n' + js
out = tpl.replace('/*CSS*/', css).replace('/*JS*/', js)
with open(P('dashboard', 'index.html'), 'w', encoding='utf-8') as f: f.write(out)
print('built dashboard/index.html', len(out), 'bytes')
