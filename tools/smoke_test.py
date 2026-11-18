#!/usr/bin/env python3
"""End-to-end smoke test of the studio API on a demo workspace (DEMO_MODE=true).
Runs a full working day: sign-in, tasks, approval flow, delivery, comments with @mentions,
messages, notes, review notes, calendar import, deleting a project and a client, overview,
CSV report, reminders cron, sign-out. Prints one line per step and exits non-zero on failure.

  python3 tools/smoke_test.py http://127.0.0.1:8083 [cron-key]
"""
import http.cookiejar, json, sys, urllib.error, urllib.request

BASE = sys.argv[1].rstrip('/')
CRON = sys.argv[2] if len(sys.argv) > 2 else ''
PW = 'demo-studio-2026'
failures = []


class Client:
    def __init__(self):
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(self, method, path, body=None, raw=False):
        req = urllib.request.Request(BASE + '/api' + path, method=method,
                                     data=json.dumps(body).encode() if body is not None else None,
                                     headers={'Content-Type': 'application/json', 'X-Requested-With': 'rcl-studio'})
        try:
            with self.op.open(req, timeout=60) as r:
                data = r.read()
                return r.status, (data.decode() if raw else json.loads(data or b'null'))
        except urllib.error.HTTPError as e:
            data = e.read()
            try: return e.code, json.loads(data)
            except Exception: return e.code, data.decode()[:300]

    def login(self, email):
        s, r = self.call('POST', '/auth/login', {'email': email, 'password': PW})
        return s


def step(name, status, result, ok=lambda s, r: s < 400):
    good = ok(status, result)
    print(('  ok   ' if good else '  FAIL ') + name + ('' if good else '  -> %s %s' % (status, str(result)[:240])))
    if not good: failures.append(name)
    return result


people = {}
admin = Client()
step('sign in as admin', admin.login('studio@demo.roughcutlab.test'), None)
s, me = admin.call('GET', '/auth/me'); step('who am I', s, me, lambda s, r: s == 200 and r['user']['name'] == 'Studio Admin')
s, ppl = admin.call('GET', '/people'); step('people', s, ppl)
for p in (ppl if isinstance(ppl, list) else ppl.get('people', [])): people[p['name'].split()[0]] = p['id']
s, meta = admin.call('GET', '/meta'); step('meta', s, meta)
s, tasks = admin.call('GET', '/tasks'); step('tasks list', s, tasks, lambda s, r: s == 200 and len(r if isinstance(r, list) else r.get('tasks', [])) >= 10)
s, ch = admin.call('GET', '/changes'); step('changes poll', s, ch)
proj = (meta.get('projects') or [{}])[0].get('id')
proj = [p for p in meta['projects'] if p['client_name'] != 'No client'][0]['id']

s, t = admin.call('POST', '/tasks', {'title': 'Smoke test reel', 'project_id': proj, 'brief': 'Test brief', 'priority': 'high', 'stage': 'planned',
                                    'assignee_id': people['Rohan'], 'delivery_owner_id': people['Kabir'], 'recipient_id': people['Nisha'],
                                    'due_date': '2026-12-01', 'steps': [{'approver_id': people['Aanya'], 'label': 'Creative Head'}]})
tid = step('create task', s, t, lambda s, r: s in (200, 201) and r.get('id'))['id']
s, r = admin.call('PATCH', '/tasks/%d' % tid, {'title': 'Smoke test reel v2'}); step('edit task', s, r)
s, r = admin.call('POST', '/tasks/%d/comments' % tid, {'body': '@Rohan please start with the hook'}); step('comment with @mention', s, r)
s, blank = admin.call('POST', '/tasks', {'title': 'No-client task', 'brief': '', 'priority': 'medium', 'stage': 'backlog', 'delivery_owner_id': people['Kabir']})
step('create task without client', s, blank, lambda s, r: s in (200, 201) and r['client']['name'] == 'No client')

rohan = Client(); step('sign in as Rohan', rohan.login('rohan@demo.roughcutlab.test'), None)
s, r = rohan.call('POST', '/tasks/%d/move' % tid, {'stage': 'in_progress'}); step('move to in progress', s, r)
s, r = rohan.call('POST', '/tasks/%d/submissions' % tid, {'version': 'v1', 'link': 'https://drive.google.com/file/d/SMOKE-TEST/view', 'note': 'first cut'})
step('submit v1', s, r)
s, r = rohan.call('GET', '/tasks/%d' % tid); sub = (r.get('current_submission') or {}).get('id'); step('task shows submission', s, r, lambda s, r: s == 200 and sub)

aanya = Client(); step('sign in as Aanya', aanya.login('aanya@demo.roughcutlab.test'), None)
s, r = aanya.call('POST', '/tasks/%d/review-notes' % tid, {'body': 'Trim the intro', 'timecode': '0:04'}); rn = step('add review note', s, r)
s, lst = aanya.call('GET', '/tasks/%d/review-notes' % tid)
items = lst if isinstance(lst, list) else (lst.get('notes') or lst.get('items') or [])
rnid = items[0]['id'] if items else None
step('list review notes', s, lst, lambda s, r: s == 200 and rnid)
if rnid:
    s, r = aanya.call('PATCH', '/review-notes/%d' % rnid, {'resolved': True}); step('resolve review note', s, r)
s, r = aanya.call('POST', '/submissions/%d/review' % sub, {'decision': 'changes_requested', 'feedback': 'Tighter intro please'}); step('request changes', s, r)
s, r = rohan.call('POST', '/tasks/%d/submissions' % tid, {'version': 'v2', 'link': 'https://drive.google.com/file/d/SMOKE-TEST-2/view'}); step('submit v2', s, r)
s, r = rohan.call('GET', '/tasks/%d' % tid); sub2 = r['current_submission']['id']
s, r = aanya.call('POST', '/submissions/%d/review' % sub2, {'decision': 'approved', 'feedback': ''}); step('approve v2', s, r)
s, r = aanya.call('GET', '/tasks/%d' % tid); step('now ready to deliver', s, r, lambda s, r: s == 200 and r['stage'] == 'ready_to_deliver')

kabir = Client(); step('sign in as Kabir', kabir.login('kabir@demo.roughcutlab.test'), None)
s, r = kabir.call('POST', '/tasks/%d/deliver' % tid, {'method': 'Email', 'note': 'sent'}); step('record delivery', s, r)
s, r = kabir.call('GET', '/tasks/%d' % tid); step('now delivered', s, r, lambda s, r: s == 200 and r['stage'] == 'delivered')

s, c = admin.call('POST', '/messages/conversations', {'people': [people['Meera']]}); cid = step('start a chat', s, c, lambda s, r: s < 400 and r.get('id'))['id']
s, r = admin.call('POST', '/messages/conversations/%d' % cid, {'body': 'Hi @Meera, see RCL-%d' % tid}); step('send message', s, r)
meera = Client(); meera.login('meera@demo.roughcutlab.test')
s, r = meera.call('GET', '/messages/unread'); step('unread count', s, r, lambda s, r: s == 200 and r.get('unread', 0) >= 1)
s, r = admin.call('POST', '/messages/task/%d' % tid); step('task chat', s, r)

s, n = admin.call('POST', '/notes', {'title': 'Smoke note', 'body': 'hello', 'shared': True, 'task': 'RCL-%d' % tid}); nid = step('create note', s, n, lambda s, r: s < 400 and r.get('id'))['id']
s, r = admin.call('PATCH', '/notes/%d' % nid, {'body': 'edited', 'pinned': True}); step('edit note', s, r)
s, r = admin.call('DELETE', '/notes/%d' % nid); step('delete note', s, r)

rows = [{'title': 'Imported A', 'due': '2026-12-10', 'client': 'Halden Audio', 'project': 'Retail refresh', 'brief': 'x', 'assignee': '', 'approver': 'Aanya Shah', 'priority': 'high', 'stage': 'planned'},
        {'title': 'Imported B', 'due': '2026-12-11', 'client': '', 'project': '', 'brief': 'y'}]
s, r = admin.call('POST', '/import/tasks', {'rows': rows, 'commit': False, 'options': {'auto_assign': True, 'default_delivery_id': people['Kabir']}})
step('import dry run', s, r, lambda s, r: s == 200 and r['summary']['ok'] == 2)
s, r = admin.call('POST', '/import/tasks', {'rows': rows, 'commit': True, 'options': {'auto_assign': True, 'default_delivery_id': people['Kabir']}})
step('import commit', s, r, lambda s, r: s in (200, 201) and r.get('created') == 2)

s, pj = admin.call('GET', '/admin/projects'); step('projects list', s, pj)
retail = [p for p in pj['projects'] if p['name'] == 'Retail refresh'][0]
s, r = admin.call('DELETE', '/admin/projects/%d' % retail['id']); step('delete project (tasks move to No client)', s, r, lambda s, r: s == 200 and r.get('moved', 0) >= 1)
north = [p for p in pj['projects'] if p['client_name'] == 'Northpeak Outdoors'][0]
s, r = admin.call('DELETE', '/admin/clients/%d' % north['client_id']); step('delete client', s, r)

s, r = admin.call('GET', '/admin/overview?days=90'); step('overview', s, r, lambda s, r: s == 200 and r['summary']['open'] >= 1)
s, r = admin.call('GET', '/reports/status.csv', raw=True); step('status report CSV', s, r, lambda s, r: s == 200 and 'Imported A' in r)
s, r = admin.call('GET', '/notifications'); step('notifications', s, r)
if CRON:
    s, r = Client().call('GET', '/cron/reminders?key=' + CRON); step('reminders cron', s, r)
s, r = admin.call('POST', '/auth/logout'); step('sign out', s, r)
s, r = admin.call('GET', '/auth/me'); step('signed out now', s, r, lambda s, r: s == 401)

print('\n%s: %d failure(s)' % (BASE, len(failures)))
sys.exit(1 if failures else 0)
