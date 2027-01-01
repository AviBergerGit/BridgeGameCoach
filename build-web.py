#!/usr/bin/env python3
"""Rebuilds index.html from src/bt: one self-contained file (code, styles, card images).

The page shell - the head and the <style> block - is kept from the current index.html, so a
build only replaces the script body. Run from anywhere:

    python3 build-web.py
"""
import os, subprocess, sys, tempfile

REPO = os.path.dirname(os.path.abspath(__file__))
INDEX = os.path.join(REPO, 'index.html')
ENTRY = os.path.join(REPO, 'src', 'bt', 'main.js')
ESBUILD = os.environ.get('ESBUILD', '/downloads/webtest/node_modules/.bin/esbuild')

if not os.path.exists(ESBUILD):
    sys.exit('esbuild not found at %s (set ESBUILD=...)' % ESBUILD)

tmp = tempfile.mkdtemp()
bundle = os.path.join(tmp, 'bundle.js')
cmd = [ESBUILD, ENTRY, '--bundle', '--format=iife', '--target=es2020', '--charset=utf8',
       '--loader:.png=dataurl', '--legal-comments=none',
       '--outfile=' + bundle]
subprocess.run(cmd, check=True, cwd=REPO)

js = open(bundle, encoding='utf-8').read()
css = open(os.path.join(REPO, 'src', 'bt', 'bt.css'), encoding='utf-8').read().strip()
html = open(INDEX, encoding='utf-8').read()

# styles: the two base lines the page shell carries, then the game's own stylesheet
a = html.index('<style>') + len('<style>')
b = html.index('</style>')
html = html[:a] + '\nhtml,body{margin:0;min-height:100%;background:#1e7a2a}\n*{box-sizing:border-box}\n' + css + '\n' + html[b:]

i = html.index('<script')
i = html.index('>', i) + 1
j = html.rindex('</script>')
out = html[:i] + '\n' + js + '\n' + html[j:]
open(INDEX, 'w', encoding='utf-8').write(out)
print('built %s: script %d bytes, styles %d bytes, file %d bytes' % (INDEX, len(js), len(css), len(out)))
