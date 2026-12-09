/* FabPlan — tests du serveur (api/ en PHP) : comptes, plans, comptes existants du site, interface « Mes plans ».
   node tests/server.test.js   (nécessite php avec pdo_sqlite ; ignoré sinon) */
"use strict";
const { spawn, execSync } = require("node:child_process");
const assert = require("node:assert");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");

try { execSync("php -m | grep -qi pdo_sqlite"); } catch (e) { console.log("php / pdo_sqlite absent : tests serveur ignorés"); process.exit(0); }

const ROOT = path.join(__dirname, ".."), TMP = fs.mkdtempSync(path.join(os.tmpdir(), "fabplan-")), PORT = 8700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT}/`;
let passed = 0, failed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log("  ✓ " + name); } catch (e) { failed++; console.log("  ✗ " + name + "\n    " + (e && e.message)); } };

function server(config) {
  const cfg = path.join(TMP, "config-" + Math.random().toString(36).slice(2) + ".php");
  fs.writeFileSync(cfg, "<?php return " + config + ";");
  const p = spawn("php", ["-S", `127.0.0.1:${PORT}`, "-t", ROOT], { env: Object.assign({}, process.env, { FABPLAN_CONFIG: cfg }), stdio: "ignore" });
  return new Promise(r => setTimeout(() => r(p), 600));
}
/* petit client avec cookie de session */
function client() {
  let cookie = "";
  return async (a, body, q, ct) => {
    const r = await fetch(BASE + "api/?a=" + a + (q || ""), body ? { method: "POST", headers: { "Content-Type": ct || "application/json", cookie }, body: typeof body === "string" ? body : JSON.stringify(body) } : { headers: { cookie } });
    const sc = r.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0];
    return Object.assign(await r.json(), { status: r.status });
  };
}

(async () => {
  console.log("FabPlan — tests serveur");
  let srv = await server(`['dsn' => 'sqlite:${TMP}/local.sqlite', 'auth' => 'local', 'allow_register' => true]`);
  const A = client(), B = client();

  await test("inscription, session, déconnexion, reconnexion", async () => {
    assert.deepStrictEqual((await A("me")).user, null);
    assert.strictEqual((await A("register", { email: "x", password: "12345678" })).error, "Adresse e-mail invalide");
    assert.match((await A("register", { email: "a@ex.be", password: "court" })).error, /8 caractères/);
    const r = await A("register", { email: "A@ex.be", name: "Alice", password: "motdepasse1" });
    assert.ok(r.ok && r.user.name === "Alice" && r.user.email === "a@ex.be");
    assert.strictEqual((await A("me")).user.name, "Alice");
    assert.match((await B("register", { email: "a@ex.be", password: "autrechose" })).error, /existe déjà/);
    await A("logout", {});
    assert.strictEqual((await A("me")).user, null);
    assert.strictEqual((await A("login", { email: "a@ex.be", password: "faux12345" })).status, 401);
    assert.ok((await A("login", { email: "a@ex.be", password: "motdepasse1" })).ok);
  });

  await test("plans : enregistrer, lister, ouvrir, mettre à jour, supprimer ; invisibles pour un autre compte", async () => {
    assert.strictEqual((await B("plans")).status, 401);
    const s = await A("save", { name: "Festival", doc: { items: [{ id: "a", type: "heras" }], meta: { event: "Festival" } } });
    assert.ok(s.ok && s.id > 0);
    const l = await A("plans"); assert.deepStrictEqual(l.plans.map(p => p.name), ["Festival"]);
    const g = await A("plan", null, "&id=" + s.id); assert.strictEqual(g.doc.items[0].type, "heras");
    assert.ok((await A("save", { id: s.id, name: "Festival v2", doc: { items: [] } })).ok);
    assert.strictEqual((await A("plan", null, "&id=" + s.id)).name, "Festival v2");
    await B("register", { email: "b@ex.be", password: "motdepasse2" });
    assert.strictEqual((await B("plan", null, "&id=" + s.id)).status, 404, "plan d'un autre compte");
    assert.strictEqual((await B("save", { id: s.id, name: "pirate", doc: { items: [] } })).status, 404);
    assert.strictEqual((await B("delete", { id: s.id })).ok, false);
    assert.ok((await A("delete", { id: s.id })).ok);
    assert.strictEqual((await A("plans")).plans.length, 0);
  });

  await test("plans partagés : visibles et modifiables par l'équipe, seul le propriétaire partage / supprime, conflit détecté", async () => {
    const C = client(); await C("register", { email: "c@ex.be", name: "Chloé", password: "motdepasse3" });
    const s = await A("save", { name: "Commun", doc: { items: [] }, shared: true });
    const priv = await A("save", { name: "Privé", doc: { items: [] } });
    const l = (await C("plans")).plans; assert.deepStrictEqual(l.map(p => [p.name, p.mine, p.owner]), [["Commun", false, "Alice"]]);
    const o = await C("plan", null, "&id=" + s.id); assert.ok(o.ok && !o.mine);
    assert.strictEqual((await C("plan", null, "&id=" + priv.id)).status, 404, "plan privé invisible");
    // Chloé modifie le plan partagé
    const c1 = await C("save", { id: s.id, name: "Commun", doc: { items: [{ id: "x" }] }, base: o.updated, shared: false });
    assert.ok(c1.ok && c1.shared === true, "ne peut pas retirer le partage");
    // Alice enregistre une version ouverte AVANT la modification de Chloé : conflit
    await new Promise(r => setTimeout(r, 1100));
    const conf = await A("save", { id: s.id, name: "Commun", doc: { items: [] }, base: o.updated - 1 });
    assert.strictEqual(conf.status, 409); assert.strictEqual(conf.by, "Chloé");
    assert.ok((await A("save", { id: s.id, name: "Commun", doc: { items: [] }, base: o.updated - 1, force: true })).ok, "forcer");
    assert.strictEqual((await C("share", { id: s.id, shared: false })).ok, false);
    assert.strictEqual((await C("delete", { id: s.id })).ok, false);
    assert.ok((await A("share", { id: s.id, shared: false })).ok);
    assert.strictEqual((await C("plans")).plans.length, 0, "plus partagé");
    await A("delete", { id: s.id }); await A("delete", { id: priv.id });
  });

  await test("sécurité : POST non JSON refusé (CSRF), GET sur une action d'écriture refusé, anti force brute", async () => {
    assert.strictEqual((await A("save", "name=x", "", "application/x-www-form-urlencoded")).status, 415);
    assert.strictEqual((await A("logout")).status, 405);
    const C = client();
    let last;
    for (let i = 0; i < 11; i++) last = await C("login", { email: "a@ex.be", password: "mauvais" + i });
    assert.strictEqual(last.status, 429, "bloqué après 10 échecs");
  });
  srv.kill();

  // comptes EXISTANTS du site : table « users » (bcrypt) + WordPress (wp_users, hash $wp$ de WP ≥ 6.8)
  const site = path.join(TMP, "site.sqlite");
  execSync(`php -r '
    $db = new PDO("sqlite:${site}");
    $db->exec("CREATE TABLE wp_users (ID INTEGER PRIMARY KEY, user_login TEXT, user_email TEXT, user_pass TEXT, display_name TEXT)");
    $wp = "\\$wp" . password_hash(base64_encode(hash_hmac("sha384", "secretWP", "wp-sha384", true)), PASSWORD_BCRYPT);
    $q = $db->prepare("INSERT INTO wp_users VALUES (?,?,?,?,?)");
    $q->execute([7, "nico", "nico@fabri.live", $wp, "Nico"]);
    $q->execute([8, "paul", "paul@fabri.live", password_hash("secretBC", PASSWORD_DEFAULT), "Paul"]);
  '`);
  srv = await server(`['dsn' => 'sqlite:${TMP}/plans.sqlite', 'auth' => 'external', 'register_url' => 'https://exemple.be/inscription',
    'external' => ['ext_dsn' => 'sqlite:${site}', 'table' => 'wp_users', 'id' => 'ID', 'login' => ['user_email', 'user_login'], 'name' => 'display_name', 'hash' => 'user_pass']]`);
  await test("comptes existants du site : connexion par e-mail ou identifiant (WordPress $wp$, bcrypt), pas d'inscription FabPlan", async () => {
    const W = client(), P = client();
    const me = await W("me"); assert.strictEqual(me.register, false); assert.strictEqual(me.register_url, "https://exemple.be/inscription");
    assert.strictEqual((await W("register", { email: "z@ex.be", password: "motdepasse1" })).status, 403);
    assert.strictEqual((await W("login", { email: "nico", password: "mauvais" })).status, 401);
    const r = await W("login", { email: "nico", password: "secretWP" }); assert.ok(r.ok && r.user.name === "Nico", JSON.stringify(r));
    assert.ok((await P("login", { email: "paul@fabri.live", password: "secretBC" })).ok);
    const s = await W("save", { name: "Plan de Nico", doc: { items: [] } });
    assert.strictEqual((await P("plans")).plans.length, 0, "chacun ses plans");
    assert.strictEqual((await W("plans")).plans[0].id, s.id);
  });
  srv.kill();

  // interface : bouton Connexion → inscription → enregistrer → rouvrir
  srv = await server(`['dsn' => 'sqlite:${TMP}/ui.sqlite']`);
  await test("interface : Connexion, création de compte, enregistrer le plan, le rouvrir après rechargement", async () => {
    let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("    (playwright absent : test d'interface ignoré)"); return; }
    const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1400, height: 850 } });
    page.on("dialog", d => d.accept());
    try {
      await page.goto(BASE + "index.html"); await page.waitForTimeout(500);
      await page.waitForSelector("#cloud-btn:not(.hidden)");
      assert.strictEqual(await page.textContent("#cloud-btn"), "👤 Connexion");
      await page.click("#cloud-btn"); await page.click("#cl-switch");
      await page.fill("#cl-name", "Test"); await page.fill("#cl-email", "t@ex.be"); await page.fill("#cl-pw", "motdepasse1");
      await page.click('#cl-form button[type="submit"]');
      await page.waitForSelector("#cl-new");
      await page.evaluate(() => { FP.store.addPath("heras", [[0, 0], [7, 0]]); FP.store.addPath("heras", [[0, 2], [7, 2]]); FP.store.commit(); });
      await page.fill("#cl-pname", "Mon festival"); await page.click("#cl-new");
      await page.waitForSelector(".cl-list tr.on");
      assert.match(await page.textContent(".cl-list"), /Mon festival/);
      await page.evaluate(() => { FP.ui.closeModal(); FP.store.reset(); });
      await page.reload(); await page.waitForSelector("#cloud-btn:not(.hidden)");
      assert.strictEqual(await page.textContent("#cloud-btn"), "☁ Mes plans", "session gardée");
      await page.evaluate(() => FP.store.reset());
      await page.click("#cloud-btn"); await page.click(".cl-list [data-o]");
      await page.waitForFunction(() => FP.store.doc.items.length === 2);
      // mise à jour du même plan
      await page.evaluate(() => { FP.store.addPath("heras", [[0, 5], [7, 5]]); FP.store.commit(); });
      await page.click("#cloud-btn"); await page.click("#cl-upd");
      await page.waitForFunction(() => /enregistré sur le serveur/.test(document.body.textContent));
      const n = await page.evaluate(async () => (await FP.cloud.call("plans")).plans.length);
      assert.strictEqual(n, 1, "mis à jour, pas dupliqué");
    } finally { await browser.close(); }
  });
  srv.kill();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`\n${passed} OK, ${failed} échec(s)`);
  process.exitCode = failed ? 1 : 0;
})();
