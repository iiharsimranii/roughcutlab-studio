<?php
// Content calendar import. The browser reads the Excel/CSV file and sends plain rows; this
// checks every row against the studio's own rules (clients, projects, who may be assigned,
// approvers, delivery owner), fills in blanks (auto-allotting the assignee to the person with
// the lightest workload) and, when asked, creates the tasks. A dry run ("commit": false)
// returns exactly what a real run would do, so the preview always matches the result.

const IMPORT_MAX_ROWS = 500;

function imp_norm(string $s): string { return mb_strtolower(preg_replace('/\s+/u', ' ', trim($s))); }

function imp_first(array $u): string { return imp_norm(explode(' ', trim($u['name']))[0]); }

// "Rohan Mehta", "rohan" (if only one Rohan) or an email address → person.
function imp_find_person(string $text, array $people): ?array {
  $q = imp_norm($text);
  if ($q === '') return null;
  foreach ($people as $u) if (imp_norm($u['name']) === $q || mb_strtolower($u['email']) === $q) return $u;
  $firsts = array_values(array_filter($people, fn ($u) => imp_first($u) === $q));
  if (count($firsts) === 1) return $firsts[0];
  $starts = array_values(array_filter($people, fn ($u) => str_starts_with(imp_norm($u['name']), $q)));
  return count($starts) === 1 ? $starts[0] : null;
}

function imp_priority(string $v, ?string &$warn): string {
  $q = imp_norm($v);
  if ($q === '') return 'medium';
  $map = ['urgent' => 'urgent', 'asap' => 'urgent', 'critical' => 'urgent', 'p0' => 'urgent', 'p1' => 'urgent',
    'high' => 'high', 'important' => 'high', 'p2' => 'high',
    'medium' => 'medium', 'normal' => 'medium', 'med' => 'medium', 'p3' => 'medium',
    'low' => 'low', 'p4' => 'low', 'minor' => 'low'];
  if (isset($map[$q])) return $map[$q];
  $warn = "Priority \"$v\" not recognised, using Medium";
  return 'medium';
}

function import_setup_data(array $me): array {
  $load = [];
  foreach (all("SELECT assignee_id AS id, COUNT(*) AS n FROM tasks WHERE assignee_id IS NOT NULL AND stage != 'delivered' GROUP BY assignee_id") as $r) $load[(int) $r['id']] = (int) $r['n'];
  $people = [];
  foreach (all("SELECT * FROM users WHERE status = 'active' ORDER BY name") as $r) {
    $u = row_to_user($r);
    if ($u['is_demo'] && !demo_mode()) continue;
    $people[] = [
      'id' => (int) $u['id'], 'name' => $u['name'], 'title' => $u['title'], 'color' => $u['color'],
      'can_submit' => in_array('assets.submit', $u['permissions'], true),
      'can_approve' => in_array('review.approve', $u['permissions'], true),
      'can_deliver' => in_array('delivery.record', $u['permissions'], true),
      'open_tasks' => $load[(int) $u['id']] ?? 0,
    ];
  }
  return [
    'people' => $people,
    'clients' => array_column(all('SELECT name FROM clients ORDER BY name'), 'name'),
    'can_create_clients' => can($me, 'users.manage'),
    'can_assign' => can($me, 'tasks.assign'),
    'me' => (int) $me['id'],
    'me_can_deliver' => can($me, 'delivery.record'),
    'max_rows' => IMPORT_MAX_ROWS,
  ];
}

// Works out what each row would become. Does not write anything.
function import_plan(array $me, array $rows, array $opts): array {
  $createMissing = !empty($opts['create_missing']) && can($me, 'users.manage');
  $canAssign = can($me, 'tasks.assign');   // choosing who does the work is its own permission
  $autoAssign = !empty($opts['auto_assign']) && $canAssign;
  $skipDupes = !array_key_exists('skip_duplicates', $opts) || !empty($opts['skip_duplicates']);
  $pool = array_map('intval', (array) ($opts['pool'] ?? []));
  $defaultClient = str($opts['default_client'] ?? '', 120);

  $users = [];
  foreach (all("SELECT * FROM users WHERE status = 'active'") as $r) {
    $u = row_to_user($r);
    if ($u['is_demo'] && !demo_mode()) continue;
    $users[(int) $u['id']] = $u;
  }
  $blankId = blank_project_id();   // make sure the No client bucket exists before reading clients
  $clients = [];   // normalised name → ['id', 'name']
  foreach (all('SELECT id, name FROM clients') as $c) $clients[imp_norm($c['name'])] = ['id' => (int) $c['id'], 'name' => $c['name']];
  $projects = [];  // client id → [normalised name → ['id', 'name']]
  $projectByName = [];
  foreach (all('SELECT id, name, client_id FROM projects') as $p) {
    $projects[(int) $p['client_id']][imp_norm($p['name'])] = ['id' => (int) $p['id'], 'name' => $p['name']];
    $projectByName[imp_norm($p['name'])][] = (int) $p['client_id'];
  }
  // Clients that share a name (differing only in capitals) act as one: their projects are pooled.
  foreach (all('SELECT id, name FROM clients') as $c) {
    $win = $clients[imp_norm($c['name'])]['id'];
    if ($win !== (int) $c['id']) foreach ($projects[(int) $c['id']] ?? [] as $k => $pr) $projects[$win][$k] = $projects[$win][$k] ?? $pr;
  }
  $load = [];
  foreach (all("SELECT assignee_id AS id, COUNT(*) AS n FROM tasks WHERE assignee_id IS NOT NULL AND stage != 'delivered' GROUP BY assignee_id") as $r) $load[(int) $r['id']] = (int) $r['n'];
  $allotted = [];

  $defaultApprover = !empty($opts['default_approver_id']) ? ($users[(int) $opts['default_approver_id']] ?? null) : null;
  $defaultDelivery = !empty($opts['default_delivery_id']) ? ($users[(int) $opts['default_delivery_id']] ?? null) : null;
  $seen = [];
  $plan = [];
  $newClients = [];
  $newProjects = [];

  foreach ($rows as $i => $row) {
    $line = (int) ($row['line'] ?? ($i + 1));
    $err = [];
    $warn = [];
    $title = str($row['title'] ?? '', 200);
    if ($title === '') $err[] = 'No task title';

    $due = str($row['due'] ?? '', 20);
    if ($due !== '' && !is_date($due)) { $err[] = "Deadline \"$due\" is not a date"; $due = ''; }
    elseif ($due === '') $warn[] = 'No deadline';

    // ----- client and project -----
    $clientName = str($row['client'] ?? '', 120) ?: $defaultClient;
    $projectName = str($row['project'] ?? '', 120);
    $client = null; $project = null; $clientIsNew = false; $projectIsNew = false;
    if ($clientName === '' && $projectName !== '' && count($projectByName[imp_norm($projectName)] ?? []) === 1) {
      $cid = $projectByName[imp_norm($projectName)][0];
      foreach ($clients as $c) if ($c['id'] === $cid) { $client = $c; $clientName = $c['name']; }
    }
    if ($clientName === '') {
      $bc = one('SELECT c.id, c.name FROM projects p JOIN clients c ON c.id = p.client_id WHERE p.id = ?', $blankId);
      $client = ['id' => (int) $bc['id'], 'name' => $bc['name']]; $clientName = $bc['name'];
      $warn[] = 'No client, so it goes under No client · No project';
    } else {
      $client = $client ?? ($clients[imp_norm($clientName)] ?? null);
      if (!$client) {
        if ($createMissing) { $client = ['id' => 0, 'name' => $clientName]; $clientIsNew = true; $newClients[imp_norm($clientName)] = $clientName; }
        else $err[] = "Unknown client \"$clientName\"" . (can($me, 'users.manage') ? ' (tick "Create missing clients and projects")' : ' (ask an administrator to add it)');
      }
    }
    if ($client) {
      $cp = $client['id'] ? ($projects[$client['id']] ?? []) : [];
      if ($projectName !== '') {
        $project = $cp[imp_norm($projectName)] ?? null;
        if (!$project) {
          if ($createMissing || $clientIsNew) { $project = ['id' => 0, 'name' => $projectName]; $projectIsNew = true; $newProjects[imp_norm($client['name']) . '|' . imp_norm($projectName)] = true; }
          else $err[] = "Unknown project \"$projectName\" for {$client['name']}";
        }
      } elseif (count($cp) === 1) $project = array_values($cp)[0];
      elseif (isset($cp['general'])) $project = $cp['general'];
      elseif (!$cp && ($createMissing || $clientIsNew)) { $project = ['id' => 0, 'name' => 'General']; $projectIsNew = true; $newProjects[imp_norm($client['name']) . '|general'] = true; }
      elseif (!$cp) $err[] = "{$client['name']} has no projects yet";
      else $err[] = "{$client['name']} has several projects (" . implode(', ', array_map(fn ($x) => $x['name'], array_values($cp))) . '): add a Project column';
    }
    $projectId = $project && $project['id'] ? $project['id'] : 0;

    // ----- who does the work -----
    $assignee = null; $auto = false;
    $assigneeText = str($row['assignee'] ?? '', 240);
    if ($assigneeText !== '' && !$canAssign) { $warn[] = 'Assigning needs the "Assign and reassign tasks" permission, so this is left unassigned'; $assigneeText = ''; }
    $coAssignees = [];
    $eligible = array_values(array_filter($users, fn ($u) => in_array('assets.submit', $u['permissions'], true)
      && ($projectId ? has_project_access($u, $projectId) : true)));
    if ($assigneeText !== '') {
      // Several people: "Rohan; Meera" (the first is the lead).
      $names = preg_split('/\s*(?:;|&|\band\b|\n)\s*/i', $assigneeText, -1, PREG_SPLIT_NO_EMPTY) ?: [$assigneeText];
      foreach ($names as $k => $nm) {
        $found = imp_find_person($nm, $eligible);
        if (!$found) {
          $any = imp_find_person($nm, array_values($users));
          $err[] = $any ? "{$any['name']} cannot be assigned work (no permission to submit versions or no access to this project)" : "Unknown person \"$nm\"";
        } elseif ($k === 0 || !$assignee) $assignee = $assignee ?: $found;
        elseif ((int) $found['id'] !== (int) $assignee['id'] && !in_array((int) $found['id'], array_column($coAssignees, 'id'), true)) $coAssignees[] = ['id' => (int) $found['id'], 'name' => $found['name']];
      }
    } elseif ($autoAssign) {
      $cands = array_values(array_filter($eligible, fn ($u) => !$pool || in_array((int) $u['id'], $pool, true)));
      if (!$cands) $warn[] = 'Nobody available to allot this to, left unassigned';
      else {
        usort($cands, fn ($a, $b) => (($load[$a['id']] ?? 0) + ($allotted[$a['id']] ?? 0)) <=> (($load[$b['id']] ?? 0) + ($allotted[$b['id']] ?? 0)) ?: $a['id'] <=> $b['id']);
        $assignee = $cands[0]; $auto = true;
      }
    } else $warn[] = 'No assignee';

    // ----- approver and delivery owner -----
    $approver = null; $approverList = [];
    $approverText = str($row['approver'] ?? '', 240);
    $approvers = array_values(array_filter($users, fn ($u) => in_array('review.approve', $u['permissions'], true) && ($projectId ? has_project_access($u, $projectId) : true)));
    if ($approverText !== '') {
      // Several names (separated by ; , & or "and") become approval steps, in order.
      foreach (preg_split('/\s*(?:;|,|&|\band\b|\n)\s*/i', $approverText, -1, PREG_SPLIT_NO_EMPTY) as $nm) {
        $found = imp_find_person($nm, $approvers);
        if (!$found) $err[] = "Approver \"$nm\" not found, or cannot approve";
        elseif (!in_array((int) $found['id'], array_column($approverList, 'id'), true)) $approverList[] = ['id' => (int) $found['id'], 'name' => $found['name']];
      }
      $approver = $approverList[0] ?? null;
    } elseif ($defaultApprover && in_array('review.approve', $defaultApprover['permissions'], true)) { $approver = $defaultApprover; $approverList = [['id' => (int) $approver['id'], 'name' => $approver['name']]]; }
    if (!$approverList && !$approverText) $warn[] = 'No approver, so nothing needs approval';

    $delivery = null;
    $deliveryText = str($row['delivery'] ?? '', 120);
    $deliverers = array_values(array_filter($users, fn ($u) => in_array('delivery.record', $u['permissions'], true) && ($projectId ? has_project_access($u, $projectId) : true)));
    if ($deliveryText !== '') {
      $delivery = imp_find_person($deliveryText, $deliverers);
      if (!$delivery) $err[] = "Delivery owner \"$deliveryText\" not found, or cannot record deliveries";
    } elseif ($defaultDelivery && in_array('delivery.record', $defaultDelivery['permissions'], true)) $delivery = $defaultDelivery;
    elseif (in_array('delivery.record', $users[(int) $me['id']]['permissions'] ?? [], true)) $delivery = $users[(int) $me['id']];
    else $err[] = 'Choose a delivery owner (hands the work to the client)';

    // ----- final recipient and starting stage -----
    $recipient = null;
    $recipientText = str($row['recipient'] ?? '', 120);
    if ($recipientText !== '') {
      $recipient = imp_find_person($recipientText, array_values(array_filter($users, fn ($u) => !$projectId || has_project_access($u, $projectId))));
      if (!$recipient) $err[] = "Recipient \"$recipientText\" not found, or has no access to this project";
    }
    $stageText = preg_replace('/[^a-z0-9]/', '', mb_strtolower(str($row['stage'] ?? '', 40)));
    $stageMap = ['backlog' => 'backlog', 'planned' => 'planned', 'inprogress' => 'in_progress', 'doing' => 'in_progress', 'todo' => 'planned'];
    $startStage = null;
    if ($stageText !== '') {
      if (isset($stageMap[$stageText])) $startStage = $stageMap[$stageText];
      else $warn[] = 'Stage "' . str($row['stage'], 40) . '" not recognised, using the default';
    }

    // ----- priority, project access, duplicates -----
    $pw = null;
    $priority = imp_priority((string) ($row['priority'] ?? ''), $pw);
    if ($pw) $warn[] = $pw;
    if ($projectId && !has_project_access($me, $projectId)) $err[] = 'You do not have access to this project';

    $duplicate = false;
    $key = imp_norm($client['name'] ?? '') . '|' . imp_norm($projectName ?: ($project['name'] ?? '')) . '|' . imp_norm($title) . '|' . $due;
    if ($title !== '') {
      if (isset($seen[$key])) { $duplicate = true; $warn[] = "Same as row {$seen[$key]} in this file"; }
      elseif ($projectId && one('SELECT id FROM tasks WHERE project_id = ? AND title = ? COLLATE NOCASE AND COALESCE(due_date, \'\') = ?', $projectId, $title, $due)) { $duplicate = true; $warn[] = 'Already in the studio'; }
      $seen[$key] = $seen[$key] ?? $line;
    }
    $status = $err ? 'error' : ($duplicate && $skipDupes ? 'duplicate' : 'ok');
    if ($status !== 'ok' && $auto) { $assignee = null; $auto = false; }   // do not show a pick for rows that will not be created
    if ($status === 'ok' && $assignee) $allotted[$assignee['id']] = ($allotted[$assignee['id']] ?? 0) + 1;

    $plan[] = [
      'line' => $line, 'status' => $status, 'errors' => $err, 'warnings' => $warn,
      'title' => $title, 'format' => str($row['format'] ?? '', 80), 'platform' => str($row['platform'] ?? '', 80), 'due' => $due, 'brief' => str($row['brief'] ?? '', 20000), 'priority' => $priority,
      'client' => $client ? ['name' => $client['name'], 'new' => $clientIsNew] : null,
      'project' => $project ? ['name' => $project['name'], 'new' => $projectIsNew] : null,
      'assignee' => $assignee ? ['id' => (int) $assignee['id'], 'name' => $assignee['name'], 'auto' => $auto] : null,
      'co_assignees' => $coAssignees,
      'approver' => $approver ? ['id' => (int) $approver['id'], 'name' => $approver['name']] : null,
      'approvers' => $approverList,
      'delivery' => $delivery ? ['id' => (int) $delivery['id'], 'name' => $delivery['name']] : null,
      'recipient' => $recipient ? ['id' => (int) $recipient['id'], 'name' => $recipient['name']] : null,
      'stage' => $startStage,
      '_ids' => ['client' => $client['id'] ?? 0, 'project' => $projectId],
    ];
  }

  $summary = ['ok' => 0, 'error' => 0, 'duplicate' => 0, 'by_person' => [], 'new_clients' => array_values($newClients), 'new_projects' => count($newProjects)];
  foreach ($plan as $p) {
    $summary[$p['status']]++;
    if ($p['status'] === 'ok') {
      $n = $p['assignee']['name'] ?? 'Unassigned';
      $summary['by_person'][$n] = ($summary['by_person'][$n] ?? 0) + 1;
    }
  }
  return [$plan, $summary];
}

function import_public(array $plan): array {
  return array_map(function ($p) { unset($p['_ids']); return $p; }, $plan);
}

route('GET', '/import/setup', function () {
  json_out(import_setup_data(need('tasks.create')));
});

route('POST', '/import/tasks', function () {
  $me = need('tasks.create');
  $b = body();
  $rows = $b['rows'] ?? null;
  if (!is_array($rows) || !$rows) bad('There are no rows to import.');
  if (count($rows) > IMPORT_MAX_ROWS) bad('Import at most ' . IMPORT_MAX_ROWS . ' tasks at a time. Split the sheet in two.');
  $opts = is_array($b['options'] ?? null) ? $b['options'] : [];
  [$plan, $summary] = import_plan($me, $rows, $opts);
  if (empty($b['commit'])) { json_out(['rows' => import_public($plan), 'summary' => $summary]); return; }

  $created = [];
  $perPerson = [];
  tx(function () use ($me, &$plan, &$created, &$perPerson) {
    $clientCache = []; $projectCache = [];
    foreach ($plan as &$p) {
      if ($p['status'] !== 'ok') continue;
      // Clients and projects that do not exist yet (administrators only; the plan checked this).
      $cid = $p['_ids']['client'];
      if (!$cid) {
        $key = imp_norm($p['client']['name']);
        $cid = $clientCache[$key] ?? ($clientCache[$key] = (function () use ($p) {
          $c = one('SELECT id FROM clients WHERE name = ? COLLATE NOCASE', $p['client']['name']);
          return $c ? (int) $c['id'] : run('INSERT INTO clients (name) VALUES (?)', $p['client']['name'])['id'];
        })());
      }
      $pid = $p['_ids']['project'];
      if (!$pid) {
        $key = $cid . '|' . imp_norm($p['project']['name']);
        $pid = $projectCache[$key] ?? ($projectCache[$key] = (function () use ($cid, $p) {
          $r = one('SELECT id FROM projects WHERE client_id = ? AND name = ? COLLATE NOCASE', $cid, $p['project']['name']);
          return $r ? (int) $r['id'] : run('INSERT INTO projects (name, client_id) VALUES (?,?)', $p['project']['name'], $cid)['id'];
        })());
      }
      // The same checks as creating a task by hand.
      $assignee = check_person($p['assignee']['id'] ?? null, $pid, 'Assignee', 'assets.submit');
      $delivery = check_person($p['delivery']['id'] ?? null, $pid, 'Delivery owner', 'delivery.record');
      $steps = check_steps(array_map(fn ($a) => ['approver_id' => $a['id'], 'label' => (get_user($a['id'])['title'] ?: 'Approval')], $p['approvers'] ?? []), $pid);
      $recipient = check_person($p['recipient']['id'] ?? null, $pid, 'Recipient');
      $stage = $p['stage'] ?? ($assignee ? 'planned' : 'backlog');
      if ($stage !== 'backlog' && !$assignee) $stage = 'backlog';
      $t = now();
      $taskId = run('INSERT INTO tasks (title, project_id, brief, priority, stage, creator_id, assignee_id, co_assignees, format, platform, delivery_owner_id, recipient_id, due_date, sort_order, created_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', $p['title'], $pid, $p['brief'], $p['priority'], $stage, $me['id'], $assignee['id'] ?? null,
        $p['co_assignees'] ? json_encode(array_column($p['co_assignees'], 'id')) : null, format_group((string) ($p['format'] ?? '')), $p['platform'] ?: null,
        $delivery['id'] ?? null, $recipient['id'] ?? null, $p['due'] ?: null, now_ms() + count($created), $t, $t)['id'];
      write_steps($taskId, $steps);
      routing_apply((int) $taskId, format_group((string) ($p['format'] ?? '')), $me);
      log_activity($taskId, $me['id'], 'created', 'Created from a content calendar import' . ($assignee ? ($p['assignee']['auto'] ? " and allotted to {$assignee['name']}" : " and assigned {$assignee['name']}") : ''));
      if ($steps) log_activity($taskId, $me['id'], 'steps', 'Set approval steps: ' . describe_steps($steps));
      if ($assignee) $perPerson[$assignee['id']][] = ['id' => $taskId, 'title' => $p['title']];
      $p['task_id'] = (int) $taskId;
      $created[] = $taskId;
    }
    unset($p);
    // One notice per person for the whole batch, not one per task.
    foreach ($perPerson as $uid => $list) {
      $n = count($list);
      notify($uid, $n === 1 ? $list[0]['id'] : null, $n === 1
        ? "{$me['name']} assigned you \"{$list[0]['title']}\""
        : "{$me['name']} assigned you $n new tasks from a content calendar", $me['id']);
    }
  });
  flush_changes();
  $summary['created'] = count($created);
  json_out(['rows' => import_public($plan), 'summary' => $summary, 'created' => count($created)], 201);
});
