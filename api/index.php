<?php
/* FabPlan — API : comptes et plans enregistrés sur le serveur.
   GET  ?a=me | ?a=plans | ?a=plan&id=N
   POST ?a=register | login | logout | save | share | delete   (corps JSON)
   Plans : chacun les siens + ceux partagés avec l'équipe (ouvrir / modifier ; seul le propriétaire partage ou supprime). */
declare(strict_types=1);
require __DIR__ . '/lib.php';

try {
  $a = (string)($_GET['a'] ?? 'me');
  $c = fp_config();
  $in = [];
  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // JSON uniquement : un formulaire d'un autre site ne peut pas envoyer ce type sans être bloqué par le navigateur (CSRF)
    if (stripos((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') !== 0) fp_fail('Requête refusée', 415);
    $raw = file_get_contents('php://input');
    if (strlen((string)$raw) > $c['max_plan_mb'] * 1048576 + 65536) fp_fail('Plan trop lourd (max ' . $c['max_plan_mb'] . ' Mo)', 413);
    $in = json_decode((string)$raw, true);
    if (!is_array($in)) fp_fail('JSON invalide');
  } elseif (in_array($a, ['register', 'login', 'logout', 'save', 'delete', 'share'], true)) fp_fail('POST requis', 405);

  if (fp_fabri() && in_array($a, ['register', 'login', 'logout'], true)) fp_fail('Connexion par l\'espace interne', 403);
  switch ($a) {
    case 'me':
      fp_out(['ok' => true, 'user' => fp_user() ? ['name' => fp_user()['name'], 'email' => fp_user()['email']] : null,
        'auth' => $c['auth'], 'register' => $c['auth'] === 'local' && $c['allow_register'], 'register_url' => $c['register_url'],
        'login_url' => fp_fabri() ? '/interne/login.php?r=' . rawurlencode('/plan/') : '']);

    case 'register': {
      if ($c['auth'] !== 'local' || !$c['allow_register']) fp_fail('Inscription fermée', 403);
      fp_throttle();
      $email = strtolower(trim((string)($in['email'] ?? ''))); $name = trim((string)($in['name'] ?? '')); $pw = (string)($in['password'] ?? '');
      if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fp_fail('Adresse e-mail invalide');
      if (strlen($pw) < 8) fp_fail('Mot de passe : 8 caractères minimum');
      $name = mb_substr($name !== '' ? $name : explode('@', $email)[0], 0, 120);
      $db = fp_db(); $t = fp_t('users');
      $q = $db->prepare("SELECT id FROM $t WHERE email = ?"); $q->execute([$email]);
      if ($q->fetch()) { fp_failed_attempt(); fp_fail('Un compte existe déjà avec cette adresse'); }
      $db->prepare("INSERT INTO $t (email, name, hash, created) VALUES (?, ?, ?, ?)")->execute([$email, $name, password_hash($pw, PASSWORD_DEFAULT), time()]);
      fp_session(); session_regenerate_id(true);
      $_SESSION['fp_user'] = ['key' => 'loc:' . $db->lastInsertId(), 'name' => $name, 'email' => $email];
      fp_out(['ok' => true, 'user' => ['name' => $name, 'email' => $email]]);
    }

    case 'login': {
      fp_throttle();
      $u = fp_login((string)($in['email'] ?? ''), (string)($in['password'] ?? ''));
      if (!$u) { fp_failed_attempt(); fp_fail('Identifiant ou mot de passe incorrect', 401); }
      fp_session(); session_regenerate_id(true);
      $_SESSION['fp_user'] = $u;
      fp_out(['ok' => true, 'user' => ['name' => $u['name'], 'email' => $u['email']]]);
    }

    case 'logout':
      fp_session(); $_SESSION = []; session_destroy();
      fp_out(['ok' => true]);

    case 'plans': {
      // ses plans + ceux que les autres partagent avec l'équipe
      $u = fp_need_user();
      $q = fp_db()->prepare('SELECT id, owner, owner_name, name, size, updated, shared, editor FROM ' . fp_t('plans') . ' WHERE owner = ? OR shared = 1 ORDER BY updated DESC'); $q->execute([$u['key']]);
      fp_out(['ok' => true, 'plans' => array_map(fn($r) => ['id' => (int)$r['id'], 'name' => $r['name'], 'size' => (int)$r['size'], 'updated' => (int)$r['updated'],
        'mine' => $r['owner'] === $u['key'], 'owner' => $r['owner'] === $u['key'] ? $u['name'] : ($r['owner_name'] ?: '?'), 'shared' => (bool)$r['shared'], 'editor' => $r['editor']], $q->fetchAll())]);
    }

    case 'plan': {
      $u = fp_need_user();
      $q = fp_db()->prepare('SELECT * FROM ' . fp_t('plans') . ' WHERE id = ? AND (owner = ? OR shared = 1)'); $q->execute([(int)($_GET['id'] ?? 0), $u['key']]);
      $r = $q->fetch(); if (!$r) fp_fail('Plan introuvable', 404);
      fp_out(['ok' => true, 'id' => (int)$r['id'], 'name' => $r['name'], 'updated' => (int)$r['updated'], 'mine' => $r['owner'] === $u['key'],
        'shared' => (bool)$r['shared'], 'owner' => $r['owner_name'], 'editor' => $r['editor'], 'doc' => json_decode($r['doc'], true)]);
    }

    case 'save': {
      $u = fp_need_user();
      $name = mb_substr(trim((string)($in['name'] ?? '')) ?: 'Plan sans nom', 0, 200);
      if (!isset($in['doc']) || !is_array($in['doc'])) fp_fail('Plan manquant');
      $doc = json_encode($in['doc'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
      $db = fp_db(); $t = fp_t('plans'); $id = (int)($in['id'] ?? 0); $now = time();
      if ($id) {
        $q = $db->prepare("SELECT owner, shared, updated, editor, editor_key FROM $t WHERE id = ? AND (owner = ? OR shared = 1)"); $q->execute([$id, $u['key']]);
        $r = $q->fetch(); if (!$r) fp_fail('Plan introuvable', 404);
        // plan partagé modifié par quelqu'un d'autre depuis qu'on l'a ouvert : on ne l'écrase pas sans confirmation
        $base = (int)($in['base'] ?? 0);
        if ($base && (int)$r['updated'] > $base && $r['editor_key'] !== $u['key'] && empty($in['force']))
          fp_out(['ok' => false, 'error' => 'conflict', 'by' => $r['editor'], 'updated' => (int)$r['updated']], 409);
        $mine = $r['owner'] === $u['key'];
        $shared = $mine && isset($in['shared']) ? (int)!empty($in['shared']) : (int)$r['shared'];
        $db->prepare("UPDATE $t SET name = ?, doc = ?, size = ?, updated = ?, shared = ?, editor = ?, editor_key = ? WHERE id = ?")
          ->execute([$name, $doc, strlen($doc), $now, $shared, $u['name'], $u['key'], $id]);
      } else {
        $shared = (int)!empty($in['shared']);
        $db->prepare("INSERT INTO $t (owner, owner_name, name, doc, size, updated, shared, editor, editor_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
          ->execute([$u['key'], $u['name'], $name, $doc, strlen($doc), $now, $shared, $u['name'], $u['key']]);
        $id = (int)$db->lastInsertId(); $mine = true;
      }
      fp_out(['ok' => true, 'id' => $id, 'name' => $name, 'updated' => $now, 'shared' => (bool)$shared, 'mine' => $mine]);
    }

    case 'share': {
      // partager / ne plus partager : seulement le propriétaire
      $u = fp_need_user();
      $q = fp_db()->prepare('UPDATE ' . fp_t('plans') . ' SET shared = ? WHERE id = ? AND owner = ?'); $q->execute([(int)!empty($in['shared']), (int)($in['id'] ?? 0), $u['key']]);
      fp_out(['ok' => (bool)$q->rowCount()]);
    }

    case 'delete': {
      // seulement le propriétaire
      $u = fp_need_user();
      $q = fp_db()->prepare('DELETE FROM ' . fp_t('plans') . ' WHERE id = ? AND owner = ?'); $q->execute([(int)($in['id'] ?? 0), $u['key']]);
      fp_out(['ok' => (bool)$q->rowCount()]);
    }
  }
  fp_fail('Action inconnue', 404);
} catch (Throwable $e) {
  error_log('FabPlan API : ' . $e->getMessage());
  fp_fail('Erreur serveur', 500);
}
