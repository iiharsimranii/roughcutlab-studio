#!/usr/bin/env python3
"""Scopes a stylesheet to one studio style: every rule only applies when
<html data-style="NAME">. Usage: python3 tools/scope-css.py NAME in.css out.css
Handles plain rules, :root / html / body selectors and @media blocks."""
import re, sys

name, src, dst = sys.argv[1], sys.argv[2], sys.argv[3]
S = f':root[data-style="{name}"]'
css = open(src).read()

def scope_selector(sel):
    sel = sel.strip()
    if not sel: return sel
    if sel.startswith(':root'):
        return S + sel[len(':root'):]
    if sel in ('html',): return S
    if sel.startswith('html'): return S + sel[4:]
    if sel.startswith('body'): return S + ' ' + sel
    return S + ' ' + sel

def split_selectors(s):
    out, depth, cur = [], 0, ''
    for ch in s:
        if ch in '([': depth += 1
        elif ch in ')]': depth -= 1
        if ch == ',' and depth == 0: out.append(cur); cur = ''
        else: cur += ch
    out.append(cur)
    return out

def process(block):
    res, i = '', 0
    while i < len(block):
        j = block.find('{', i)
        if j == -1: res += block[i:]; break
        head = block[i:j]
        # keep comments that precede the selector
        comment = ''
        m = re.match(r'(\s*(?:/\*.*?\*/\s*)*)(.*)$', head, re.S)
        comment, sel = m.group(1), m.group(2)
        # find matching close brace
        depth, k = 0, j
        while True:
            if block[k] == '{': depth += 1
            elif block[k] == '}':
                depth -= 1
                if depth == 0: break
            k += 1
        body = block[j + 1:k]
        if sel.strip().startswith('@media') or sel.strip().startswith('@supports'):
            res += comment + sel + '{' + process(body) + '}'
        elif sel.strip().startswith('@'):
            res += comment + sel + '{' + body + '}'
        else:
            res += comment + ', '.join(scope_selector(x) for x in split_selectors(sel)) + ' {' + body + '}'
        i = k + 1
    return res

open(dst, 'w').write(process(css))
print('scoped', src, '->', dst)
