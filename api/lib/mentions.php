<?php
// @mentions in messages and task comments. "@Rohan Mehta" (or "@Rohan" when only one active
// person has that first name) notifies that person even if they are in a busy channel. The
// caller decides who is allowed to be notified (chat members, people who can see the task).

function mentionable_people(): array {
  $out = [];
  foreach (all("SELECT * FROM users WHERE status = 'active'") as $u) {
    if ($u['is_demo'] && !demo_mode()) continue;
    $out[] = $u;
  }
  return $out;
}

// Returns the ids of people mentioned in $text (never the author).
function mentioned_ids(string $text, int $exceptId = 0): array {
  if (strpos($text, '@') === false) return [];
  $people = mentionable_people();
  $firstCount = [];
  foreach ($people as $u) { $f = mb_strtolower(explode(' ', trim($u['name']))[0]); $firstCount[$f] = ($firstCount[$f] ?? 0) + 1; }
  $ids = [];
  foreach ($people as $u) {
    if ((int) $u['id'] === $exceptId) continue;
    $name = trim($u['name']);
    $first = mb_strtolower(explode(' ', $name)[0]);
    $full = preg_match('/(?<![\w@])@' . preg_quote($name, '/') . '(?!\w)/iu', $text);
    $short = ($firstCount[$first] ?? 0) === 1 && preg_match('/(?<![\w@])@' . preg_quote($first, '/') . '(?!\w)/iu', $text);
    if ($full || $short) $ids[(int) $u['id']] = true;
  }
  return array_keys($ids);
}
