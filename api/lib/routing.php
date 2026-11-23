<?php
// Automatic approval routing by kind of work.
//   Video work (Reel, Short, Long video, "video"/"reel"/"short" in its format): Pravesh approves.
//   Insight pieces (the word "insight" in the title, format or the first line of the brief) and
//   anything else that is not a creative (format Other): Harsimran approves.
//   Creatives (Static: static posts, carousels, graphics): Anurag Datta approves.
// Every approval step becomes that person's. Nobody is assigned automatically; Pravesh and Anurag
// hand the work out from the Assign work page. Applied when a task is created or imported, when its
// format changes, and once to the open tasks already on the board. People are found by name, so a
// teammate who is not there means nothing is routed. Tasks with no format are left alone.

// Only three kinds of format: Video (reels, shorts, long videos), Static (static posts, carousels,
// insights, graphics…) and Other (everything else with a format). Blank stays blank.
function format_group(?string $format): ?string {
  $f = mb_strtolower(trim((string) $format));
  if ($f === '') return null;
  if (preg_match('/reel|video|short|film|clip|youtube|long.?form/', $f)) return 'Video';
  if (preg_match('/static|carousel|insight|graphic|poster|banner|card|infographic|image|thumbnail|design/', $f)) return 'Static';
  return 'Other';
}
// 'video' | 'design' | 'owner' (Harsimran) | null
function routing_kind(array $task): ?string {
  $g = format_group($task['format'] ?? '');
  if ($g === null) return 'owner';   // no format: Harsimran
  if ($g === 'Video') return 'video';
  $first = explode("\n", (string) ($task['brief'] ?? ''))[0];
  if (preg_match('/insight/i', ($task['title'] ?? '') . ' ' . ($task['format'] ?? '') . ' ' . $first)) return 'owner';
  return $g === 'Static' ? 'design' : 'owner';
}

function routing_people(): array {
  static $cache = null;
  if ($cache !== null) return $cache;
  $cache = ['video' => null, 'design' => null, 'owner' => null];
  foreach (all("SELECT * FROM users WHERE status = 'active' ORDER BY id") as $row) {
    $u = row_to_user($row);
    if ($u['is_demo'] && !demo_mode()) continue;
    $n = mb_strtolower(trim((string) $u['name']));
    if ($cache['video'] === null && str_starts_with($n, 'pravesh')) $cache['video'] = $u;
    if ($cache['design'] === null && str_starts_with($n, 'anurag datta')) $cache['design'] = $u;
    if ($cache['owner'] === null && str_starts_with($n, 'harsimran')) $cache['owner'] = $u;
  }
  return $cache;
}

// Returns true when something on the task changed.
function routing_apply(int $taskId, ?string $format, array $actor): bool {
  $task = one('SELECT * FROM tasks WHERE id = ?', $taskId);
  if (!$task || $task['stage'] === 'delivered') return false;
  $kind = routing_kind($task);
  if (!$kind) return false;
  $person = routing_people()[$kind];
  if (!$person) return false;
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
  if (!$changed) return false;
  touch_task($taskId);
  log_activity($taskId, $actor['id'], 'steps', 'Automatic routing for ' . ['video' => 'video', 'design' => 'creative', 'owner' => 'insight / other'][$kind] . ' work: ' . implode(', ', $changed));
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

// Once: the three format groups for every existing task, take Anurag back off the tasks the first routing
// put him on as an assignee (leaving them unassigned for the Assign work page), and re-route approvers.
function routing_cleanup_once(array $actor): void {
  if (one("SELECT value FROM settings WHERE key = 'routing_cleanup_v2'")) return;
  tx(function () use ($actor) {
    foreach (all("SELECT id, format FROM tasks WHERE format IS NOT NULL AND format != ''") as $t) {
      $g = format_group($t['format']);
      if ($g !== $t['format']) run('UPDATE tasks SET format = ? WHERE id = ?', $g, $t['id']);
    }
    $anurag = routing_people()['design'];
    if ($anurag) {
      $marked = all("SELECT DISTINCT task_id FROM activity WHERE kind = 'steps' AND message LIKE '%Anurag Datta added as assignee%'");
      foreach ($marked as $m) {
        $task = one('SELECT * FROM tasks WHERE id = ?', (int) $m['task_id']);
        if (!$task) continue;
        $co = array_values(array_diff(id_list($task['co_assignees'] ?? null), [(int) $anurag['id']]));
        $lead = (int) $task['assignee_id'] === (int) $anurag['id'] ? ($co ? array_shift($co) : null) : $task['assignee_id'];
        if ($lead === $task['assignee_id'] && count($co) === count(id_list($task['co_assignees'] ?? null))) continue;
        run('UPDATE tasks SET assignee_id = ?, co_assignees = ?, updated_at = ? WHERE id = ?', $lead, $co ? json_encode($co) : null, now(), $task['id']);
        log_activity((int) $task['id'], $actor['id'], 'edited', 'Anurag Datta taken off the assignees (assigning is done from the Assign work page)');
      }
    }
    foreach (all("SELECT id, format FROM tasks WHERE stage != 'delivered' AND format IS NOT NULL AND format != ''") as $t) routing_apply((int) $t['id'], $t['format'], $actor);
    run("INSERT OR REPLACE INTO settings (key, value) VALUES ('routing_cleanup_v2', ?)", now());
  });
  flush_changes();
}

// Once: Harsimran comes off every open task as an assignee (tasks he was alone on become unassigned, ready for
// the Assign work page), and the approvers are routed again with the rules above.
function routing_cleanup_v3_once(array $actor): void {
  if (one("SELECT value FROM settings WHERE key = 'routing_cleanup_v3'")) return;
  tx(function () use ($actor) {
    $h = routing_people()['owner'];
    if ($h) {
      foreach (all("SELECT * FROM tasks WHERE stage != 'delivered'") as $task) {
        $ids = assignee_ids($task);
        if (!in_array((int) $h['id'], $ids, true)) continue;
        $rest = array_values(array_diff($ids, [(int) $h['id']]));
        $lead = $rest ? array_shift($rest) : null;
        run('UPDATE tasks SET assignee_id = ?, co_assignees = ?, updated_at = ? WHERE id = ?', $lead, $rest ? json_encode($rest) : null, now(), $task['id']);
        log_activity((int) $task['id'], $actor['id'], 'edited', 'Harsimran taken off the assignees (assigning is done from the Assign work page)');
      }
    }
    foreach (all("SELECT id, format FROM tasks WHERE stage != 'delivered' AND format IS NOT NULL AND format != ''") as $t) routing_apply((int) $t['id'], $t['format'], $actor);
    run("INSERT OR REPLACE INTO settings (key, value) VALUES ('routing_cleanup_v3', ?)", now());
  });
  flush_changes();
}

// Once: tasks with no format are Harsimran's to approve as well (Pravesh and Anurag can still allot them).
function routing_cleanup_v4_once(array $actor): void {
  if (one("SELECT value FROM settings WHERE key = 'routing_cleanup_v4'")) return;
  tx(function () use ($actor) {
    foreach (all("SELECT id, format FROM tasks WHERE stage != 'delivered' AND (format IS NULL OR format = '')") as $t) routing_apply((int) $t['id'], '', $actor);
    run("INSERT OR REPLACE INTO settings (key, value) VALUES ('routing_cleanup_v4', ?)", now());
  });
  flush_changes();
}
