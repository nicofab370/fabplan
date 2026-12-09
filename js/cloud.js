/* FabPlan — comptes et plans enregistrés sur le serveur (api/ en PHP, ex. fabri.live/fabplan).
   Les boutons n'apparaissent que si l'API répond (pas en fichier local ni sur GitHub Pages). */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const $ = id => document.getElementById(id);
  const esc = s => FP.esc(String(s == null ? "" : s));

  const K = (FP.cloud = {
    base: "api/",
    on: false,      // API disponible
    info: null,     // réponse de ?a=me
    user: null,
    cur: null,      // plan serveur ouvert : { id, name }

    async call(a, body, q) {
      const r = await fetch(this.base + "?a=" + a + (q || ""), body ? { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { credentials: "same-origin" });
      let j = null; try { j = await r.json(); } catch (e) { throw new Error("Serveur indisponible"); }
      if (!j.ok) throw new Error(j.error || "Erreur");
      return j;
    },
    async init() {
      if (!/^https?:$/.test(location.protocol)) return;
      try { this.info = await this.call("me"); } catch (e) { return; }
      this.on = true; this.user = this.info.user;
      try { this.cur = JSON.parse(sessionStorage.getItem("fabplan.cloud") || "null"); } catch (e) { /* rien */ }
      this.bar();
    },
    remember() { try { sessionStorage.setItem("fabplan.cloud", JSON.stringify(this.cur)); } catch (e) { /* rien */ } },
    bar() {
      const b = $("cloud-btn"); if (!b) return;
      b.classList.toggle("hidden", !this.on);
      b.textContent = this.user ? "☁ Mes plans" : "👤 Connexion";
      b.title = this.user ? `Connecté : ${this.user.name} — plans enregistrés sur le serveur` : "Se connecter pour enregistrer les plans sur le serveur";
    },
    open() { if (this.user) this.plansDialog(); else this.loginDialog(); },

    /* ---------- connexion / inscription ---------- */
    loginDialog(register) {
      const I = this.info || {}, canReg = I.register, ext = I.auth === "external";
      const reg = register && canReg;
      FP.ui.modal(`<h2>${reg ? "Créer un compte FabPlan" : "Connexion"}</h2>
        <p class="muted">${reg ? "Vos plans seront enregistrés sur le serveur et accessibles depuis n'importe quel ordinateur." : ext ? "Connectez-vous avec votre compte du site." : "Connectez-vous pour enregistrer vos plans sur le serveur."}</p>
        <form id="cl-form" class="cl-form" autocomplete="on">
          ${reg ? `<label>Nom <input id="cl-name" autocomplete="name" maxlength="120"></label>` : ""}
          <label>${ext ? "E-mail ou identifiant" : "E-mail"} <input id="cl-email" type="${ext ? "text" : "email"}" autocomplete="username" required></label>
          <label>Mot de passe <input id="cl-pw" type="password" autocomplete="${reg ? "new-password" : "current-password"}" ${reg ? 'minlength="8"' : ""} required></label>
          <div class="row" style="margin-top:8px"><button type="submit" class="primary">${reg ? "Créer le compte" : "Se connecter"}</button>
          ${canReg ? `<button type="button" id="cl-switch">${reg ? "J'ai déjà un compte" : "Créer un compte"}</button>` : I.register_url ? `<a href="${esc(I.register_url)}" target="_blank" rel="noopener">Créer un compte sur le site</a>` : ""}</div>
          <p id="cl-err" class="warn"></p>
        </form>`);
      if ($("cl-switch")) $("cl-switch").onclick = () => this.loginDialog(!reg);
      $(reg ? "cl-name" : "cl-email").focus();
      $("cl-form").onsubmit = async e => {
        e.preventDefault();
        const body = { email: $("cl-email").value.trim(), password: $("cl-pw").value };
        if (reg) body.name = $("cl-name").value.trim();
        try {
          const r = await this.call(reg ? "register" : "login", body);
          this.user = r.user; this.bar();
          FP.ui.msg(`Connecté : ${r.user.name}`);
          this.plansDialog();
        } catch (err) { $("cl-err").textContent = err.message; }
      };
    },
    async logout() {
      try { await this.call("logout", {}); } catch (e) { /* déjà déconnecté */ }
      this.user = null; this.cur = null; this.remember(); this.bar(); FP.ui.closeModal(); FP.ui.msg("Déconnecté");
    },

    /* ---------- mes plans ---------- */
    async plansDialog() {
      let list = [];
      try { list = (await this.call("plans")).plans; }
      catch (e) { if (/Connexion requise/.test(e.message)) { this.user = null; this.bar(); this.loginDialog(); return; } FP.ui.msg(e.message); return; }
      const S = FP.store, def = this.cur ? this.cur.name : S.doc.meta.event || S.doc.meta.title || "Plan";
      const d = t => new Date(t * 1000).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" });
      FP.ui.modal(`<h2>☁ Mes plans</h2>
        <p class="muted">Connecté : <b>${esc(this.user.name)}</b> (${esc(this.user.email)}) · <a href="#" id="cl-out">Se déconnecter</a></p>
        <div class="row"><label>Nom <input id="cl-pname" value="${esc(def)}" maxlength="200" style="min-width:260px"></label>
          ${this.cur ? `<button class="primary" id="cl-upd" title="Remplace la version enregistrée">💾 Enregistrer « ${esc(this.cur.name)} »</button><button id="cl-new">Enregistrer comme nouveau plan</button>` : `<button class="primary" id="cl-new">💾 Enregistrer le plan actuel</button>`}</div>
        <p id="cl-err" class="warn"></p>
        <table class="tbl cl-list"><thead><tr><th>Plan</th><th>Modifié</th><th>Taille</th><th></th></tr></thead><tbody>
        ${list.map(p => `<tr data-id="${p.id}"${this.cur && this.cur.id === p.id ? ' class="on"' : ""}><td><b>${esc(p.name)}</b></td><td>${d(p.updated)}</td><td>${Math.max(1, Math.round(p.size / 1024))} Ko</td>
          <td><button data-o="${p.id}">Ouvrir</button> <button data-del="${p.id}" title="Supprimer du serveur">🗑</button></td></tr>`).join("") || '<tr><td colspan="4" class="muted">Aucun plan enregistré pour l\'instant.</td></tr>'}
        </tbody></table>`);
      $("cl-out").onclick = e => { e.preventDefault(); this.logout(); };
      const name = () => $("cl-pname").value.trim() || "Plan sans nom";
      if ($("cl-upd")) $("cl-upd").onclick = () => this.save(this.cur.id, name());
      $("cl-new").onclick = () => this.save(0, name());
      document.querySelectorAll("[data-o]").forEach(b => b.onclick = () => this.load(+b.dataset.o));
      document.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
        const p = list.find(x => x.id === +b.dataset.del);
        if (!confirm(`Supprimer « ${p.name} » du serveur ?`)) return;
        await this.call("delete", { id: p.id });
        if (this.cur && this.cur.id === p.id) { this.cur = null; this.remember(); }
        this.plansDialog();
      });
    },
    async save(id, name) {
      try {
        const r = await this.call("save", { id, name, doc: FP.store.doc });
        this.cur = { id: r.id, name: r.name }; this.remember();
        FP.ui.msg(`Plan enregistré sur le serveur : ${r.name}`);
        this.plansDialog();
      } catch (e) { const el = $("cl-err"); if (el) el.textContent = e.message; else FP.ui.msg(e.message); }
    },
    async load(id) {
      const S = FP.store;
      if (S.doc.items.length && !confirm("Ouvrir ce plan ? Le plan actuel sera remplacé (pensez à l'enregistrer).")) return;
      try {
        const r = await this.call("plan", null, "&id=" + id);
        S.load(r.doc); FP.bg.urls = {}; FP.view.fit();
        this.cur = { id: r.id, name: r.name }; this.remember();
        FP.ui.closeModal(); FP.ui.msg("Plan ouvert depuis le serveur : " + r.name);
      } catch (e) { FP.ui.msg(e.message); }
    },
  });
  if (typeof module !== "undefined") module.exports = K;
})(typeof window !== "undefined" ? window : globalThis);
