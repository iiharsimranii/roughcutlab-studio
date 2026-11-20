#!/usr/bin/env python3
"""Builds rcl-engine.css: 12 colour palettes (each with a light and a dark version) and 11 shapes,
which can be combined freely. Edit PALETTES / SHAPES / SHARED below, then run:
    python3 tools/make-engine.py
The engine is switched on by <html data-engine>; shape = data-shape, colour = data-palette,
light / dark = data-theme (the app's own Appearance setting)."""
import os

MONO = "var(--rcl-mono, 'IBM Plex Mono', ui-monospace, monospace)"
SANS = "'Plus Jakarta Sans', system-ui, sans-serif"
TIGHT = "'Inter Tight', system-ui, sans-serif"
POP = "'Poppins', system-ui, sans-serif"
SERIF = "'Newsreader', Georgia, serif"

# keys: bg canvas panel panel2 line line2 text muted faint accent on warn today navbg navfg
def pal(bg, panel, panel2, line, line2, text, muted, faint, accent, on, warn, today, nav=None, navfg=None, canvas='none'):
    return dict(bg=bg, canvas=canvas, panel=panel, panel2=panel2, line=line, line2=line2, text=text, muted=muted, faint=faint,
                accent=accent, on=on, warn=warn, today=today, navbg=nav or accent, navfg=navfg or on)

P = {}
P['mono'] = (
 pal('#eceff2','#ffffff','#f3f4f6','rgba(11,11,12,.09)','rgba(11,11,12,.18)','#0b0b0c','#6c6f76','#9a9da4','#0b0b0c','#ffffff','#c4503f','#b9770e',canvas='linear-gradient(160deg,#eef1f4,#e6eaee)'),
 pal('#0d0d0f','#1c1d20','#26272b','rgba(255,255,255,.08)','rgba(255,255,255,.16)','#f5f5f7','#9b9ea6','#6f7178','#f5f5f7','#0b0b0c','#e0806f','#e8b04a',canvas='linear-gradient(160deg,#101113,#0b0b0d)'))
P['amber'] = (
 pal('#f6efe2','#fffaf0','#f3ead8','rgba(60,40,10,.12)','rgba(60,40,10,.24)','#231a0c','#7a6a52','#a8987e','#d98a12','#1a1205','#c4503f','#b9770e',canvas='linear-gradient(180deg,#f8f1e4,#f1e7d4)'),
 pal('#0a0908','#131110','#1a1715','rgba(255,238,214,.09)','rgba(255,238,214,.16)','#f3ede4','#a39a8d','#756d62','#f2a93b','#1a1205','#e0806f','#f2a93b',canvas='radial-gradient(900px 520px at 78% -12%, rgba(242,169,59,.10), transparent 62%), linear-gradient(180deg,#0c0a09,#080706)'))
P['ink'] = (
 pal('#f4efe4','#fbf8f1','#f0eadc','rgba(28,26,23,.16)','rgba(28,26,23,.3)','#1c1a17','#6f6a5f','#9a9488','#1c1a17','#f4efe4','#b5412c','#b5412c',canvas='linear-gradient(180deg,#f6f1e6,#efe9db)'),
 pal('#171512','#201d19','#2a2620','rgba(244,239,228,.14)','rgba(244,239,228,.28)','#f1ebdd','#b0a898','#7d7668','#f1ebdd','#171512','#e0705a','#e0705a'))
P['blue'] = (
 pal('#eaf2fb','#f8fbff','#dfeaf7','rgba(12,39,69,.2)','rgba(12,39,69,.4)','#0c2745','#4e6a8c','#8199b6','#0c2745','#eaf2fb','#c4503f','#b9770e'),
 pal('#0c2745','#10305a','#153b6a','rgba(190,220,255,.22)','rgba(190,220,255,.42)','#e9f2ff','#98b4d4','#6d8db3','#e9f2ff','#0c2745','#ff8f7e','#ffd166'))
P['lilac'] = (
 pal('#f5f1fb','#ffffff','#f3effb','rgba(80,60,140,.12)','rgba(80,60,140,.24)','#2a2340','#7a7192','#a69fba','#6c5ce7','#ffffff','#e0556b','#c9831c',canvas='linear-gradient(160deg,#f8f3fe,#eaf3fb)'),
 pal('#16121f','#201a2e','#2a2340','rgba(190,170,255,.14)','rgba(190,170,255,.28)','#eee9ff','#a79fc4','#756d94','#9d8cff','#14102a','#ff7b92','#f6b75a'))
P['green'] = (
 pal('#f2f8f2','#fbfffb','#e4efe4','rgba(10,80,30,.18)','rgba(10,80,30,.35)','#0b2a14','#3f6b4e','#7a9d86','#0e8a3a','#ffffff','#c0392b','#9a6b00'),
 pal('#000000','#050505','#0b0b0b','rgba(120,255,150,.2)','rgba(120,255,150,.42)','#d6ffe0','#6fbf86','#3f7a52','#5dff8a','#001a07','#ff6b6b','#ffd24a'))
P['teal'] = (
 pal('#eef3f6','#ffffff','#e4ecf1','rgba(20,40,60,.1)','rgba(20,40,60,.22)','#12202c','#5a6f80','#8fa0ae','#0d9488','#ffffff','#d9534f','#b9770e'),
 pal('#12161b','#1a2027','#212831','rgba(190,210,230,.1)','rgba(190,210,230,.22)','#e6ecf2','#8fa0b2','#5f6f80','#2dd4bf','#04201c','#ff8a80','#f6c35b'))
P['red'] = (
 pal('#fbf1ee','#fff8f6','#f3e2dd','rgba(120,30,10,.14)','rgba(120,30,10,.28)','#2a0d08','#8a4f45','#b88a82','#d6391a','#ffffff','#b3261e','#b9770e'),
 pal('#0e0505','#180909','#211010','rgba(255,100,70,.18)','rgba(255,100,70,.36)','#f2b9ab','#b6786a','#7d4a40','#ff5a3c','#1a0503','#ff9a8a','#ffb067',canvas='radial-gradient(900px 520px at 80% -10%, rgba(255,70,40,.13), transparent 60%), linear-gradient(180deg,#100505,#0a0303)'))
P['magenta'] = (
 pal('#fbf2ff','#ffffff','#f1e2fb','rgba(150,30,180,.16)','rgba(150,30,180,.32)','#2a0a3a','#7a4f94','#a98bbf','#c21fb8','#ffffff','#d6336c','#0e8fb0'),
 pal('#0c0716','#150d26','#1d1233','rgba(255,61,242,.28)','rgba(34,230,255,.42)','#f3eaff','#b79fe0','#7c68a6','#ff3df2','#1a0020','#ff6b8b','#22e6ff',canvas='radial-gradient(800px 480px at 12% -8%, rgba(255,61,242,.16), transparent 60%), radial-gradient(800px 480px at 95% 105%, rgba(34,230,255,.14), transparent 60%), linear-gradient(180deg,#0e0819,#090511)'))
P['coral'] = (
 pal('#ffe6d6','#fff6ef','#ffe9dc','rgba(120,40,20,.12)','rgba(120,40,20,.24)','#3a1f17','#8a5446','#b58476','#e0553b','#ffffff','#c0392b','#c26b00',canvas='linear-gradient(160deg,#ffe8d8,#ffcdb8 55%,#ffb7a3)'),
 pal('#1f1210','#2b1915','#36211c','rgba(255,170,140,.14)','rgba(255,170,140,.28)','#ffe9e0','#c79686','#8f6558','#ff7a59','#2a0f08','#ff8a80','#ffc15e'))
P['forest'] = (
 pal('#eef3e8','#fbfdf7','#e1ebd8','rgba(30,60,30,.14)','rgba(30,60,30,.28)','#14241b','#566b58','#8da08c','#8a6a14','#ffffff','#b3402c','#8a6a14'),
 pal('#0e1a13','#14241b','#1b3024','rgba(220,230,190,.12)','rgba(220,230,190,.26)','#efe8d6','#a3b09a','#6f7d68','#c9a24a','#1c1604','#ff9b7a','#e8c35f',canvas='radial-gradient(900px 520px at 85% -12%, rgba(201,162,74,.10), transparent 60%), linear-gradient(180deg,#0f1c14,#0a130e)'))
P['contrast'] = (
 pal('#ffffff','#ffffff','#efefef','rgba(0,0,0,.9)','#000000','#000000','#2b2b2b','#4d4d4d','#0032d6','#ffffff','#c00000','#7a4a00','#000000','#ffffff'),
 pal('#000000','#000000','#141414','rgba(255,255,255,.9)','#ffffff','#ffffff','#e0e0e0','#bdbdbd','#66a3ff','#000000','#ff6b6b','#ffd24a','#ffffff','#000000'))

ORDER = ['mono', 'amber', 'ink', 'blue', 'lilac', 'green', 'teal', 'red', 'magenta', 'coral', 'forest', 'contrast']

def palette_css(k):
    out = []
    for i, mode in enumerate(('light', 'dark')):
        t = P[k][i]
        out.append(f""":root[data-palette={k}][data-theme={mode}] {{
  color-scheme: {mode};
  --t-bg:{t['bg']}; --t-canvas:{t['canvas']}; --t-panel:{t['panel']}; --t-panel2:{t['panel2']};
  --t-line:{t['line']}; --t-line2:{t['line2']}; --t-text:{t['text']}; --t-muted:{t['muted']}; --t-faint:{t['faint']};
  --t-accent:{t['accent']}; --t-on:{t['on']}; --t-warn:{t['warn']}; --t-today:{t['today']}; --t-navbg:{t['navbg']}; --t-navfg:{t['navfg']};
  --t-logo:{'invert(1) hue-rotate(180deg)' if mode == 'dark' else 'none'};
  {'--p-green:#2b4a3c;--p-green-ink:#a8e6c8;--p-lilac:#38396a;--p-lilac-ink:#bcc2ff;--p-peach:#5a4224;--p-peach-ink:#ffd29a;--p-blue:#25405f;--p-blue-ink:#a8d0ff;--p-rose:#5a2b33;--p-rose-ink:#ffb0b8;--p-grey:#2a2d33;' if mode == 'dark' else '--p-green:#c3e6cf;--p-green-ink:#2f7a4f;--p-lilac:#d4d2f7;--p-lilac-ink:#4a46b0;--p-peach:#f6dcc0;--p-peach-ink:#9a5a18;--p-blue:#bcd6f4;--p-blue-ink:#2a63ad;--p-rose:#f4c6c9;--p-rose-ink:#b03a45;--p-grey:#e6e3dc;'}
}}
""")
    return ''.join(out)

# ---- shapes: structure tokens + a little extra CSS each ----
# radius, bw (panel border width), shadow, col (column fill), colb (column border), font, head font, label font, label case, grain
S = {
 'classic':   dict(radius='20px', bw='1px', shadow='0 1px 2px rgba(0,0,0,.05), 0 8px 22px rgba(0,0,0,.08)', col='color-mix(in srgb, var(--t-panel) 45%, transparent)', colb='transparent', font=SANS, head='inherit', lab='inherit', case='none', grain='.04'),
 'soft':      dict(radius='18px', bw='0px', shadow='7px 7px 16px var(--t-shd), -7px -7px 16px var(--t-hi)', col='transparent', colb='transparent', font=POP, head='inherit', lab='inherit', case='none', grain='.02'),
 'editorial': dict(radius='4px', bw='1px', shadow='none', col='transparent', colb='var(--t-line)', font=TIGHT, head='inherit', lab=MONO, case='uppercase', grain='.04'),
 'glass':     dict(radius='20px', bw='1px', shadow='0 10px 30px rgba(0,0,0,.14)', col='color-mix(in srgb, var(--t-panel) 48%, transparent)', colb='color-mix(in srgb, var(--t-text) 8%, transparent)', font=SANS, head='inherit', lab='inherit', case='none', grain='.03'),
 'brutalist': dict(radius='0px', bw='3px', shadow='5px 5px 0 var(--t-text)', col='transparent', colb='var(--t-text)', font=TIGHT, head='inherit', lab=MONO, case='uppercase', grain='0'),
 'clay':      dict(radius='28px', bw='0px', shadow='inset -5px -5px 10px var(--t-claydk), inset 6px 6px 12px var(--t-claylt), 8px 10px 22px var(--t-claysh)', col='color-mix(in srgb, var(--t-accent) 7%, transparent)', colb='transparent', font=POP, head='inherit', lab='inherit', case='none', grain='.02'),
 'cinema':    dict(radius='12px', bw='1px', shadow='none', col='color-mix(in srgb, var(--t-text) 3%, transparent)', colb='var(--t-line)', font=TIGHT, head='inherit', lab=MONO, case='uppercase', grain='.08'),
 'paper':     dict(radius='4px', bw='1px', shadow='0 1px 0 color-mix(in srgb, var(--t-text) 10%, transparent)', col='transparent', colb='transparent', font=TIGHT, head=SERIF, lab=MONO, case='uppercase', grain='.07'),
 'blueprint': dict(radius='2px', bw='1px', shadow='none', col='transparent', colb='var(--t-line)', font=TIGHT, head='inherit', lab=MONO, case='uppercase', grain='.03'),
 'terminal':  dict(radius='0px', bw='1px', shadow='none', col='transparent', colb='var(--t-line)', font=MONO, head='inherit', lab=MONO, case='uppercase', grain='.05'),
 'newsprint': dict(radius='0px', bw='1px', shadow='none', col='transparent', colb='var(--t-line2)', font=TIGHT, head=SERIF, lab=MONO, case='uppercase', grain='.06'),
}
SORDER = ['classic', 'soft', 'editorial', 'glass', 'brutalist', 'clay', 'cinema', 'paper', 'blueprint', 'terminal', 'newsprint']

def shape_tokens(k):
    s = S[k]
    return f""":root[data-shape={k}] {{
  --t-radius:{s['radius']}; --t-bw:{s['bw']}; --t-shadow:{s['shadow']}; --t-col:{s['col']}; --t-colb:{s['colb']};
  --t-font:{s['font']}; --t-head:{s['head']}; --t-lab:{s['lab']}; --t-case:{s['case']}; --t-grain:{s['grain']};
}}
"""

E = ':root[data-engine]'
BASE = """
/* ---------- engine base: maps the palette onto the app's own tokens ---------- */
E {
  --t-bc: var(--t-line); --t-bc2: var(--t-line2);
  --t-panel-eff: var(--t-panel);
  --t-shd: color-mix(in srgb, var(--t-bg) 78%, #000); --t-hi: color-mix(in srgb, var(--t-bg) 38%, #fff);
  --t-claydk: rgba(0,0,0,.10); --t-claylt: rgba(255,255,255,.55); --t-claysh: rgba(0,0,0,.14);
  --brand: var(--t-accent); --brand-hover: var(--t-accent); --brand-text: var(--t-accent); --on-brand: var(--t-on);
  --accent: var(--t-accent); --accent-soft: color-mix(in srgb, var(--t-accent) 14%, transparent); --rcl-ink: var(--t-accent);
  --canvas: var(--t-canvas); --bg: var(--t-bg);
  --surface: var(--t-panel-eff); --surface-solid: var(--t-panel-eff); --surface-2: var(--t-panel2);
  --column: var(--t-col); --subtle: var(--t-panel2);
  --hover: color-mix(in srgb, var(--t-text) 7%, transparent); --active: color-mix(in srgb, var(--t-text) 12%, transparent);
  --fill: color-mix(in srgb, var(--t-text) 8%, transparent);
  --border: var(--t-bc); --border-strong: var(--t-bc2); --edge: transparent;
  --text: var(--t-text); --text-2: color-mix(in srgb, var(--t-text) 85%, var(--t-bg)); --muted: var(--t-muted); --faint: var(--t-faint);
  --radius: var(--t-radius);
  --chrome: var(--t-panel-eff); --chrome-edge: var(--t-bc);
  --side-bg: var(--t-panel-eff); --side-text: var(--t-text); --side-muted: var(--t-muted);
  --side-hover: color-mix(in srgb, var(--t-text) 7%, transparent); --side-active: var(--t-navbg);
  --chip: var(--t-panel2); --chip-edge: var(--t-bc);
  --shadow-card: var(--t-shadow); --shadow-card-hover: 0 0 0 1px var(--t-accent), 0 10px 26px rgba(0,0,0,.22);
  --shadow-pop: 0 24px 70px rgba(0,0,0,.4), 0 0 0 1px var(--t-bc2); --shadow-panel: -24px 0 60px -20px rgba(0,0,0,.45);
  --logo-filter: var(--t-logo);
  --dk-paper: var(--t-bg); --dk-tile: var(--t-panel-eff); --dk-line: var(--t-line2); --dk-line-2: var(--t-line);
  --dk-ink: var(--t-accent); --dk-on-ink: var(--t-on); --dk-soft: color-mix(in srgb, var(--t-accent) 14%, var(--t-panel));
  --dk-hi: color-mix(in srgb, var(--t-accent) 20%, var(--t-panel)); --dk-text: var(--t-text); --dk-mute: var(--t-muted);
  --dk-h0: var(--t-panel2); --dk-h1: color-mix(in srgb, var(--t-text) 28%, var(--t-panel)); --dk-h2: color-mix(in srgb, var(--t-text) 55%, var(--t-panel)); --dk-h3: var(--t-accent);
}
E[data-theme=dark] { --t-shd: color-mix(in srgb, var(--t-bg) 40%, #000); --t-hi: color-mix(in srgb, var(--t-bg) 93%, #fff);
  --t-claydk: rgba(0,0,0,.35); --t-claylt: rgba(255,255,255,.07); --t-claysh: rgba(0,0,0,.45); }
E[data-font=inter] { --font-ui: var(--t-font); }
E body { background-image: var(--t-canvas) !important; background-attachment: fixed !important; background-color: var(--t-bg) !important; }
E body::after { opacity: var(--t-grain, .04); }
E .key, E .due, E .nav-section, E .count, E .column-head, E .rcl-step .lbl, E .rcl-track-meta { font-family: var(--t-lab) !important; }
E .nav-section, E .column-head { text-transform: var(--t-case); letter-spacing: .1em; font-size: 11px !important; }
E h1, E h2, E .topbar h1, E .dk-title, E .auth-card h1 { font-family: var(--t-head); }

/* panels */
E .card, E .stat, E .hero, E .list, E .table, E .settings-card, E .auth-card, E .imp-card,
E .notes-list-pane, E .notes-editor-pane, E .msg-list-pane, E .msg-thread-pane {
  background: var(--t-panel-eff) !important; border: var(--t-bw) solid var(--t-bc) !important; border-radius: var(--t-radius) !important; box-shadow: var(--t-shadow) !important;
}
E .card:hover { border-color: var(--t-accent) !important; box-shadow: var(--shadow-card-hover) !important; }
E .card:has(.due.overdue) { box-shadow: inset 3px 0 0 var(--t-warn), var(--t-shadow) !important; }
E .card:has(.due.today) { box-shadow: inset 3px 0 0 var(--t-today), var(--t-shadow) !important; }
E .due.overdue { color: var(--t-warn) !important; }
E .sidebar { background: var(--t-panel-eff) !important; border: var(--t-bw) solid var(--t-bc) !important; border-radius: var(--t-radius) !important; box-shadow: var(--t-shadow) !important; }
E .sidebar .nav-item { border-radius: calc(var(--t-radius) * .6) !important; }
E .sidebar .nav-item.active { background: var(--t-navbg) !important; color: var(--t-navfg) !important; border-color: var(--t-navbg) !important; box-shadow: none !important; }
E .sidebar .nav-item.active .count { color: var(--t-navfg) !important; background: transparent !important; }
E .sidebar .nav-item.active[data-rcl-icon]::before { background-color: var(--t-navfg); }
E .sidebar .nav-item.active[data-rcl-icon]::after { background: var(--t-navbg); }
E .modal, E .panel, E .tour-card { background: var(--t-panel-eff) !important; border: var(--t-bw) solid var(--t-bc2) !important; border-radius: var(--t-radius) !important; }
E .panel { border-radius: var(--t-radius) 0 0 var(--t-radius) !important; }
/* controls */
E .btn { background: var(--t-panel2) !important; border: var(--t-bw) solid var(--t-bc2) !important; color: var(--t-text) !important; border-radius: calc(var(--t-radius) * .6) !important; box-shadow: none !important; }
E .btn:hover { border-color: var(--t-accent) !important; }
E .btn.primary, E .btn.new-task, E .auth-card .btn { background: var(--t-accent) !important; color: var(--t-on) !important; border-color: var(--t-accent) !important; font-weight: 600; }
E input, E select, E textarea { background: var(--t-panel2) !important; border: var(--t-bw) solid var(--t-bc2) !important; border-radius: calc(var(--t-radius) * .6) !important; box-shadow: none !important; color: var(--t-text) !important; }
E input:focus, E select:focus, E textarea:focus { border-color: var(--t-accent) !important; box-shadow: 0 0 0 3px color-mix(in srgb, var(--t-accent) 25%, transparent) !important; outline: none; }
E .tabs, E .tabs .tab { box-shadow: none !important; }
E .tabs .tab.on, E .tabs .tab.active { background: var(--t-accent) !important; color: var(--t-on) !important; }
/* board */
E .column { background: var(--t-col) !important; border: var(--t-bw) solid var(--t-colb) !important; border-radius: var(--t-radius) !important; box-shadow: none !important; }
E .empty-col { border: 1.5px dashed var(--t-bc2) !important; border-radius: calc(var(--t-radius) * .7) !important; background: transparent !important; }
/* stage line, ring, overview */
E .rcl-step::before { background: var(--t-bc2); }
E .rcl-step.done::before, E .rcl-step.now::before { background: var(--t-accent); }
E .rcl-step .dot { background: var(--t-panel-eff) !important; border: 2px solid var(--t-bc2) !important; box-shadow: none !important; }
E .rcl-step.done .dot { background: var(--t-accent) !important; border-color: var(--t-accent) !important; }
E .rcl-step.now .dot { background: var(--t-panel-eff) !important; border: 4px solid var(--t-today) !important; box-shadow: 0 0 0 4px color-mix(in srgb, var(--t-today) 22%, transparent) !important; }
E .rcl-step.warn .dot { border-color: var(--t-warn) !important; box-shadow: 0 0 0 4px color-mix(in srgb, var(--t-warn) 22%, transparent) !important; }
E .rcl-step .lbl { color: var(--t-faint); }
E .rcl-step.now .lbl { color: var(--t-text); font-weight: 600; }
E .rcl-ring { background: conic-gradient(var(--t-accent) calc(var(--p, 0) * 1%), color-mix(in srgb, var(--t-text) 18%, transparent) 0); }
E .s-finished { background: var(--t-accent) !important; }
E .s-created { background: color-mix(in srgb, var(--t-text) 38%, var(--t-bg)) !important; }
E .s-late { background: var(--t-warn) !important; }
E .ov-spark i { background: var(--t-accent); }
E ::selection { background: color-mix(in srgb, var(--t-accent) 35%, transparent); }
"""

SH = ':root[data-engine][data-shape=%s]'
X = {}
X['classic'] = """
SH .card, SH .stat, SH .hero, SH .sidebar, SH .settings-card, SH .auth-card { -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
"""
X['soft'] = """
SH { --t-panel: var(--t-bg); }
SH .btn, SH .tabs .tab, SH .sidebar .nav-item:not(.active) { box-shadow: 4px 4px 9px var(--t-shd), -4px -4px 9px var(--t-hi) !important; border-color: transparent !important; background: var(--t-bg) !important; }
SH .btn:active, SH .btn.primary:active { box-shadow: inset 3px 3px 7px var(--t-shd), inset -3px -3px 7px var(--t-hi) !important; }
SH .btn.primary, SH .btn.new-task { background: var(--t-accent) !important; box-shadow: 4px 4px 9px var(--t-shd), -3px -3px 8px var(--t-hi) !important; }
SH input, SH select, SH textarea { background: var(--t-bg) !important; border: 0 !important; box-shadow: inset 3px 3px 7px var(--t-shd), inset -3px -3px 7px var(--t-hi) !important; }
SH .empty-col { border: 0 !important; box-shadow: inset 4px 4px 9px var(--t-shd), inset -4px -4px 9px var(--t-hi) !important; }
SH .column { box-shadow: inset 5px 5px 12px var(--t-shd), inset -5px -5px 12px var(--t-hi) !important; }
SH .card:hover { box-shadow: 9px 9px 20px var(--t-shd), -9px -9px 20px var(--t-hi) !important; border-color: transparent !important; }
SH .card:has(.due.overdue), SH .card:has(.due.today) { border-left: 3px solid var(--t-warn) !important; }
SH .card:has(.due.today) { border-left-color: var(--t-today) !important; }
"""
X['editorial'] = """
SH .card:hover { box-shadow: none !important; }
SH .btn.primary, SH .btn.new-task { border-radius: 3px !important; }
SH .column-head { border-bottom: 1px solid var(--t-bc2); padding-bottom: 8px; }
SH .nav-section { color: var(--t-faint); }
"""
X['glass'] = """
SH { --t-panel-eff: color-mix(in srgb, var(--t-panel) 74%, transparent); }
SH body { background-image: radial-gradient(640px 420px at 14% 8%, color-mix(in srgb, var(--t-accent) 30%, transparent), transparent 70%), radial-gradient(700px 480px at 92% 92%, color-mix(in srgb, var(--t-accent) 20%, transparent), transparent 70%), var(--t-canvas) !important; }
SH .card, SH .stat, SH .hero, SH .sidebar, SH .settings-card, SH .auth-card, SH .modal, SH .panel, SH .list, SH .table, SH .imp-card, SH .notes-list-pane, SH .notes-editor-pane, SH .msg-list-pane, SH .msg-thread-pane {
  -webkit-backdrop-filter: blur(28px) saturate(1.4); backdrop-filter: blur(28px) saturate(1.4);
  border-color: color-mix(in srgb, var(--t-text) 14%, transparent) !important;
}
SH .card, SH .stat, SH .hero, SH .settings-card, SH .list, SH .table, SH .imp-card, SH .notes-list-pane, SH .notes-editor-pane, SH .msg-list-pane, SH .msg-thread-pane { background: color-mix(in srgb, var(--t-panel) 78%, transparent) !important; }
SH .sidebar, SH .modal, SH .panel { background: color-mix(in srgb, var(--t-panel) 88%, transparent) !important; }
/* anything that floats over other content (menus, pop-overs, pickers, toasts, hints) is nearly solid, so what is behind never shows through the words */
SH .pop, SH .notif-pop, SH .toast, SH .tour-card, SH .msg-picker, SH .imp-bar, SH .rcl-notif-ask, SH .rcl-mention-pop, SH .rcl-hand-pop, SH .rcl-del-pop, SH .rcl-mtoast, SH [role=listbox], SH [role=menu], SH .picker-menu, SH .dropdown, SH .select-menu, SH .rcl-sheet, SH .rcl-tabbar {
  background: color-mix(in srgb, var(--t-panel) 97%, transparent) !important; opacity: 1;
  -webkit-backdrop-filter: blur(30px) saturate(1.3); backdrop-filter: blur(30px) saturate(1.3);
  border: 1px solid color-mix(in srgb, var(--t-text) 18%, transparent) !important; color: var(--t-text);
}
SH .pop *, SH .notif-pop * { text-shadow: none; }
SH .modal-wrap, SH .modal-backdrop { background: rgba(0,0,0,.5) !important; }
SH .btn { background: color-mix(in srgb, var(--t-panel) 72%, transparent) !important; }
SH .btn.primary, SH .btn.new-task, SH .auth-card .btn { background: var(--t-accent) !important; }
SH .btn, SH .tabs .tab { border-radius: 999px !important; }
"""
X['brutalist'] = """
SH { --t-bc: var(--t-text); --t-bc2: var(--t-text); --t-colb: var(--t-text); }
SH h1, SH .topbar h1, SH .dk-title { text-transform: uppercase; font-weight: 800 !important; letter-spacing: -.02em !important; }
SH .card-title { font-weight: 800 !important; }
SH .card:hover { transform: translate(-2px, -2px); box-shadow: 7px 7px 0 var(--t-text) !important; border-color: var(--t-text) !important; }
SH .btn { box-shadow: 3px 3px 0 var(--t-text) !important; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; }
SH .btn:active { transform: translate(3px, 3px); box-shadow: 0 0 0 var(--t-text) !important; }
SH .btn.primary, SH .btn.new-task { border-color: var(--t-text) !important; }
SH .sidebar { box-shadow: 5px 5px 0 var(--t-text) !important; }
SH .sidebar .nav-item { font-weight: 700; }
SH .tabs .tab { border: 2px solid var(--t-text) !important; }
SH .column { box-shadow: none !important; border-style: solid !important; }
SH .rcl-step .dot { border-radius: 0; }
SH body::after { display: none; }
"""
X['clay'] = """
SH .btn { box-shadow: inset -3px -3px 6px var(--t-claydk), inset 3px 3px 6px var(--t-claylt), 4px 6px 12px var(--t-claysh) !important; border-color: transparent !important; border-radius: 999px !important; }
SH .btn:active { box-shadow: inset 3px 3px 7px var(--t-claydk), inset -3px -3px 7px var(--t-claylt) !important; }
SH .btn.primary, SH .btn.new-task { background: var(--t-accent) !important; }
SH input, SH select, SH textarea { border: 0 !important; box-shadow: inset 3px 3px 8px var(--t-claydk), inset -3px -3px 8px var(--t-claylt) !important; border-radius: 16px !important; }
SH .column { background: color-mix(in srgb, var(--t-accent) 8%, transparent) !important; box-shadow: none !important; }
SH .card:hover { transform: translateY(-3px); }
SH .sidebar .nav-item { border-radius: 16px !important; }
SH .tabs .tab { border-radius: 999px !important; }
"""
X['cinema'] = """
SH .column { position: relative; padding-top: 14px; }
SH .column::before { content: ""; position: absolute; top: 5px; left: 12px; right: 12px; height: 5px; pointer-events: none; opacity: .6;
  background: repeating-linear-gradient(90deg, var(--t-bc2) 0 8px, transparent 8px 16px); border-radius: 2px; }
SH .card:has(.due.today) { box-shadow: inset 3px 0 0 var(--t-accent) !important; }
SH .rcl-step::before { background: repeating-linear-gradient(90deg, var(--t-bc2) 0 5px, transparent 5px 9px); height: 2px; }
SH .rcl-step.done::before, SH .rcl-step.now::before { background: var(--t-accent); }
SH .rcl-step .dot { border-radius: 3px; }
SH .auth::after { content: ""; position: absolute; top: -20%; left: 50%; width: 70vw; height: 60vh; transform: translateX(-50%); pointer-events: none; z-index: 0;
  background: radial-gradient(closest-side, color-mix(in srgb, var(--t-accent) 22%, transparent), transparent); filter: blur(30px); }
SH a { color: var(--t-accent); }
"""
X['paper'] = """
SH .card-title, SH .title-input { font-family: var(--t-head) !important; font-weight: 600 !important; }
SH h1, SH h2, SH .topbar h1 { font-weight: 500 !important; letter-spacing: -.01em !important; }
SH .column { border-right: 1px dashed var(--t-bc2) !important; border-radius: 0 !important; }
SH .column:last-child { border-right: 0 !important; }
SH .column-head { border-bottom: 2px solid var(--t-text); padding-bottom: 8px; }
SH .rcl-step.now .dot { border-radius: 2px; transform: rotate(45deg); border-color: var(--t-warn) !important; box-shadow: none !important; }
SH .rcl-step.now .lbl { color: var(--t-warn); }
SH a { text-decoration-color: var(--t-warn); }
"""
X['blueprint'] = """
SH body { background-image: linear-gradient(color-mix(in srgb, var(--t-text) 12%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--t-text) 12%, transparent) 1px, transparent 1px),
  linear-gradient(color-mix(in srgb, var(--t-text) 5%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--t-text) 5%, transparent) 1px, transparent 1px) !important;
  background-size: 120px 120px, 120px 120px, 24px 24px, 24px 24px !important; }
SH .card { position: relative; }
SH .card::before, SH .card::after { content: ""; position: absolute; width: 7px; height: 7px; pointer-events: none; border: 0 solid var(--t-accent); opacity: .8; }
SH .card::before { top: -1px; left: -1px; border-top-width: 2px; border-left-width: 2px; }
SH .card::after { bottom: -1px; right: -1px; border-bottom-width: 2px; border-right-width: 2px; }
SH .column { position: relative; border-style: dashed !important; padding-top: 18px; }
SH .column::before { content: ""; position: absolute; top: 7px; left: 10px; right: 10px; height: 7px; pointer-events: none; opacity: .75;
  background: linear-gradient(var(--t-bc2), var(--t-bc2)) center / 100% 1px no-repeat, linear-gradient(var(--t-bc2), var(--t-bc2)) left center / 1px 100% no-repeat, linear-gradient(var(--t-bc2), var(--t-bc2)) right center / 1px 100% no-repeat; }
SH .rcl-step::before { background: repeating-linear-gradient(90deg, var(--t-bc2) 0 4px, transparent 4px 8px); height: 1px; }
"""
X['terminal'] = """
SH *, SH *::before, SH *::after { font-family: MONOV !important; border-radius: 0 !important; }
SH .avatar, SH .rcl-ring, SH .rcl-chat-launcher { border-radius: 50% !important; }
SH .btn.new-task::before { content: '> '; }
"""
X['newsprint'] = """
SH h1, SH .topbar h1, SH .dk-title { font-weight: 700 !important; letter-spacing: -.02em !important; }
SH h1, SH .topbar h1 { border-bottom: 3px double var(--t-text); padding-bottom: 6px; }
SH .card-title { font-family: var(--t-head) !important; font-weight: 700 !important; }
SH .column { border-width: 0 1px 0 0 !important; }
SH .column-head { border-bottom: 3px solid var(--t-text); padding-bottom: 6px; }
"""

PALX = {
 'magenta': """
:root[data-engine][data-palette=magenta][data-theme=dark] .btn.primary, :root[data-engine][data-palette=magenta][data-theme=dark] .btn.new-task, :root[data-engine][data-palette=magenta][data-theme=dark] .sidebar .nav-item.active, :root[data-engine][data-palette=magenta][data-theme=dark] .tabs .tab.on { box-shadow: 0 0 18px color-mix(in srgb, var(--t-accent) 55%, transparent) !important; }
:root[data-engine][data-palette=magenta][data-theme=dark] h1 { text-shadow: 0 0 18px color-mix(in srgb, var(--t-accent) 45%, transparent); }
""",
 'red': """
:root[data-engine][data-palette=red][data-theme=dark] img, :root[data-engine][data-palette=red][data-theme=dark] .avatar { filter: saturate(.6) sepia(.4) hue-rotate(-25deg); }
""",
 'contrast': """
:root[data-engine][data-palette=contrast] { font-size: 112%; }
:root[data-engine][data-palette=contrast] :focus-visible { outline: 3px solid var(--t-accent) !important; outline-offset: 2px; }
:root[data-engine][data-palette=contrast] body::after { display: none; }
""",
 'coral': """
:root[data-engine][data-palette=coral][data-theme=light] .btn.primary, :root[data-engine][data-palette=coral][data-theme=light] .btn.new-task { background: linear-gradient(135deg,#ff8a5c,#e0553b) !important; }
""",
}

out = ["/* Generated by tools/make-engine.py. Do not edit by hand. */\n"]
for k in ORDER: out.append(palette_css(k))
for k in SORDER: out.append(shape_tokens(k))
out.append(BASE.replace('E ', E + ' ').replace('E{', E + '{').replace('E[', E + '['))
for k in SORDER:
    out.append('\n/* shape: ' + k + ' */' + X.get(k, '').replace('SH', SH % k).replace('MONOV', MONO))
for k in ORDER:
    if k in PALX: out.append('\n/* palette: ' + k + ' */' + PALX[k])
root = os.path.join(os.path.dirname(__file__), '..')
open(os.path.join(root, 'rcl-engine.css'), 'w').write('\n'.join(out))
print('wrote rcl-engine.css:', len(ORDER), 'palettes x', len(SORDER), 'shapes')
