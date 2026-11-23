<?php
// Automatic routing by kind of work.
//   Video work (Reel, Short, Long video, anything with "video"/"reel"/"short" in its format):
//     every approval step is Pravesh's.
//   Every other kind of work with a format (Static post, Carousel, Graphic, Poll, Text post…):
//     every approval step is Anurag Datta's, and Anurag is also put on the task as an assignee.
// Applied when a task is created or imported, when its format changes, and once to the open tasks
// already on the board. People are found by name (first name Pravesh / "Anurag Datta"), so a
// teammate who is not there simply means nothing is routed. Tasks with no format are left alone.

function routing_kind(?string $format): ?string {
  $f = mb_strtolower(trim((string) $format));
  if ($f === '') return null;
  if (preg_match('/reel|video|short|film|clip|youtube/', $f)) return 'video';
  return 'design';
}

function routing_people(): array {
  static $cache = null;
  if ($cache !== null) return $cache;
  $cache = ['video' => null, 'design' => null];
  foreach (all("SELECT * FROM users WHERE status = 'active' ORDER BY id") as $row) {
    $u = row_to_user($row);
    if ($u['is_demo'] && !demo_mode()) continue;
    $n = mb_strtolower(trim((string) $u['name']));
    if ($cache['video'] === null && str_starts_with($n, 'pravesh')) $cache['video'] = $u;
    if ($cache['design'] === null && str_starts_with($n, 'anurag datta')) $cache['design'] = $u;
  }
  return $cache;
}

// Returns true when something on the task changed.
function routing_apply(int $taskId, ?string $format, array $actor): bool {
  $kind = routing_kind($format);
  if (!$kind) return false;
  $person = routing_people()[$kind];
  if (!$person) return false;
  $task = one('SELECT * FROM tasks WHERE id = ?', $taskId);
  if (!$task || $task['stage'] === 'delivered') return false;
  if (!has_project_access($person, $task['project_id']) || !in_array('review.approve', $person['permissions'], true)) return false;
  $changed = [];
  // approvers: every step is theirs (a task with no steps gets one)
  $steps = load_steps($taskId);
  if (!$steps) {
    run('INSERT INTO approval_steps (task_id, position, label, approver_id, co_approvers) VALUES (?,?,?,?,NULL)', $taskId, 0, 'Approval', $person['id']);
    $changed[] = "approval by {$person['name']}";
  } else {
    $already = count($steps) === 1 && (int) $steps[0]['approver_id'] === (int) $person['id'] && count(step_approver_ids($steps[0])) === 1;
    if (!$already) {
      // Every step would be the same person, so one step is enough (they would only be approving twice).
      run('DELETE FROM approval_steps WHERE task_id = ?', $taskId);
      run('INSERT INTO approval_steps (task_id, position, label, approver_id, co_approvers) VALUES (?,?,?,?,NULL)', $taskId, 0, $steps[0]['label'] ?: 'Approval', $person['id']);
      run('UPDATE submissions SET current_step = 0 WHERE task_id = ? AND current_step > 0', $taskId);
      $changed[] = "approver to {$person['name']}" . (count($steps) > 1 ? ' (one approval step)' : '');
    }
  }
  // design work: the person is also an assignee
  if ($kind === 'design' && in_array('assets.submit', $person['permissions'], true)) {
    $ids = assignee_ids($task);
    if (!in_array((int) $person['id'], $ids, true)) {
      if (!$ids) run('UPDATE tasks SET assignee_id = ? WHERE id = ?', $person['id'], $taskId);
      else { $co = id_list($task['co_assignees'] ?? null); $co[] = (int) $person['id']; run('UPDATE tasks SET co_assignees = ? WHERE id = ?', json_encode(array_values($co)), $taskId); }
      $changed[] = "{$person['name']} added as assignee";
      notify($person['id'], $taskId, "You were added to \"{$task['title']}\" ({$format})", $actor['id'] ?? null);
    }
  }
  if (!$changed) return false;
  touch_task($taskId);
  log_activity($taskId, $actor['id'], 'steps', 'Automatic routing for ' . ($kind === 'video' ? 'video' : 'design') . ' work: ' . implode(', ', $changed));
  return true;
}

// Runs once, the first time somebody signs in after this was added: routes the open tasks already on the board.
function routing_backfill_once(array $actor): void {
  $done = one("SELECT value FROM settings WHERE key = 'routing_backfill_v1'");
  if ($done) return;
  tx(function () use ($actor) {
    foreach (all("SELECT id, format FROM tasks WHERE stage != 'delivered' AND format IS NOT NULL AND format != ''") as $t) routing_apply((int) $t['id'], $t['format'], $actor);
    run("INSERT OR REPLACE INTO settings (key, value) VALUES ('routing_backfill_v1', ?)", now());
  });
  flush_changes();
}
