#!/usr/bin/env python3
"""Builds rcl-icons.css: Rough Cut Lab's pixel icon set (16 x 16 grid, 1-pixel strokes,
in the spirit of Streamline's Pixel set). Each icon is drawn from simple pixel primitives
and turned into one crisp SVG path, used as a CSS mask so it takes the text colour.

Run:  python3 tools/make-icons.py   (writes rcl-icons.css next to index.html)
"""
import os, urllib.parse

def icon():
    return set()

def px(s, x, y): s.add((x, y))
def hline(s, x0, x1, y):
    for x in range(min(x0, x1), max(x0, x1) + 1): s.add((x, y))
def vline(s, x, y0, y1):
    for y in range(min(y0, y1), max(y0, y1) + 1): s.add((x, y))
def rect(s, x0, y0, x1, y1):
    hline(s, x0, x1, y0); hline(s, x0, x1, y1); vline(s, x0, y0, y1); vline(s, x1, y0, y1)
def fill(s, x0, y0, x1, y1):
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1): s.add((x, y))
def line(s, x0, y0, x1, y1):
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err = dx + dy
    while True:
        s.add((x0, y0))
        if x0 == x1 and y0 == y1: break
        e2 = 2 * err
        if e2 >= dy: err += dy; x0 += sx
        if e2 <= dx: err += dx; y0 += sy
def circle(s, cx, cy, r):
    x, y, d = r, 0, 1 - r
    while x >= y:
        for a, b in ((x, y), (y, x), (-y, x), (-x, y), (-x, -y), (-y, -x), (y, -x), (x, -y)):
            s.add((cx + a, cy + b))
        y += 1
        if d < 0: d += 2 * y + 1
        else: x -= 1; d += 2 * (y - x) + 1
def erase(s, *pts):
    for p in pts: s.discard(p)

I = {}

s = icon(); rect(s, 1, 3, 14, 13); erase(s, *[(x, 13) for x in range(2, 14)])   # inbox tray
hline(s, 1, 4, 9); vline(s, 5, 9, 11); hline(s, 5, 10, 11); vline(s, 10, 9, 11); hline(s, 11, 14, 9); hline(s, 1, 14, 13)
I['inbox'] = s

s = icon(); circle(s, 7, 7, 6); line(s, 4, 7, 6, 9); line(s, 6, 9, 10, 5); I['approve'] = s

s = icon(); rect(s, 1, 2, 4, 13); rect(s, 6, 2, 9, 9); rect(s, 11, 2, 14, 11); I['board'] = s

s = icon(); rect(s, 1, 3, 14, 14); hline(s, 1, 14, 6); vline(s, 4, 1, 4); vline(s, 11, 1, 4)
for x, y in ((4, 9), (7, 9), (10, 9), (4, 12), (7, 12)): px(s, x, y)
I['calendar'] = s

s = icon(); vline(s, 3, 1, 14); vline(s, 12, 1, 14); hline(s, 3, 12, 1); line(s, 3, 14, 7, 10); line(s, 12, 14, 8, 10); I['bookmark'] = s

s = icon(); vline(s, 2, 1, 14); hline(s, 2, 13, 14); vline(s, 13, 5, 14); hline(s, 2, 9, 1); line(s, 9, 1, 13, 5)
vline(s, 9, 1, 5); hline(s, 9, 13, 5); hline(s, 5, 10, 8); hline(s, 5, 10, 11); I['note'] = s

s = icon(); rect(s, 1, 2, 14, 11); erase(s, (4, 11)); vline(s, 4, 12, 14); line(s, 4, 14, 7, 11)
fill(s, 4, 6, 5, 7); fill(s, 7, 6, 8, 7); fill(s, 10, 6, 11, 7); I['chat'] = s

s = icon(); vline(s, 7, 1, 9); line(s, 4, 6, 7, 9); line(s, 10, 6, 7, 9); hline(s, 1, 13, 14); vline(s, 1, 11, 14); vline(s, 13, 11, 14); I['download'] = s

s = icon(); vline(s, 7, 4, 12); line(s, 4, 7, 7, 4); line(s, 10, 7, 7, 4); hline(s, 1, 13, 14); vline(s, 1, 11, 14); vline(s, 13, 11, 14); erase(s, (7, 12)); I['upload'] = s

s = icon(); circle(s, 7, 7, 6); hline(s, 6, 8, 4); px(s, 5, 5); px(s, 9, 5); px(s, 9, 6); px(s, 8, 7); vline(s, 7, 8, 9); px(s, 7, 11); I['help'] = s

s = icon(); circle(s, 7, 7, 5); circle(s, 7, 7, 2)
fill(s, 6, 0, 8, 1); fill(s, 6, 13, 8, 14); fill(s, 0, 6, 1, 8); fill(s, 13, 6, 14, 8)
fill(s, 2, 2, 3, 3); fill(s, 11, 2, 12, 3); fill(s, 2, 11, 3, 12); fill(s, 11, 11, 12, 12); I['gear'] = s

s = icon(); px(s, 7, 1); hline(s, 5, 9, 2); px(s, 4, 3); px(s, 10, 3); vline(s, 3, 4, 9); vline(s, 11, 4, 9)
px(s, 2, 10); px(s, 12, 10); hline(s, 1, 13, 11); hline(s, 6, 8, 13); I['bell'] = s

s = icon(); vline(s, 2, 1, 14); hline(s, 2, 8, 1); hline(s, 2, 8, 14); vline(s, 8, 1, 4); vline(s, 8, 11, 14)
hline(s, 6, 14, 7); line(s, 11, 4, 14, 7); line(s, 14, 7, 11, 10); I['logout'] = s

s = icon(); fill(s, 7, 2, 8, 13); fill(s, 2, 7, 13, 8); I['plus'] = s

s = icon(); rect(s, 1, 9, 4, 14); rect(s, 6, 5, 9, 14); rect(s, 11, 2, 14, 14); I['chart'] = s

s = icon(); circle(s, 7, 4, 3); hline(s, 4, 10, 10); px(s, 3, 11); px(s, 11, 11); vline(s, 2, 12, 14); vline(s, 12, 12, 14); hline(s, 2, 12, 14); I['user'] = s

s = icon(); circle(s, 5, 4, 2); circle(s, 11, 4, 2); hline(s, 2, 8, 9); vline(s, 1, 10, 13); vline(s, 9, 10, 13); hline(s, 1, 9, 13)
hline(s, 10, 13, 9); vline(s, 14, 10, 13); hline(s, 11, 14, 13); I['users'] = s

s = icon(); circle(s, 6, 6, 4); line(s, 9, 9, 14, 14); line(s, 10, 9, 14, 13); I['search'] = s

s = icon(); px(s, 7, 1); px(s, 8, 1); vline(s, 6, 2, 4); vline(s, 9, 2, 4); hline(s, 1, 5, 5); hline(s, 10, 14, 5)
line(s, 1, 5, 4, 8); line(s, 14, 5, 11, 8); vline(s, 4, 9, 9); vline(s, 11, 9, 9); line(s, 4, 10, 3, 14); line(s, 11, 10, 12, 14)
line(s, 3, 14, 7, 11); line(s, 12, 14, 8, 11); I['star'] = s

s = icon(); circle(s, 7, 7, 6); vline(s, 7, 3, 7); hline(s, 7, 10, 7); I['clock'] = s

s = icon(); line(s, 2, 8, 5, 11); line(s, 5, 11, 13, 3); line(s, 2, 9, 5, 12); line(s, 5, 12, 13, 4); I['check'] = s

s = icon(); px(s, 7, 1); px(s, 8, 1); line(s, 6, 2, 1, 13); line(s, 9, 2, 14, 13); hline(s, 1, 14, 14); vline(s, 7, 5, 9); vline(s, 8, 5, 9); fill(s, 7, 11, 8, 12); I['alert'] = s

s = icon(); rect(s, 1, 1, 14, 14); fill(s, 4, 4, 6, 6); fill(s, 9, 4, 11, 6); fill(s, 4, 9, 6, 11); fill(s, 9, 9, 11, 11); I['grid'] = s

s = icon(); rect(s, 1, 4, 14, 13); hline(s, 5, 10, 2); vline(s, 5, 2, 4); vline(s, 10, 2, 4); hline(s, 1, 14, 8); fill(s, 7, 7, 8, 9); I['briefcase'] = s

s = icon(); line(s, 2, 12, 6, 8); line(s, 6, 8, 9, 10); line(s, 9, 10, 14, 4); hline(s, 11, 14, 4); vline(s, 14, 4, 7); hline(s, 1, 14, 14); I['trend'] = s

s = icon(); line(s, 3, 3, 12, 12); line(s, 12, 3, 3, 12); I['close'] = s

s = icon(); hline(s, 2, 13, 3); hline(s, 2, 13, 7); hline(s, 2, 13, 11); vline(s, 2, 1, 1) if False else None; I['menu'] = s

s = icon(); rect(s, 2, 4, 13, 14); hline(s, 1, 14, 3); hline(s, 5, 10, 1); vline(s, 5, 1, 3); vline(s, 10, 1, 3); vline(s, 6, 6, 12); vline(s, 9, 6, 12); I['trash'] = s

def path(pixels):
    # One rectangle per horizontal run of pixels: compact and perfectly crisp.
    d = []
    for y in range(16):
        x = 0
        while x < 16:
            if (x, y) in pixels:
                start = x
                while (x, y) in pixels: x += 1
                d.append(f'M{start} {y}h{x - start}v1h-{x - start}z')
            else:
                x += 1
    return ''.join(d)

def svg(pixels):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges"><path d="{path(pixels)}"/></svg>'

def data_uri(pixels):
    return 'url("data:image/svg+xml,' + urllib.parse.quote(svg(pixels), safe='') + '")'

out = ['/* Rough Cut Lab pixel icons. Generated by tools/make-icons.py; do not edit by hand. */',
       '.rcl-px, [data-rcl-icon]::before { -webkit-mask: var(--rcl-icon) center / contain no-repeat; mask: var(--rcl-icon) center / contain no-repeat; background: currentColor; }',
       '.rcl-px { display: inline-block; width: 16px; height: 16px; flex: none; vertical-align: -3px; }']
for k in sorted(I):
    out.append(f'[data-rcl-icon="{k}"], .rcl-px-{k} {{ --rcl-icon: {data_uri(I[k])}; }}')
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
open(os.path.join(root, 'rcl-icons.css'), 'w').write('\n'.join(out) + '\n')
# A preview sheet for checking the drawings.
cells = ''.join(f'<figure><div>{svg(I[k])}</div><figcaption>{k}</figcaption></figure>' for k in sorted(I))
open(os.path.join(root, 'tools', 'icons-preview.html'), 'w').write(
    '<!doctype html><meta charset=utf-8><title>RCL pixel icons</title><style>body{font:13px system-ui;display:flex;flex-wrap:wrap;gap:16px;padding:24px}'
    'figure{margin:0;text-align:center}div{width:64px;height:64px;padding:8px;border:1px solid #ddd;border-radius:12px}svg{width:64px;height:64px}'
    '</style>' + cells)
print(len(I), 'icons')
