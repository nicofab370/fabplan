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
      if (!j.ok) throw Object.assign(new Error(j.error || "Erreur"), { data: j, status: r.status });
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
      b.textContent = this.user ? (this.fabri() ? "☁ Plans" : "☁ Mes plans") : "👤 Connexion";
      b.title = this.user ? `Connecté : ${this.user.name} — plans enregistrés sur le serveur` : "Se connecter pour enregistrer les plans sur le serveur";
    },
    fabri() { return this.info && this.info.auth === "fabri"; },
    open() {
      if (this.user) this.plansDialog();
      else if (this.info && this.info.login_url) location.href = this.info.login_url; // espace interne fabri.live
      else this.loginDialog();
    },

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
      catch (e) { if (e.status === 401) { this.user = null; this.bar(); this.open(); return; } FP.ui.msg(e.message); return; }
      const S = FP.store, cur = this.cur, def = cur ? cur.name : S.doc.meta.event || S.doc.meta.title || "Plan";
      const d = t => new Date(t * 1000).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" });
      const canShare = !cur || cur.mine !== false;
      const row = p => `<tr data-id="${p.id}"${cur && cur.id === p.id ? ' class="on"' : ""}><td><b>${esc(p.name)}</b></td><td>${p.mine ? "moi" : esc(p.owner)}</td>
          <td>${d(p.updated)}${p.editor && p.shared ? `<br><span class="muted">par ${esc(p.editor)}</span>` : ""}</td>
          <td>${p.mine ? `<label class="chk" title="Visible et modifiable par les comptes qui ont accès au Plan"><input type="checkbox" data-sh="${p.id}" ${p.shared ? "checked" : ""}> partagé</label>` : '<span class="muted">partagé avec moi</span>'}</td>
          <td style="white-space:nowrap"><button data-o="${p.id}">Ouvrir</button>${p.mine ? ` <button data-del="${p.id}" title="Supprimer du serveur">🗑</button>` : ""}</td></tr>`;
      const mine = list.filter(p => p.mine), others = list.filter(p => !p.mine);
      FP.ui.modal(`<h2>☁ Plans</h2>
        <p class="muted">Connecté : <b>${esc(this.user.name)}</b>${this.user.email ? ` (${esc(this.user.email)})` : ""}${this.fabri() ? "" : ' · <a href="#" id="cl-out">Se déconnecter</a>'}</p>
        <div class="row"><label>Nom <input id="cl-pname" value="${esc(def)}" maxlength="200" style="min-width:240px"></label>
          ${canShare ? `<label class="chk" title="Les autres comptes qui ont accès au Plan pourront l'ouvrir et le modifier"><input type="checkbox" id="cl-share" ${cur && cur.shared ? "checked" : ""}> partager avec l'équipe</label>` : ""}
          ${cur ? `<button class="primary" id="cl-upd" title="Remplace la version enregistrée">💾 Enregistrer « ${esc(cur.name)} »</button><button id="cl-new">Enregistrer comme nouveau plan</button>` : `<button class="primary" id="cl-new">💾 Enregistrer le plan actuel</button>`}</div>
        ${cur && cur.mine === false ? `<p class="muted">Plan partagé par ${esc(cur.owner || "un collègue")} : vos modifications sont enregistrées dans son plan.</p>` : ""}
        <p id="cl-err" class="warn"></p>
        <h3>Mes plans</h3>
        <table class="tbl cl-list"><thead><tr><th>Plan</th><th>Propriétaire</th><th>Modifié</th><th>Équipe</th><th></th></tr></thead><tbody>
        ${mine.map(row).join("") || '<tr><td colspan="5" class="muted">Aucun plan enregistré pour l\'instant.</td></tr>'}</tbody></table>
        ${others.length ? `<h3>Partagés avec moi</h3><table class="tbl cl-list"><thead><tr><th>Plan</th><th>Propriétaire</th><th>Modifié</th><th>Équipe</th><th></th></tr></thead><tbody>${others.map(row).join("")}</tbody></table>` : ""}`);
      if ($("cl-out")) $("cl-out").onclick = e => { e.preventDefault(); this.logout(); };
      const name = () => $("cl-pname").value.trim() || "Plan sans nom";
      const shared = () => ($("cl-share") ? $("cl-share").checked : undefined);
      if ($("cl-upd")) $("cl-upd").onclick = () => this.save(cur.id, name(), shared());
      $("cl-new").onclick = () => this.save(0, name(), shared());
      document.querySelectorAll("[data-o]").forEach(b => b.onclick = () => this.load(+b.dataset.o));
      document.querySelectorAll("[data-sh]").forEach(c => c.onchange = async () => {
        const id = +c.dataset.sh;
        try { await this.call("share", { id, shared: c.checked }); } catch (e) { c.checked = !c.checked; FP.ui.msg(e.message); return; }
        if (cur && cur.id === id) { cur.shared = c.checked; this.remember(); }
        FP.ui.msg(c.checked ? "Plan partagé avec l'équipe" : "Plan retiré du partage");
      });
      document.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
        const p = list.find(x => x.id === +b.dataset.del);
        if (!confirm(`Supprimer « ${p.name} » du serveur ?${p.shared ? " Il est partagé : l'équipe ne le verra plus." : ""}`)) return;
        await this.call("delete", { id: p.id });
        if (cur && cur.id === p.id) { this.cur = null; this.remember(); }
        this.plansDialog();
      });
    },
    async save(id, name, shared, force) {
      const body = { id, name, doc: FP.store.doc };
      if (shared !== undefined) body.shared = shared;
      if (id && this.cur && this.cur.id === id) body.base = this.cur.updated;
      if (force) body.force = true;
      try {
        const r = await this.call("save", body);
        const keep = this.cur && this.cur.id === r.id ? this.cur : {};
        this.cur = { id: r.id, name: r.name, updated: r.updated, shared: r.shared, mine: r.mine, owner: keep.owner }; this.remember();
        FP.ui.msg(`Plan enregistré sur le serveur : ${r.name}`);
        this.plansDialog();
      } catch (e) {
        if (e.data && e.data.error === "conflict") {
          const when = new Date(e.data.updated * 1000).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" });
          if (confirm(`${e.data.by || "Quelqu'un"} a modifié ce plan le ${when}, depuis que vous l'avez ouvert.\n\nOK = remplacer par votre version (ses modifications seront perdues)\nAnnuler = ne rien écraser (vous pouvez « Enregistrer comme nouveau plan »)`)) return this.save(id, name, shared, true);
          const el = $("cl-err"); if (el) el.textContent = "Rien n'a été écrasé. Rouvrez le plan pour voir ses modifications, ou enregistrez le vôtre comme nouveau plan.";
          return;
        }
        const el = $("cl-err"); if (el) el.textContent = e.message; else FP.ui.msg(e.message);
      }
    },
    async load(id) {
      const S = FP.store;
      if (S.doc.items.length && !confirm("Ouvrir ce plan ? Le plan actuel sera remplacé (pensez à l'enregistrer).")) return;
      try {
        const r = await this.call("plan", null, "&id=" + id);
        S.load(r.doc); FP.bg.urls = {}; FP.view.fit();
        this.cur = { id: r.id, name: r.name, updated: r.updated, shared: r.shared, mine: r.mine, owner: r.owner }; this.remember();
        FP.ui.closeModal(); FP.ui.msg("Plan ouvert depuis le serveur : " + r.name + (r.mine ? "" : ` (partagé par ${r.owner})`));
      } catch (e) { FP.ui.msg(e.message); }
    },
  });
  if (typeof module !== "undefined") module.exports = K;
})(typeof window !== "undefined" ? window : globalThis);
