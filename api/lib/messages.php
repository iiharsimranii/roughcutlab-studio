<?php
// Messages: a team-wide "Everyone" channel, one-to-one chats and group chats.
// Writing a task number (RCL-12) in a message links that task; each reader only sees the
// task's details if they are allowed to see the task itself.

const MSG_MAX = 4000;

function team_conversation_id(): int {
  $row = one("SELECT id FROM conversations WHERE kind = 'team' ORDER BY id LIMIT 1");
  if ($row) return (int) $row['id'];
  return run("INSERT INTO conversations (kind, name, created_at) VALUES ('team', 'Everyone', ?)", now())['id'];
}

// Every signed-in person belongs to the team channel; make sure their row exists.
function join_team(array $me): void {
  run('INSERT OR IGNORE INTO conversation_members (conversation_id, user_id) VALUES (?, ?)', team_conversation_id(), $me['id']);
}

function member_row(array $me, $convId): array {
  $c = one('SELECT * FROM conversations WHERE id = ?', (int) $convId);
  if (!$c) not_found('Conversation not found.');
  if ($c['kind'] === 'team') join_team($me);
  $m = one('SELECT * FROM conversation_members WHERE conversation_id = ? AND user_id = ?', $c['id'], $me['id']);
  if (!$m) not_found('Conversation not found.');
  return [$c, $m];
}

function can_message(array $u): bool {
  return $u['status'] === 'active' && (demo_mode() || !$u['is_demo']);
}

function conversation_out(array $c, array $me, ?int $lastRead = null): array {
  $members = all('SELECT u.* FROM conversation_members m JOIN users u ON u.id = m.user_id WHERE m.conversation_id = ? ORDER BY u.name', $c['id']);
  $people = array_map(fn ($u) => user_ref(row_to_user($u)), $members);
  $others = array_values(array_filter($people, fn ($p) => (int) $p['id'] !== (int) $me['id']));
  $name = $c['name'];
  if ($c['kind'] === 'direct') $name = $others ? $others[0]['name'] : 'Just you';
  if (!empty($c['task_id'])) {
    $t = one('SELECT title FROM tasks WHERE id = ?', $c['task_id']);
    $name = 'RCL-' . $c['task_id'] . ' · ' . ($t['title'] ?? 'Task');
  }
  if ($c['kind'] === 'group' && $name === '') $name = implode(', ', array_map(fn ($p) => explode(' ', $p['name'])[0], $others));
  $last = one('SELECT m.*, u.name AS author FROM messages m LEFT JOIN users u ON u.id = m.user_id WHERE m.conversation_id = ? ORDER BY m.id DESC LIMIT 1', $c['id']);
  if ($lastRead === null) $lastRead = (int) (one('SELECT last_read_id FROM conversation_members WHERE conversation_id = ? AND user_id = ?', $c['id'], $me['id'])['last_read_id'] ?? 0);
  $unread = (int) one('SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ? AND id > ? AND deleted = 0 AND (user_id IS NULL OR user_id != ?)', $c['id'], $lastRead, $me['id'])['n'];
  return [
    'id' => (int) $c['id'],
    'kind' => $c['kind'],
    'name' => $name,
    'members' => $c['kind'] === 'team' ? [] : $people,
    'member_count' => count($people),
    'last' => $last ? [
      'id' => (int) $last['id'],
      'author' => $last['author'],
      'mine' => (int) $last['user_id'] === (int) $me['id'],
      'text' => $last['deleted'] ? 'Message deleted' : mb_substr(preg_replace('/\s+/', ' ', $last['body']), 0, 140),
      'at' => $last['created_at'],
    ] : null,
    'unread' => $unread,
    'task_id' => !empty($c['task_id']) ? (int) $c['task_id'] : null,
    'updated_at' => $c['last_message_at'] ?: $c['created_at'],
  ];
}

// Task numbers mentioned in messages, resolved for this reader.
function message_tasks(array $me, array $bodies): array {
  $ids = [];
  foreach ($bodies as $b) if (preg_match_all('/\bRCL-(\d{1,7})\b/i', $b, $m)) foreach ($m[1] as $id) $ids[(int) $id] = true;
  $out = [];
  foreach (array_keys($ids) as $id) {
    try {
      [$t] = require_view($me, $id, 'any');
      $client = one('SELECT c.name FROM projects p JOIN clients c ON c.id = p.client_id WHERE p.id = ?', $t['project_id']);
      $out[$id] = ['id' => (int) $t['id'], 'title' => $t['title'], 'stage' => $t['stage'], 'stage_label' => stage_label($t['stage']), 'client' => $client['name'] ?? null];
    } catch (HttpError $e) {
      // The reader cannot see this task: show the number as plain text.
    }
  }
  return $out;
}

function message_out(array $m, array $me): array {
  return [
    'id' => (int) $m['id'],
    'author' => $m['user_id'] ? user_ref(get_user($m['user_id'])) : null,
    'mine' => (int) $m['user_id'] === (int) $me['id'],
    'body' => $m['deleted'] ? '' : $m['body'],
    'deleted' => (bool) $m['deleted'],
    'at' => $m['created_at'],
  ];
}

route('GET', '/messages/conversations', function () {
  $me = auth();
  join_team($me);
  $rows = all('SELECT c.*, m.last_read_id FROM conversations c JOIN conversation_members m ON m.conversation_id = c.id
    WHERE m.user_id = ? ORDER BY (c.kind = \'team\') DESC, COALESCE(c.last_message_at, c.created_at) DESC', $me['id']);
  json_out(array_map(fn ($c) => conversation_out($c, $me, (int) $c['last_read_id']), $rows));
});

route('GET', '/messages/unread', function () {
  $me = auth();
  join_team($me);
  $n = one('SELECT COUNT(*) AS n FROM messages msg JOIN conversation_members m ON m.conversation_id = msg.conversation_id
    WHERE m.user_id = ? AND msg.id > m.last_read_id AND msg.deleted = 0 AND (msg.user_id IS NULL OR msg.user_id != ?)', $me['id'], $me['id']);
  json_out(['unread' => (int) $n['n']]);
});

// Start a conversation. One person: reuses your existing one-to-one chat with them.
route('POST', '/messages/conversations', function () {
  $me = auth();
  $b = body();
  $ids = array_values(array_unique(array_filter(array_map('intval', (array) ($b['people'] ?? [])), fn ($id) => $id && $id !== (int) $me['id'])));
  if (!$ids) bad('Choose at least one person.');
  foreach ($ids as $id) {
    $u = get_user($id);
    if (!$u || !can_message($u)) bad('One of those people cannot receive messages.');
  }
  if (count($ids) === 1) {
    $existing = one("SELECT c.* FROM conversations c
      JOIN conversation_members a ON a.conversation_id = c.id AND a.user_id = ?
      JOIN conversation_members b ON b.conversation_id = c.id AND b.user_id = ?
      WHERE c.kind = 'direct' LIMIT 1", $me['id'], $ids[0]);
    if ($existing) { json_out(conversation_out($existing, $me)); return; }
  }
  $kind = count($ids) === 1 ? 'direct' : 'group';
  $id = tx(function () use ($me, $ids, $kind, $b) {
    $id = run('INSERT INTO conversations (kind, name, created_by, created_at) VALUES (?,?,?,?)', $kind, $kind === 'group' ? str($b['name'] ?? '', 80) : '', $me['id'], now())['id'];
    foreach (array_merge([(int) $me['id']], $ids) as $uid) run('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?,?)', $id, $uid);
    return $id;
  });
  json_out(conversation_out(one('SELECT * FROM conversations WHERE id = ?', $id), $me), 201);
});

route('PATCH', '/messages/conversations/:id', function ($p) {
  $me = auth();
  [$c] = member_row($me, $p['id']);
  if ($c['kind'] !== 'group' || !empty($c['task_id'])) bad('Only group chats can be renamed.');
  run('UPDATE conversations SET name = ? WHERE id = ?', str(body()['name'] ?? '', 80), $c['id']);
  json_out(conversation_out(one('SELECT * FROM conversations WHERE id = ?', $c['id']), $me));
});

route('GET', '/messages/conversations/:id', function ($p) {
  $me = auth();
  [$c, $mem] = member_row($me, $p['id']);
  $after = (int) ($_GET['after'] ?? 0);
  $rows = $after
    ? all('SELECT * FROM messages WHERE conversation_id = ? AND id > ? ORDER BY id LIMIT 500', $c['id'], $after)
    : array_reverse(all('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 300', $c['id']));
  json_out([
    'conversation' => conversation_out($c, $me, (int) $mem['last_read_id']),
    'messages' => array_map(fn ($m) => message_out($m, $me), $rows),
    'tasks' => (object) message_tasks($me, array_column(array_filter($rows, fn ($m) => !$m['deleted']), 'body')),
  ]);
});

route('POST', '/messages/conversations/:id', function ($p) {
  $me = auth();
  [$c] = member_row($me, $p['id']);
  $raw = body()['body'] ?? '';
  $text = is_string($raw) ? trim($raw) : '';
  if ($text === '') bad('Write a message first.');
  if (mb_strlen($text) > MSG_MAX) bad('That message is too long (4,000 characters at most).');
  $prevLast = (int) (one('SELECT MAX(id) AS id FROM messages WHERE conversation_id = ?', $c['id'])['id'] ?? 0);
  $now = now();
  $id = run('INSERT INTO messages (conversation_id, user_id, body, created_at) VALUES (?,?,?,?)', $c['id'], $me['id'], $text, $now)['id'];
  run('UPDATE conversations SET last_message_at = ? WHERE id = ?', $now, $c['id']);
  run('UPDATE conversation_members SET last_read_id = ? WHERE conversation_id = ? AND user_id = ?', $id, $c['id'], $me['id']);
  // One notification per burst: only people who had read everything before this message.
  // The "Everyone" channel shows an unread badge instead, so it never floods the bell.
  // @mentions always notify (even in Everyone, and even mid-conversation), and replace the
  // general notice for that person.
  $snippet = mb_substr(preg_replace('/\s+/', ' ', $text), 0, 90);
  $chatName = conversation_out($c, $me)['name'];
  $members = array_map('intval', array_column(all('SELECT user_id FROM conversation_members WHERE conversation_id = ?', $c['id']), 'user_id'));
  if ($c['kind'] === 'team') $members = array_map('intval', array_column(all("SELECT id FROM users WHERE status = 'active'"), 'id'));
  $mentioned = array_values(array_intersect(mentioned_ids($text, (int) $me['id']), $members));
  foreach ($mentioned as $uid) {
    $u = get_user($uid);
    $in = $c['kind'] === 'direct' ? '' : " in $chatName";
    if ($u && can_message($u)) notify($uid, null, "{$me['name']} mentioned you$in: \"$snippet\"", $me['id']);
  }
  if ($c['kind'] !== 'team') {
    $where = $c['kind'] === 'group' ? ' in ' . $chatName : '';
    foreach (all('SELECT user_id FROM conversation_members WHERE conversation_id = ? AND user_id != ? AND last_read_id >= ?', $c['id'], $me['id'], $prevLast) as $r) {
      if (in_array((int) $r['user_id'], $mentioned, true)) continue;
      notify($r['user_id'], null, "{$me['name']} sent you a message$where: \"$snippet\"", $me['id']);
    }
  }
  $m = one('SELECT * FROM messages WHERE id = ?', $id);
  json_out(['message' => message_out($m, $me), 'tasks' => (object) message_tasks($me, [$text])], 201);
});

route('POST', '/messages/conversations/:id/read', function ($p) {
  $me = auth();
  [$c] = member_row($me, $p['id']);
  $max = (int) (one('SELECT MAX(id) AS id FROM messages WHERE conversation_id = ?', $c['id'])['id'] ?? 0);
  $upTo = min($max, (int) (body()['last_id'] ?? $max));
  run('UPDATE conversation_members SET last_read_id = MAX(last_read_id, ?) WHERE conversation_id = ? AND user_id = ?', $upTo, $c['id'], $me['id']);
  json_out(['ok' => true]);
});

route('DELETE', '/messages/:id', function ($p) {
  $me = auth();
  $m = one('SELECT * FROM messages WHERE id = ?', (int) $p['id']);
  if (!$m) not_found('Message not found.');
  member_row($me, $m['conversation_id']);
  if ((int) $m['user_id'] !== (int) $me['id']) forbid('You can only delete your own messages.');
  run("UPDATE messages SET deleted = 1, body = '' WHERE id = ?", $m['id']);
  json_out(['ok' => true]);
});

// A task's own chat: one per task, for the people working on it (creator, assignee, approvers,
// delivery owner) plus whoever opens it from the task. Found or created on demand, and its
// members are topped up as people join the task. Client recipients are not added.
route('POST', '/messages/task/:id', function ($p) {
  $me = auth();
  [$task, $steps] = require_view($me, $p['id']);
  $ids = array_merge([(int) $me['id'], (int) $task['creator_id'], (int) $task['assignee_id'], (int) $task['delivery_owner_id']],
    array_map(fn ($s) => (int) $s['approver_id'], $steps));
  $ids = array_values(array_unique(array_filter($ids)));
  $id = tx(function () use ($task, $me, $ids) {
    $c = one('SELECT id FROM conversations WHERE task_id = ? ORDER BY id LIMIT 1', $task['id']);
    $id = $c ? (int) $c['id'] : run("INSERT INTO conversations (kind, name, created_by, created_at, task_id) VALUES ('group', '', ?, ?, ?)", $me['id'], now(), $task['id'])['id'];
    foreach ($ids as $uid) {
      $u = get_user($uid);
      if ($u && can_message($u)) run('INSERT OR IGNORE INTO conversation_members (conversation_id, user_id) VALUES (?, ?)', $id, $uid);
    }
    return $id;
  });
  json_out(conversation_out(one('SELECT * FROM conversations WHERE id = ?', $id), $me));
});
