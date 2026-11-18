<?php
// Deadline reminders. Creates ordinary studio notifications (bell + computer pop-up) for:
//   - a task due tomorrow / due today / overdue (1, 3 and 7 days late), sent to whoever has to act
//   - a version waiting for an approver (after 1, 2 and 4 days), and a review deadline that arrives
// Every reminder is logged in reminder_log, so it is never sent twice, and only the latest
// applicable step is sent, so a long-ignored task does not produce a pile of old reminders.
// It runs by itself (at most every 30 minutes) while anyone has the studio open, and can also
// be called from a cron job: GET /api/cron/reminders?key=CRON_KEY (see README).

const REMINDER_INTERVAL_S = 1800;

function reminder_tz(): DateTimeZone {
  try { return new DateTimeZone(cfg('TIMEZONE', 'UTC') ?: 'UTC'); } catch (Exception $e) { return new DateTimeZone('UTC'); }
}

// Only send during waking hours in the studio's timezone (REMINDER_HOURS, default 8-21).
function reminder_hours_ok(DateTimeImmutable $local): bool {
  if (!preg_match('/^(\d{1,2})-(\d{1,2})$/', cfg('REMINDER_HOURS', '8-21'), $m)) $m = [0, 8, 21];
  $h = (int) $local->format('G');
  return $h >= (int) $m[1] && $h < (int) $m[2];
}

// Logs a reminder; returns true only the first time (so the caller knows to notify).
function reminder_once(int $taskId, int $userId, string $kind, string $mark): bool {
  return run('INSERT OR IGNORE INTO reminder_log (task_id, user_id, kind, mark, created_at) VALUES (?,?,?,?,?)', $taskId, $userId, $kind, $mark, now())['changes'] > 0;
}

// Marks every step up to and including $reached as handled; notifies only for $reached itself.
function reminder_ladder(int $taskId, int $userId, string $kind, array $steps, $reached): bool {
  $fresh = false;
  foreach ($steps as $step) {
    if ($step > $reached) continue;
    $new = reminder_once($taskId, $userId, $kind, (string) $step);
    if ($step === $reached) $fresh = $new;
  }
  return $fresh;
}

function highest_step(array $steps, $value): ?int {
  $best = null;
  foreach ($steps as $s) if ($value >= $s && ($best === null || $s > $best)) $best = $s;
  return $best;
}

function plural(int $n, string $word): string { return $n . ' ' . $word . ($n === 1 ? '' : 's'); }

function run_reminders(bool $force = false): array {
  $tz = reminder_tz();
  $local = new DateTimeImmutable('now', $tz);
  if (!$force && !reminder_hours_ok($local)) return ['skipped' => 'quiet hours'];

  // Claim this run so two requests at the same moment do not both send.
  $claimed = tx(function () use ($force) {
    $last = (int) (setting('reminders_checked_at') ?? 0);
    if (!$force && time() - $last < REMINDER_INTERVAL_S) return false;
    set_setting('reminders_checked_at', (string) time());
    return true;
  });
  if (!$claimed) return ['skipped' => 'checked recently'];

  $today = new DateTimeImmutable($local->format('Y-m-d'), $tz);
  $ctx = task_context();
  $sent = 0;
  $send = function (?int $userId, int $taskId, string $text) use (&$sent) {
    if (!$userId) return;
    $u = get_user($userId);
    if (!$u || $u['status'] !== 'active') return;
    notify($userId, $taskId, $text);
    $sent++;
  };

  foreach (all("SELECT * FROM tasks WHERE stage NOT IN ('delivered', 'backlog')") as $t) {
    $id = (int) $t['id'];
    $steps = $ctx['steps'][$id] ?? [];
    $sub = $ctx['subs'][$id] ?? null;
    $next = next_action($t, $steps, $sub);
    $actor = $next['user_id'] ? (int) $next['user_id'] : null;
    $title = "\"{$t['title']}\"";

    // ----- due date -----
    if ($t['due_date'] && $actor) {
      $due = DateTimeImmutable::createFromFormat('!Y-m-d', $t['due_date'], $tz);
      if ($due) {
        $days = (int) $today->diff($due)->format('%r%a');   // positive = in the future
        if ($days === 1 && reminder_once($id, $actor, 'due', 'tomorrow:' . $t['due_date'])) $send($actor, $id, "$title is due tomorrow");
        elseif ($days === 0 && reminder_once($id, $actor, 'due', 'today:' . $t['due_date'])) $send($actor, $id, "$title is due today");
        elseif ($days < 0) {
          $late = -$days;
          $step = highest_step([1, 3, 7], $late);
          if ($step !== null && reminder_ladder($id, $actor, 'overdue:' . $t['due_date'], [1, 3, 7], $step)) {
            $send($actor, $id, "$title is overdue by " . plural($late, 'day'));
            // The first time, let the creator know too, if they are not the one who must act.
            $creator = (int) $t['creator_id'];
            if ($creator && $creator !== $actor && reminder_once($id, $creator, 'overdue_creator', $t['due_date'])) {
              $who = get_user($actor);
              $send($creator, $id, "$title is overdue" . ($who ? " (waiting on {$who['name']})" : ''));
            }
          }
        }
      }
    }

    // ----- waiting for an approver -----
    if ($t['stage'] === 'in_review' && $sub && $sub['status'] === 'in_review' && ($next['kind'] ?? '') === 'approve' && $actor) {
      $since = $sub['submitted_at'];
      if ((int) $sub['current_step'] > 0) $since = $ctx['lastReview'][$sub['id']] ?? $since;
      $waitedDays = (int) floor((time() - strtotime($since)) / 86400);
      $key = 'wait:' . $sub['id'] . ':' . $sub['current_step'];
      $step = highest_step([1, 2, 4], $waitedDays);
      if ($step !== null && reminder_ladder($id, $actor, $key, [1, 2, 4], $step)) {
        $send($actor, $id, "{$sub['version']} of $title has been waiting for your approval for " . plural($waitedDays, 'day'));
      }
      if ($sub['review_deadline']) {
        $rd = DateTimeImmutable::createFromFormat('!Y-m-d', $sub['review_deadline'], $tz);
        if ($rd) {
          $left = (int) $today->diff($rd)->format('%r%a');
          if ($left <= 0 && reminder_once($id, $actor, 'review_deadline', $sub['id'] . ':' . $sub['current_step'])) {
            $send($actor, $id, $left === 0 ? "Your review of {$sub['version']} of $title is due today" : "Your review of {$sub['version']} of $title is " . plural(-$left, 'day') . ' past its deadline');
          }
        }
      }
    }
  }

  // Keep the log small: reminders about tasks that no longer exist go with the task (cascade);
  // old entries for finished tasks are not needed after a month.
  run("DELETE FROM reminder_log WHERE created_at < ?", gmdate('Y-m-d\TH:i:s', time() - 60 * 86400));
  if ($sent) flush_changes();
  return ['sent' => $sent];
}

// Cron: GET /api/cron/reminders?key=CRON_KEY, or with "Authorization: Bearer CRON_SECRET"
// (Vercel Cron sends that header when CRON_SECRET is set). Disabled when neither is set.
route('GET', '/cron/reminders', function () {
  $given = (string) ($_GET['key'] ?? '');
  if ($given === '' && preg_match('/^Bearer\s+(.+)$/i', $_SERVER['HTTP_AUTHORIZATION'] ?? '', $m)) $given = trim($m[1]);
  $ok = false;
  foreach ([cfg('CRON_KEY'), cfg('CRON_SECRET')] as $key) if ($key !== '' && $given !== '' && hash_equals($key, $given)) $ok = true;
  if (!$ok) not_found('Not found.');
  json_out(run_reminders(true));
});
