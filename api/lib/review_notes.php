<?php
// Timecoded review notes: separate, tickable notes on a task's versions ("00:12 hold the
// product turn longer"). Anyone who can fully see the task can read, add and tick them;
// only the author can edit or delete their note. Ticking records the latest version, so
// reviewers can see a note was "done in v2".

// "1:02:03", "12:04", "0:12", "12" or "12s" → seconds. Returns null for anything else.
function parse_timecode($v): ?float {
  if ($v === null || $v === '') return null;
  if (is_int($v) || is_float($v)) return $v >= 0 ? (float) $v : null;
  $v = trim((string) $v);
  if (preg_match('/^(\d{1,3})s$/i', $v, $m)) return (float) $m[1];
  if (!preg_match('/^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})(?:[.,](\d{1,3}))?$|^(\d{1,4})$/', $v, $m)) bad('Write the timecode like 0:12 or 1:02:03.');
  if (!empty($m[5])) return (float) $m[5];
  if ((int) $m[3] > 59) bad('Seconds in a timecode go up to 59.');
  return ((int) ($m[1] ?: 0)) * 3600 + ((int) $m[2]) * 60 + (int) $m[3] + (isset($m[4]) && $m[4] !== '' ? (float) ('0.' . $m[4]) : 0);
}

function latest_submission(int $taskId): ?array {
  return one('SELECT id, version FROM submissions WHERE task_id = ? ORDER BY id DESC LIMIT 1', $taskId);
}

function review_note_out(array $n, array $me, array $versions): array {
  $author = $n['author_id'] ? get_user($n['author_id']) : null;
  $by = $n['resolved_by'] ? get_user($n['resolved_by']) : null;
  return [
    'id' => (int) $n['id'],
    'timecode' => $n['timecode'] === null ? null : (float) $n['timecode'],
    'body' => $n['body'],
    'version' => $n['submission_id'] ? ($versions[$n['submission_id']] ?? null) : null,
    'author' => user_ref($author),
    'mine' => (int) $n['author_id'] === (int) $me['id'],
    'resolved' => (bool) $n['resolved'],
    'resolved_by' => user_ref($by),
    'resolved_at' => $n['resolved_at'],
    'resolved_version' => $n['resolved_submission_id'] ? ($versions[$n['resolved_submission_id']] ?? null) : null,
    'created_at' => $n['created_at'],
  ];
}

function review_notes_payload(array $me, array $task): array {
  $versions = [];
  foreach (all('SELECT id, version FROM submissions WHERE task_id = ?', $task['id']) as $s) $versions[$s['id']] = $s['version'];
  $rows = all('SELECT * FROM review_notes WHERE task_id = ? ORDER BY resolved, timecode IS NULL, timecode, id', $task['id']);
  $latest = latest_submission((int) $task['id']);
  return [
    'notes' => array_map(fn ($n) => review_note_out($n, $me, $versions), $rows),
    'current_version' => $latest ? $latest['version'] : null,
    'open' => count(array_filter($rows, fn ($n) => !$n['resolved'])),
  ];
}

function review_note_row(array $me, $id): array {
  $n = one('SELECT * FROM review_notes WHERE id = ?', (int) $id);
  if (!$n) not_found('Note not found.');
  [$task] = require_view($me, $n['task_id']);
  return [$n, $task];
}

route('GET', '/tasks/:id/review-notes', function ($p) {
  $me = auth();
  [$task] = require_view($me, $p['id']);
  json_out(review_notes_payload($me, $task));
});

route('POST', '/tasks/:id/review-notes', function ($p) {
  $me = auth();
  [$task] = require_view($me, $p['id']);
  $b = body();
  $text = str($b['body'] ?? '', 2000);
  if ($text === '') bad('Write the note first.');
  $tc = parse_timecode($b['timecode'] ?? null);
  $latest = latest_submission((int) $task['id']);
  // Tell the person doing the work, once per batch: only if this reviewer hasn't added a
  // note on this task in the last 15 minutes.
  $recent = one('SELECT id FROM review_notes WHERE task_id = ? AND author_id = ? AND created_at > ? LIMIT 1',
    $task['id'], $me['id'], gmdate('Y-m-d\TH:i:s', time() - 900));
  run('INSERT INTO review_notes (task_id, submission_id, author_id, timecode, body, created_at) VALUES (?,?,?,?,?,?)',
    $task['id'], $latest['id'] ?? null, $me['id'], $tc, $text, now());
  $workerId = $task['assignee_id'] ?: ($latest ? one('SELECT submitted_by FROM submissions WHERE id = ?', $latest['id'])['submitted_by'] : null);
  if (!$recent && $workerId) notify((int) $workerId, (int) $task['id'], "{$me['name']} added review notes on \"{$task['title']}\"" . ($latest ? " ({$latest['version']})" : ''), $me['id']);
  touch_task((int) $task['id']);
  flush_changes();
  json_out(review_notes_payload($me, $task), 201);
});

route('PATCH', '/review-notes/:id', function ($p) {
  $me = auth();
  [$n, $task] = review_note_row($me, $p['id']);
  $b = body();
  if (array_key_exists('body', $b) || array_key_exists('timecode', $b)) {
    if ((int) $n['author_id'] !== (int) $me['id']) forbid('Only the person who wrote this note can edit it.');
    if (array_key_exists('body', $b)) {
      $text = str($b['body'], 2000);
      if ($text === '') bad('A note cannot be empty.');
      run('UPDATE review_notes SET body = ? WHERE id = ?', $text, $n['id']);
    }
    if (array_key_exists('timecode', $b)) run('UPDATE review_notes SET timecode = ? WHERE id = ?', parse_timecode($b['timecode']), $n['id']);
  }
  if (array_key_exists('resolved', $b)) {
    $done = (bool) $b['resolved'];
    $latest = latest_submission((int) $task['id']);
    if ($done && !$n['resolved']) {
      run('UPDATE review_notes SET resolved = 1, resolved_by = ?, resolved_at = ?, resolved_submission_id = ? WHERE id = ?', $me['id'], now(), $latest['id'] ?? null, $n['id']);
      // When the last open note is ticked, tell everyone who wrote notes on this task.
      if (!one('SELECT id FROM review_notes WHERE task_id = ? AND resolved = 0 LIMIT 1', $task['id'])) {
        $count = (int) one('SELECT COUNT(*) AS n FROM review_notes WHERE task_id = ?', $task['id'])['n'];
        foreach (all('SELECT DISTINCT author_id FROM review_notes WHERE task_id = ? AND author_id IS NOT NULL', $task['id']) as $a) {
          notify((int) $a['author_id'], (int) $task['id'], "All $count review notes on \"{$task['title']}\" are done" . ($latest ? " (latest: {$latest['version']})" : ''), $me['id']);
        }
      }
    } elseif (!$done && $n['resolved']) {
      run('UPDATE review_notes SET resolved = 0, resolved_by = NULL, resolved_at = NULL, resolved_submission_id = NULL WHERE id = ?', $n['id']);
    }
  }
  flush_changes();
  json_out(review_notes_payload($me, $task));
});

route('DELETE', '/review-notes/:id', function ($p) {
  $me = auth();
  [$n, $task] = review_note_row($me, $p['id']);
  if ((int) $n['author_id'] !== (int) $me['id']) forbid('Only the person who wrote this note can delete it.');
  run('DELETE FROM review_notes WHERE id = ?', $n['id']);
  flush_changes();
  json_out(review_notes_payload($me, $task));
});
