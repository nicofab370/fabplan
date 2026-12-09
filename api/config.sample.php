<?php
/* FabPlan — configuration du serveur (comptes + plans enregistrés).
   Copier ce fichier en « config.php » dans le même dossier SUR LE SERVEUR, puis l'adapter.
   config.php n'est jamais dans le dépôt ni envoyé par le déploiement FTP : les mots de passe restent sur le serveur.
   Sans config.php :
   - sur le site fabri.live (dossier interne/ à côté) : comptes de l'espace interne, base SQLite dans fabri-prive/ ;
   - ailleurs : base SQLite dans ../data/ et comptes FabPlan autonomes. */
return [
  // --- base de données ---
  // MySQL OVH (Hébergement > Bases de données) :
  // 'dsn' => 'mysql:host=xxxxx.mysql.db;dbname=xxxxx;charset=utf8mb4', 'db_user' => 'xxxxx', 'db_pass' => '********',
  'dsn' => null,                  // null = SQLite (fabri-prive/fabplan.sqlite sur fabri.live, sinon ../data/fabplan.sqlite)
  'db_user' => null,
  'db_pass' => null,
  'prefix' => 'fp_',              // préfixe des tables créées par FabPlan (fp_users, fp_plans, fp_attempts)

  // --- comptes ---
  // 'auto'     : 'fabri' si l'espace interne de fabri.live est à côté (../interne/), sinon 'local'
  // 'fabri'    : comptes de l'espace interne fabri.live (droit « Plan » coché dans Réglages)
  // 'local'    : comptes FabPlan (inscription dans FabPlan)
  // 'external' : connexion avec les comptes EXISTANTS de ton site (table lue, jamais modifiée)
  'auth' => 'auto',
  'allow_register' => true,       // inscription libre dans FabPlan (mode local)
  'register_url' => '',           // mode external : lien « Créer un compte » vers ton site (ex. https://fabri.live/inscription)

  // mode external : où trouver tes utilisateurs (même base que 'dsn', ou une autre avec 'ext_dsn' / 'ext_user' / 'ext_pass')
  'external' => [
    // 'ext_dsn' => 'mysql:host=xxxxx.mysql.db;dbname=xxxxx;charset=utf8mb4', 'ext_user' => '…', 'ext_pass' => '…',
    'table' => 'users',           // WordPress : 'wp_users'
    'id' => 'id',                 // WordPress : 'ID'
    'login' => ['email'],         // colonnes acceptées comme identifiant ; WordPress : ['user_email', 'user_login']
    'name' => 'name',             // WordPress : 'display_name'
    'hash' => 'password',         // WordPress : 'user_pass'
    'where' => '',                // filtre facultatif, ex. "active = 1"
  ],

  'max_plan_mb' => 25,            // taille max d'un plan (les fonds image sont inclus)
];
