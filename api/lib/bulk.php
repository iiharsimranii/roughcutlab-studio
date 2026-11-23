<?php
// Bulk actions: pick tasks by deadline range (plus stage, client, project, search) and delete them,
// approve them or send them back ("not approved") in one go. For people with the
// "Bulk delete and decide tasks" permission (administrators, and whoever they give it to).

function bulk_filter_tasks(array $me, array $q): array {
  $where = ['1=1']; $args = [];
  $from = (string) ($q['from'] ?? ''); $to = (string) ($q['to'] ?? '');
  if ($from !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $from)) { $where[] = 'due_date >= ?'; $args[] = $from; }
  if ($to !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) { $where[] = 'due_date <= ?'; $args[] = $to; }
  if (($q['no_deadline'] ?? '') === '1') $where[] = 'due_date IS NULL';
  $stage = (string) ($q['stage'] ?? '');
  if ($stage !== '' && in_array($stage, stage_keys(), true)) { $where[] = 'stage = ?'; $args[] = $stage; }
  $sql = 'SELECT * FROM tasks WHERE ' . implode(' AND ', $where) . ' ORDER BY due_date IS NULL, due_date, id LIMIT 3000';
  $rows = all($sql, ...$args);
  $ctx = task_context();
  $blank = blank_project_id();
  $users = user_map();
  $out = [];
  foreach ($rows as $t) {
    if (view_level($me, $t, $ctx['steps'][$t['id']] ?? []) !== 'full') continue;
    $p = $ctx['projects'][$t['project_id']] ?? null;
    $sub = current_submission((int) $t['id']);
    $names = array_values(array_filter(array_map(fn ($i) => $users[$i]['name'] ?? null, assignee_ids($t))));
    $out[] = ['id' => (int) $t['id'], 'title' => $t['title'], 'stage' => $t['stage'], 'stage_label' => stage_label($t['stage']), 'priority' => $t['priority'],
      'due_date' => $t['due_date'], 'project_id' => (int) $t['project_id'], 'format' => (string) ($t['format'] ?? ''), 'platform' => (string) ($t['platform'] ?? ''),
      'client' => (int) $t['project_id'] === $blank || !$p ? null : $p['client_name'], 'project' => (int) $t['project_id'] === $blank || !$p ? null : $p['name'],
      'assignees' => $names, 'awaiting' => $sub && $sub['status'] === 'in_review'];
  }
  return $out;
}

route('GET', '/bulk/tasks', function () {
  $me = need('tasks.bulk');
  $tasks = bulk_filter_tasks($me, $_GET);
  json_out(['tasks' => $tasks, 'stages' => STAGES, 'today' => (new DateTimeImmutable('now', reminder_tz()))->format('Y-m-d')]);
});

function bulk_ids(array $b): array {
  $ids = array_values(array_unique(array_filter(array_map('intval', (array) ($b['task_ids'] ?? [])))));
  if (!$ids) bad('Choose at least one task.');
  if (count($ids) > 1500) bad('Choose at most 1500 tasks at a time.');
  return $ids;
}

// { task_ids: [..], confirm: "DELETE" }
route('POST', '/bulk/delete', function () {
  $me = need('tasks.bulk');
  $b = body();
  if (trim((string) ($b['confirm'] ?? '')) !== 'DELETE') bad('Type DELETE to confirm.');
  $ids = bulk_ids($b);
  $ctx = task_context($ids);
  $ok = [];
  foreach ($ids as $id) {
    $t = one('SELECT * FROM tasks WHERE id = ?', $id);
    if ($t && view_level($me, $t, $ctx['steps'][$id] ?? []) === 'full') $ok[] = $id;
  }
  if ($ok) tx(function () use ($ok) { run('DELETE FROM tasks WHERE id IN (' . implode(',', array_map('intval', $ok)) . ')'); });
  flush_changes();
  json_out(['ok' => true, 'deleted' => count($ok), 'skipped' => count($ids) - count($ok)]);
});

// { task_ids: [..], decision: "approved" | "changes_requested", feedback: "..." }
// Acts on the version that is waiting for approval. Approving finishes every approval step at once
// (the task becomes Ready to Deliver); "changes_requested" sends it back with the feedback.
route('POST', '/bulk/decide', function () {
  $me = need('tasks.bulk');
  $b = body();
  $decision = (string) ($b['decision'] ?? '');
  if (!in_array($decision, ['approved', 'changes_requested'], true)) bad('Choose Approve or Not approved.');
  $feedback = str($b['feedback'] ?? '', 4000);
  if ($decision === 'changes_requested' && !$feedback) bad('Add feedback so the team knows what to change.');
  $ids = bulk_ids($b);
  $done = 0; $skipped = [];
  foreach ($ids as $id) {
    $task = one('SELECT * FROM tasks WHERE id = ?', $id);
    if (!$task) { $skipped[] = ['id' => $id, 'reason' => 'Task not found']; continue; }
    $ctx = task_context([$id]);
    $steps = $ctx['steps'][$id] ?? [];
    if (view_level($me, $task, $steps) !== 'full') { $skipped[] = ['id' => $id, 'reason' => 'No access']; continue; }
    $sub = current_submission($id);
    if (!$sub || $sub['status'] !== 'in_review') { $skipped[] = ['id' => $id, 'reason' => 'Not waiting for approval']; continue; }
    $step = $steps[$sub['current_step']] ?? null;
    tx(function () use ($task, $sub, $step, $me, $decision, $feedback) {
      $t = now();
      $label = ($step['label'] ?? 'Review') . ' (bulk, by ' . $me['name'] . ')';
      run('INSERT INTO reviews (submission_id, step_position, step_label, reviewer_id, decision, feedback, created_at) VALUES (?,?,?,?,?,?,?)', $sub['id'], $step['position'] ?? 0, $label, $me['id'], $decision, $feedback, $t);
      $submitter = get_user($sub['submitted_by']);
      if ($decision === 'approved') {
        run("UPDATE submissions SET status = 'approved' WHERE id = ?", $sub['id']);
        run("UPDATE tasks SET stage = 'ready_to_deliver', sort_order = ?, updated_at = ?, stage_entered_at = ? WHERE id = ?", now_ms(), $t, $t, $task['id']);
        log_activity($task['id'], $me['id'], 'approved', "Approved {$sub['version']} in bulk by {$me['name']}. All approvals complete; ready to deliver");
        $owner = get_user($task['delivery_owner_id']);
        if ($owner) notify($owner['id'], $task['id'], "\"{$task['title']}\" {$sub['version']} is approved and ready for you to deliver", $me['id']);
        if ($submitter) notify($submitter['id'], $task['id'], "{$me['name']} approved {$sub['version']} of \"{$task['title']}\"", $me['id']);
      } else {
        run("UPDATE submissions SET status = 'changes_requested' WHERE id = ?", $sub['id']);
        run("UPDATE tasks SET stage = 'changes_requested', sort_order = ?, updated_at = ?, stage_entered_at = ? WHERE id = ?", now_ms(), $t, $t, $task['id']);
        log_activity($task['id'], $me['id'], 'changes', "Not approved in bulk by {$me['name']} ({$sub['version']}): $feedback");
        foreach (assignee_ids($task) ?: ($submitter ? [(int) $submitter['id']] : []) as $aid) notify($aid, $task['id'], "{$me['name']} did not approve {$sub['version']} of \"{$task['title']}\": $feedback", $me['id']);
      }
    });
    $done++;
  }
  flush_changes();
  json_out(['ok' => true, 'done' => $done, 'skipped' => $skipped]);
});
