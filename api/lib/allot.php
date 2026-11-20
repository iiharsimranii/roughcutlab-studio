<?php
// Assign work: the queue of tasks nobody is assigned to yet, each person's current workload, and
// "allot" to hand the tasks out, either all to one chosen person or evenly (each task goes to the
// person with the fewest open tasks). For anyone who may create and assign tasks (for example a
// Head Assigner). Assignments use the same rules as editing a task: the person must be able to
// submit versions and have access to the project.

// Open tasks (and overdue ones) per person, counting everyone on a task.
function allot_load(): array {
  $today = (new DateTimeImmutable('now', reminder_tz()))->format('Y-m-d');
  $load = [];
  foreach (all("SELECT assignee_id, co_assignees, due_date FROM tasks WHERE stage != 'delivered'") as $t) {
    foreach (assignee_ids($t) as $id) {
      $load[$id] = $load[$id] ?? ['open' => 0, 'overdue' => 0];
      $load[$id]['open']++;
      if ($t['due_date'] && $t['due_date'] < $today) $load[$id]['overdue']++;
    }
  }
  return $load;
}

function allot_people(): array {
  $load = allot_load();
  $out = [];
  foreach (all("SELECT * FROM users WHERE status = 'active' ORDER BY name") as $row) {
    $u = row_to_user($row);
    if ($u['is_demo'] && !demo_mode()) continue;
    if (!in_array('assets.submit', $u['permissions'], true)) continue;
    $out[] = ['id' => (int) $u['id'], 'name' => $u['name'], 'title' => $u['title'], 'color' => $u['color'],
      'project_access' => $u['project_access'],
      'open' => $load[(int) $u['id']]['open'] ?? 0, 'overdue' => $load[(int) $u['id']]['overdue'] ?? 0];
  }
  return $out;
}

route('GET', '/allot/overview', function () {
  $me = need('tasks.create');
  $blank = blank_project_id();
  $ctx = task_context();
  $tasks = [];
  foreach (all("SELECT * FROM tasks WHERE assignee_id IS NULL AND stage != 'delivered' ORDER BY due_date IS NULL, due_date, id") as $t) {
    if (view_level($me, $t, $ctx['steps'][$t['id']] ?? []) !== 'full') continue;
    $p = $ctx['projects'][$t['project_id']] ?? null;
    $tasks[] = ['id' => (int) $t['id'], 'title' => $t['title'], 'stage' => $t['stage'], 'priority' => $t['priority'], 'due_date' => $t['due_date'],
      'project_id' => (int) $t['project_id'], 'format' => (string) ($t['format'] ?? ''), 'platform' => (string) ($t['platform'] ?? ''),
      'client' => (int) $t['project_id'] === $blank || !$p ? null : $p['client_name'], 'project' => (int) $t['project_id'] === $blank || !$p ? null : $p['name']];
  }
  json_out(['tasks' => $tasks, 'people' => allot_people(), 'today' => (new DateTimeImmutable('now', reminder_tz()))->format('Y-m-d')]);
});

// { task_ids: [..], to: <person id> }  all of them to one person
// { task_ids: [..], pool: [<person ids>] }  evenly: each to the person with the lightest workload
route('POST', '/allot', function () {
  $me = need('tasks.create');
  $b = body();
  $ids = array_values(array_unique(array_filter(array_map('intval', (array) ($b['task_ids'] ?? [])))));
  if (!$ids) bad('Choose at least one task.');
  if (count($ids) > 500) bad('Allot at most 500 tasks at a time.');
  $to = opt_id($b['to'] ?? null);
  $pool = array_map('intval', (array) ($b['pool'] ?? []));
  $people = array_column(allot_people(), null, 'id');
  $load = array_map(fn ($p) => $p['open'], $people);
  $users = [];
  foreach ($people as $pid => $_) $users[$pid] = get_user($pid);

  $assigned = []; $skipped = []; $by = [];
  tx(function () use ($ids, $me, $to, $pool, $people, &$load, $users, &$assigned, &$skipped, &$by) {
    foreach ($ids as $tid) {
      $task = one('SELECT * FROM tasks WHERE id = ?', $tid);
      if (!$task) { $skipped[] = ['id' => $tid, 'reason' => 'Task not found']; continue; }
      if (view_level($me, $task, load_steps($tid)) !== 'full') { $skipped[] = ['id' => $tid, 'reason' => 'Task not found']; continue; }
      if ($task['stage'] === 'delivered') { $skipped[] = ['id' => $tid, 'reason' => 'Already delivered']; continue; }
      if ($task['assignee_id']) { $skipped[] = ['id' => $tid, 'reason' => 'Already assigned']; continue; }
      $pid = (int) $task['project_id'];
      if ($to) {
        $who = check_person($to, $pid, 'Assignee', 'assets.submit');
      } else {
        $cands = array_values(array_filter($users, fn ($u) => $u && (!$pool || in_array((int) $u['id'], $pool, true)) && has_project_access($u, $pid)));
        if (!$cands) { $skipped[] = ['id' => $tid, 'reason' => 'Nobody available with access to this project']; continue; }
        usort($cands, fn ($a, $c) => ($load[$a['id']] ?? 0) <=> ($load[$c['id']] ?? 0) ?: $a['id'] <=> $c['id']);
        $who = $cands[0];
      }
      $stage = $task['stage'] === 'backlog' ? 'planned' : $task['stage'];
      run('UPDATE tasks SET assignee_id = ?, co_assignees = NULL, stage = ?, updated_at = ?' . ($stage !== $task['stage'] ? ', stage_entered_at = ?' : '') . ' WHERE id = ?',
        ...($stage !== $task['stage'] ? [$who['id'], $stage, now(), now(), $tid] : [$who['id'], $stage, now(), $tid]));
      log_activity($tid, $me['id'], 'edited', $to ? "Assigned to {$who['name']}" : "Allotted to {$who['name']} (lightest workload)");
      $load[$who['id']] = ($load[$who['id']] ?? 0) + 1;
      $assigned[] = $tid;
      $by[$who['id']] = ['id' => (int) $who['id'], 'name' => $who['name'], 'n' => ($by[$who['id']]['n'] ?? 0) + 1, 'titles' => array_merge($by[$who['id']]['titles'] ?? [], [$task['title']])];
    }
    // One notice per person for the whole batch.
    foreach ($by as $uid => $x) {
      $n = $x['n'];
      notify($uid, null, $n === 1 ? "{$me['name']} assigned you \"{$x['titles'][0]}\"" : "{$me['name']} assigned you $n tasks", $me['id']);
    }
  });
  flush_changes();
  json_out(['assigned' => count($assigned), 'skipped' => $skipped, 'by_person' => array_values(array_map(fn ($x) => ['id' => $x['id'], 'name' => $x['name'], 'n' => $x['n']], $by))]);
});
