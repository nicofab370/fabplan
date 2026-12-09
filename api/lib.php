<?php
/* FabPlan — fonctions du serveur : base, comptes, vérification des mots de passe existants. */
declare(strict_types=1);

function fp_config(): array {
  static $c = null;
  if ($c !== null) return $c;
  $c = require __DIR__ . '/config.sample.php';
  $f = getenv('FABPLAN_CONFIG') ?: __DIR__ . '/config.php';
  if (is_file($f)) $c = array_replace_recursive($c, require $f);
  if ($c['auth'] === 'auto') $c['auth'] = is_file(fp_interne()) ? 'fabri' : 'local';
  if ($c['auth'] === 'fabri') require_once fp_interne();
  return $c;
}
/* espace interne de fabri.live : FabPlan est dans www/plan/, l'espace interne dans www/interne/ */
function fp_interne(): string { return dirname(__DIR__, 2) . '/interne/_lib/auth.php'; }
function fp_fabri(): bool { return fp_config()['auth'] === 'fabri'; }

function fp_out($data, int $code = 200): void {
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}
function fp_fail(string $msg, int $code = 400): void { fp_out(['ok' => false, 'error' => $msg], $code); }

function fp_pdo(string $dsn, ?string $u, ?string $p): PDO {
  if (strpos($dsn, 'sqlite:') === 0) { $dir = dirname(substr($dsn, 7)); if (!is_dir($dir)) @mkdir($dir, 0700, true); }
  $db = new PDO($dsn, $u, $p, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
  return $db;
}

function fp_db(): PDO {
  static $db = null;
  if ($db) return $db;
  $c = fp_config();
  $dsn = $c['dsn'] ?: 'sqlite:' . ($c['auth'] === 'fabri' ? data_dir() : dirname(__DIR__) . '/data') . '/fabplan.sqlite';
  $db = fp_pdo($dsn, $c['db_user'], $c['db_pass']);
  $t = fp_t(''); $my = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
  $id = $my ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  $big = $my ? 'LONGTEXT' : 'TEXT';
  $eng = $my ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
  $db->exec("CREATE TABLE IF NOT EXISTS {$t}users (id $id, email VARCHAR(190) NOT NULL UNIQUE, name VARCHAR(190) NOT NULL, hash VARCHAR(255) NOT NULL, created INT NOT NULL)$eng");
  $db->exec("CREATE TABLE IF NOT EXISTS {$t}plans (id $id, owner VARCHAR(64) NOT NULL, name VARCHAR(200) NOT NULL, doc $big NOT NULL, size INT NOT NULL, updated INT NOT NULL)$eng");
  $db->exec("CREATE TABLE IF NOT EXISTS {$t}attempts (ip VARCHAR(64) NOT NULL, t INT NOT NULL)$eng");
  // plans partagés avec l'équipe + auteur de la dernière modification (ajoutés aux anciennes bases)
  foreach (['shared INT NOT NULL DEFAULT 0', "owner_name VARCHAR(190) NOT NULL DEFAULT ''", "editor VARCHAR(190) NOT NULL DEFAULT ''", "editor_key VARCHAR(64) NOT NULL DEFAULT ''"] as $col) {
    try { $db->exec("ALTER TABLE {$t}plans ADD COLUMN $col"); } catch (Throwable $e) { /* colonne déjà là */ }
  }
  return $db;
}
function fp_t(string $name): string { return preg_replace('/[^A-Za-z0-9_]/', '', fp_config()['prefix']) . $name; }

/* ---------- session ---------- */
function fp_session(): void {
  if (session_status() === PHP_SESSION_ACTIVE) return;
  $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
  session_name('fabplan');
  session_set_cookie_params(['lifetime' => 60 * 60 * 24 * 30, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Lax']);
  session_start();
}
function fp_user(): ?array {
  if (fp_fabri()) {
    // compte de l'espace interne, avec le droit « Plan » (cases à cocher dans Réglages ; toujours pour un admin)
    $u = current_user();
    if (!$u || (function_exists('can_page') && !can_page($u, 'plan'))) return null;
    return ['key' => 'int:' . $u['login'], 'name' => (string)($u['name'] ?? $u['login']), 'email' => '', 'admin' => !empty($u['admin'])];
  }
  fp_session(); return $_SESSION['fp_user'] ?? null;
}
function fp_need_user(): array { $u = fp_user(); if (!$u) fp_fail('Connexion requise', 401); return $u; }

/* ---------- anti-force brute : 10 échecs / 15 min par adresse ---------- */
function fp_ip(): string { return substr((string)($_SERVER['REMOTE_ADDR'] ?? '?'), 0, 64); }
function fp_throttle(): void {
  $db = fp_db(); $t = fp_t('attempts');
  $db->prepare("DELETE FROM $t WHERE t < ?")->execute([time() - 900]);
  $q = $db->prepare("SELECT COUNT(*) n FROM $t WHERE ip = ?"); $q->execute([fp_ip()]);
  if ((int)$q->fetch()['n'] >= 10) fp_fail('Trop de tentatives : réessayez dans 15 minutes', 429);
}
function fp_failed_attempt(): void { fp_db()->prepare('INSERT INTO ' . fp_t('attempts') . ' (ip, t) VALUES (?, ?)')->execute([fp_ip(), time()]); }

/* ---------- vérification des mots de passe (comptes existants) ----------
   password_hash PHP (bcrypt / argon2), WordPress ≥ 6.8 ($wp$…), anciens WordPress / phpBB (phpass $P$ / $H$). */
function fp_check_password(string $pw, string $hash): bool {
  if ($hash === '') return false;
  if (strpos($hash, '$wp$') === 0) {
    $pre = base64_encode(hash_hmac('sha384', trim($pw), 'wp-sha384', true));
    return password_verify($pre, substr($hash, 3));
  }
  if (strpos($hash, '$P$') === 0 || strpos($hash, '$H$') === 0) return hash_equals($hash, fp_phpass($pw, $hash));
  return password_verify($pw, $hash);
}
function fp_phpass(string $pw, string $setting): string {
  $itoa = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  $count = strpos($itoa, $setting[3]); if ($count === false || $count < 7 || $count > 30) return '*';
  $salt = substr($setting, 4, 8); if (strlen($salt) !== 8) return '*';
  $n = 1 << $count; $h = md5($salt . $pw, true);
  do { $h = md5($h . $pw, true); } while (--$n);
  $out = substr($setting, 0, 12); $i = 0; $len = 16;
  do {
    $v = ord($h[$i++]); $out .= $itoa[$v & 0x3f];
    if ($i < $len) $v |= ord($h[$i]) << 8; $out .= $itoa[($v >> 6) & 0x3f]; if ($i++ >= $len) break;
    if ($i < $len) $v |= ord($h[$i]) << 16; $out .= $itoa[($v >> 12) & 0x3f]; if ($i++ >= $len) break;
    $out .= $itoa[($v >> 18) & 0x3f];
  } while ($i < $len);
  return $out;
}

/* ---------- connexion ---------- */
function fp_login(string $login, string $pw): ?array {
  $c = fp_config();
  if ($c['auth'] === 'external') {
    $x = $c['external'];
    $db = !empty($x['ext_dsn']) ? fp_pdo($x['ext_dsn'], $x['ext_user'] ?? null, $x['ext_pass'] ?? null) : fp_db();
    $col = fn($s) => '`' . str_replace('`', '', (string)$s) . '`';
    $cols = array_map($col, (array)$x['login']);
    $w = '(' . implode(' OR ', array_map(fn($k) => "$k = ?", $cols)) . ')' . (!empty($x['where']) ? ' AND (' . $x['where'] . ')' : '');
    $sql = 'SELECT ' . $col($x['id']) . ' AS id, ' . $col($x['name']) . ' AS name, ' . $col($x['hash']) . ' AS hash, ' . $cols[0] . ' AS email FROM ' . $col($x['table']) . " WHERE $w LIMIT 1";
    if ($db->getAttribute(PDO::ATTR_DRIVER_NAME) !== 'mysql') $sql = str_replace('`', '"', $sql);
    $q = $db->prepare($sql); $q->execute(array_fill(0, count($cols), $login));
    $r = $q->fetch();
    if (!$r || !fp_check_password($pw, (string)$r['hash'])) return null;
    return ['key' => 'ext:' . $r['id'], 'name' => (string)($r['name'] ?: $r['email']), 'email' => (string)$r['email']];
  }
  $q = fp_db()->prepare('SELECT * FROM ' . fp_t('users') . ' WHERE email = ?'); $q->execute([strtolower(trim($login))]);
  $r = $q->fetch();
  if (!$r || !password_verify($pw, $r['hash'])) return null;
  return ['key' => 'loc:' . $r['id'], 'name' => $r['name'], 'email' => $r['email']];
}
