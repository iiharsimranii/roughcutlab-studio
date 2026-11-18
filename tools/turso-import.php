<?php
// Copies a local studio database (the studio.db file) into a Turso database, so the
// Vercel deployment starts with all your people, tasks, notes and messages.
//
//   php tools/turso-import.php ~/claude/studio-data/studio.db
//
// Reads TURSO_DATABASE_URL and TURSO_AUTH_TOKEN from the environment, and asks for them if
// they are not set (the token is typed hidden, so it does not end up in your shell history).
// The Turso database must be empty, or pass --replace to wipe it first.
if (PHP_SAPI !== 'cli') exit("Run from the Terminal.\n");
$args = array_slice($argv, 1);
$replace = in_array('--replace', $args, true);
$args = array_values(array_filter($args, fn ($a) => $a !== '--replace'));
$src = $args[0] ?? '';
if ($src === '' || !is_file($src)) exit("Usage: php tools/turso-import.php path/to/studio.db [--replace]\n");

function ask(string $q, bool $hidden = false): string {
  fwrite(STDOUT, $q);
  if ($hidden) shell_exec('stty -echo');
  $v = trim((string) fgets(STDIN));
  if ($hidden) { shell_exec('stty echo'); fwrite(STDOUT, "\n"); }
  return $v;
}
$url = getenv('TURSO_DATABASE_URL') ?: ask('Turso database URL (libsql://...): ');
$token = getenv('TURSO_AUTH_TOKEN');
if ($token === false) $token = ask('Turso auth token (hidden): ', true);

define('RCL_CLI_TOOL', true);
require __DIR__ . '/../api/lib/core.php';   // schema, migrate()
require __DIR__ . '/../api/lib/turso.php';

$from = new PDO('sqlite:' . $src, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$to = new TursoDB($url, $token);
echo "Connected to Turso.\n";

// Same tables as the app, created by the app's own schema code.
migrate($to);
$tables = array_column($from->query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")->fetchAll(), 'name');
$skip = ['attempts'];   // short-lived rate-limit counters

$existing = 0;
foreach (['users', 'tasks'] as $t) $existing += (int) $to->query("SELECT COUNT(*) AS n FROM $t")->fetchColumn();
if ($existing && !$replace) exit("The Turso database already has data. Run again with --replace to wipe it first.\n");

$to->exec('PRAGMA foreign_keys = OFF');
$to->exec('BEGIN');
try {
  foreach ($tables as $t) {
    if (in_array($t, $skip, true)) continue;
    $to->exec("DELETE FROM \"$t\"");
  }
  $total = 0;
  foreach ($tables as $t) {
    if (in_array($t, $skip, true)) continue;
    $rows = $from->query("SELECT * FROM \"$t\"")->fetchAll();
    if (!$rows) continue;
    $cols = array_keys($rows[0]);
    $colList = implode(', ', array_map(fn ($c) => "\"$c\"", $cols));
    foreach (array_chunk($rows, 40) as $chunk) {
      $ph = implode(', ', array_fill(0, count($chunk), '(' . implode(', ', array_fill(0, count($cols), '?')) . ')'));
      $vals = [];
      foreach ($chunk as $r) foreach ($cols as $c) $vals[] = $r[$c];
      $to->run("INSERT INTO \"$t\" ($colList) VALUES $ph", $vals);
    }
    if ($t === 'settings') {   // keep the Turso schema version marker
      $st = $to->prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('schema_version', ?)");
      $st->bindValue(1, (string) SCHEMA_VERSION); $st->execute();
    }
    printf("  %-22s %5d rows\n", $t, count($rows));
    $total += count($rows);
  }
  $to->exec('COMMIT');
} catch (Throwable $e) {
  try { $to->exec('ROLLBACK'); } catch (Throwable $x) {}
  exit("Import failed, nothing was changed: " . $e->getMessage() . "\n");
}
$to->exec('PRAGMA foreign_keys = ON');
echo "Done: $total rows copied into Turso.\n";
