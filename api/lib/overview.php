<?php
// Admin overview: every task and every person in one place, with a quality-of-work read-out.
// GET /admin/overview?days=90   (needs "See all team work" or "Manage people")
//
// Quality, per person who does the work (assignees):
//   first-pass rate  = finished tasks approved without any "changes requested"
//   on-time rate     = finished tasks delivered on or before their deadline (tasks with a deadline)
//   versions         = average number of versions submitted per finished task (1.0 is ideal)
//   quality score    = 50% first-pass + 35% on-time + 15% version efficiency (1 / versions), 0-100
// "Finished" means delivered, or approved and ready to deliver, within the chosen period.
// Approvers get their own read-out: reviews given and how fast they respond.

function ov_ms(?string $iso): ?int { return $iso ? (int) round(strtotime($iso) * 1000) : null; }

route('GET', '/admin/overview', function () {
  $me = auth();
  if (!can($me, 'work.oversee') && !can($me, 'users.manage')) forbid('You need the "See all team work" permission.');

  $days = max(7, min(365, (int) ($_GET['days'] ?? 90)));
  $tz = reminder_tz();
  $today = (new DateTimeImmutable('now', $tz))->format('Y-m-d');
  $in7 = (new DateTimeImmutable('now', $tz))->modify('+7 days')->format('Y-m-d');
  $since = gmdate('Y-m-d\TH:i:s\Z', time() - $days * 86400);

  $tasks = array_values(array_filter(all('SELECT t.*, p.name AS project_name, c.name AS client_name FROM tasks t JOIN projects p ON p.id = t.project_id JOIN clients c ON c.id = p.client_id'),
    fn ($t) => has_project_access($me, $t['project_id'])));
  $ids = array_map(fn ($t) => (int) $t['id'], $tasks);
  $in = $ids ? implode(',', $ids) : '0';

  $subs = [];      // task id -> submissions
  foreach (all("SELECT * FROM submissions WHERE task_id IN ($in) ORDER BY id") as $s) $subs[(int) $s['task_id']][] = $s;
  $changes = [];   // task id -> number of "changes requested" reviews
  $reviews = all("SELECT r.*, s.task_id, s.submitted_at, s.submitted_by FROM reviews r JOIN submissions s ON s.id = r.submission_id WHERE s.task_id IN ($in)");
  foreach ($reviews as $r) if ($r['decision'] === 'changes_requested') $changes[(int) $r['task_id']] = ($changes[(int) $r['task_id']] ?? 0) + 1;
  $deliveredAt = [];
  foreach (all("SELECT task_id, MAX(delivered_at) AS at FROM deliveries WHERE task_id IN ($in) GROUP BY task_id") as $d) $deliveredAt[(int) $d['task_id']] = $d['at'];
  $blank = blank_project_id();

  // ---------- tasks ----------
  $stages = array_fill_keys(stage_keys(), 0);
  $summary = ['open' => 0, 'overdue' => 0, 'due_week' => 0, 'in_review' => 0, 'changes' => 0, 'blocked' => 0, 'unassigned' => 0, 'finished' => 0, 'created' => 0];
  $list = [];
  $finishedAt = function ($t) use ($deliveredAt, $subs) {
    if ($t['stage'] === 'delivered') return $deliveredAt[(int) $t['id']] ?? ($t['stage_entered_at'] ?: $t['updated_at']);
    if ($t['stage'] === 'ready_to_deliver') return $t['stage_entered_at'] ?: $t['updated_at'];
    return null;
  };
  foreach ($tasks as $t) {
    $id = (int) $t['id'];
    $stages[$t['stage']] = ($stages[$t['stage']] ?? 0) + 1;
    $open = $t['stage'] !== 'delivered';
    $overdue = $open && $t['due_date'] && $t['due_date'] < $today;
    if ($t['created_at'] >= $since) $summary['created']++;
    $fin = $finishedAt($t);
    if ($fin && $fin >= $since) $summary['finished']++;
    if ($open) {
      $summary['open']++;
      if ($overdue) $summary['overdue']++;
      if ($t['due_date'] && $t['due_date'] >= $today && $t['due_date'] <= $in7) $summary['due_week']++;
      if ($t['stage'] === 'in_review') $summary['in_review']++;
      if ($t['stage'] === 'changes_requested') $summary['changes']++;
      if ($t['blocked']) $summary['blocked']++;
      if (!$t['assignee_id']) $summary['unassigned']++;
    }
    $list[] = [
      'id' => $id, 'title' => $t['title'], 'stage' => $t['stage'], 'stage_label' => stage_label($t['stage']), 'priority' => $t['priority'],
      'client' => (int) $t['project_id'] === $blank ? null : $t['client_name'], 'project' => (int) $t['project_id'] === $blank ? null : $t['project_name'],
      'assignee_id' => $t['assignee_id'] ? (int) $t['assignee_id'] : null, 'assignee_ids' => assignee_ids($t), 'due_date' => $t['due_date'], 'overdue' => $overdue,
      'blocked' => (bool) $t['blocked'], 'versions' => count($subs[$id] ?? []), 'changes' => $changes[$id] ?? 0, 'updated_at' => $t['updated_at'],
      'created_at' => $t['created_at'], 'finished_at' => $fin, 'stage_since' => $t['stage_entered_at'] ?: $t['updated_at'],
    ];
  }

  // ---------- weekly throughput (last 8 weeks, Monday-based, local time) ----------
  $weeks = [];
  $monday = (new DateTimeImmutable('now', $tz))->modify('monday this week')->setTime(0, 0);
  for ($i = 7; $i >= 0; $i--) {
    $start = $monday->modify("-$i weeks");
    $weeks[] = ['start' => $start->format('Y-m-d'), 'from' => $start->getTimestamp(), 'to' => $start->modify('+1 week')->getTimestamp(), 'created' => 0, 'finished' => 0, 'late' => 0];
  }
  foreach ($tasks as $t) {
    $c = strtotime($t['created_at']); $f = ($x = $finishedAt($t)) ? strtotime($x) : null;
    foreach ($weeks as &$w) {
      if ($c >= $w['from'] && $c < $w['to']) $w['created']++;
      if ($f && $f >= $w['from'] && $f < $w['to']) {
        $w['finished']++;
        if ($t['due_date'] && substr($x, 0, 10) > $t['due_date']) $w['late']++;
      }
    }
    unset($w);
  }
  $weeks = array_map(fn ($w) => ['start' => $w['start'], 'created' => $w['created'], 'finished' => $w['finished'], 'late' => $w['late']], $weeks);

  // ---------- people ----------
  $people = [];
  foreach (all("SELECT * FROM users WHERE status = 'active' ORDER BY name") as $row) {
    $u = row_to_user($row);
    $doer = in_array('assets.submit', $u['permissions'], true);
    $approver = in_array('review.approve', $u['permissions'], true);
    $mine = array_values(array_filter($tasks, fn ($t) => in_array((int) $u['id'], assignee_ids($t), true)));
    if (!$doer && !$approver && !$mine) continue;
    $openT = array_filter($mine, fn ($t) => $t['stage'] !== 'delivered');
    $finished = array_values(array_filter($mine, fn ($t) => ($x = $finishedAt($t)) && $x >= $since));
    $firstPass = 0; $onTime = 0; $withDue = 0; $versions = 0; $late = 0; $days_sum = 0;
    foreach ($finished as $t) {
      $id = (int) $t['id'];
      if (empty($changes[$id])) $firstPass++;
      $versions += max(1, count($subs[$id] ?? []));
      $days_sum += max(0, (strtotime($finishedAt($t)) - strtotime($t['created_at'])) / 86400);
      if ($t['due_date']) { $withDue++; if (substr($finishedAt($t), 0, 10) <= $t['due_date']) $onTime++; else $late++; }
    }
    $n = count($finished);
    $fpRate = $n ? $firstPass / $n : null;
    $otRate = $withDue ? $onTime / $withDue : null;
    $avgV = $n ? $versions / $n : null;
    $score = null;
    if ($n) {
      $parts = [[0.5, $fpRate], [0.35, $otRate], [0.15, 1 / $avgV]];
      $w = 0; $sum = 0;
      foreach ($parts as [$weight, $v]) if ($v !== null) { $w += $weight; $sum += $weight * $v; }
      $score = $w ? (int) round(100 * $sum / $w) : null;
    }
    $trend = array_fill(0, count($weeks), 0);
    foreach ($mine as $t) {
      $f = ($x = $finishedAt($t)) ? strtotime($x) : null;
      if (!$f) continue;
      foreach ($weeks as $i => $w) if ($f >= strtotime($w['start'] . ' 00:00:00 ' . $tz->getName()) && $f < strtotime($w['start'] . ' 00:00:00 ' . $tz->getName() . ' +1 week')) $trend[$i]++;
    }
    $given = array_values(array_filter($reviews, fn ($r) => (int) $r['reviewer_id'] === (int) $u['id'] && $r['created_at'] >= $since));
    $hours = array_map(fn ($r) => max(0, (strtotime($r['created_at']) - strtotime($r['submitted_at'])) / 3600), $given);
    $people[] = [
      'id' => (int) $u['id'], 'name' => $u['name'], 'title' => $u['title'], 'color' => $u['color'], 'is_demo' => (bool) $u['is_demo'],
      'doer' => $doer, 'approver' => $approver,
      'open' => count($openT),
      'overdue' => count(array_filter($openT, fn ($t) => $t['due_date'] && $t['due_date'] < $today)),
      'in_review' => count(array_filter($openT, fn ($t) => $t['stage'] === 'in_review')),
      'trend' => $trend, 'finished' => $n, 'first_pass' => $fpRate, 'on_time' => $otRate, 'avg_versions' => $avgV, 'score' => $score,
      'late' => $late, 'avg_days' => $n ? round($days_sum / $n, 1) : null,
      'blocked' => count(array_filter($openT, fn ($t) => $t['blocked'])),
      'changes_received' => array_sum(array_map(fn ($t) => $changes[(int) $t['id']] ?? 0, $mine)),
      'reviews_given' => count($given),
      'approved_given' => count(array_filter($given, fn ($r) => $r['decision'] === 'approved')),
      'review_hours' => $hours ? round(array_sum($hours) / count($hours), 1) : null,
    ];
  }

  json_out([
    'days' => $days, 'today' => $today,
    'summary' => $summary, 'stages' => array_map(fn ($k) => ['key' => $k, 'label' => stage_label($k), 'n' => $stages[$k] ?? 0], stage_keys()),
    'weeks' => $weeks, 'people' => $people, 'tasks' => $list,
  ]);
});
