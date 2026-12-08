/* FabPlan — règles par pays : capacité maximale selon les SORTIES DE SECOURS, et ratios SANITAIRES.
   Repères INDICATIFS issus des textes cités ; le service prévention / les pompiers / l'autorité locale
   restent seuls juges (règlements communaux, prescriptions particulières, configuration du site). */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const INF = Infinity;
  const sum = a => a.reduce((s, v) => s + v, 0);
  const EPS = 1e-6;

  /* Chaque règle : widthCap(largeurs, opts) -> personnes admises par la largeur,
     countCap(n) -> personnes admises par le nombre de sorties, minW = largeur minimale d'une sortie comptée,
     needWidth(N, opts) -> largeur totale requise (approx.), note = méthode affichée. */
  const EXIT_RULES = {
    BE: {
      flag: "🇧🇪", name: "Belgique — AR 7/7/1994 (normes de base) + règlement communal",
      short: "1 cm de largeur par personne (1 m / 100 pers.), sortie ≥ 0,80 m ; 2 sorties dès 100 pers., 2 + n au-delà de 500 (n = entier > N/1000)",
      minW: 0.8,
      widthCap: ws => Math.floor(sum(ws.filter(w => w >= 0.8 - EPS)) * 100 + EPS),
      countCap: n => (n <= 0 ? 0 : n === 1 ? 99 : n === 2 ? 499 : (n - 2) * 1000 - 1),
      needWidth: N => N / 100,
    },
    FR: {
      flag: "🇫🇷", name: "France — règlement ERP (art. CO 36 à 38 ; plein air PA)",
      short: "Unités de passage : 1 UP = 0,90 m, 2 UP = 1,40 m, puis n × 0,60 m ; 1 UP / 100 pers. ; 2 sorties dès 20 pers. (≤ 50 : 1 sortie + dégagement accessoire), + 1 par 500 au-delà de 500",
      minW: 0.9,
      up: w => (w >= 1.4 - EPS ? Math.max(2, Math.floor(w / 0.6 + EPS)) : w >= 0.9 - EPS ? 1 : 0),
      widthCap(ws) { return 100 * sum(ws.map(this.up)); },
      countCap: n => (n <= 0 ? 0 : n === 1 ? 19 : (n - 1) * 500),
      needWidth: N => { const u = Math.max(1, Math.ceil(N / 100)); return u === 1 ? 0.9 : u === 2 ? 1.4 : u * 0.6; },
    },
    DE: {
      flag: "🇩🇪", name: "Allemagne — MVStättV § 7 (Versammlungsstättenverordnung)",
      short: "Largeur par pas de 0,60 m, min. 1,20 m : 1,20 m / 200 pers. en salle, 1,20 m / 600 pers. en plein air ; au moins 2 issues",
      minW: 1.2,
      per06: o => (o.outdoor ? 300 : 100),
      widthCap(ws, o) { return sum(ws.filter(w => w >= 1.2 - EPS).map(w => Math.floor(w / 0.6 + EPS))) * this.per06(o); },
      countCap: n => (n >= 2 ? INF : 0),
      needWidth(N, o) { return Math.max(1.2, Math.ceil(N / this.per06(o)) * 0.6); },
    },
    CH: {
      flag: "🇨🇭", name: "Suisse — AEAI / VKF 16-15 (voies d'évacuation)",
      short: "0,60 m par 100 pers., sortie ≥ 0,90 m ; 2 sorties au-delà de 50 pers.",
      minW: 0.9,
      widthCap: ws => Math.floor((sum(ws.filter(w => w >= 0.9 - EPS)) / 0.6) * 100 + EPS),
      countCap: n => (n <= 0 ? 0 : n === 1 ? 50 : INF),
      needWidth: N => Math.max(0.9, (N / 100) * 0.6),
    },
    UK: {
      flag: "🇬🇧", name: "Royaume-Uni — Purple Guide / Green Guide (débit d'évacuation)",
      short: "Débit 82 pers. / m / min × temps d'évacuation (2,5 à 8 min selon le risque) ; la plus grande sortie est supposée bloquée ; 1 seule sortie : 60 pers. max.",
      minW: 0.75, discount: true,
      widthCap: (ws, o) => { const v = ws.filter(w => w >= 0.75 - EPS); const eff = v.length > 1 ? sum(v) - Math.max(...v) : sum(v); return Math.floor(eff * 82 * (+o.evacMin || 8) + EPS); },
      countCap: n => (n <= 0 ? 0 : n === 1 ? 60 : INF),
      needWidth: (N, o) => N / (82 * (+o.evacMin || 8)),
    },
    ES: {
      flag: "🇪🇸", name: "Espagne — CTE DB-SI 3 (§ 4 dimensionnement)",
      short: "Portes A ≥ P / 200 (plein air : P / 600), min. 0,80 m ; avec plusieurs sorties, la plus grande est supposée inutilisable ; 1 sortie : 100 pers. max.",
      minW: 0.8, discount: true,
      per: o => (o.outdoor ? 600 : 200),
      widthCap(ws, o) { const v = ws.filter(w => w >= 0.8 - EPS); const eff = v.length > 1 ? sum(v) - Math.max(...v) : sum(v); return Math.floor(eff * this.per(o) + EPS); },
      countCap: n => (n <= 0 ? 0 : n === 1 ? 100 : INF),
      needWidth(N, o) { return Math.max(0.8, N / this.per(o)); },
    },
    IT: {
      flag: "🇮🇹", name: "Italie — DM 19/08/1996 (locali di pubblico spettacolo)",
      short: "Module 0,60 m, sortie ≥ 1,20 m ; capacité de flux 50 pers. / module en salle, 250 en plein air ; au moins 2 sorties",
      minW: 1.2,
      per06: o => (o.outdoor ? 250 : 50),
      widthCap(ws, o) { return sum(ws.filter(w => w >= 1.2 - EPS).map(w => Math.floor(w / 0.6 + EPS))) * this.per06(o); },
      countCap: n => (n >= 2 ? INF : 0),
      needWidth(N, o) { return Math.max(1.2, Math.ceil(N / this.per06(o)) * 0.6); },
    },
    CUSTOM: {
      flag: "⚙️", name: "Règle personnalisée (prescriptions du service prévention)",
      get short() { return "Paramètres saisis dans l'onglet Projet"; },
      get minW() { return 0; },
      widthCap: (ws, o) => { const c = o.custom || {}; const v = ws.filter(w => w >= (+c.minW || 0) - EPS); const eff = c.discount && v.length > 1 ? sum(v) - Math.max(...v) : sum(v); return Math.floor(eff * (+c.perM || 100) + EPS); },
      countCap: (n, o) => { const c = (o && o.custom) || {}; return n <= 0 ? 0 : n === 1 ? +c.single || 50 : INF; },
      needWidth: (N, o) => N / (+((o.custom || {}).perM) || 100),
    },
  };

  /* Ratios sanitaires indicatifs (Purple Guide, ch. « Sanitary facilities », événements de plus de 6 h ;
     modifiables dans l'onglet Projet). Base : effectif, part de femmes. */
  const SANITARY_DEFAULT = { women: 50, wcF: 100, wcM: 500, urinal: 150, pmrPer: 15, taps: 500, handwash: 5 };

  const RULES = (FP.rules = {
    EXIT_RULES, SANITARY_DEFAULT,
    defaults() { return { country: "BE", outdoor: true, evacMin: 8, custom: { perM: 100, minW: 0.9, single: 50, discount: false }, sanitary: Object.assign({}, SANITARY_DEFAULT) }; },
    opts(doc) {
      const d = this.defaults(), o = Object.assign(d, (doc && doc.rules) || {});
      o.custom = Object.assign(d.custom, o.custom || {});
      o.sanitary = Object.assign({}, SANITARY_DEFAULT, o.sanitary || {});
      return o;
    },
    rule(o) { return EXIT_RULES[o.country] || EXIT_RULES.BE; },

    /* capacité maximale admise par un ensemble de sorties (largeurs en m) */
    exitCapacity(widths, o) {
      const r = this.rule(o);
      const counted = widths.filter(w => w >= (r.minW || 0) - EPS);
      const byWidth = r.widthCap(widths, o), byCount = r.countCap(counted.length, o);
      const cap = Math.max(0, Math.min(byWidth, byCount));
      return { cap, byWidth, byCount, counted: counted.length, ignored: widths.length - counted.length, limit: byCount < byWidth ? "nombre" : "largeur", rule: r };
    },
    /* nombre de sorties requis et largeur totale requise pour un effectif N */
    required(N, o) {
      const r = this.rule(o);
      let n = 1; while (n < 50 && r.countCap(n, o) < N) n++;
      return { exits: n, width: r.needWidth(N, o) };
    },
    /* contribution d'une sortie (texte pour les propriétés) */
    exitText(w, o) {
      const r = this.rule(o);
      if (w < (r.minW || 0) - EPS) return `non comptée (< ${String(r.minW).replace(".", ",")} m)`;
      if (o.country === "FR") return `${r.up(w)} UP → ${r.up(w) * 100} pers.`;
      if (r.discount) return `≈ ${r.widthCap([w], o)} pers. (si une autre sortie plus large existe)`;
      return `≈ ${r.widthCap([w], o)} pers.`;
    },

    /* besoins sanitaires pour un effectif */
    sanitaryNeeds(N, o) {
      const s = o.sanitary, f = N * (+s.women / 100), m = N - f;
      const wcF = Math.ceil(f / (+s.wcF || 1)), wcM = Math.ceil(m / (+s.wcM || 1)), urinal = Math.ceil(m / (+s.urinal || 1));
      const wc = wcF + wcM;
      return { wcF, wcM, wc, urinal, pmr: N ? Math.max(1, Math.ceil(wc / (+s.pmrPer || 15))) : 0, taps: N ? Math.max(1, Math.ceil(N / (+s.taps || 500))) : 0, handwash: N ? Math.max(1, Math.ceil(wc / (+s.handwash || 5))) : 0 };
    },
  });
  if (typeof module !== "undefined") module.exports = RULES;
})(typeof window !== "undefined" ? window : globalThis);
