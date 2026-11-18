#!/usr/bin/env python3
"""A small local stand-in for a Turso database, for testing api/lib/turso.php without an
account. It speaks the same "Hrana over HTTP v2" pipeline protocol (POST /v2/pipeline with
batons, execute / sequence / close requests, typed values) on top of a local SQLite file.

  python3 tools/hrana_mock.py /tmp/mock.db 8090
then run the studio with  TURSO_DATABASE_URL=http://127.0.0.1:8090
"""
import base64, json, secrets, sqlite3, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DB = sys.argv[1] if len(sys.argv) > 1 else '/tmp/hrana-mock.db'
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8090
streams = {}            # baton -> sqlite3.Connection
calls = [0]             # pipeline requests served (GET /count)
lock = threading.Lock()
write_lock = threading.Lock()


def decode(v):
    t = v.get('type')
    if t == 'null': return None
    if t == 'integer': return int(v['value'])
    if t == 'float': return float(v['value'])
    if t == 'text': return v['value']
    if t == 'blob': return base64.b64decode(v['base64'])
    raise ValueError('bad value type %r' % t)


def encode(x):
    if x is None: return {'type': 'null'}
    if isinstance(x, bool): return {'type': 'integer', 'value': str(int(x))}
    if isinstance(x, int): return {'type': 'integer', 'value': str(x)}
    if isinstance(x, float): return {'type': 'float', 'value': x}
    if isinstance(x, bytes): return {'type': 'blob', 'base64': base64.b64encode(x).decode()}
    return {'type': 'text', 'value': str(x)}


def execute(conn, stmt):
    args = [decode(a) for a in stmt.get('args', [])]
    cur = conn.execute(stmt['sql'], args)
    rows = cur.fetchall() if cur.description else []
    sql = stmt['sql'].lstrip().upper()
    return {
        'cols': [{'name': d[0], 'decltype': None} for d in (cur.description or [])],
        'rows': [[encode(c) for c in r] for r in rows],
        'affected_row_count': max(cur.rowcount, 0) if not cur.description else 0,
        'last_insert_rowid': str(cur.lastrowid) if sql.startswith('INSERT') and cur.lastrowid else None,
    }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_GET(self):
        if self.path == '/count': return self.reply(200, {'calls': calls[0]})
        self.send_error(404)

    def do_POST(self):
        calls[0] += 1
        if self.path != '/v2/pipeline':
            self.send_error(404); return
        body = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))))
        baton = body.get('baton')
        with lock:
            if baton is None:
                conn = sqlite3.connect(DB, isolation_level=None, check_same_thread=False, timeout=10)
            else:
                conn = streams.pop(baton, None)
                if conn is None:
                    return self.reply(400, {'message': 'Stream expired or unknown baton'})
        results, closed = [], False
        for req in body.get('requests', []):
            try:
                if req['type'] == 'execute':
                    results.append({'type': 'ok', 'response': {'type': 'execute', 'result': execute(conn, req['stmt'])}})
                elif req['type'] == 'sequence':
                    conn.executescript(req['sql'])
                    results.append({'type': 'ok', 'response': {'type': 'sequence'}})
                elif req['type'] == 'close':
                    closed = True
                    results.append({'type': 'ok', 'response': {'type': 'close'}})
                else:
                    results.append({'type': 'error', 'error': {'message': 'unsupported request ' + req['type']}})
            except Exception as e:  # noqa
                results.append({'type': 'error', 'error': {'message': str(e)}})
        new_baton = None
        if closed:
            conn.close()
        else:
            new_baton = secrets.token_hex(12)
            with lock:
                streams[new_baton] = conn
        self.reply(200, {'baton': new_baton, 'base_url': None, 'results': results})

    def reply(self, code, obj):
        data = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


print('hrana mock on http://127.0.0.1:%d  (db %s)' % (PORT, DB), flush=True)
ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
