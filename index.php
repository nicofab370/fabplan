<?php
/* FabPlan sur fabri.live (dossier www/plan/) : page réservée aux comptes de l'espace interne qui ont le droit « Plan »,
   avec le menu ☰ commun. Ailleurs (sans dossier interne/ à côté), index.html est servi tel quel. */
$auth = dirname(__DIR__) . '/interne/_lib/auth.php';
$head = '';
if (is_file($auth)) {
    require $auth;
    $U = function_exists('require_page') ? require_page('plan') : require_login();
    session_write_close();
    $head = '<script src="/interne/menu.js" defer></script>'
        . '<style>#topbar .fm-btn{color:#334155;margin:0 2px 0 -4px}#topbar .fm-btn:hover{background:#e2e8f0}</style>';
    header('X-Robots-Tag: noindex, nofollow');
}
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
header('X-Frame-Options: SAMEORIGIN');
echo preg_replace('/<\/head>/i', $head . '</head>', (string)file_get_contents(__DIR__ . '/index.html'), 1);
