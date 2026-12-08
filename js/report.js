/* FabPlan — quantitatif, liste d'implantation, contrôle sécurité, exports PNG / feuille PDF. */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const G = FP.G, S = FP.store, esc = FP.esc, C = () => FP.catalog;

  const isPoint = it => !it.pts;
  const def = it => C().get(it.type) || {};
  const isExit = i => i.type === "issue" || i.type === "sortie" || ((i.type === "porte" || i.type === "porteSecours") && i.props && i.props.secours);
  const PUBLIC = ["zonePublic", "salle"];
  const width = it => +(it.props && it.props.largeur) || (it.pts ? 0 : Math.max(it.w, it.h));

  const R = (FP.report = {
    /* ---------- quantitatif ---------- */
    quantities(items) {
      items = items || S.doc.items;
      const rows = {};
      items.forEach(it => {
        const d = def(it); if (!d.name) return;
        const r = rows[it.type] || (rows[it.type] = { type: it.type, name: d.name, cat: d.cat, n: 0, length: 0, units: 0, feet: 0, clamps: 0, stays: 0, feetKg: 0, area: 0, capacity: 0 });
        r.n++;
        const q = C().quantities(it);
        r.length += q.withSlack || q.length || 0;
        r.units += q.units || 0; r.feet += q.feet || 0; r.clamps += q.clamps || 0; r.stays += q.stays || 0; r.feetKg += q.feetKg || 0;
        r.area += q.area || 0; r.capacity += q.capacity || 0; r.weight = (r.weight || 0) + (q.weight || 0); r.pieces = (r.pieces || 0) + (q.pieces || 0); r.cubes = (r.cubes || 0) + (q.cubes || 0); r.modules = (r.modules || 0) + (q.modules || 0); r.ends = (r.ends || 0) + (q.ends || 0);
        r.seats = (r.seats || 0) + (q.seats || 0); r.tables = (r.tables || 0) + (q.tables || 0); r.benches = (r.benches || 0) + (q.benches || 0); r.places = (r.places || 0) + (q.places || 0);
      });
      return Object.values(rows).sort((a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name));
    },
    qtyText(r) {
      const d = C().get(r.type);
      if (d.auto === "cableramp") return `${r.n} passage(s) · ${r.modules} modules${r.ends ? ` + ${r.ends} embouts` : ""} · ≈ ${Math.round(r.weight)} kg`;
      if (d.truss) return `${r.n} · ${r.pieces} élément(s) = ${G.fmt(r.length, 1)} m${r.cubes ? ` · ${r.cubes} coins / cubes` : ""} · ≈ ${Math.round(r.weight)} kg (détail : 🏗 Structure)`;
      if (d.ramp) return `${r.units} ${d.unit} de ${G.fmt(d.module)} m${r.ends ? ` + ${r.ends} embouts` : ""} · ${G.fmt(r.length, 1)} m · ≈ ${Math.round(r.weight)} kg`;
      if (d.kind === "barrier") return `${r.units} ${d.unit}${r.feet ? ` · ${r.feet} plots` : ""}${r.clamps ? ` · ${r.clamps} colliers` : ""}${r.stays ? ` · ${r.stays} étais (+ ${r.stays} plots)` : ""}${r.feetKg ? ` · ≈ ${G.fmt(r.feetKg, 0)} kg de plots` : ""} · ${G.fmt(r.length, 1)} m`;
      if (d.kind === "zone") return `${r.n} zone(s) · ${G.fmt(r.area, 0)} m²${d.per ? ` · ${r.places} ${d.per.unit}` : ""}${r.capacity ? ` · ${r.capacity} pers.` : ""}`;
      if (d.kind === "line") return `${r.n}`;
      if (d.kind === "band") return `${r.n} · ${G.fmt(r.length, 1)} m`;
      if (d.kind === "cable") return `${r.n} câble(s) · ${Math.ceil(r.length)} m (mou compris)`;
      if (d.kind === "dim") return `${r.n} cote(s)`;
      if (d.kind === "fill" && !r.tables) return `${r.n} zone(s) · ${r.seats} chaises`;
      if (r.benches) return `${r.n} élément(s) · ${r.tables} tables brasserie + ${r.benches} bancs · ${r.seats} places`;
      if (r.tables) return `${r.n} bloc(s) · ${r.tables} tables · ${r.seats} chaises`;
      if (d.auto === "seats") return `${r.n} bloc(s) · ${r.seats} sièges`;
      return `${r.n}`;
    },
    totals() {
      const its = S.doc.items;
      const pub = its.filter(i => PUBLIC.includes(i.type));
      const kva = its.filter(i => def(i).layer === "elec" && i.props && +i.props.puissance).reduce((a, i) => a + +i.props.puissance, 0);
      const ge = its.filter(i => i.type === "groupe").reduce((a, i) => a + (+i.props.kva || 0), 0);
      return {
        capacity: (() => { const ev = FP.evac.analyse(its); return pub.reduce((a, i) => a + (ev.own(i) || 0), 0); })(),
        publicArea: pub.reduce((a, i) => a + (C().quantities(i).area || 0), 0),
        kvaCabinets: kva, kvaGenerators: ge,
        exits: its.filter(isExit).length,
        exitCap: (() => { const ro = FP.rules.opts(S.doc); const ws = its.filter(isExit).map(width); return ws.length ? FP.rules.exitCapacity(ws, ro).cap : 0; })(),
        extinguishers: its.filter(i => i.type === "extincteur").length,
        seats: its.reduce((a, i) => a + (C().quantities(i).seats || 0), 0),
      };
    },

    /* équipements sanitaires présents sur le plan */
    sanitary() {
      const h = { wc: 0, pmr: 0, urinal: 0, taps: 0, handwash: 0, showers: 0 };
      S.doc.items.forEach(i => {
        const p = i.props || {};
        if (i.type === "wc") { h.wc += +p.cabines || 0; h.pmr += +p.pmr || 0; }
        if (i.type === "wcpmr") { h.wc += +p.cabines || 0; h.pmr += +p.cabines || 0; }
        if (i.type === "blocsan") { h.wc += +p.cabines || 0; h.pmr += +p.pmr || 0; h.urinal += +p.urinoirs || 0; h.handwash += +p.lavabos || 0; h.showers += +p.douches || 0; }
        if (i.type === "urinoir") h.urinal += +p.places || 0;
        if (i.type === "eau") h.taps += +p.robinets || 0;
        if (i.type === "lavemains") h.handwash += +p.postes || 0;
        if (i.type === "douche") h.showers += +p.postes || 0;
      });
      return h;
    },

    /* ---------- implantation (coordonnées terrain) ---------- */
    origin() {
      const r = S.doc.items.find(i => i.type === "refpoint");
      return r ? { x: r.x, y: r.y, name: r.ref } : { x: 0, y: 0, name: "Origine 0,0" };
    },
    stakeout() {
      const o = this.origin();
      const rows = [];
      const geo = !!S.doc.geo;
      const push = (it, label, p, extra) => {
        const ll = geo ? FP.bg.toLatLon(p[0], p[1]) : null;
        const n = it.note || {};
        rows.push({ ref: it.ref || "", name: def(it).name, nom: (it.props && it.props.nom) || "", label, x: p[0] - o.x, y: p[1] - o.y, rot: it.rot || 0, dims: extra, lat: ll && ll[0], lon: ll && ll[1], fournisseur: n.fournisseur || "", contact: n.contact || "", statut: n.statut || "", notes: n.texte || "" });
      };
      S.doc.items.forEach(it => {
        const d = def(it);
        if (!d.name || it.type === "dim" || it.type === "text") return;
        if (isPoint(it)) {
          push(it, "centre", [it.x, it.y], `${G.fmt(it.w)} × ${G.fmt(it.h)} m`);
          if (Math.max(it.w, it.h) >= 3) G.outline(it).pts.forEach((p, i) => push(it, "coin " + (i + 1), p, ""));
        } else {
          it.pts.forEach((p, i) => push(it, "P" + (i + 1), p, i === 0 ? C().summary(it) : ""));
        }
      });
      return { origin: o, rows };
    },
    csv() {
      const { origin, rows } = this.stakeout();
      const head = ["Ref", "Élément", "Nom", "Point", "X (m) depuis " + origin.name, "Y (m) depuis " + origin.name, "Rotation (°)", "Dimensions / quantité", "Latitude", "Longitude", "Fournisseur", "Contact", "Statut", "Notes"];
      const lines = [head].concat(rows.map(r => [r.ref, r.name, r.nom, r.label, G.round(r.x, 2), G.round(r.y, 2), G.round(r.rot, 1), r.dims, r.lat != null ? r.lat.toFixed(7) : "", r.lon != null ? r.lon.toFixed(7) : "", r.fournisseur, r.contact, r.statut, r.notes]));
      return "﻿" + lines.map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    },

    /* ---------- contrôle sécurité (indicatif — à valider avec le service prévention) ---------- */
    checks() {
      const its = S.doc.items;
      const out = [];
      const add = (lvl, title, detail, ids) => out.push({ lvl, title, detail, ids: ids || [] });
      const exits = its.filter(isExit);
      const ro = FP.rules.opts(S.doc);
      const shapes = new Map(its.map(i => [i.id, G.outline(i)]));
      const sh = i => shapes.get(i.id);

      // 0 bis. truss : coins dont l'angle n'existe pas au catalogue
      if (FP.truss) {
        const tj = FP.truss.joints(its).filter(j => !j.ok);
        if (tj.length) add("warn", `Truss : ${tj.length} coin(s) hors catalogue`, tj.map(j => j.label).join(" ; ") + ". Angles possibles : 2 directions à " + FP.truss.ANG2.filter(a => a < 180).join("°, ") + "° ; 3 directions ou plus seulement à 90°. Redressez le tracé ou prévoyez une pièce sur mesure.", [...new Set(tj.flatMap(j => j.ids))]);
      }
      // 0. barrières : éléments de longueur fixe, chevauchements non voulus
      its.filter(i => (C().get(i.type) || {}).kind === "barrier").forEach(b => {
        const q = C().quantities(b);
        (q.gaps || []).filter(g => !g.ok).forEach(g => add("err", `${b.ref || C().get(b.type).name} : ouverture trop étroite (${G.fmt(g.free)} m libres)`, `${g.es.map(e => e.ref || C().get(e.type).name).join(", ")} demande ${G.fmt(g.req)} m ; passage au sol entre les plots ${G.fmt(g.free)} m. Retirez un panneau de plus ou décalez la sortie.`, [b.id].concat(g.es.map(e => e.id))));
        if (q.overlaps && q.overlaps.length && !b.props.chevauchement) add("warn", `${b.ref || C().get(b.type).name} : longueur non multiple de ${G.fmt(q.module)} m`, `${q.overlaps.length} segment(s) avec élément qui chevauche (${q.overlaps.map(o => G.fmt(o.m) + " m").join(", ")}). Ajustez le tracé en éléments entiers, ou cochez « Chevauchement autorisé ».`, [b.id]);
      });

      // 0 bis. places assises : sièges entre deux allées, passage libre entre rangs
      its.filter(i => def(i).auto === "seats").forEach(b => {
        const q = C().quantities(b), nm = b.ref || "Gradin";
        if (q.maxSeg > 16) add("warn", `${nm} : ${q.maxSeg} sièges d'affilée entre deux allées`, "Repère usuel : 16 sièges maximum entre deux circulations (8 si une seule). Ajoutez une allée centrale ou une allée tous les N sièges.", [b.id]);
        if (q.passage < 0.35 - 1e-6) add("warn", `${nm} : passage entre rangs ${G.fmt(q.passage)} m`, "Repère usuel : passage libre d'au moins 0,35 m entre le dossier d'un rang et le siège suivant (pas entre rangs − profondeur du siège).", [b.id]);
      });

      // 1. zones public : effectif, sorties directes + passages libres vers la zone qui l'entoure / une zone voisine
      const zones = its.filter(i => PUBLIC.includes(i.type));
      if (!zones.length) add("warn", "Aucune zone public tracée", "Tracez la zone accessible au public (outil « Zone public ») pour calculer l'effectif et vérifier les sorties.");
      const EV = FP.evac.analyse(its, ro);
      const zname = z => z.props.nom || z.ref;
      zones.forEach(z => {
        const o = EV.info(z.id), ec = o.ec, name = zname(z), N = o.load;
        const req = FP.rules.required(N, ro);
        const how = `${ec.rule.flag} ${ec.rule.name} : ${ec.rule.short}.`;
        const route = o.via ? `Évacuation via « ${zname(o.via)} » par ${o.passages.length} passage(s) libre(s) (${G.fmt(o.passW, 1)} m)${o.direct.length ? ` + ${o.direct.length} sortie(s) directe(s)` : ""}. ` : "";
        const incoming = o.in.length ? `Charge : ${o.own} pers. propres + ${o.in.map(c => `${EV.info(c.id).load} de « ${zname(c)} »`).join(", ")}. ` : o.children.length && !(+z.props.effectif > 0) ? `Effectif calculé hors zones intérieures (${o.children.map(zname).join(", ")}). ` : "";
        const capTxt = `Capacité max. permise ${o.via ? "par les sorties et passages" : "par les sorties"} : ${ec.cap === Infinity ? "—" : ec.cap + " pers."} (largeur → ${ec.byWidth === Infinity ? "∞" : ec.byWidth}, nombre → ${ec.byCount === Infinity ? "∞" : ec.byCount})` + (ec.ignored ? ` ; ${ec.ignored} sortie(s) / passage(s) trop étroit(s) non compté(s)` : "");
        const ids = [z.id].concat(o.via ? [o.via.id] : [], o.in.map(c => c.id), o.far.map(f => f.e.id));
        const farTxt = o.far.length ? `Dont ${o.far.length} sortie(s) éloignée(s) rattachée(s) à la zone (${o.far.map(f => `${f.e.ref || "sortie"} à ${G.fmt(f.d, 0)} m`).join(", ")}) : chemin libre, sans barrière ni mur. ` : "";
        if (!N) add("warn", `${name} : effectif nul`, "Renseignez une densité (pers./m²) ou un effectif imposé. " + capTxt + ".", [z.id]);
        else if (!o.widths.length) add("err", `${name} : aucune sortie ni passage libre`, `Aucune sortie atteignable : ni à moins de 3 m du bord, ni plus loin (≤ 60 m) sans traverser une barrière ou un mur. ${o.openW ? "" : o.parent || o.open.length ? "" : "La zone n'a pas de sortie à moins de 3 m de son bord et ne touche aucune autre zone public. "}${o.openW ? "" : "Bord entièrement fermé par des barrières / murs ? "}Placez une sortie, ou laissez une ouverture vers la zone qui a des sorties.`, [z.id]);
        else if (ec.cap < N) add("err", `${name} : ${N} pers. > capacité ${o.via ? "sorties + passages" : "des sorties"} (${ec.cap} pers.)`, `${route}${incoming}${farTxt}${capTxt}. Requis pour ${N} pers. : au moins ${req.exits} sorties / passages et ≈ ${G.fmt(req.width, 1)} m de largeur utile${ec.rule.discount ? " (hors plus grand)" : ""}. ${how}`, ids);
        else add("ok", `${name} : ${N} pers. — ${o.via ? `passages vers « ${zname(o.via)} » OK` : "sorties OK"} (capacité max. ${ec.cap} pers.)`, `${route}${incoming}${farTxt}${o.direct.length} sortie(s) directe(s), ${G.fmt(o.direct.map(width).reduce((a, w) => a + w, 0), 1)} m. ${capTxt}. ${how}`, ids);
        // distance maximale vers une sortie atteignable (les siennes ou celles des zones traversées)
        const near = o.reach;
        if (near.length && o.q.area > 0) {
          const b = G.bbox(z.pts), step = Math.max(1, Math.sqrt(o.q.area / 500));
          let worst = 0;
          for (let x = b.x0 + step / 2; x < b.x1; x += step) for (let y = b.y0 + step / 2; y < b.y1; y += step) {
            if (!G.inside([x, y], z.pts)) continue;
            const dmin = Math.min(...near.map(e => G.dist([x, y], G.center(e))));
            if (dmin > worst) worst = dmin;
          }
          if (worst > 50) add("warn", `${name} : distance à une sortie ${G.fmt(worst, 0)} m`, "Distance à vol d'oiseau du point le plus éloigné jusqu'à la sortie atteignable la plus proche > 50 m (repère usuel, à confirmer).", [z.id]);
        }
      });

      // 2. sorties : balisage, obstruction par une barrière
      const barriers = its.filter(i => def(i).kind === "barrier" && !def(i).ramp); // un passe-câble ne bloque rien
      exits.filter(e => e.type === "issue").forEach(e => {
        if (!e.props.baes) add("warn", `${e.ref} : sortie non balisée`, "Cochez « Balisée » une fois le BAES / panneau prévu, ou ajoutez un élément BAES.", [e.id]);
        barriers.forEach(b => { if (G.shapeDist(sh(e), sh(b)) === 0 && !C().openingsOf(b).some(o => o.e === e)) add("err", `${e.ref} bloquée par ${b.ref}`, "Une barrière traverse la sortie de secours : laissez une ouverture de la largeur de la sortie.", [e.id, b.id]); });
      });
      if (!exits.length) add("err", "Aucune sortie de secours", "Placez les sorties de secours (élément « Sortie de secours », largeur libre réelle).");

      // 3. extincteurs à moins de 15 m des risques
      const ext = its.filter(i => i.type === "extincteur");
      const risky = its.filter(i => isPoint(i) && (def(i).layer === "elec" && i.type !== "mat" && i.type !== "baes" || ["groupe", "bar", "foodtruck", "kitchen", "stage", "foh"].includes(i.type)));
      const far = risky.filter(r => !ext.some(x => G.dist([x.x, x.y], [r.x, r.y]) <= 15));
      if (risky.length && far.length) add("err", `${far.length} point(s) à risque sans extincteur à moins de 15 m`, far.map(r => r.ref || def(r).name).join(", "), far.map(r => r.id));
      else if (risky.length) add("ok", "Extincteurs : chaque point à risque en a un à moins de 15 m", `${ext.length} extincteur(s) pour ${risky.length} point(s) à risque.`);

      // 4. groupes électrogènes
      its.filter(i => i.type === "groupe").forEach(g => {
        if (zones.some(z => G.inside([g.x, g.y], z.pts))) add("err", `${g.ref} dans une zone public`, "Le groupe électrogène doit être hors zone public, protégé par barrière.", [g.id]);
        const close = its.filter(s => isPoint(s) && s.id !== g.id && def(s).layer === "structures" && G.shapeDist(sh(g), sh(s)) < 3);
        if (close.length) add("warn", `${g.ref} à moins de 3 m d'une structure`, close.map(s => s.ref).join(", "), [g.id].concat(close.map(s => s.id)));
        if (!g.props.retention) add("warn", `${g.ref} sans bac de rétention`, "", [g.id]);
      });

      // 5. voies pompiers / évacuation : largeur et obstacles
      const vp = its.filter(i => i.type === "voiePompiers");
      if (!vp.length) add("warn", "Aucune voie pompiers tracée", "Tracez l'accès des engins de secours jusqu'au site (largeur libre 4 m usuelle).");
      its.filter(i => i.type === "voiePompiers" || i.type === "evac").forEach(v => {
        const lw = +v.props.largeur || 0;
        if (v.type === "voiePompiers" && lw < 4) add("warn", `${v.ref} : largeur ${G.fmt(lw, 1)} m < 4 m`, "", [v.id]);
        const line = { pts: v.pts, closed: false };
        const obst = its.filter(o => isPoint(o) && !["annot"].includes(o.layer) && !["issue", "sortie", "entree", "acces_secours", "baes", "extincteur", "refpoint", "text", "passeCable"].includes(o.type) && G.shapeDist(line, sh(o)) < lw / 2 - 0.05);
        const bar = barriers.filter(b => G.shapeDist(line, sh(b)) < lw / 2 - 0.05);
        if (obst.length) add("err", `${v.ref} obstruée`, obst.map(o => o.ref || def(o).name).join(", ") + " empiète sur la largeur libre.", [v.id].concat(obst.map(o => o.id)));
        else add("ok", `${v.ref} : largeur libre ${G.fmt(lw, 1)} m dégagée`, bar.length ? `Attention : barrière(s) ${bar.map(b => b.ref).join(", ")} sur le tracé — prévoir une ouverture.` : "", [v.id]);
      });

      // 5 bis. câbles au sol qui traversent une circulation : passe-câble adapté
      const xs = FP.cables ? FP.cables.crossings(its) : [];
      const miss = xs.filter(x => !x.ramp);
      miss.forEach(x => add(x.veh ? "err" : "warn", `${x.cable.ref || "Câble"} traverse ${x.band.ref || "une circulation"} sans passe-câble`, `${x.band.props.usage || ""} ${G.fmt(+x.band.props.largeur || 0, 1)} m : il faut ≈ ${G.fmt(x.len, 1)} m de passe-câble ${x.veh ? "« véhicules / camions »" : "piéton"}. Bouton « Poser les passe-câbles manquants » dans les propriétés du câble, ou ci-dessous.`, [x.cable.id, x.band.id]));
      xs.filter(x => x.ramp).forEach(x => {
        const m = x.model;
        if (x.veh && !m.veh) add("err", `${x.ramp.ref} : modèle piéton sur ${x.band.ref} (${x.band.props.usage})`, "Choisissez un passe-câble pour véhicules / camions (charge à vérifier auprès du fournisseur).", [x.ramp.id, x.band.id]);
        else if (x.span + 0.05 < x.len) add("warn", `${x.ramp.ref} trop court pour ${x.band.ref}`, `${G.fmt(x.span, 2)} m posés pour ${G.fmt(x.len, 2)} m de largeur à franchir : ajoutez des modules.`, [x.ramp.id, x.band.id]);
      });
      if (xs.length && !miss.length) add("ok", `Passages de câble : ${xs.length} croisement(s) câble × circulation protégé(s)`, "");

      // 6. secours
      const cap = this.totals().capacity;
      if (!its.some(i => i.type === "dae")) add("warn", "Aucun défibrillateur (DAE)", "");
      // sanitaires et points d'eau (ratios indicatifs, modifiables dans l'onglet Projet)
      if (cap > 0) {
        const have = this.sanitary(), need = FP.rules.sanitaryNeeds(cap, ro), sr = ro.sanitary;
        const ids = its.filter(i => def(i).layer === "sanit").map(i => i.id);
        const miss = [];
        if (have.wc < need.wc) miss.push(`WC ${have.wc} / ${need.wc} (femmes 1/${sr.wcF}, hommes 1/${sr.wcM})`);
        if (have.urinal + Math.max(0, have.wc - need.wc) < need.urinal) miss.push(`places d'urinoir ${have.urinal} / ${need.urinal} (1/${sr.urinal} hommes)`);
        if (have.pmr < need.pmr) miss.push(`WC PMR ${have.pmr} / ${need.pmr}`);
        if (have.taps < need.taps) miss.push(`robinets d'eau potable ${have.taps} / ${need.taps} (1/${sr.taps} pers.)`);
        if (have.handwash < need.handwash) miss.push(`lave-mains ${have.handwash} / ${need.handwash} (1 pour ${sr.handwash} WC)`);
        const base = `Effectif ${cap} pers., ${sr.women} % de femmes — repères Purple Guide (événement > 6 h), à adapter (durée, alcool, chaleur, camping).`;
        if (miss.length) add("warn", "Sanitaires / eau insuffisants", miss.join(" · ") + ". " + base, ids);
        else add("ok", `Sanitaires et eau : ${have.wc} WC, ${have.urinal} urinoirs, ${have.taps} robinets`, base, ids);
      }
      if (cap > 1000 && !its.some(i => i.type === "secours")) add("warn", "Pas de poste de secours", `Effectif total ${cap} pers.`);
      if (!its.some(i => i.type === "rassemblement")) add("warn", "Pas de point de rassemblement", "");

      // 7. électricité
      its.filter(i => def(i).layer === "elec" && i.props && i.props.diff === false).forEach(i => add("warn", `${i.ref} sans différentiel 30 mA`, "", [i.id]));

      // 8. chevauchements d'objets
      const solids = its.filter(i => isPoint(i) && !["annot"].includes(i.layer) && !["refpoint", "text", "baes", "chair"].includes(i.type));
      for (let a = 0; a < solids.length; a++) for (let b = a + 1; b < solids.length; b++) {
        const A = solids[a], Bi = solids[b];
        if (G.dist([A.x, A.y], [Bi.x, Bi.y]) > (Math.max(A.w, A.h) + Math.max(Bi.w, Bi.h)) / 1.4) continue;
        // contours réduits de 5 cm : deux éléments simplement accolés ne sont pas un chevauchement
        const shrink = o => G.outline(Object.assign({}, o, { w: Math.max(0.01, o.w - 0.1), h: Math.max(0.01, o.h - 0.1) }));
        if (G.shapeDist(shrink(A), shrink(Bi)) === 0 && !G.inside([Bi.x, Bi.y], sh(A).pts) && !G.inside([A.x, A.y], sh(Bi).pts))
          add("warn", `Chevauchement ${A.ref || def(A).name} / ${Bi.ref || def(Bi).name}`, "", [A.id, Bi.id]);
      }
      const order = { err: 0, warn: 1, ok: 2 };
      return out.sort((a, b) => order[a.lvl] - order[b.lvl]);
    },

    /* ---------- fenêtre rapport ---------- */
    open(tab) {
      const ui = FP.ui;
      const q = this.quantities(), t = this.totals(), chk = this.checks(), so = this.stakeout();
      const nErr = chk.filter(c => c.lvl === "err").length, nWarn = chk.filter(c => c.lvl === "warn").length;
      ui.modal(`
        <h2>📋 Rapport du plan</h2>
        <div class="tabs inner">
          <button data-rt="chk">🚒 Contrôle sécurité ${nErr ? `<span class="pill err">${nErr}</span>` : ""}${nWarn ? `<span class="pill warn">${nWarn}</span>` : ""}</button>
          <button data-rt="qty">Quantitatif</button>
          <button data-rt="imp">Implantation (${so.rows.length} pts)</button>
        </div>
        <div data-rp="chk">
          <div class="kpis"><div><b>${t.capacity}</b><span>pers. (zones public)</span></div><div><b>${G.fmt(t.publicArea, 0)}</b><span>m² public</span></div><div><b>${t.exits}</b><span>sorties de secours</span></div><div><b>${t.exitCap === Infinity ? "—" : t.exitCap}</b><span>pers. max. selon les sorties (${esc(FP.rules.opts(S.doc).country)})</span></div><div><b>${t.extinguishers}</b><span>extincteurs</span></div><div><b>${G.fmt(t.kvaGenerators, 0)}</b><span>kVA groupes</span></div></div>
          <p class="muted">Vérifications automatiques <b>indicatives</b> (règles usuelles : 1 UP = 0,60 m / 100 pers., 2 sorties dès 50 pers., extincteur ≤ 15 m des risques, voie engins 4 m…). Le service prévention / les pompiers restent seuls juges. Cliquez une ligne pour sélectionner les éléments concernés.</p>
          ${FP.cables && FP.cables.crossings().some(x => !x.ramp) ? `<p><button id="rp-ramps">🟨 Poser les passe-câbles manquants</button></p>` : ""}<div class="checks">${chk.map((c, i) => `<div class="chk-row ${c.lvl}" data-ci="${i}"><span class="ico">${c.lvl === "err" ? "✖" : c.lvl === "warn" ? "⚠" : "✔"}</span><div><b>${esc(c.title)}</b>${c.detail ? `<div class="muted">${esc(c.detail)}</div>` : ""}</div></div>`).join("")}</div>
        </div>
        <div data-rp="qty" class="hidden">
          <table class="tbl"><thead><tr><th>Catégorie</th><th>Élément</th><th>Quantité</th></tr></thead><tbody>
          ${q.map(r => `<tr><td>${esc(r.cat)}</td><td>${esc(r.name)}</td><td>${esc(this.qtyText(r))}</td></tr>`).join("")}</tbody></table>
          <button id="rp-qcsv">⬇ Exporter le quantitatif (CSV)</button>
        </div>
        <div data-rp="imp" class="hidden">
          <p class="muted">Coordonnées en mètres depuis <b>${esc(so.origin.name)}</b> (X → droite du plan, Y → bas du plan)${S.doc.geo ? " + coordonnées GPS (WGS84) pour implanter au GPS / au mètre près." : ". Ajoutez un fond de carte géoréférencé pour obtenir aussi les coordonnées GPS."} Placez un <b>Point de référence</b> sur un repère physique (angle de bâtiment, borne…) pour implanter au mètre ruban / laser.</p>
          <div class="tblwrap"><table class="tbl"><thead><tr><th>Réf</th><th>Élément</th><th>Point</th><th>X</th><th>Y</th><th>Rot.</th><th>Dim.</th>${S.doc.geo ? "<th>Lat</th><th>Lon</th>" : ""}</tr></thead><tbody>
          ${so.rows.map(r => `<tr><td>${esc(r.ref)}</td><td>${esc(r.nom || r.name)}</td><td>${esc(r.label)}</td><td>${G.fmt(r.x)}</td><td>${G.fmt(r.y)}</td><td>${G.fmt(r.rot, 1)}</td><td>${esc(r.dims)}</td>${S.doc.geo ? `<td>${r.lat.toFixed(6)}</td><td>${r.lon.toFixed(6)}</td>` : ""}</tr>`).join("")}</tbody></table></div>
          <button id="rp-csv" class="primary">⬇ Exporter la liste d'implantation (CSV / Excel)</button>
          ${S.doc.geo ? '<button id="rp-gpx">⬇ Points GPS (GPX)</button>' : ""}
        </div>`, "wide");
      const box = document.getElementById("modal-body");
      const show = k => { box.querySelectorAll("[data-rp]").forEach(p => p.classList.toggle("hidden", p.dataset.rp !== k)); box.querySelectorAll("[data-rt]").forEach(b => b.classList.toggle("on", b.dataset.rt === k)); };
      box.querySelectorAll("[data-rt]").forEach(b => b.onclick = () => show(b.dataset.rt));
      show(tab || "chk");
      box.querySelectorAll(".chk-row").forEach(r => r.onclick = () => {
        const c = chk[+r.dataset.ci];
        if (!c.ids.length) return;
        S.select(c.ids); ui.closeModal();
        const b = G.bbox(c.ids.flatMap(id => G.outline(S.item(id)).pts));
        FP.view.fit({ x0: b.x0 - 10, y0: b.y0 - 10, x1: b.x1 + 10, y1: b.y1 + 10 });
      });
      const name = (S.doc.meta.event || "plan").replace(/[^\w-]+/g, "_");
      const rb = document.getElementById("rp-ramps");
      if (rb) rb.onclick = () => { const m = FP.cables.placeMissing(); ui.msg(`${m.length} passe-câble(s) posé(s)`); this.open(); };
      document.getElementById("rp-csv").onclick = () => FP.app.download(name + "_implantation.csv", this.csv(), "text/csv");
      document.getElementById("rp-qcsv").onclick = () => FP.app.download(name + "_quantitatif.csv", "﻿" + [["Catégorie", "Élément", "Nombre", "Quantité"]].concat(q.map(r => [r.cat, r.name, r.n, this.qtyText(r)])).map(l => l.map(v => `"${v}"`).join(";")).join("\r\n"), "text/csv");
      const gpx = document.getElementById("rp-gpx");
      if (gpx) gpx.onclick = () => FP.app.download(name + ".gpx", `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="FabPlan" xmlns="http://www.topografix.com/GPX/1/1">\n` + so.rows.map(r => `<wpt lat="${r.lat.toFixed(7)}" lon="${r.lon.toFixed(7)}"><name>${esc((r.ref || r.name) + " " + r.label)}</name><desc>${esc(r.nom + " " + r.dims)}</desc></wpt>`).join("\n") + "\n</gpx>", "application/gpx+xml");
    },

    /* ---------- exports ---------- */
    planBounds(margin) {
      const pts = [];
      S.doc.items.filter(i => S.visible(i)).forEach(it => G.outline(it).pts.forEach(p => pts.push(p)));
      S.doc.items.filter(i => i.card && i.card.on && S.visible(i)).forEach(it => { const c = G.center(it); pts.push([c[0] + it.card.dx, c[1] + it.card.dy]); });
      if (!pts.length) S.doc.backgrounds.filter(b => b.kind === "image").forEach(b => pts.push([b.x - b.w / 2, b.y - b.h / 2], [b.x + b.w / 2, b.y + b.h / 2]));
      const b = pts.length ? G.bbox(pts) : { x0: -50, y0: -30, x1: 50, y1: 30 };
      const m = margin == null ? 5 : margin;
      return { x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m };
    },
    async planSvg(b, pxPerM) {
      const bg = await FP.bg.exportMarkup(b, pxPerM);
      return `<g>${bg}</g><g>${FP.view.itemsMarkup(false)}</g>` + (FP.view.opts.cards ? `<g>${FP.cards.markup(FP.view.ordered())}</g>` : "");
    },
    async png() {
      const b = this.planBounds(5);
      const W = b.x1 - b.x0, H = b.y1 - b.y0;
      const k = Math.min(20, 8000 / Math.max(W, H));
      FP.ui.msg("Génération de l'image…");
      const inner = await this.planSvg(b, k);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * k)}" height="${Math.round(H * k)}" viewBox="${b.x0} ${b.y0} ${W} ${H}"><rect x="${b.x0}" y="${b.y0}" width="${W}" height="${H}" fill="#fff"/>${inner}</svg>`;
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
      const cv = document.createElement("canvas");
      cv.width = Math.round(W * k); cv.height = Math.round(H * k);
      cv.getContext("2d").drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      cv.toBlob(bl => FP.app.download((S.doc.meta.event || "plan").replace(/[^\w-]+/g, "_") + ".png", bl, "image/png"), "image/png");
    },

    /* ---------- mise en page PDF (cartouche façon bureau d'études) ---------- */
    PAPER: { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] },
    SCALES: [50, 100, 200, 250, 500, 750, 1000, 1500, 2000, 2500, 5000, 10000],
    printDialog() {
      const m = S.doc.meta;
      FP.ui.modal(`
        <h2>🖨 Plan PDF (mise en page)</h2>
        <div class="form">
          <label>Format</label><select id="pr-fmt">${Object.keys(this.PAPER).map(k => `<option ${k === "A3" ? "selected" : ""}>${k}</option>`).join("")}</select>
          <label>Orientation</label><select id="pr-or"><option value="L">Paysage</option><option value="P">Portrait</option></select>
          <label>Échelle</label><select id="pr-sc"><option value="auto">Auto (échelle normalisée la plus grande qui tient)</option>${this.SCALES.map(s => `<option value="${s}">1:${s}</option>`).join("")}</select>
          <label>Cadrage</label><select id="pr-fr"><option value="all">Tout le plan</option><option value="view">Vue actuelle de l'écran</option></select>
          <label>Événement</label><input id="pr-ev" value="${esc(m.event)}">
          <label>Titre du plan</label><input id="pr-ti" value="${esc(m.title)}">
          <label>Organisateur / client</label><input id="pr-cl" value="${esc(m.client)}">
          <label>Dessiné par</label><input id="pr-au" value="${esc(m.author)}">
          <label>Date de l'événement</label><input id="pr-da" type="date" value="${esc(m.date)}">
          <label>Indice / version</label><input id="pr-in" value="${esc(m.indice)}">
          <label>Remarques</label><textarea id="pr-no" rows="3">${esc(m.notes)}</textarea>
          <label></label><div><label class="chk"><input type="checkbox" id="pr-leg" checked> Légende + quantitatif</label> <label class="chk"><input type="checkbox" id="pr-sec" checked> Encadré sécurité (effectif, sorties)</label> <label class="chk"><input type="checkbox" id="pr-grid"> Quadrillage 10 m</label></div>
        </div>
        <div class="actions"><button id="pr-go" class="primary">Générer l'aperçu</button></div>`);
      document.getElementById("pr-go").onclick = async () => {
        const v = id => document.getElementById(id).value;
        Object.assign(S.doc.meta, { event: v("pr-ev"), title: v("pr-ti"), client: v("pr-cl"), author: v("pr-au"), date: v("pr-da"), indice: v("pr-in"), notes: v("pr-no") });
        S.commit();
        const opts = { fmt: v("pr-fmt"), orient: v("pr-or"), scale: v("pr-sc"), frame: v("pr-fr"), legend: document.getElementById("pr-leg").checked, secu: document.getElementById("pr-sec").checked, grid: document.getElementById("pr-grid").checked };
        FP.ui.closeModal();
        FP.ui.msg("Préparation de la feuille…");
        const svg = await this.sheet(opts);
        this.showSheet(svg, opts);
      };
    },
    async sheet(o) {
      let [PW, PH] = this.PAPER[o.fmt];
      if (o.orient === "P") [PW, PH] = [PH, PW];
      const M = 10, side = Math.max(70, Math.min(95, PW * 0.2));
      const fx = M, fy = M, fw = PW - 2 * M - side - 4, fh = PH - 2 * M;
      let b;
      if (o.frame === "view") { const s = FP.view.size(); const a = FP.view.toWorld(0, 0), c = FP.view.toWorld(s.w, s.h); b = { x0: a[0], y0: a[1], x1: c[0], y1: c[1] }; }
      else b = this.planBounds(3);
      const need = Math.max(((b.x1 - b.x0) * 1000) / fw, ((b.y1 - b.y0) * 1000) / fh);
      const N = o.scale === "auto" ? (this.SCALES.find(s => s >= need) || Math.ceil(need)) : +o.scale;
      const k = 1000 / N; // mm par mètre
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      const vb = { x0: cx - fw / k / 2, y0: cy - fh / k / 2, x1: cx + fw / k / 2, y1: cy + fh / k / 2 };
      const inner = await this.planSvg(vb, k * 6);
      let grid = "";
      if (o.grid) {
        let d = "";
        for (let x = Math.ceil(vb.x0 / 10) * 10; x < vb.x1; x += 10) d += `M${x} ${vb.y0}V${vb.y1}`;
        for (let y = Math.ceil(vb.y0 / 10) * 10; y < vb.y1; y += 10) d += `M${vb.x0} ${y}H${vb.x1}`;
        grid = `<path d="${d}" stroke="#94a3b8" stroke-width="${0.15 / k}" fill="none"/>`;
      }
      const m = S.doc.meta, t = this.totals();
      const sx = PW - M - side;
      let y = M;
      let col = "";
      const T = (txt, size, opts = {}) => `<text x="${opts.x || sx + 3}" y="${opts.y}" font-size="${size}" font-family="Arial,Helvetica,sans-serif" ${opts.bold ? 'font-weight="700"' : ""} fill="${opts.fill || "#111"}" ${opts.anchor ? `text-anchor="${opts.anchor}"` : ""}>${esc(txt)}</text>`;
      const wrap = (txt, n) => { const w = String(txt || "").split(/\s+/); const l = []; let c = ""; w.forEach(x => { if ((c + " " + x).trim().length > n) { l.push(c.trim()); c = x; } else c += " " + x; }); if (c.trim()) l.push(c.trim()); return l; };
      const cpl = Math.floor(side / 2.1);
      // titre
      wrap(m.event || "ÉVÉNEMENT", Math.floor(side / 4.2)).forEach(l => { y += 8; col += T(l.toUpperCase(), 7, { y, bold: true }); });
      y += 6; col += T(m.title || "Plan d'implantation", 4.2, { y, bold: true, fill: "#334155" });
      y += 3; col += `<line x1="${sx}" y1="${y}" x2="${sx + side}" y2="${y}" stroke="#111" stroke-width="0.3"/>`;
      const info = [["Date", m.date ? new Date(m.date).toLocaleDateString("fr-BE") : "—"], ["Client", m.client || "—"], ["Dessiné par", m.author || "—"], ["Indice", m.indice || "A"], ["Imprimé le", new Date().toLocaleDateString("fr-BE")]];
      info.forEach(([a, v]) => { y += 4.6; col += T(a, 2.6, { y, fill: "#64748b" }) + T(v, 3, { y, x: sx + side * 0.36 }); });
      // nord + échelle
      y += 6;
      const nr = 7;
      col += `<g transform="translate(${sx + 12},${y + nr}) rotate(${S.doc.north || 0})"><circle r="${nr}" fill="none" stroke="#111" stroke-width="0.3"/><path d="M0 ${-nr} L${nr * 0.35} ${nr * 0.5} L0 ${nr * 0.2} L${-nr * 0.35} ${nr * 0.5}Z" fill="#111"/><text y="${-nr - 1.2}" text-anchor="middle" font-size="3.4" font-weight="700" font-family="Arial">N</text></g>`;
      col += T("ÉCHELLE 1:" + N, 4.2, { y: y + 6, x: sx + 26, bold: true }) + T(`Format ${o.fmt} — 1 cm = ${G.fmt(N / 100)} m`, 2.6, { y: y + 10.5, x: sx + 26, fill: "#64748b" });
      const barM = [5, 10, 20, 25, 50, 100, 200, 500].find(v => v * k >= 25) || 1000;
      const bl = barM * k;
      col += `<g transform="translate(${sx + 26},${y + 13})">${[0, 1, 2, 3].map(i => `<rect x="${(i * bl) / 4}" y="0" width="${bl / 4}" height="1.6" fill="${i % 2 ? "#fff" : "#111"}" stroke="#111" stroke-width="0.2"/>`).join("")}<text x="0" y="4.6" font-size="2.4" font-family="Arial">0</text><text x="${bl}" y="4.6" font-size="2.4" font-family="Arial" text-anchor="end">${barM} m</text></g>`;
      y += 2 * nr + 6;
      col += `<line x1="${sx}" y1="${y}" x2="${sx + side}" y2="${y}" stroke="#111" stroke-width="0.3"/>`;
      // sécurité
      if (o.secu) {
        y += 5; col += T("SÉCURITÉ", 3.4, { y, bold: true });
        const ro = FP.rules.opts(S.doc), sa = this.sanitary();
        [["Effectif public", t.capacity + " pers."], ["Capacité max. (sorties)", (t.exitCap === Infinity ? "—" : t.exitCap) + " pers."], ["Règle", FP.rules.rule(ro).flag ? ro.country + (ro.outdoor ? " plein air" : " salle") : ""], ["Surface public", G.fmt(t.publicArea, 0) + " m²"], ["Sorties de secours", t.exits], ["WC / urinoirs / eau", `${sa.wc} / ${sa.urinal} / ${sa.taps}`], ["Extincteurs", t.extinguishers], ["Puissance groupes", G.fmt(t.kvaGenerators, 0) + " kVA"]].forEach(([a, v]) => { y += 4.2; col += T(a, 2.7, { y, fill: "#334155" }) + T(String(v), 2.9, { y, x: sx + side - 2, anchor: "end", bold: true }); });
        y += 3; col += `<line x1="${sx}" y1="${y}" x2="${sx + side}" y2="${y}" stroke="#111" stroke-width="0.3"/>`;
      }
      // légende
      const visaH = 26;
      if (o.legend) {
        y += 5; col += T("LÉGENDE & QUANTITÉS", 3.4, { y, bold: true });
        const rows = this.quantities(S.doc.items.filter(i => S.visible(i) && i.type !== "dim" && i.type !== "text"));
        const maxY = PH - M - visaH - 30;
        for (const r of rows) {
          if (y + 6 > maxY) { y += 4; col += T("… (voir quantitatif complet)", 2.5, { y, fill: "#64748b" }); break; }
          y += 5.4;
          const d = C().get(r.type);
          col += C().icon(d, 10).replace(/^<svg viewBox="-2 -1.5 4 3" width="[^"]+" height="[^"]+"/, `<svg viewBox="-2 -1.5 4 3" x="${sx + 2}" y="${y - 4}" width="8" height="6"`);
          col += T(r.name, 2.6, { y: y - 1, x: sx + 12 }) + T(this.qtyText(r), 2.2, { y: y + 1.8, x: sx + 12, fill: "#475569" });
        }
      }
      // remarques + visa
      let by = PH - M - visaH;
      if (m.notes) { const nl = wrap(m.notes, cpl).slice(0, 5); let ny = by - 3 - nl.length * 3.2; col += T("REMARQUES", 2.6, { y: ny - 3, bold: true }); nl.forEach(l => { col += T(l, 2.4, { y: ny += 3.2, fill: "#334155" }); }); }
      col += `<rect x="${sx}" y="${by}" width="${side}" height="${visaH}" fill="none" stroke="#111" stroke-width="0.3"/>` + T("VISA SERVICE PRÉVENTION / POMPIERS", 2.4, { y: by + 3.5, bold: true }) + T("Date, nom, signature :", 2.2, { y: by + 7, fill: "#64748b" });
      const attr = FP.bg.attribution();
      const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${PW}mm" height="${PH}mm" viewBox="0 0 ${PW} ${PH}">
        <rect width="${PW}" height="${PH}" fill="#fff"/>
        <defs><clipPath id="clipf"><rect x="${fx}" y="${fy}" width="${fw}" height="${fh}"/></clipPath></defs>
        <g clip-path="url(#clipf)"><g transform="translate(${fx},${fy}) scale(${k}) translate(${-vb.x0},${-vb.y0})">${grid}${inner}</g></g>
        <rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="none" stroke="#111" stroke-width="0.5"/>
        <rect x="${sx}" y="${M}" width="${side}" height="${PH - 2 * M}" fill="none" stroke="#111" stroke-width="0.5"/>
        ${col}
        ${attr ? `<text x="${fx + 1.5}" y="${fy + fh - 1.5}" font-size="2" font-family="Arial" fill="#333">${esc(attr)}</text>` : ""}
        <text x="${fx + fw - 1.5}" y="${fy + fh - 1.5}" font-size="2" font-family="Arial" fill="#333" text-anchor="end">FabPlan — 1:${N} sur ${o.fmt} — ne pas mesurer sur une impression réduite</text>
      </svg>`;
      this.lastScale = N;
      return sheet;
    },
    showSheet(svg, o) {
      const wrap = document.getElementById("sheet-wrap");
      let [PW, PH] = this.PAPER[o.fmt]; if (o.orient === "P") [PW, PH] = [PH, PW];
      wrap.innerHTML = `<div class="sheet-bar"><b>Aperçu — ${o.fmt} ${o.orient === "P" ? "portrait" : "paysage"} — 1:${this.lastScale}</b>
        <span class="muted">Dans la fenêtre d'impression : choisissez « Enregistrer en PDF », format ${o.fmt}, marges « Aucune », échelle 100 %.</span>
        <button id="sh-print" class="primary">🖨 Imprimer / PDF</button><button id="sh-svg">⬇ SVG (vectoriel)</button><button id="sh-close">Fermer</button></div>
        <div class="sheet-page">${svg}</div>`;
      wrap.classList.remove("hidden");
      let st = document.getElementById("page-style");
      if (!st) { st = document.createElement("style"); st.id = "page-style"; document.head.appendChild(st); }
      st.textContent = `@page { size: ${PW}mm ${PH}mm; margin: 0; }`;
      document.getElementById("sh-print").onclick = () => window.print();
      document.getElementById("sh-svg").onclick = () => FP.app.download((S.doc.meta.event || "plan").replace(/[^\w-]+/g, "_") + `_${o.fmt}_1-${this.lastScale}.svg`, svg, "image/svg+xml");
      document.getElementById("sh-close").onclick = () => { wrap.classList.add("hidden"); wrap.innerHTML = ""; };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
