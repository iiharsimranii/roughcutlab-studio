<?php
// All assets (the Drive links submitted as versions, and what was delivered) for the work a person
// can see. GET /assets
//   Administrators and anyone who can "See all team work" get every task in the projects they may
//   open. Everyone else gets the tasks they are part of (assigned, creating, approving, delivering).
//   A recipient sees only the versions that were delivered to them.
route('GET', '/assets', function () {
  $me = auth();
  $tasks = all('SELECT * FROM tasks ORDER BY sort_order, id');
  $ctx = task_context();
  $blank = blank_project_id();
  $mineKeys = ['creator', 'assignee', 'delivery_owner', 'approver', 'resolver'];

  $visible = [];   // task id -> [task, view, mine]
  foreach ($tasks as $t) {
    $steps = $ctx['steps'][$t['id']] ?? [];
    $view = view_level($me, $t, $steps);
    if (!$view) continue;
    $inv = involvement($me, $t, $steps);
    $mine = false; foreach ($mineKeys as $k) if (!empty($inv[$k])) $mine = true;
    $visible[(int) $t['id']] = ['task' => $t, 'view' => $view, 'mine' => $mine];
  }
  $ids = $visible ? implode(',', array_keys($visible)) : '0';

  $delivered = [];   // submission id -> delivery
  foreach (all("SELECT * FROM deliveries WHERE task_id IN ($ids) ORDER BY id") as $d) $delivered[(int) $d['submission_id']] = $d;
  $latest = [];      // task id -> newest submission id
  $rows = all("SELECT * FROM submissions WHERE task_id IN ($ids) ORDER BY id");
  foreach ($rows as $s) $latest[(int) $s['task_id']] = (int) $s['id'];

  $users = $ctx['users'];
  $name = fn ($id) => $id && isset($users[$id]) ? $users[$id]['name'] : null;
  $assets = [];
  foreach ($rows as $s) {
    $tid = (int) $s['task_id'];
    $v = $visible[$tid];
    $isDelivered = isset($delivered[(int) $s['id']]);
    if ($v['view'] === 'deliverable' && !$isDelivered) continue;   // recipients: delivered files only
    $t = $v['task'];
    $p = $ctx['projects'][$t['project_id']] ?? null;
    $isBlank = (int) $t['project_id'] === $blank;
    $d = $delivered[(int) $s['id']] ?? null;
    $assets[] = [
      'id' => (int) $s['id'], 'task_id' => $tid, 'task_title' => $t['title'], 'task_stage' => $t['stage'],
      'client_id' => $isBlank || !$p ? null : (int) $p['client_id'], 'client' => $isBlank || !$p ? null : $p['client_name'],
      'project_id' => (int) $t['project_id'], 'project' => $isBlank || !$p ? null : $p['name'],
      'version' => $s['version'], 'link' => $s['link'], 'link_kind' => $s['link_kind'], 'note' => $s['note'], 'status' => $s['status'],
      'submitted_by' => $name($s['submitted_by']), 'submitted_at' => $s['submitted_at'],
      'is_latest' => $latest[$tid] === (int) $s['id'],
      'delivered' => $isDelivered, 'delivered_at' => $d['delivered_at'] ?? null, 'delivered_to' => $d ? $name($d['recipient_id']) : null,
      'assignee' => implode(', ', array_filter(array_map($name, assignee_ids($t)))) ?: null, 'mine' => $v['mine'],
      'thumbnail_url' => $s['link_kind'] !== 'folder' && $s['drive_id'] && !str_starts_with($s['drive_id'], 'DEMO-')
        ? "https://drive.google.com/thumbnail?id={$s['drive_id']}&sz=w400" : null,
    ];
  }
  usort($assets, fn ($a, $b) => strcmp($b['submitted_at'], $a['submitted_at']));
  json_out(['assets' => $assets, 'oversee' => can($me, 'work.oversee')]);
});
