// Rough Cut Lab · Content calendar import.
// Reads an Excel (.xlsx) or CSV file in the browser (nothing is uploaded until you click
// Import), guesses what each column means, lets you correct it, previews every task with
// problems flagged, and then creates the tasks through the studio's own rules.
(function () {
  var $ = function (id) { return document.getElementById(id); };

  // ====================================================================================
  // Reading files
  // ====================================================================================
  function decodeText(buf) {
    var bytes = new Uint8Array(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, ''); }
    catch (e) { return new TextDecoder('windows-1252').decode(bytes); }   // older Excel CSVs
  }

  function parseDelimited(text) {
    var first = text.split(/\r?\n/, 1)[0] || '';
    var best = ',', bestN = -1;
    [',', ';', '\t'].forEach(function (d) { var n = first.split(d).length; if (n > bestN) { best = d; bestN = n; } });
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"' && cell === '') q = true;
      else if (c === best) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // ----- .xlsx: a zip of XML files -----
  function readZip(buf) {
    var v = new DataView(buf), u8 = new Uint8Array(buf), eocd = -1;
    for (var i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
      if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('not-zip');
    var count = v.getUint16(eocd + 10, true), p = v.getUint32(eocd + 16, true), files = {};
    for (var n = 0; n < count; n++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      var nlen = v.getUint16(p + 28, true), elen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true);
      var name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
      files[name] = { method: v.getUint16(p + 10, true), csize: v.getUint32(p + 20, true), lho: v.getUint32(p + 42, true) };
      p += 46 + nlen + elen + clen;
    }
    return { v: v, u8: u8, files: files };
  }

  function zipText(zip, name) {
    var f = zip.files[name];
    if (!f) return Promise.resolve(null);
    var nlen = zip.v.getUint16(f.lho + 26, true), elen = zip.v.getUint16(f.lho + 28, true);
    var start = f.lho + 30 + nlen + elen;
    var data = zip.u8.subarray(start, start + f.csize);
    if (f.method === 0) return Promise.resolve(new TextDecoder().decode(data));
    if (f.method !== 8) return Promise.reject(new Error('unsupported-zip'));
    var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).arrayBuffer().then(function (b) { return new TextDecoder().decode(b); });
  }

  function xml(text) { return new DOMParser().parseFromString(text, 'application/xml'); }
  function kids(node, tag) { return Array.prototype.filter.call(node.children, function (c) { return c.localName === tag; }); }
  function textOf(si) {
    var s = '';
    Array.prototype.forEach.call(si.children, function (c) {
      if (c.localName === 't') s += c.textContent;
      else if (c.localName === 'r') kids(c, 't').forEach(function (t) { s += t.textContent; });
    });
    return s;
  }

  var BUILTIN_DATE = [14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58];
  function isDateFormat(code) {
    var s = code.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '');
    return /[dy]/i.test(s) && !/[#0]/.test(s);
  }
  function colIndex(ref) {
    var letters = /^[A-Z]+/i.exec(ref)[0].toUpperCase(), n = 0;
    for (var i = 0; i < letters.length; i++) n = n * 26 + letters.charCodeAt(i) - 64;
    return n - 1;
  }
  function serialToISO(serial, d1904) {
    var days = Math.floor(serial + (d1904 ? 1462 : 0));
    return new Date((days - 25569) * 86400000).toISOString().slice(0, 10);
  }

  function readXlsx(buf) {
    var zip = readZip(buf);
    return Promise.all([
      zipText(zip, 'xl/workbook.xml'), zipText(zip, 'xl/_rels/workbook.xml.rels'),
      zipText(zip, 'xl/sharedStrings.xml'), zipText(zip, 'xl/styles.xml'),
    ]).then(function (parts) {
      if (!parts[0]) throw new Error('not-xlsx');
      var wb = xml(parts[0]), d1904 = false;
      var pr = wb.getElementsByTagName('workbookPr')[0];
      if (pr && /^(1|true)$/i.test(pr.getAttribute('date1904') || '')) d1904 = true;
      var rels = {};
      if (parts[1]) Array.prototype.forEach.call(xml(parts[1]).getElementsByTagName('Relationship'), function (r) { rels[r.getAttribute('Id')] = r.getAttribute('Target'); });
      var shared = [];
      if (parts[2]) Array.prototype.forEach.call(xml(parts[2]).getElementsByTagName('si'), function (si) { shared.push(textOf(si)); });
      var customFmt = {}, xfIsDate = [];
      if (parts[3]) {
        var st = xml(parts[3]);
        Array.prototype.forEach.call(st.getElementsByTagName('numFmt'), function (f) { customFmt[f.getAttribute('numFmtId')] = f.getAttribute('formatCode') || ''; });
        var xfs = st.getElementsByTagName('cellXfs')[0];
        if (xfs) Array.prototype.forEach.call(kids(xfs, 'xf'), function (xf) {
          var id = xf.getAttribute('numFmtId');
          xfIsDate.push(customFmt[id] !== undefined ? isDateFormat(customFmt[id]) : BUILTIN_DATE.indexOf(parseInt(id, 10)) !== -1);
        });
      }
      var sheets = Array.prototype.map.call(wb.getElementsByTagName('sheet'), function (s) {
        var target = rels[s.getAttribute('r:id')] || '';
        target = target.replace(/^\//, '');
        return { name: s.getAttribute('name'), path: target.indexOf('xl/') === 0 ? target : 'xl/' + target };
      });
      if (!sheets.length) throw new Error('not-xlsx');
      return Promise.all(sheets.map(function (s) {
        return zipText(zip, s.path).then(function (t) { return { name: s.name, rows: t ? sheetRows(xml(t), shared, xfIsDate, d1904) : [] }; });
      }));
    });
  }

  function sheetRows(doc, shared, xfIsDate, d1904) {
    var rows = [], width = 0;
    Array.prototype.forEach.call(doc.getElementsByTagName('row'), function (r, ri) {
      var rIdx = parseInt(r.getAttribute('r'), 10); rIdx = isNaN(rIdx) ? ri : rIdx - 1;
      var row = rows[rIdx] = rows[rIdx] || [];
      var next = 0;
      kids(r, 'c').forEach(function (c) {
        var ref = c.getAttribute('r'), col = ref ? colIndex(ref) : next;
        next = col + 1;
        var t = c.getAttribute('t'), vEl = kids(c, 'v')[0], v = vEl ? vEl.textContent : '', val = '';
        if (t === 's') val = shared[parseInt(v, 10)] || '';
        else if (t === 'inlineStr') { var is = kids(c, 'is')[0]; val = is ? textOf(is) : ''; }
        else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else if (t === 'e') val = '';
        else if (t === 'str') val = v;
        else if (v !== '' && !isNaN(Number(v))) {
          var s = parseInt(c.getAttribute('s') || '0', 10);
          val = xfIsDate[s] ? serialToISO(Number(v), d1904) : v;
        } else val = v;
        row[col] = val;
        if (col + 1 > width) width = col + 1;
      });
    });
    // Merged cells: repeat the value across the merged block.
    Array.prototype.forEach.call(doc.getElementsByTagName('mergeCell'), function (m) {
      var p = (m.getAttribute('ref') || '').split(':');
      if (p.length !== 2) return;
      var r1 = parseInt(p[0].replace(/\D/g, ''), 10) - 1, r2 = parseInt(p[1].replace(/\D/g, ''), 10) - 1, c1 = colIndex(p[0]), c2 = colIndex(p[1]);
      var v = rows[r1] && rows[r1][c1];
      if (v === undefined || v === '') return;
      for (var r = r1; r <= r2; r++) { rows[r] = rows[r] || []; for (var c = c1; c <= c2; c++) if (rows[r][c] === undefined || rows[r][c] === '') rows[r][c] = v; }
    });
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i] || [], full = [];
      for (var j = 0; j < width; j++) full.push(row[j] === undefined ? '' : String(row[j]));
      out.push(full);
    }
    return out;
  }

  function readFile(file) {
    var name = file.name.toLowerCase();
    if (/\.xls$/.test(name)) return Promise.reject(new Error('That is an old .xls file. In Excel choose File → Save As → Excel Workbook (.xlsx), or CSV, and upload that.'));
    if (/\.numbers$/.test(name)) return Promise.reject(new Error('In Numbers choose File → Export To → Excel or CSV, then upload that file.'));
    return file.arrayBuffer().then(function (buf) {
      if (/\.xlsx$/.test(name) || (new Uint8Array(buf, 0, 2)[0] === 0x50 && new Uint8Array(buf, 0, 2)[1] === 0x4b)) {
        if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old to read Excel files. Export the sheet as CSV, or use a current Chrome, Safari or Edge.');
        return readXlsx(buf).catch(function (e) {
          if (e && /not-/.test(e.message || '')) throw new Error('That file doesn\'t look like a valid Excel workbook. Try saving it again as .xlsx or CSV.');
          throw e;
        });
      }
      return [{ name: 'Sheet', rows: parseDelimited(decodeText(buf)) }];
    });
  }

  // ====================================================================================
  // Guessing the columns
  // ====================================================================================
  var TARGETS = [
    ['title', 'Task title'], ['due', 'Deadline'], ['client', 'Client'], ['project', 'Project'], ['brief', 'Brief'],
    ['assignee', 'Assigned to'], ['priority', 'Priority'], ['approver', 'Approver'], ['delivery', 'Delivery owner'],
    ['extra', 'Add to the brief'], ['ignore', 'Ignore'],
  ];
  var EXACT = {
    title: ['tasktitle', 'title', 'taskname', 'deliverable', 'contenttitle', 'topic', 'postidea', 'idea', 'name', 'posttitle', 'contentidea'],
    due: ['deadline', 'duedate', 'due', 'publishdate', 'postdate', 'golive', 'livedate', 'date', 'scheduledate', 'deliverydate', 'postingdate', 'publishingdate', 'duedateoftask'],
    client: ['client', 'brand', 'account', 'customer', 'clientname', 'brandname'],
    project: ['project', 'campaign', 'series', 'workstream', 'projectname', 'campaignname'],
    brief: ['brief', 'description', 'details', 'instructions', 'concept', 'script', 'copy', 'caption', 'notes', 'creativebrief', 'contentbrief'],
    assignee: ['assignee', 'assignedto', 'owner', 'responsible', 'editor', 'designer', 'allottedto', 'allocatedto', 'teammember', 'taskowner', 'assigned'],
    priority: ['priority', 'urgency'],
    approver: ['approver', 'reviewer', 'approvedby', 'reviewedby', 'signoff', 'approval'],
    delivery: ['deliveryowner', 'handoff', 'accountmanager', 'am', 'deliveredby'],
    extra: ['tasktype', 'type', 'format', 'platform', 'channel', 'contenttype', 'pillar', 'category', 'day', 'week', 'theme', 'cta', 'hashtags'],
    ignore: ['sno', 'sr', 'srno', 'slno', 'no', 'id', 'serial', 'status', 'index', ''],
  };
  var CONTAINS = [['title', ['title']], ['due', ['deadline', 'duedate', 'due', 'publish', 'golive']], ['client', ['client', 'brand']], ['project', ['project', 'campaign']],
    ['brief', ['brief', 'description']], ['assignee', ['assign', 'allot', 'allocat']], ['priority', ['priorit']], ['approver', ['approv', 'review']], ['delivery', ['deliveryowner', 'handoff']]];

  function normHeader(h) { return String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

  function guessTargets(headers) {
    var out = headers.map(function (h) {
      var n = normHeader(h), hit = null;
      Object.keys(EXACT).forEach(function (t) { if (!hit && EXACT[t].indexOf(n) !== -1) hit = t; });
      if (!hit) CONTAINS.forEach(function (c) { if (!hit && c[1].some(function (k) { return n.indexOf(k) !== -1; })) hit = c[0]; });
      return hit || 'extra';
    });
    // "Task" on its own is the title only when there is no separate "Task title" column.
    var hasTitle = out.indexOf('title') !== -1;
    headers.forEach(function (h, i) {
      var n = normHeader(h);
      if (n === 'task' || n === 'tasks') out[i] = hasTitle ? 'extra' : 'title';
    });
    // Only one column can be the title / deadline / client: keep the first, send others to the brief.
    ['title', 'due', 'client', 'project', 'assignee', 'priority', 'approver', 'delivery'].forEach(function (t) {
      var seen = false;
      out.forEach(function (x, i) { if (x === t) { if (seen) out[i] = 'extra'; seen = true; } });
    });
    return out;
  }

  // ====================================================================================
  // Dates
  // ====================================================================================
  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  function iso(y, m, d) {
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    var dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCMonth() !== m - 1) return null;
    return dt.toISOString().slice(0, 10);
  }
  function fullYear(y) { return y < 100 ? 2000 + y : y; }
  function withYear(m, d) {   // no year written: this year, or next if that is already well in the past
    var now = new Date(), y = now.getFullYear();
    var cand = iso(y, m, d);
    if (cand && new Date(cand + 'T00:00:00Z') < new Date(Date.now() - 60 * 86400000)) cand = iso(y + 1, m, d);
    return cand;
  }
  function parseDate(raw, order) {
    var s = String(raw || '').trim();
    if (!s) return '';
    var m;
    if ((m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(s))) return iso(+m[1], +m[2], +m[3]) || null;
    if ((m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})$/.exec(s))) {
      var a = +m[1], b = +m[2], y = fullYear(+m[3]);
      var r = order === 'mdy' ? iso(y, a, b) : iso(y, b, a);
      return r || (order === 'mdy' ? iso(y, b, a) : iso(y, a, b)) || null;   // fall back if one order is impossible (e.g. 31/12)
    }
    if ((m = /^(\d{1,2})(?:st|nd|rd|th)?[\s\-\/.]+([a-z]{3,9})\.?,?(?:[\s\-\/.]+(\d{2,4}))?$/i.exec(s)) && MONTHS[m[2].slice(0, 4).toLowerCase()] || (m && MONTHS[m[2].slice(0, 3).toLowerCase()])) {
      var mo = MONTHS[m[2].slice(0, 4).toLowerCase()] || MONTHS[m[2].slice(0, 3).toLowerCase()];
      return m[3] ? iso(fullYear(+m[3]), mo, +m[1]) : withYear(mo, +m[1]);
    }
    if ((m = /^([a-z]{3,9})\.?[\s\-\/.]+(\d{1,2})(?:st|nd|rd|th)?,?(?:[\s\-\/.]+(\d{2,4}))?$/i.exec(s)) && (MONTHS[m[1].slice(0, 4).toLowerCase()] || MONTHS[m[1].slice(0, 3).toLowerCase()])) {
      var mo2 = MONTHS[m[1].slice(0, 4).toLowerCase()] || MONTHS[m[1].slice(0, 3).toLowerCase()];
      return m[3] ? iso(fullYear(+m[3]), mo2, +m[2]) : withYear(mo2, +m[2]);
    }
    if (/^\d{5}(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) return serialToISO(+s, false);
    return null;
  }

  // ====================================================================================
  // State and helpers
  // ====================================================================================
  var S = { sheets: [], sheetIdx: 0, fileName: '', rows: [], headers: [], targets: [], fill: {}, setup: null, plan: null, filter: 'all', busy: false, timer: null, seq: 0 };

  function api(method, path, body) {
    return fetch('/api' + path, {
      method: method, credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'rcl-studio' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(function (r) {
      if (r.status === 401) { location.href = '/'; throw new Error('signed out'); }
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; });
    });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function initials(n) { return (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p[0].toUpperCase(); }).join(''); }
  function toast(msg, err) { var t = el('div', 'toast' + (err ? ' err' : ''), msg); $('toast-wrap').appendChild(t); setTimeout(function () { t.remove(); }, 4000); }
  function pref(k, v) { try { if (v === undefined) return localStorage.getItem('rcl-import-' + k); localStorage.setItem('rcl-import-' + k, v); } catch (e) { return null; } }

  function showError(msg) { var e = $('file-error'); e.textContent = msg; e.hidden = !msg; }

  // ====================================================================================
  // Loading a file
  // ====================================================================================
  function loadSheets(sheets, name) {
    var usable = sheets.filter(function (s) { return s.rows.some(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); }); });
    if (!usable.length) { showError('That file has no data in it.'); return; }
    showError('');
    S.sheets = usable; S.fileName = name; S.sheetIdx = 0;
    $('file-name').textContent = name;
    var sel = $('sheet');
    sel.innerHTML = '';
    usable.forEach(function (s, i) { var o = el('option', '', s.name + ' (' + s.rows.length + ' rows)'); o.value = i; sel.appendChild(o); });
    $('sheet-wrap').hidden = usable.length < 2;
    useSheet(0);
    ['step-map', 'step-opts', 'step-preview', 'bar'].forEach(function (id) { $(id).hidden = false; });
    $('step-done').hidden = true;
    setTimeout(function () { $('step-map').scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
  }

  function useSheet(i) {
    S.sheetIdx = i;
    var rows = S.sheets[i].rows;
    // The heading row is the first row that has at least two filled cells (calendars often start with a title line).
    var h = 0;
    for (var r = 0; r < Math.min(rows.length, 8); r++) {
      if (rows[r].filter(function (c) { return String(c).trim() !== ''; }).length >= 2) { h = r; break; }
    }
    S.headerRow = h;
    $('has-header').checked = true;
    buildColumns();
  }

  function buildColumns() {
    var rows = S.sheets[S.sheetIdx].rows, hasHeader = $('has-header').checked;
    var width = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    var startRow = hasHeader ? S.headerRow : 0;
    S.headers = [];
    for (var c = 0; c < width; c++) S.headers.push(hasHeader ? String((rows[startRow] || [])[c] || '').trim() || 'Column ' + (c + 1) : 'Column ' + (c + 1));
    S.dataStart = hasHeader ? startRow + 1 : 0;
    S.rows = rows.slice(S.dataStart).map(function (r, k) { return { line: S.dataStart + k + 1, cells: r }; })
      .filter(function (r) { return r.cells.some(function (c) { return String(c).trim() !== ''; }); });
    // Columns that are completely empty are hidden from the mapping.
    S.live = S.headers.map(function (h, c) { return S.rows.some(function (r) { return String(r.cells[c] || '').trim() !== ''; }); });
    S.targets = hasHeader ? guessTargets(S.headers) : S.headers.map(function () { return 'extra'; });
    S.fill = {};
    renderMap();
    queuePreview();
  }

  // ====================================================================================
  // Step 1: mapping table
  // ====================================================================================
  function renderMap() {
    var tb = $('map').querySelector('tbody');
    tb.innerHTML = '';
    S.headers.forEach(function (h, c) {
      if (!S.live[c]) return;
      var tr = el('tr');
      tr.appendChild(el('td', 'imp-col', h));
      var ex = S.rows.slice(0, 40).map(function (r) { return String(r.cells[c] || '').trim(); }).filter(Boolean).slice(0, 2);
      tr.appendChild(el('td', 'imp-ex', ex.join('  ·  ')));
      var td = el('td');
      var sel = el('select', 'input');
      sel.setAttribute('aria-label', 'Use "' + h + '" as');
      TARGETS.forEach(function (t) { var o = el('option', '', t[1]); o.value = t[0]; sel.appendChild(o); });
      sel.value = S.targets[c];
      sel.onchange = function () {
        S.targets[c] = sel.value;
        // Only one column can be each of these; the previous one goes to the brief.
        if (['title', 'due', 'client', 'project', 'assignee', 'priority', 'approver', 'delivery'].indexOf(sel.value) !== -1) {
          S.targets.forEach(function (t, i) { if (i !== c && t === sel.value) S.targets[i] = 'extra'; });
        }
        renderMap(); queuePreview();
      };
      td.appendChild(sel);
      if (['due', 'client', 'project'].indexOf(S.targets[c]) !== -1) {
        var lab = el('label', 'imp-check small');
        var cb = el('input'); cb.type = 'checkbox'; cb.checked = !!S.fill[c];
        cb.onchange = function () { S.fill[c] = cb.checked; queuePreview(); };
        lab.appendChild(cb); lab.appendChild(document.createTextNode(' Blank cells repeat the row above'));
        td.appendChild(lab);
      }
      tr.appendChild(td);
      tb.appendChild(tr);
    });
  }

  // ====================================================================================
  // Building the rows we send
  // ====================================================================================
  function buildRows() {
    var order = $('date-order').value, last = {}, problems = [];
    var rows = S.rows.map(function (r) {
      var o = { line: r.line }, extras = [], briefs = [];
      S.targets.forEach(function (t, c) {
        if (!S.live[c] || t === 'ignore') return;
        var v = String(r.cells[c] === undefined ? '' : r.cells[c]).trim();
        if (v === '' && S.fill[c]) v = last[c] || ''; else if (v !== '') last[c] = v;
        if (v === '') return;
        if (t === 'extra') extras.push(S.headers[c] + ': ' + v);
        else if (t === 'brief') briefs.push(v);
        else if (t === 'due') {
          var d = parseDate(v, order);
          o.due = d === null ? v : d;     // an unreadable date is sent as-is so the preview can flag it
        } else if (!o[t]) o[t] = v;
      });
      var parts = briefs.slice();
      if (extras.length) parts.push(extras.join('\n'));
      o.brief = parts.join('\n\n');
      return o;
    });
    return rows;
  }

  function options() {
    var pool = [];
    $('pool').querySelectorAll('input:checked').forEach(function (b) { pool.push(parseInt(b.value, 10)); });
    return {
      auto_assign: $('auto').checked, pool: pool,
      default_approver_id: parseInt($('approver').value, 10) || null,
      default_delivery_id: parseInt($('delivery').value, 10) || null,
      default_client: $('default-client').value,
      skip_duplicates: $('skip-dupes').checked,
      create_missing: $('create-missing').checked,
    };
  }

  // ====================================================================================
  // Preview
  // ====================================================================================
  function queuePreview() {
    clearTimeout(S.timer);
    S.timer = setTimeout(preview, 250);
  }

  function preview() {
    if (!S.setup || !S.rows.length) { if (!S.rows.length) { renderPreview(null); } return; }
    var mySeq = ++S.seq;
    $('summary-line').textContent = 'Checking…';
    api('POST', '/import/tasks', { rows: buildRows(), options: options(), commit: false }).then(function (r) {
      if (mySeq !== S.seq) return;
      S.plan = r; renderPreview(r);
    }).catch(function (e) {
      if (mySeq !== S.seq) return;
      S.plan = null; $('summary-line').textContent = ''; $('prev').querySelector('tbody').innerHTML = ''; $('allot').innerHTML = '';
      $('bar-text').textContent = e.message; $('go').disabled = true;
      if (e.message.indexOf('at most') !== -1) showError(e.message);
    });
  }

  function chip(cls, text) { return el('span', 'imp-chip ' + cls, text); }

  function renderPreview(r) {
    var tb = $('prev').querySelector('tbody');
    tb.innerHTML = '';
    if (!r) { $('summary-line').textContent = 'No rows found below the headings.'; $('go').disabled = true; $('bar-text').textContent = ''; $('allot').innerHTML = ''; return; }
    var s = r.summary;
    var bits = [s.ok + ' ready'];
    if (s.error) bits.push(s.error + ' need fixing');
    if (s.duplicate) bits.push(s.duplicate + ' already exist');
    $('summary-line').textContent = bits.join(' · ');

    var allot = $('allot'); allot.innerHTML = '';
    var names = Object.keys(s.by_person);
    if (names.length) {
      allot.appendChild(el('span', 'imp-label', 'Who gets what'));
      names.sort(function (a, b) { return s.by_person[b] - s.by_person[a]; }).forEach(function (n) {
        var p = el('span', 'imp-person');
        var av = el('span', 'imp-av', n === 'Unassigned' ? '–' : initials(n));
        var pe = (S.setup.people || []).find(function (x) { return x.name === n; });
        if (pe && pe.color) av.style.background = pe.color;
        p.appendChild(av); p.appendChild(document.createTextNode(n + ' '));
        p.appendChild(el('b', '', String(s.by_person[n])));
        allot.appendChild(p);
      });
    }
    if (s.new_clients && s.new_clients.length) allot.appendChild(el('div', 'imp-note', 'New client' + (s.new_clients.length > 1 ? 's' : '') + ' will be created: ' + s.new_clients.join(', ')));

    r.rows.forEach(function (row) {
      var tr = el('tr', 'imp-row ' + row.status);
      tr.dataset.status = row.status;
      tr.appendChild(el('td', 'imp-n', String(row.line)));
      var st = el('td');
      st.appendChild(row.status === 'ok' ? chip('ok', '✓') : row.status === 'duplicate' ? chip('dup', 'Skip') : chip('bad', '!'));
      tr.appendChild(st);
      var tt = el('td', 'imp-t'); tt.appendChild(el('b', '', row.title || '(no title)'));
      if (row.brief) tt.appendChild(el('span', 'imp-brief', row.brief.replace(/\s+/g, ' ').slice(0, 90)));
      tr.appendChild(tt);
      tr.appendChild(el('td', 'imp-d', row.due ? new Date(row.due + 'T00:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' }) : '–'));
      var cp = el('td');
      cp.appendChild(el('span', '', row.client ? row.client.name : '–'));
      if (row.client && row.client.new) cp.appendChild(chip('new', 'new'));
      if (row.project) { cp.appendChild(el('span', 'imp-sub', row.project.name)); if (row.project.new) cp.appendChild(chip('new', 'new')); }
      tr.appendChild(cp);
      var as = el('td');
      if (row.assignee) { as.appendChild(document.createTextNode(row.assignee.name)); if (row.assignee.auto) as.appendChild(chip('auto', 'auto')); } else as.appendChild(el('span', 'imp-sub', '–'));
      tr.appendChild(as);
      var nt = el('td', 'imp-notes');
      row.errors.forEach(function (m) { nt.appendChild(el('div', 'imp-err', m)); });
      row.warnings.forEach(function (m) { nt.appendChild(el('div', 'imp-warn', m)); });
      tr.appendChild(nt);
      tb.appendChild(tr);
    });
    applyFilter();
    var n = s.ok;
    $('go').disabled = !n || S.busy;
    $('go').textContent = n ? 'Import ' + n + ' task' + (n === 1 ? '' : 's') : 'Nothing to import';
    $('bar-text').textContent = s.error ? s.error + ' row' + (s.error === 1 ? '' : 's') + ' will be skipped until fixed. Fix them in your sheet and upload again, or import the rest now.' : (s.duplicate ? s.duplicate + ' duplicate' + (s.duplicate === 1 ? '' : 's') + ' will be skipped.' : 'Everything looks good.');
  }

  function applyFilter() {
    document.querySelectorAll('#filters button').forEach(function (b) { b.classList.toggle('on', b.dataset.f === S.filter); });
    $('prev').querySelectorAll('tbody tr').forEach(function (tr) { tr.hidden = S.filter !== 'all' && tr.dataset.status !== S.filter; });
  }

  // ====================================================================================
  // Import
  // ====================================================================================
  function doImport() {
    if (S.busy || !S.plan || !S.plan.summary.ok) return;
    S.busy = true; $('go').disabled = true; $('go').textContent = 'Importing…';
    api('POST', '/import/tasks', { rows: buildRows(), options: options(), commit: true }).then(function (r) {
      pref('approver', String($('approver').value)); pref('delivery', String($('delivery').value)); pref('auto', $('auto').checked ? '1' : '0');
      showDone(r);
    }).catch(function (e) { toast(e.message, true); }).then(function () { S.busy = false; if (!$('step-done').hidden) return; $('go').disabled = false; });
  }

  function showDone(r) {
    ['step-file', 'step-map', 'step-opts', 'step-preview', 'bar'].forEach(function (id) { $(id).hidden = true; });
    var d = $('step-done'); d.hidden = false; d.innerHTML = '';
    d.appendChild(el('div', 'imp-done-icon', '✓'));
    d.appendChild(el('h2', '', 'Imported ' + r.created + ' task' + (r.created === 1 ? '' : 's')));
    var s = r.summary, people = Object.keys(s.by_person);
    if (people.length) {
      d.appendChild(el('p', '', 'Everyone allotted work has been notified.'));
      var box = el('div', 'imp-allot center');
      people.forEach(function (n) { var p = el('span', 'imp-person'); var av = el('span', 'imp-av', n === 'Unassigned' ? '–' : initials(n)); var pe = (S.setup.people || []).find(function (x) { return x.name === n; }); if (pe && pe.color) av.style.background = pe.color; p.appendChild(av); p.appendChild(document.createTextNode(n + ' ')); p.appendChild(el('b', '', String(s.by_person[n]))); box.appendChild(p); });
      d.appendChild(box);
    }
    if (s.error || s.duplicate) d.appendChild(el('p', 'imp-sub', (s.error ? s.error + ' row' + (s.error === 1 ? ' was' : 's were') + ' skipped because of problems. ' : '') + (s.duplicate ? s.duplicate + ' already existed.' : '')));
    var acts = el('div', 'imp-done-actions');
    var board = el('a', 'btn primary', 'Open the Team Board'); board.href = '/#/board'; acts.appendChild(board);
    var again = el('button', 'btn', 'Import another file'); again.type = 'button'; again.onclick = function () { location.reload(); };
    acts.appendChild(again);
    d.appendChild(acts);
  }

  // ====================================================================================
  // Options
  // ====================================================================================
  function buildOptions(setup) {
    S.setup = setup;
    var pool = $('pool'); pool.innerHTML = '';
    setup.people.filter(function (p) { return p.can_submit; }).forEach(function (p) {
      var lab = el('label', 'imp-pool-item');
      var cb = el('input'); cb.type = 'checkbox'; cb.value = p.id; cb.checked = true; cb.onchange = queuePreview;
      var av = el('span', 'imp-av', initials(p.name)); if (p.color) av.style.background = p.color;
      lab.appendChild(cb); lab.appendChild(av);
      lab.appendChild(document.createTextNode(p.name + ' '));
      lab.appendChild(el('i', '', p.open_tasks + ' open'));
      pool.appendChild(lab);
    });
    if (!pool.children.length) { pool.appendChild(el('span', 'imp-sub', 'Nobody has permission to be assigned work yet. Give someone the "Add Drive links and submit versions" permission in Settings.')); }

    var ap = $('approver'); ap.innerHTML = ''; var none = el('option', '', 'No approval step'); none.value = ''; ap.appendChild(none);
    setup.people.filter(function (p) { return p.can_approve; }).forEach(function (p) { var o = el('option', '', p.name + (p.title ? ' · ' + p.title : '')); o.value = p.id; ap.appendChild(o); });
    var savedAp = pref('approver'); if (savedAp !== null && ap.querySelector('option[value="' + savedAp + '"]')) ap.value = savedAp; else if (ap.options.length > 1) ap.selectedIndex = 1;

    var dl = $('delivery'); dl.innerHTML = '';
    var deliverers = setup.people.filter(function (p) { return p.can_deliver; });
    if (!deliverers.length) { var no = el('option', '', 'Nobody can record deliveries yet'); no.value = ''; dl.appendChild(no); }
    deliverers.forEach(function (p) { var o = el('option', '', p.name + (p.id === setup.me ? ' (you)' : '')); o.value = p.id; dl.appendChild(o); });
    var savedDl = pref('delivery'); if (savedDl && dl.querySelector('option[value="' + savedDl + '"]')) dl.value = savedDl; else if (setup.me_can_deliver) dl.value = String(setup.me);

    var dc = $('default-client'); dc.innerHTML = ''; var nc = el('option', '', 'Skip them (flag as a problem)'); nc.value = ''; dc.appendChild(nc);
    setup.clients.forEach(function (c) { var o = el('option', '', 'Use ' + c); o.value = c; dc.appendChild(o); });

    $('create-wrap').hidden = !setup.can_create_clients;
    var savedAuto = pref('auto'); if (savedAuto !== null) $('auto').checked = savedAuto === '1';
    $('pool-wrap').hidden = !$('auto').checked;
  }

  // ====================================================================================
  // Template
  // ====================================================================================
  function downloadTemplate() {
    var csv = '﻿' + [
      ['Deadline', 'Client', 'Project', 'Task title', 'Task type', 'Brief', 'Assigned to', 'Priority', 'Approver'],
      ['2026-12-01', 'Halden Audio', 'Aurora headphones launch', 'Unboxing reel', 'Reel', '15s vertical reel that opens on the product turn', '', 'High', ''],
      ['2026-12-03', 'Saffron & Sage', 'Winter menu campaign', 'Menu carousel', 'Carousel', '5 slides, one dish per slide', '', 'Medium', ''],
      ['2026-12-05', 'Northpeak Outdoors', 'Trail Series', 'Behind the scenes', 'Story', 'Quick cuts from the ridge shoot', '', '', ''],
    ].map(function (r) { return r.map(function (c) { return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'content-calendar-template.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  // ====================================================================================
  // Wiring
  // ====================================================================================
  function takeFile(file) {
    if (!file) return;
    showError('');
    readFile(file).then(function (sheets) { loadSheets(sheets, file.name); }).catch(function (e) { showError(e.message || 'Could not read that file.'); });
  }

  function wire() {
    var drop = $('drop'), input = $('file');
    drop.onclick = function () { input.click(); };
    drop.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
    input.onchange = function () { takeFile(input.files[0]); input.value = ''; };
    ['dragenter', 'dragover'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { takeFile(e.dataTransfer.files[0]); });
    document.addEventListener('dragover', function (e) { e.preventDefault(); });
    document.addEventListener('drop', function (e) { if (!drop.contains(e.target)) { e.preventDefault(); takeFile(e.dataTransfer.files[0]); } });

    $('paste-toggle').onclick = function () { $('paste').hidden = !$('paste').hidden; if (!$('paste').hidden) $('paste-text').focus(); };
    $('paste-go').onclick = function () {
      var t = $('paste-text').value;
      if (!t.trim()) { showError('Paste some rows first.'); return; }
      loadSheets([{ name: 'Pasted rows', rows: parseDelimited(t) }], 'Pasted rows');
    };
    $('template').onclick = downloadTemplate;
    $('sheet').onchange = function () { useSheet(parseInt($('sheet').value, 10)); };
    $('has-header').onchange = buildColumns;
    $('remap').onclick = function () { buildColumns(); };
    $('date-order').onchange = queuePreview;
    ['auto', 'approver', 'delivery', 'default-client', 'skip-dupes', 'create-missing'].forEach(function (id) { $(id).onchange = function () { if (id === 'auto') $('pool-wrap').hidden = !$('auto').checked; queuePreview(); }; });
    document.querySelectorAll('#filters button').forEach(function (b) { b.onclick = function () { S.filter = b.dataset.f; applyFilter(); }; });
    $('go').onclick = doImport;
  }

  function start() {
    wire();
    api('GET', '/auth/me').then(function (r) {
      var u = r.user;
      $('me-name').textContent = u.name; $('me-title').textContent = u.title || ''; $('me-avatar').textContent = initials(u.name);
      if (u.color) $('me-avatar').style.background = u.color;
      return api('GET', '/import/setup');
    }).then(function (setup) {
      buildOptions(setup);
      $('app').hidden = false;
    }).catch(function (e) {
      if (e.message === 'signed out') return;
      $('app').hidden = false;
      var box = $('file-error');
      box.textContent = /permission/i.test(e.message) ? 'Importing needs the "Create and assign tasks" permission. Ask an administrator.' : e.message;
      box.hidden = false;
      $('drop').hidden = true;
      document.querySelector('.imp-file-actions').hidden = true;
    });
  }

  // For tests and debugging in the browser console.
  window.rclImport = { parseDelimited: parseDelimited, parseDate: parseDate, guessTargets: guessTargets, readFile: readFile };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
