#!/usr/bin/env python3
"""Builds rcl-themes.css: nine extra styles (pastel, terminal, contrast, darkroom, slate, neon,
sunset, newsprint, forest) from one shared set of rules plus a small token palette each.
Edit the THEMES table or SHARED text below, then run:  python3 tools/make-themes.py"""
import os

MONO = "var(--rcl-mono, 'IBM Plex Mono', ui-monospace, monospace)"
DARK_P = ("--p-green:#2b4a3c;--p-green-ink:#a8e6c8;--p-lilac:#38396a;--p-lilac-ink:#bcc2ff;--p-peach:#5a4224;--p-peach-ink:#ffd29a;"
          "--p-blue:#25405f;--p-blue-ink:#a8d0ff;--p-rose:#5a2b33;--p-rose-ink:#ffb0b8;--p-grey:#2a2d33;")
LIGHT_P = ("--p-green:#c3e6cf;--p-green-ink:#2f7a4f;--p-lilac:#d4d2f7;--p-lilac-ink:#4a46b0;--p-peach:#f6dcc0;--p-peach-ink:#9a5a18;"
           "--p-blue:#bcd6f4;--p-blue-ink:#2a63ad;--p-rose:#f4c6c9;--p-rose-ink:#b03a45;--p-grey:#e6e3dc;")

# key: dict of tokens. dark = forced dark theme, else forced light.
T = {
 'pastel': dict(dark=False, bg='#f5f1fb', canvas='linear-gradient(160deg,#f8f3fe 0%,#eaf3fb 100%)', panel='#ffffff', panel2='#f3effb',
   line='rgba(80,60,140,.12)', line2='rgba(80,60,140,.24)', text='#2a2340', muted='#7a7192', faint='#a69fba',
   accent='#6c5ce7', on='#ffffff', warn='#e0556b', today='#f0a23c', radius='20px', bw='1px', shadow='0 6px 18px rgba(108,92,231,.10)',
   col='rgba(255,255,255,.55)', colb='transparent', navbg='#6c5ce7', navfg='#ffffff', font="'Poppins', system-ui, sans-serif"),
 'terminal': dict(dark=True, bg='#000000', canvas='none', panel='#050505', panel2='#0b0b0b',
   line='rgba(120,255,150,.2)', line2='rgba(120,255,150,.42)', text='#d6ffe0', muted='#6fbf86', faint='#3f7a52',
   accent='#5dff8a', on='#001a07', warn='#ff6b6b', today='#ffd24a', radius='0px', bw='1px', shadow='none',
   col='transparent', colb='rgba(120,255,150,.2)', navbg='#5dff8a', navfg='#001a07', font=MONO),
 'contrast': dict(dark=False, bg='#ffffff', canvas='none', panel='#ffffff', panel2='#efefef',
   line='rgba(0,0,0,.9)', line2='#000000', text='#000000', muted='#2b2b2b', faint='#4d4d4d',
   accent='#0032d6', on='#ffffff', warn='#c00000', today='#7a4a00', radius='6px', bw='2px', shadow='none',
   col='transparent', colb='#000000', navbg='#000000', navfg='#ffffff', font="'Plus Jakarta Sans', system-ui, sans-serif"),
 'darkroom': dict(dark=True, bg='#0e0505', canvas='radial-gradient(900px 520px at 80% -10%, rgba(255,70,40,.13), transparent 60%), linear-gradient(180deg,#100505,#0a0303)',
   panel='#180909', panel2='#211010', line='rgba(255,100,70,.18)', line2='rgba(255,100,70,.36)', text='#f2b9ab', muted='#b6786a', faint='#7d4a40',
   accent='#ff5a3c', on='#1a0503', warn='#ff9a8a', today='#ffb067', radius='10px', bw='1px', shadow='none',
   col='rgba(255,100,70,.03)', colb='rgba(255,100,70,.16)', navbg='#ff5a3c', navfg='#1a0503', font="'Inter Tight', system-ui, sans-serif"),
 'slate': dict(dark=True, bg='#12161b', canvas='none', panel='#1a2027', panel2='#212831',
   line='rgba(190,210,230,.1)', line2='rgba(190,210,230,.22)', text='#e6ecf2', muted='#8fa0b2', faint='#5f6f80',
   accent='#2dd4bf', on='#04201c', warn='#ff8a80', today='#f6c35b', radius='8px', bw='1px', shadow='0 6px 18px rgba(0,0,0,.35)',
   col='rgba(255,255,255,.02)', colb='rgba(190,210,230,.1)', navbg='#2dd4bf', navfg='#04201c', font="'Inter Tight', system-ui, sans-serif"),
 'neon': dict(dark=True, bg='#0c0716', canvas='radial-gradient(800px 480px at 12% -8%, rgba(255,61,242,.16), transparent 60%), radial-gradient(800px 480px at 95% 105%, rgba(34,230,255,.14), transparent 60%), linear-gradient(180deg,#0e0819,#090511)',
   panel='#150d26', panel2='#1d1233', line='rgba(255,61,242,.28)', line2='rgba(34,230,255,.42)', text='#f3eaff', muted='#b79fe0', faint='#7c68a6',
   accent='#ff3df2', on='#1a0020', warn='#ff6b8b', today='#22e6ff', radius='12px', bw='1px', shadow='0 0 0 1px rgba(255,61,242,.2), 0 0 24px rgba(255,61,242,.10)',
   col='rgba(255,61,242,.03)', colb='rgba(255,61,242,.2)', navbg='#ff3df2', navfg='#1a0020', font="'Plus Jakarta Sans', system-ui, sans-serif"),
 'sunset': dict(dark=False, bg='#ffe6d6', canvas='linear-gradient(160deg,#ffe8d8 0%,#ffcdb8 55%,#ffb7a3 100%)', panel='rgba(255,255,255,.64)', panel2='rgba(255,255,255,.5)',
   line='rgba(120,40,20,.12)', line2='rgba(120,40,20,.24)', text='#3a1f17', muted='#8a5446', faint='#b58476',
   accent='#e0553b', on='#ffffff', warn='#c0392b', today='#c26b00', radius='22px', bw='1px', shadow='0 10px 28px rgba(190,80,50,.18)',
   col='rgba(255,255,255,.35)', colb='transparent', navbg='#e0553b', navfg='#ffffff', font="'Poppins', system-ui, sans-serif"),
 'newsprint': dict(dark=False, bg='#f3f1ea', canvas='none', panel='#fbfaf6', panel2='#ecebe3',
   line='rgba(0,0,0,.22)', line2='rgba(0,0,0,.85)', text='#000000', muted='#444444', faint='#777777',
   accent='#000000', on='#ffffff', warn='#c00000', today='#000000', radius='0px', bw='1px', shadow='none',
   col='transparent', colb='rgba(0,0,0,.85)', navbg='#000000', navfg='#ffffff', font="'Inter Tight', system-ui, sans-serif",
   head="'Newsreader', Georgia, serif"),
 'forest': dict(dark=True, bg='#0e1a13', canvas='radial-gradient(900px 520px at 85% -12%, rgba(201,162,74,.10), transparent 60%), linear-gradient(180deg,#0f1c14,#0a130e)',
   panel='#14241b', panel2='#1b3024', line='rgba(220,230,190,.12)', line2='rgba(220,230,190,.26)', text='#efe8d6', muted='#a3b09a', faint='#6f7d68',
   accent='#c9a24a', on='#1c1604', warn='#ff9b7a', today='#e8c35f', radius='10px', bw='1px', shadow='0 6px 18px rgba(0,0,0,.35)',
   col='rgba(255,255,255,.025)', colb='rgba(220,230,190,.12)', navbg='#c9a24a', navfg='#1c1604', font="'Inter Tight', system-ui, sans-serif"),
}
ALL = list(T)
ANY = ':root:is(' + ','.join('[data-style=%s]' % k for k in ALL) + ')'

def tokens(k, t):
    p = DARK_P if t['dark'] else LIGHT_P
    head = t.get('head', 'inherit')
    return f""":root[data-style={k}] {{
  color-scheme: {'dark' if t['dark'] else 'light'};
  --t-bg:{t['bg']}; --t-canvas:{t['canvas']}; --t-panel:{t['panel']}; --t-panel2:{t['panel2']};
  --t-line:{t['line']}; --t-line2:{t['line2']}; --t-text:{t['text']}; --t-muted:{t['muted']}; --t-faint:{t['faint']};
  --t-accent:{t['accent']}; --t-on:{t['on']}; --t-warn:{t['warn']}; --t-today:{t['today']};
  --t-radius:{t['radius']}; --t-bw:{t['bw']}; --t-shadow:{t['shadow']}; --t-col:{t['col']}; --t-colb:{t['colb']};
  --t-navbg:{t['navbg']}; --t-navfg:{t['navfg']}; --t-font:{t['font']}; --t-head:{head};
  --t-logo:{'invert(1) hue-rotate(180deg)' if t['dark'] else 'none'};
  {p}
}}
"""

SHARED = """
/* ---------- shared rules: every token-driven style below ---------- */
ANY {
  --brand: var(--t-accent); --brand-hover: var(--t-accent); --brand-text: var(--t-accent); --on-brand: var(--t-on);
  --accent: var(--t-accent); --accent-soft: color-mix(in srgb, var(--t-accent) 14%, transparent); --rcl-ink: var(--t-accent);
  --canvas: var(--t-canvas); --bg: var(--t-bg);
  --surface: var(--t-panel); --surface-solid: var(--t-panel); --surface-2: var(--t-panel2);
  --column: var(--t-col); --subtle: var(--t-panel2);
  --hover: color-mix(in srgb, var(--t-text) 7%, transparent); --active: color-mix(in srgb, var(--t-text) 12%, transparent);
  --fill: color-mix(in srgb, var(--t-text) 8%, transparent);
  --border: var(--t-line); --border-strong: var(--t-line2); --edge: transparent;
  --text: var(--t-text); --text-2: color-mix(in srgb, var(--t-text) 85%, var(--t-bg)); --muted: var(--t-muted); --faint: var(--t-faint);
  --radius: var(--t-radius);
  --chrome: var(--t-panel); --chrome-edge: var(--t-line);
  --side-bg: var(--t-panel); --side-text: var(--t-text); --side-muted: var(--t-muted);
  --side-hover: color-mix(in srgb, var(--t-text) 7%, transparent); --side-active: var(--t-navbg);
  --chip: var(--t-panel2); --chip-edge: var(--t-line);
  --shadow-card: var(--t-shadow); --shadow-card-hover: 0 0 0 1px var(--t-accent), 0 10px 26px rgba(0,0,0,.25);
  --shadow-pop: 0 24px 70px rgba(0,0,0,.4), 0 0 0 1px var(--t-line2); --shadow-panel: -24px 0 60px -20px rgba(0,0,0,.45);
  --logo-filter: var(--t-logo);
  --dk-paper: var(--t-bg); --dk-tile: var(--t-panel); --dk-line: var(--t-line2); --dk-line-2: var(--t-line);
  --dk-ink: var(--t-accent); --dk-on-ink: var(--t-on); --dk-soft: color-mix(in srgb, var(--t-accent) 14%, var(--t-panel));
  --dk-hi: color-mix(in srgb, var(--t-accent) 20%, var(--t-panel)); --dk-text: var(--t-text); --dk-mute: var(--t-muted);
  --dk-h0: var(--t-panel2); --dk-h1: color-mix(in srgb, var(--t-text) 28%, var(--t-panel)); --dk-h2: color-mix(in srgb, var(--t-text) 55%, var(--t-panel)); --dk-h3: var(--t-accent);
}
:root[data-font=inter]:is(PAIRS) { --font-ui: var(--t-font); }
ANY body { background-image: var(--t-canvas) !important; background-attachment: fixed !important; background-color: var(--t-bg) !important; }
ANY .card, ANY .stat, ANY .hero, ANY .list, ANY .table, ANY .settings-card, ANY .auth-card, ANY .imp-card,
ANY .notes-list-pane, ANY .notes-editor-pane, ANY .msg-list-pane, ANY .msg-thread-pane {
  background: var(--t-panel) !important; border: var(--t-bw) solid var(--t-line) !important; border-radius: var(--t-radius) !important; box-shadow: var(--t-shadow) !important;
}
ANY .card:hover { border-color: var(--t-accent) !important; box-shadow: var(--shadow-card-hover) !important; }
ANY .card:has(.due.overdue) { box-shadow: inset 3px 0 0 var(--t-warn) !important; }
ANY .card:has(.due.today) { box-shadow: inset 3px 0 0 var(--t-today) !important; }
ANY .due.overdue { color: var(--t-warn) !important; }
ANY .sidebar { background: var(--t-panel) !important; border: var(--t-bw) solid var(--t-line) !important; border-radius: var(--t-radius) !important; box-shadow: var(--t-shadow) !important; }
ANY .sidebar .nav-item { border-radius: calc(var(--t-radius) * .6) !important; }
ANY .sidebar .nav-item.active { background: var(--t-navbg) !important; color: var(--t-navfg) !important; border-color: var(--t-navbg) !important; box-shadow: none !important; }
ANY .sidebar .nav-item.active .count { color: var(--t-navfg) !important; background: transparent !important; }
ANY .sidebar .nav-item.active[data-rcl-icon]::before { background-color: var(--t-navfg); }
ANY .sidebar .nav-item.active[data-rcl-icon]::after { background: var(--t-navbg); }
ANY .modal, ANY .panel, ANY .tour-card { background: var(--t-panel) !important; border: var(--t-bw) solid var(--t-line2) !important; border-radius: var(--t-radius) !important; }
ANY .panel { border-radius: var(--t-radius) 0 0 var(--t-radius) !important; }
ANY .btn { background: var(--t-panel2) !important; border: var(--t-bw) solid var(--t-line2) !important; color: var(--t-text) !important; border-radius: calc(var(--t-radius) * .6) !important; box-shadow: none !important; }
ANY .btn:hover { border-color: var(--t-accent) !important; }
ANY .btn.primary, ANY .btn.new-task, ANY .auth-card .btn { background: var(--t-accent) !important; color: var(--t-on) !important; border-color: var(--t-accent) !important; font-weight: 600; }
ANY input, ANY select, ANY textarea { background: var(--t-panel2) !important; border: var(--t-bw) solid var(--t-line2) !important; border-radius: calc(var(--t-radius) * .6) !important; box-shadow: none !important; color: var(--t-text) !important; }
ANY input:focus, ANY select:focus, ANY textarea:focus { border-color: var(--t-accent) !important; box-shadow: 0 0 0 3px color-mix(in srgb, var(--t-accent) 25%, transparent) !important; outline: none; }
ANY .tabs, ANY .tabs .tab { box-shadow: none !important; }
ANY .tabs .tab.on, ANY .tabs .tab.active { background: var(--t-accent) !important; color: var(--t-on) !important; }
ANY .column { background: var(--t-col) !important; border: var(--t-bw) solid var(--t-colb) !important; border-radius: var(--t-radius) !important; box-shadow: none !important; }
ANY .empty-col { border: 1.5px dashed var(--t-line2) !important; border-radius: calc(var(--t-radius) * .7) !important; background: transparent !important; }
ANY .rcl-step::before { background: var(--t-line2); }
ANY .rcl-step.done::before, ANY .rcl-step.now::before { background: var(--t-accent); }
ANY .rcl-step .dot { background: var(--t-panel) !important; border: 2px solid var(--t-line2) !important; box-shadow: none !important; }
ANY .rcl-step.done .dot { background: var(--t-accent) !important; border-color: var(--t-accent) !important; }
ANY .rcl-step.now .dot { background: var(--t-panel) !important; border: 4px solid var(--t-today) !important; box-shadow: 0 0 0 4px color-mix(in srgb, var(--t-today) 22%, transparent) !important; }
ANY .rcl-step.warn .dot { border-color: var(--t-warn) !important; box-shadow: 0 0 0 4px color-mix(in srgb, var(--t-warn) 22%, transparent) !important; }
ANY .rcl-step .lbl { color: var(--t-faint); }
ANY .rcl-step.now .lbl { color: var(--t-text); font-weight: 600; }
ANY .rcl-ring { background: conic-gradient(var(--t-accent) calc(var(--p, 0) * 1%), color-mix(in srgb, var(--t-text) 18%, transparent) 0); }
ANY .s-finished { background: var(--t-accent) !important; }
ANY .s-created { background: color-mix(in srgb, var(--t-text) 38%, var(--t-bg)) !important; }
ANY .s-late { background: var(--t-warn) !important; }
ANY .ov-spark i { background: var(--t-accent); }
ANY .btn.approve { color: #fff !important; }
ANY ::selection { background: color-mix(in srgb, var(--t-accent) 35%, transparent); }
ANY body::after { opacity: .035; }
ANY h1, ANY h2, ANY .topbar h1, ANY .dk-title, ANY .auth-card h1 { font-family: var(--t-head, inherit); }
"""

EXTRA = {
 'pastel': """
:root[data-style=pastel] .column:nth-child(4n+1) { background: rgba(214,210,247,.45) !important; }
:root[data-style=pastel] .column:nth-child(4n+2) { background: rgba(195,230,207,.45) !important; }
:root[data-style=pastel] .column:nth-child(4n+3) { background: rgba(246,220,192,.5) !important; }
:root[data-style=pastel] .column:nth-child(4n+4) { background: rgba(188,214,244,.45) !important; }
:root[data-style=pastel] .card { box-shadow: 0 6px 16px rgba(108,92,231,.10) !important; }
:root[data-style=pastel] .btn, :root[data-style=pastel] .tabs .tab { border-radius: 999px !important; }
""",
 'terminal': f"""
:root[data-style=terminal] *, :root[data-style=terminal] *::before, :root[data-style=terminal] *::after {{ font-family: {MONO} !important; border-radius: 0 !important; }}
:root[data-style=terminal] .avatar, :root[data-style=terminal] .rcl-ring, :root[data-style=terminal] .rcl-chat-launcher {{ border-radius: 50% !important; }}
:root[data-style=terminal] .card-title {{ font-weight: 600; }}
:root[data-style=terminal] .btn.new-task::before {{ content: '> '; }}
:root[data-style=terminal] body::after {{ opacity: .06; mix-blend-mode: screen; }}
""",
 'contrast': """
:root[data-style=contrast] { font-size: 112%; }
:root[data-style=contrast] :focus-visible { outline: 3px solid var(--t-accent) !important; outline-offset: 2px; }
:root[data-style=contrast] .card, :root[data-style=contrast] .sidebar, :root[data-style=contrast] .panel, :root[data-style=contrast] .modal { border-color: #000 !important; }
:root[data-style=contrast] .btn { font-weight: 600; }
:root[data-style=contrast] a { color: var(--t-accent); text-decoration: underline; }
:root[data-style=contrast] body::after { display: none; }
:root[data-style=contrast] .card-title { font-weight: 700; }
""",
 'darkroom': """
:root[data-style=darkroom] body::after { opacity: .06; mix-blend-mode: screen; }
:root[data-style=darkroom] img, :root[data-style=darkroom] .avatar { filter: saturate(.6) sepia(.4) hue-rotate(-25deg); }
""",
 'slate': """
:root[data-style=slate] .column-head { text-transform: uppercase; font-size: 11px !important; letter-spacing: .1em; color: var(--t-muted); }
:root[data-style=slate] body::after { opacity: .03; mix-blend-mode: screen; }
""",
 'neon': """
:root[data-style=neon] .btn.primary, :root[data-style=neon] .btn.new-task, :root[data-style=neon] .sidebar .nav-item.active, :root[data-style=neon] .tabs .tab.on { box-shadow: 0 0 18px rgba(255,61,242,.55) !important; }
:root[data-style=neon] .card:hover { box-shadow: 0 0 0 1px var(--t-accent), 0 0 24px rgba(255,61,242,.35) !important; }
:root[data-style=neon] h1, :root[data-style=neon] .topbar h1 { text-shadow: 0 0 18px rgba(255,61,242,.45); }
:root[data-style=neon] .rcl-step.done .dot { box-shadow: 0 0 10px var(--t-accent) !important; }
:root[data-style=neon] .s-finished { box-shadow: 0 0 12px rgba(255,61,242,.6); }
:root[data-style=neon] .s-created { background: #22e6ff !important; opacity: .7; }
:root[data-style=neon] body::after { opacity: .05; mix-blend-mode: screen; }
""",
 'sunset': """
:root[data-style=sunset] .card, :root[data-style=sunset] .stat, :root[data-style=sunset] .hero, :root[data-style=sunset] .sidebar, :root[data-style=sunset] .settings-card, :root[data-style=sunset] .auth-card {
  -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4); border-color: rgba(255,255,255,.7) !important;
}
:root[data-style=sunset] .btn.primary, :root[data-style=sunset] .btn.new-task { background: linear-gradient(135deg,#ff8a5c,#e0553b) !important; border-color: transparent !important; }
:root[data-style=sunset] .btn, :root[data-style=sunset] .tabs .tab { border-radius: 999px !important; }
""",
 'newsprint': """
:root[data-style=newsprint] h1, :root[data-style=newsprint] .topbar h1, :root[data-style=newsprint] .dk-title { font-family: 'Newsreader', Georgia, serif !important; font-weight: 700 !important; letter-spacing: -.02em !important; }
:root[data-style=newsprint] h1, :root[data-style=newsprint] .topbar h1 { border-bottom: 3px double #000; padding-bottom: 6px; }
:root[data-style=newsprint] .card-title { font-family: 'Newsreader', Georgia, serif !important; font-weight: 700 !important; }
:root[data-style=newsprint] .column { border-width: 0 1px 0 0 !important; border-color: #000 !important; }
:root[data-style=newsprint] .column-head { font-family: @MONO@ ; text-transform: uppercase; letter-spacing: .12em; border-bottom: 3px solid #000; padding-bottom: 6px; }
:root[data-style=newsprint] .key, :root[data-style=newsprint] .due, :root[data-style=newsprint] .nav-section { font-family: @MONO@ !important; }
:root[data-style=newsprint] body::after { opacity: .06; mix-blend-mode: multiply; }
""",
 'forest': """
:root[data-style=forest] h1, :root[data-style=forest] .topbar h1 { font-family: 'Newsreader', Georgia, serif !important; font-weight: 500 !important; }
:root[data-style=forest] .card:hover { box-shadow: 0 0 0 1px var(--t-accent), 0 10px 26px rgba(0,0,0,.45) !important; }
:root[data-style=forest] .sidebar .nav-item.active { background: color-mix(in srgb, var(--t-accent) 20%, transparent) !important; color: var(--t-accent) !important; border-color: var(--t-accent) !important; }
:root[data-style=forest] .sidebar .nav-item.active[data-rcl-icon]::before { background-color: var(--t-accent); }
:root[data-style=forest] .sidebar .nav-item.active[data-rcl-icon]::after { background: var(--t-on); }
:root[data-style=forest] body::after { opacity: .05; mix-blend-mode: screen; }
""",
}

out = ["/* Generated by tools/make-themes.py. Do not edit by hand. */\n"]
for k, t in T.items(): out.append(tokens(k, t))
pairs = ','.join('[data-style=%s]' % k for k in ALL)
out.append(SHARED.replace('ANY', ANY).replace('PAIRS', pairs))
for k in ALL: out.append('\n/* ' + k + ' */' + EXTRA.get(k, '').replace('@MONO@', MONO))
root = os.path.join(os.path.dirname(__file__), '..')
open(os.path.join(root, 'rcl-themes.css'), 'w').write('\n'.join(out))
print('wrote rcl-themes.css for', ', '.join(ALL))
