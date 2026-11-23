<?php
// Turso (hosted SQLite / libSQL) driver, used when TURSO_DATABASE_URL is set, e.g. on Vercel
// where there is no lasting disk for a database file. It mimics the small part of PDO the
// studio uses (exec, query, prepare + bindValue + execute, fetch / fetchAll / fetchColumn,
// rowCount, lastInsertId, inTransaction), so the rest of the app is unchanged and the SQL is
// the same SQLite it always was.
//
// Protocol: Hrana over HTTP v2 (POST <url>/v2/pipeline). One stream (a "baton") is kept for
// the whole PHP request, so connection settings (foreign keys) and transactions work, and it
// simply expires after the request (Turso closes idle streams).

final class TursoError extends RuntimeException {}

final class TursoDB {
  private string $url;
  private string $token;
  private ?string $baton = null;
  private bool $inTx = false;
  private int $lastId = 0;
  private $curl = null;
  public int $schemaVersion = 0;
  public int $queries = 0;   // round trips, for diagnostics

  public function __construct(string $url, string $token) {
    $url = trim($url);
    if (str_starts_with($url, 'libsql://')) $url = 'https://' . substr($url, 9);
    $this->url = rtrim($url, '/');
    $this->token = trim($token);
    $this->open();
    // No explicit close at the end of the request: Turso ends idle streams by itself, and
    // skipping it saves a round trip on every request.
  }

  // Opens the stream: foreign keys on, and read the stored schema version in the same round trip.
  private function open(): void {
    $this->baton = null;
    $res = $this->pipeline([
      ['type' => 'execute', 'stmt' => ['sql' => 'PRAGMA foreign_keys = ON']],
      ['type' => 'execute', 'stmt' => ['sql' => "SELECT value FROM settings WHERE key = 'schema_version'"]],
    ], false);
    $r = $res[1] ?? null;
    if (($r['type'] ?? '') === 'ok') {
      $rows = $r['response']['result']['rows'] ?? [];
      $this->schemaVersion = $rows ? (int) self::decode($rows[0][0]) : 0;
    }
  }

  public function close(): void {
    if ($this->baton === null) return;
    try { $this->pipeline([['type' => 'close']], false); } catch (Throwable $e) { /* stream ends on its own */ }
    $this->baton = null;
  }

  // ---------- PDO-like surface ----------
  public function exec(string $sql) {
    $s = trim($sql);
    if (preg_match('/^PRAGMA\s+journal_mode/i', $s)) return 0;   // managed by Turso
    if (preg_match('/^BEGIN/i', $s)) { $this->run($s, []); $this->inTx = true; return 0; }
    if (preg_match('/^(COMMIT|END|ROLLBACK)\b/i', $s)) {
      try { $this->run($s, []); } finally { $this->inTx = false; }
      return 0;
    }
    if (self::isMulti($s)) { $this->sequence($s); return 0; }
    return $this->run($s, [])['affected_row_count'] ?? 0;
  }
  public function query(string $sql): TursoStatement { $st = new TursoStatement($this, $sql); $st->execute(); return $st; }
  public function prepare(string $sql): TursoStatement { return new TursoStatement($this, $sql); }
  public function lastInsertId(): string { return (string) $this->lastId; }
  public function inTransaction(): bool { return $this->inTx; }

  // ---------- statements ----------
  public function run(string $sql, array $args): array {
    $res = $this->pipeline([['type' => 'execute', 'stmt' => ['sql' => $sql, 'args' => array_map([self::class, 'encode'], array_values($args))]]]);
    $result = $res[0]['response']['result'] ?? [];
    if (isset($result['last_insert_rowid']) && $result['last_insert_rowid'] !== null) $this->lastId = (int) $result['last_insert_rowid'];
    return $result;
  }
  private function sequence(string $sql): void {
    $this->pipeline([['type' => 'sequence', 'sql' => $sql]]);
  }

  // ---------- transport ----------
  // The free database plan allows only a few connections at once. When it says so, wait a moment and try again
  // (a few times, with a growing pause) instead of failing the page.
  private function pipeline(array $requests, bool $retry = true): array {
    $attempt = 0;
    while (true) {
      try { return $this->pipelineOnce($requests, $retry); }
      catch (TursoError $e) {
        $busy = preg_match('/connections? limit|concurrency|too many (requests|connections)|rate limit|temporarily|HTTP (429|502|503|504)/i', $e->getMessage());
        if (!$busy || $attempt >= 6 || ($this->inTx && $this->baton !== null)) throw $e;
        $attempt++;
        usleep((int) (150000 * $attempt * (1 + mt_rand(0, 60) / 100)));
      }
    }
  }
  private function pipelineOnce(array $requests, bool $retry = true): array {
    $this->queries++;
    $body = json_encode(['baton' => $this->baton, 'requests' => $requests], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    if (!$this->curl) $this->curl = curl_init();
    curl_setopt_array($this->curl, [
      CURLOPT_URL => $this->url . '/v2/pipeline',
      CURLOPT_POST => true,
      CURLOPT_POSTFIELDS => $body,
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_HTTPHEADER => array_values(array_filter([
        'Content-Type: application/json',
        $this->token !== '' ? 'Authorization: Bearer ' . $this->token : null,
      ])),
      CURLOPT_CONNECTTIMEOUT => 10,
      CURLOPT_TIMEOUT => 25,
      CURLOPT_TCP_KEEPALIVE => 1,
    ]);
    $raw = curl_exec($this->curl);
    $code = (int) curl_getinfo($this->curl, CURLINFO_RESPONSE_CODE);
    if ($raw === false) throw new TursoError('Could not reach the database: ' . curl_error($this->curl));
    $json = json_decode($raw, true);
    if ($code >= 400 || !is_array($json)) {
      // An expired stream outside a transaction: start a fresh one and try once more.
      if ($retry && !$this->inTx && $this->baton !== null && $code >= 400 && $code < 500) {
        $this->open();
        return $this->pipeline($requests, false);
      }
      $msg = is_array($json) ? ($json['message'] ?? $json['error'] ?? $raw) : $raw;
      throw new TursoError("Database error (HTTP $code): " . (is_string($msg) ? $msg : json_encode($msg)));
    }
    $this->baton = $json['baton'] ?? null;
    if (!empty($json['base_url'])) $this->url = rtrim($json['base_url'], '/');
    $results = $json['results'] ?? [];
    // The opening probe may fail on a brand-new database (no settings table yet): that is fine.
    if (!$this->isOpenProbe($requests)) {
      foreach ($results as $r) {
        if (($r['type'] ?? '') === 'error') throw new TursoError($r['error']['message'] ?? 'Database error');
      }
    }
    return $results;
  }
  private function isOpenProbe(array $requests): bool {
    return count($requests) === 2 && ($requests[0]['stmt']['sql'] ?? '') === 'PRAGMA foreign_keys = ON';
  }

  // ---------- values ----------
  public static function encode($v): array {
    if ($v === null) return ['type' => 'null'];
    if (is_bool($v)) return ['type' => 'integer', 'value' => $v ? '1' : '0'];
    if (is_int($v)) return ['type' => 'integer', 'value' => (string) $v];
    if (is_float($v)) return ['type' => 'float', 'value' => $v];
    return ['type' => 'text', 'value' => (string) $v];
  }
  public static function decode($cell) {
    if (!is_array($cell)) return $cell;
    switch ($cell['type'] ?? 'null') {
      case 'integer': return (int) $cell['value'];
      case 'float': return (float) $cell['value'];
      case 'text': return (string) $cell['value'];
      case 'blob': return base64_decode($cell['base64'] ?? '');
      default: return null;
    }
  }

  // True when the SQL holds more than one statement (the schema); semicolons inside quotes ignored.
  private static function isMulti(string $sql): bool {
    $stripped = preg_replace("/'(?:[^']|'')*'/", "''", $sql);
    $stripped = preg_replace('/--[^\n]*/', '', $stripped);
    $parts = array_filter(array_map('trim', explode(';', $stripped)), 'strlen');
    return count($parts) > 1;
  }
}

final class TursoStatement {
  private array $args = [];
  private array $rows = [];
  private array $cols = [];
  private int $pos = 0;
  private int $changes = 0;

  public function __construct(private TursoDB $db, private string $sql) {}

  public function bindValue($param, $value, $type = null): bool {
    $this->args[is_int($param) ? $param - 1 : count($this->args)] = $value;
    return true;
  }
  public function execute(?array $params = null): bool {
    if ($params !== null) $this->args = array_values($params);
    ksort($this->args);
    $r = $this->db->run($this->sql, $this->args);
    $this->cols = array_map(fn ($c) => $c['name'] ?? '', $r['cols'] ?? []);
    $this->rows = $r['rows'] ?? [];
    $this->changes = (int) ($r['affected_row_count'] ?? 0);
    $this->pos = 0;
    return true;
  }
  public function fetch() {
    if ($this->pos >= count($this->rows)) return false;
    $row = $this->rows[$this->pos++];
    $out = [];
    foreach ($this->cols as $i => $name) $out[$name] = TursoDB::decode($row[$i] ?? null);
    return $out;
  }
  public function fetchAll(): array {
    $all = [];
    while (($r = $this->fetch()) !== false) $all[] = $r;
    return $all;
  }
  public function fetchColumn(int $i = 0) {
    if ($this->pos >= count($this->rows)) return false;
    return TursoDB::decode($this->rows[$this->pos++][$i] ?? null);
  }
  public function rowCount(): int { return $this->changes; }
}
