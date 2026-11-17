<?php
// Notes: a personal notebook for everyone in the studio. A note is private to its author
// unless they share it with the team; shared notes can be read by everyone but only edited
// by their author. A note can be linked to a task (RCL-12) the author is allowed to see.

function note_out(array $n, array $me): array {
  $task = null;
  if ($n['task_id']) {
    try {
      [$t] = require_view($me, (int) $n['task_id']);
      $task = ['id' => (int) $t['id'], 'title' => $t['title']];
    } catch (HttpError $e) {
      $task = null;   // the viewer cannot see that task
    }
  }
  $author = one('SELECT id, name, color FROM users WHERE id = ?', $n['user_id']);
  return [
    'id' => (int) $n['id'],
    'title' => $n['title'],
    'body' => $n['body'],
    'shared' => (bool) $n['shared'],
    'pinned' => (bool) $n['pinned'],
    'mine' => (int) $n['user_id'] === (int) $me['id'],
    'author' => $author ? ['id' => (int) $author['id'], 'name' => $author['name'], 'color' => $author['color']] : null,
    'task' => $task,
    'created_at' => $n['created_at'],
    'updated_at' => $n['updated_at'],
  ];
}

function own_note(array $me, $id): array {
  $n = one('SELECT * FROM notes WHERE id = ?', (int) $id);
  if (!$n || ((int) $n['user_id'] !== (int) $me['id'] && !$n['shared'])) not_found('Note not found.');
  if ((int) $n['user_id'] !== (int) $me['id']) forbid('Only the author can change this note.');
  return $n;
}

function note_task_id(array $me, $value): ?int {
  if ($value === null || $value === '' || $value === 0) return null;
  $id = (int) preg_replace('/\D+/', '', (string) $value);   // accepts 12, "12" or "RCL-12"
  if (!$id) bad('Enter a task number like RCL-12.');
  try { require_view($me, $id); } catch (HttpError $e) { bad("There is no task RCL-$id you can see."); }
  return $id;
}

route('GET', '/notes', function () {
  $me = auth();
  $rows = all('SELECT * FROM notes WHERE user_id = ? OR shared = 1 ORDER BY pinned DESC, updated_at DESC LIMIT 500', $me['id']);
  json_out(array_map(fn ($n) => note_out($n, $me), $rows));
});

route('POST', '/notes', function () {
  $me = auth();
  $b = body();
  $now = now();
  $id = run('INSERT INTO notes (user_id, task_id, title, body, shared, pinned, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)',
    $me['id'], note_task_id($me, $b['task'] ?? null), str($b['title'] ?? '', 200), str($b['body'] ?? '', 100000),
    !empty($b['shared']) ? 1 : 0, !empty($b['pinned']) ? 1 : 0, $now, $now)['id'];
  json_out(note_out(one('SELECT * FROM notes WHERE id = ?', $id), $me), 201);
});

route('PATCH', '/notes/:id', function ($p) {
  $me = auth();
  $n = own_note($me, $p['id']);
  $b = body();
  $set = [];
  $vals = [];
  if (array_key_exists('title', $b)) { $set[] = 'title = ?'; $vals[] = str($b['title'], 200); }
  if (array_key_exists('body', $b)) {
    // Keep line breaks and leading spaces in the body (str() would trim them).
    $set[] = 'body = ?'; $vals[] = is_string($b['body']) ? mb_substr($b['body'], 0, 100000) : '';
  }
  if (array_key_exists('shared', $b)) { $set[] = 'shared = ?'; $vals[] = $b['shared'] ? 1 : 0; }
  if (array_key_exists('pinned', $b)) { $set[] = 'pinned = ?'; $vals[] = $b['pinned'] ? 1 : 0; }
  if (array_key_exists('task', $b)) { $set[] = 'task_id = ?'; $vals[] = note_task_id($me, $b['task']); }
  if ($set) {
    $set[] = 'updated_at = ?'; $vals[] = now();
    $vals[] = $n['id'];
    run('UPDATE notes SET ' . implode(', ', $set) . ' WHERE id = ?', ...$vals);
  }
  json_out(note_out(one('SELECT * FROM notes WHERE id = ?', $n['id']), $me));
});

route('DELETE', '/notes/:id', function ($p) {
  $me = auth();
  $n = own_note($me, $p['id']);
  run('DELETE FROM notes WHERE id = ?', $n['id']);
  json_out(['ok' => true]);
});
