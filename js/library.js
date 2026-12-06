/* FabPlan — Bibliothèque d'objets "blocs" dessinés à l'échelle réelle (1 unité = 1 m).
   Chaque définition : type, name, cat, layer, w/h par défaut, couleur,
   draw(w,h,item) -> markup SVG centré en (0,0), props (champs éditables avec repères normatifs),
   refPrefix pour l'étiquetage automatique. */
"use strict";
window.FABPLAN_LAYERS = [
  { id: "fond",         name: "Fond de carte",             color: "#d4d4d8" },
  { id: "scenes",       name: "Scènes & backstage",        color: "#a78bfa" },
  { id: "electricite",  name: "Électricité",               color: "#facc15" },
  { id: "barrieres",    name: "Barrières & clôtures",      color: "#fb923c" },
  { id: "structures",   name: "Chapiteaux & tentes",       color: "#38bdf8" },
  { id: "restauration", name: "Restauration & bars",       color: "#fb7185" },
  { id: "mobilier",     name: "Mobilier",                  color: "#9ca3af" },
  { id: "eclairage",    name: "Éclairage",                 color: "#f0abfc" },
  { id: "secours",      name: "Secours & sanitaire",       color: "#4ade80" },
  { id: "acces",        name: "Accès & signalétique",      color: "#60a5fa" },
  { id: "annotations",  name: "Cotation & annotations",    color: "#e5e7eb" },
];

function esc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
window.FABPLAN_ESC = esc;

/* Petits pictos (miniatures de la bibliothèque, échelle libre) */
function pic(inner) {
  return '<svg viewBox="-20 -15 40 30" xmlns="http://www.w3.org/2000/svg">' + inner + "</svg>";
}

window.FABPLAN_LIB = [
  /* ================= SCÈNES & BACKSTAGE ================= */
  {
    type: "stage", name: "Scène", cat: "Scènes & backstage", layer: "scenes",
    w: 12, h: 10, color: "#a78bfa", refPrefix: "SC", linear: false,
    pic: pic('<rect x="-16" y="-10" width="32" height="20" rx="1" fill="#a78bfa"/><rect x="-16" y="6" width="32" height="4" fill="#fff" opacity=".85"/>'),
    draw(w, h, it) {
      const t = Math.min(w, h) * 0.16;
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${it.color}" fill-opacity="0.28" stroke="${it.color}" stroke-width="0.35"/>
        <rect x="${-w/2}" y="${h/2 - Math.min(1.2, h*0.18)}" width="${w}" height="${Math.min(1.2, h*0.18)}" fill="${it.color}"/>
        <line x1="${-w/2}" y1="${-h/2 + Math.min(2, h*0.25)}" x2="${w/2}" y2="${-h/2 + Math.min(2, h*0.25)}" stroke="${it.color}" stroke-width="0.18" stroke-dasharray="1 0.6"/>
        <text x="0" y="${-t*0.1}" text-anchor="middle" font-size="${t}" font-weight="700" fill="${it.color}" font-family="Arial">SCÈNE</text>`;
    },
    props: [
      { key: "nom", label: "Nom", type: "text" },
      { key: "hauteur", label: "Hauteur podium (m)", type: "number", step: 0.1 },
      { key: "charge", label: "Charge admissible (kg/m²)", type: "number", step: 50 },
      { key: "issues", label: "Issues de secours (nb)", type: "number", step: 1 },
      { key: "backstage", label: "Backstage attenant", type: "checkbox" },
    ],
    defaults: { nom: "Scène principale", hauteur: 1.2, charge: 500, issues: 2, backstage: true },
  },
  {
    type: "foh", name: "Régie FOH", cat: "Scènes & backstage", layer: "scenes",
    w: 6, h: 4, color: "#c4b5fd", refPrefix: "FOH",
    pic: pic('<rect x="-14" y="-8" width="28" height="16" fill="none" stroke="#c4b5fd" stroke-width="2" stroke-dasharray="3 2"/><line x1="-14" y1="0" x2="14" y2="0" stroke="#c4b5fd" stroke-width="2"/>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${it.color}" fill-opacity="0.15" stroke="${it.color}" stroke-width="0.25" stroke-dasharray="1.2 0.7"/>
        <line x1="${-w/2}" y1="${h/2}" x2="${w/2}" y2="${h/2}" stroke="${it.color}" stroke-width="0.5"/>
        <text x="0" y="${Math.min(h,h)*0.1}" text-anchor="middle" font-size="${Math.min(w,h)*0.28}" fill="${it.color}" font-family="Arial">FOH</text>`;
    },
    props: [
      { key: "nom", label: "Nom", type: "text" },
      { key: "distance", label: "Distance scène (m)", type: "number", step: 1 },
      { key: "barriere", label: "Protégée par barrière", type: "checkbox" },
    ],
    defaults: { nom: "Régie front", distance: 30, barriere: true },
  },
  {
    type: "loge", name: "Loge / backstage", cat: "Scènes & backstage", layer: "scenes",
    w: 6, h: 4, color: "#8b5cf6", refPrefix: "LOG",
    pic: pic('<rect x="-13" y="-8" width="26" height="16" fill="#8b5cf6" fill-opacity=".3" stroke="#8b5cf6" stroke-width="2"/><line x1="0" y1="-8" x2="0" y2="8" stroke="#8b5cf6" stroke-width="1.4"/>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${it.color}" fill-opacity="0.2" stroke="${it.color}" stroke-width="0.25"/>
        <line x1="0" y1="${-h/2}" x2="0" y2="${h/2}" stroke="${it.color}" stroke-width="0.15"/>
        <line x1="${-w/2}" y1="0" x2="${w/2}" y2="0" stroke="${it.color}" stroke-width="0.15"/>`;
    },
    props: [
      { key: "nom", label: "Nom", type: "text" },
      { key: "artistes", label: "Nb artistes", type: "number", step: 1 },
    ],
    defaults: { nom: "Loge artistes", artistes: 4 },
  },

  /* ================= ÉLECTRICITÉ ================= */
  {
    type: "elec32", name: "Armoire 32A", cat: "Électricité", layer: "electricite",
    w: 1, h: 1, color: "#facc15", refPrefix: "ELEC", point: true,
    pic: pic('<rect x="-8" y="-8" width="16" height="16" fill="#facc15"/><path d="M1 -7 L-4 1 L0 1 L-1 7 L4 -1 L0 -1 Z" fill="#111"/>'),
    draw(w, h, it) {
      const s = Math.max(w, h);
      return `<rect x="${-s/2}" y="${-s/2}" width="${s}" height="${s}" fill="${it.color}" stroke="#111" stroke-width="0.12"/>
        <path d="M${s*0.08} ${-s*0.42} L${-s*0.22} ${s*0.08} L${-s*0.02} ${s*0.08} L${-s*0.08} ${s*0.42} L${s*0.22} ${-s*0.08} L${s*0.02} ${-s*0.08} Z" fill="#111"/>
        <rect x="${-s/2}" y="${s/2 - s*0.14}" width="${s}" height="${s*0.14}" fill="#111" opacity="0.85"/>`;
    },
    props: [
      { key: "tension", label: "Tension (V)", type: "select", options: ["230", "230/400", "400"] },
      { key: "intensite", label: "Intensité (A)", type: "number", step: 1 },
      { key: "puissance", label: "Puissance (kVA)", type: "number", step: 1 },
      { key: "diff", label: "Différentiel 30 mA", type: "checkbox" },
      { key: "section", label: "Section câble (mm²)", type: "number", step: 1 },
      { key: "zone", label: "Zone desservie", type: "text" },
      { key: "nfc", label: "Conformité NFC 15-100", type: "checkbox" },
    ],
    defaults: { tension: "230/400", intensite: 32, puissance: 22, diff: true, section: 10, zone: "Scène", nfc: true },
  },
  {
    type: "elec63", name: "Armoire 63A", cat: "Électricité", layer: "electricite",
    w: 1.2, h: 1.2, color: "#fbbf24", refPrefix: "ELEC", point: true,
    pic: pic('<rect x="-9" y="-9" width="18" height="18" fill="#fbbf24" stroke="#111" stroke-width="1.5"/><path d="M1 -8 L-5 1 L0 1 L-1 8 L5 -1 L0 -1 Z" fill="#111"/>'),
    draw(w, h, it) {
      const s = Math.max(w, h);
      return `<rect x="${-s/2}" y="${-s/2}" width="${s}" height="${s}" fill="${it.color}" stroke="#111" stroke-width="0.14"/>
        <path d="M${s*0.08} ${-s*0.42} L${-s*0.22} ${s*0.08} L${-s*0.02} ${s*0.08} L${-s*0.08} ${s*0.42} L${s*0.22} ${-s*0.08} L${s*0.02} ${-s*0.08} Z" fill="#111"/>
        <rect x="${-s/2}" y="${s/2 - s*0.14}" width="${s}" height="${s*0.14}" fill="#111" opacity="0.85"/>`;
    },
    props: [
      { key: "tension", label: "Tension (V)", type: "select", options: ["230/400", "400"] },
      { key: "intensite", label: "Intensité (A)", type: "number", step: 1 },
      { key: "puissance", label: "Puissance (kVA)", type: "number", step: 1 },
      { key: "diff", label: "Différentiel 30 mA", type: "checkbox" },
      { key: "section", label: "Section câble (mm²)", type: "number", step: 1 },
      { key: "zone", label: "Zone desservie", type: "text" },
      { key: "nfc", label: "Conformité NFC 15-100", type: "checkbox" },
    ],
    defaults: { tension: "230/400", intensite: 63, puissance: 43, diff: true, section: 16, zone: "Restauration", nfc: true },
  },
  {
    type: "elec125", name: "Armoire 125A", cat: "Électricité", layer: "electricite",
    w: 1.5, h: 1.5, color: "#f59e0b", refPrefix: "ELEC", point: true,
    pic: pic('<rect x="-10" y="-10" width="20" height="20" fill="#f59e0b" stroke="#111" stroke-width="2"/><path d="M1 -8 L-5 1 L0 1 L-1 8 L5 -1 L0 -1 Z" fill="#111"/>'),
    draw(w, h, it) {
      const s = Math.max(w, h);
      return `<rect x="${-s/2}" y="${-s/2}" width="${s}" height="${s}" fill="${it.color}" stroke="#111" stroke-width="0.16"/>
        <path d="M${s*0.08} ${-s*0.42} L${-s*0.22} ${s*0.08} L${-s*0.02} ${s*0.08} L${-s*0.08} ${s*0.42} L${s*0.22} ${-s*0.08} L${s*0.02} ${-s*0.08} Z" fill="#111"/>
        <rect x="${-s/2}" y="${s/2 - s*0.14}" width="${s}" height="${s*0.14}" fill="#111" opacity="0.85"/>`;
    },
    props: [
      { key: "tension", label: "Tension (V)", type: "select", options: ["400"] },
      { key: "intensite", label: "Intensité (A)", type: "number", step: 1 },
      { key: "puissance", label: "Puissance (kVA)", type: "number", step: 5 },
      { key: "diff", label: "Différentiel 30 mA", type: "checkbox" },
      { key: "section", label: "Section câble (mm²)", type: "number", step: 5 },
      { key: "zone", label: "Zone desservie", type: "text" },
      { key: "nfc", label: "Conformité NFC 15-100", type: "checkbox" },
    ],
    defaults: { tension: "400", intensite: 125, puissance: 86, diff: true, section: 35, zone: "Site complet", nfc: true },
  },
  {
    type: "groupe", name: "Groupe électrogène", cat: "Électricité", layer: "electricite",
    w: 3, h: 2, color: "#eab308", refPrefix: "GE", point: false,
    pic: pic('<rect x="-14" y="-7" width="28" height="14" rx="2" fill="#eab308"/><path d="M0 -5 L-4 0 L0 0 L-1 5 L4 -1 L0 -1 Z" fill="#111"/><line x1="-14" y1="4" x2="14" y2="4" stroke="#111" stroke-width="1.4"/>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="0.3" fill="${it.color}" fill-opacity="0.25" stroke="${it.color}" stroke-width="0.25"/>
        <path d="M${w*0.05} ${-h*0.38} L${-w*0.18} ${h*0.05} L${-w*0.02} ${h*0.05} L${-w*0.05} ${h*0.38} L${w*0.18} ${-h*0.05} L${w*0.02} ${-h*0.05} Z" fill="${it.color}"/>
        <line x1="${-w/2}" y1="${h*0.3}" x2="${w/2}" y2="${h*0.3}" stroke="${it.color}" stroke-width="0.15"/>
        <text x="0" y="${h*0.22}" text-anchor="middle" font-size="${Math.min(w,h)*0.3}" font-weight="700" fill="${it.color}" font-family="Arial">GE</text>`;
    },
    props: [
      { key: "puissance", label: "Puissance (kVA)", type: "number", step: 5 },
      { key: "carburant", label: "Carburant", type: "select", options: ["Gazole", "Essence", "GPL"] },
      { key: "autonomie", label: "Autonomie (h)", type: "number", step: 1 },
      { key: "bac", label: "Bac de rétention", type: "checkbox" },
      { key: "zone", label: "Zone desservie", type: "text" },
    ],
    defaults: { puissance: 100, carburant: "Gazole", autonomie: 8, bac: true, zone: "Scène" },
  },
  {
    type: "cable", name: "Tracé câble élec", cat: "Électricité", layer: "electricite",
    w: 10, h: 0.4, color: "#facc15", refPrefix: "CBL", linear: true,
    pic: pic('<line x1="-16" y1="0" x2="16" y2="0" stroke="#facc15" stroke-width="3"/><path d="M0 -6 L-4 0 L0 0 L-1 6 L4 0 L0 0 Z" fill="#facc15"/>'),
    draw(w, h, it) {
      return `<line x1="${-w/2}" y1="0" x2="${w/2}" y2="0" stroke="${it.color}" stroke-width="${Math.max(0.25, h)}"/>
        <path d="M0 ${-h*1.6} L${-w*0.06} 0 L0 0 L${-w*0.02} ${h*1.6} L${w*0.06} 0 L${w*0.02} 0 Z" fill="${it.color}" opacity="0.9"/>`;
    },
    props: [
      { key: "section", label: "Section (mm²)", type: "number", step: 1 },
      { key: "intensite", label: "Intensité (A)", type: "number", step: 1 },
      { key: "pose", label: "Pose", type: "select", options: ["Enterré", "Aérien", "Au sol protégé", "Fourreau"] },
      { key: "origine", label: "Depuis", type: "text" },
      { key: "destination", label: "Vers", type: "text" },
    ],
    defaults: { section: 16, intensite: 63, pose: "Au sol protégé", origine: "ELEC-01", destination: "Scène" },
  },

  /* ================= BARRIÈRES & CLÔTURES ================= */
  {
    type: "heras", name: "Barrière Heras 2 m", cat: "Barrières & clôtures", layer: "barrieres",
    w: 2, h: 1, color: "#fb923c", refPrefix: "HER", linear: true,
    pic: pic('<line x1="-16" y1="0" x2="16" y2="0" stroke="#fb923c" stroke-width="3"/><line x1="-16" y1="-5" x2="16" y2="5" stroke="#fb923c" stroke-width="1.4"/><line x1="-16" y1="5" x2="16" y2="-5" stroke="#fb923c" stroke-width="1.4"/><circle cx="-16" cy="0" r="2" fill="#fb923c"/><circle cx="16" cy="0" r="2" fill="#fb923c"/>'),
    draw(w, h, it) {
      const hh = Math.max(h, 0.8);
      let crosses = "";
      const step = Math.min(2, w / 2);
      for (let x = -w/2 + step; x < w/2 - 0.01; x += step) {
        crosses += `<line x1="${x - step/2}" y1="${-hh*0.32}" x2="${x + step/2}" y2="${hh*0.32}" stroke="${it.color}" stroke-width="0.12"/>
          <line x1="${x - step/2}" y1="${hh*0.32}" x2="${x + step/2}" y2="${-hh*0.32}" stroke="${it.color}" stroke-width="0.12"/>`;
      }
      return `<line x1="${-w/2}" y1="0" x2="${w/2}" y2="0" stroke="${it.color}" stroke-width="0.28"/>
        ${crosses}
        <circle cx="${-w/2}" cy="0" r="${hh*0.22}" fill="${it.color}"/><circle cx="${w/2}" cy="0" r="${hh*0.22}" fill="${it.color}"/>`;
    },
    props: [
      { key: "type", label: "Type", type: "select", options: ["Heras grillagée", "Heras pleine (opaque)", "Heras + bâche"] },
      { key: "fonction", label: "Fonction", type: "text" },
    ],
    defaults: { type: "Heras grillagée", fonction: "File d'attente" },
  },
  {
    type: "nadar", name: "Barrière Nadar", cat: "Barrières & clôtures", layer: "barrieres",
    w: 2.5, h: 1, color: "#f97316", refPrefix: "NAD", linear: true,
    pic: pic('<line x1="-17" y1="0" x2="17" y2="0" stroke="#f97316" stroke-width="4"/><line x1="-17" y1="-4" x2="17" y2="-4" stroke="#f97316" stroke-width="1.6"/><circle cx="-17" cy="0" r="2.4" fill="#f97316"/><circle cx="0" cy="0" r="2.4" fill="#f97316"/><circle cx="17" cy="0" r="2.4" fill="#f97316"/>'),
    draw(w, h, it) {
      const hh = Math.max(h, 1);
      let posts = "";
      const n = Math.max(2, Math.round(w / 2.5) + 1);
      for (let i = 0; i < n; i++) {
        const x = -w/2 + (w * i) / (n - 1);
        posts += `<circle cx="${x}" cy="0" r="${hh*0.16}" fill="${it.color}"/>`;
      }
      return `<line x1="${-w/2}" y1="${-hh*0.28}" x2="${w/2}" y2="${-hh*0.28}" stroke="${it.color}" stroke-width="0.22"/>
        <line x1="${-w/2}" y1="0" x2="${w/2}" y2="0" stroke="${it.color}" stroke-width="0.42"/>
        <line x1="${-w/2}" y1="${hh*0.28}" x2="${w/2}" y2="${hh*0.28}" stroke="${it.color}" stroke-width="0.22"/>
        ${posts}`;
    },
    props: [
      { key: "type", label: "Type", type: "select", options: ["Nadar standard", "Nadar renforcée", "Nadar avec lestage"] },
      { key: "fonction", label: "Fonction", type: "text" },
    ],
    defaults: { type: "Nadar standard", fonction: "Séparation public / backstage" },
  },
  {
    type: "crash", name: "Crash barrière", cat: "Barrières & clôtures", layer: "barrieres",
    w: 2.5, h: 0.8, color: "#ea580c", refPrefix: "CRB", linear: true,
    pic: pic('<path d="M-16 4 L-12 -4 L-8 4 L-4 -4 L0 4 L4 -4 L8 4 L12 -4 L16 4" fill="none" stroke="#ea580c" stroke-width="2.6"/><line x1="-16" y1="4" x2="16" y2="4" stroke="#ea580c" stroke-width="2.6"/>'),
    draw(w, h, it) {
      const hh = Math.max(h, 0.8);
      let zig = `M${-w/2} ${hh*0.3}`;
      const n = Math.max(4, Math.round(w / 0.6));
      for (let i = 1; i <= n; i++) {
        const x = -w/2 + (w * i) / n;
        zig += ` L${x} ${i % 2 ? -hh*0.3 : hh*0.3}`;
      }
      return `<path d="${zig}" fill="none" stroke="${it.color}" stroke-width="0.24"/>
        <line x1="${-w/2}" y1="${hh*0.3}" x2="${w/2}" y2="${hh*0.3}" stroke="${it.color}" stroke-width="0.24"/>`;
    },
    props: [
      { key: "fonction", label: "Fonction", type: "text" },
      { key: "lestage", label: "Lestage béton", type: "checkbox" },
    ],
    defaults: { fonction: "Protection scène / régie", lestage: true },
  },
  {
    type: "cloture", name: "Clôture de site", cat: "Barrières & clôtures", layer: "barrieres",
    w: 10, h: 0.3, color: "#fdba74", refPrefix: "CLO", linear: true,
    pic: pic('<line x1="-17" y1="0" x2="17" y2="0" stroke="#fdba74" stroke-width="2.4" stroke-dasharray="4 2"/>'),
    draw(w, h, it) {
      return `<line x1="${-w/2}" y1="0" x2="${w/2}" y2="0" stroke="${it.color}" stroke-width="0.22" stroke-dasharray="1.6 0.8"/>`;
    },
    props: [
      { key: "hauteur", label: "Hauteur (m)", type: "number", step: 0.1 },
      { key: "type", label: "Type", type: "select", options: ["Grillage 2 m", "Panneau plein 2 m", "Bâche occultante"] },
    ],
    defaults: { hauteur: 2, type: "Grillage 2 m" },
  },
  {
    type: "portail", name: "Portail / passage", cat: "Barrières & clôtures", layer: "barrieres",
    w: 4, h: 1.2, color: "#fdba74", refPrefix: "POR", linear: true,
    pic: pic('<line x1="-16" y1="0" x2="-4" y2="0" stroke="#fdba74" stroke-width="2.6"/><line x1="4" y1="0" x2="16" y2="0" stroke="#fdba74" stroke-width="2.6"/><path d="M-4 -5 A5 5 0 0 1 4 -5" fill="none" stroke="#fdba74" stroke-width="1.4" stroke-dasharray="1.5 1"/>'),
    draw(w, h, it) {
      const g = w / 2 - 0.6;
      return `<line x1="${-w/2}" y1="0" x2="${-g}" y2="0" stroke="${it.color}" stroke-width="0.3"/>
        <line x1="${g}" y1="0" x2="${w/2}" y2="0" stroke="${it.color}" stroke-width="0.3"/>
        <path d="M${-g} 0 A${g} ${h*2} 0 0 1 ${g} 0" fill="none" stroke="${it.color}" stroke-width="0.15" stroke-dasharray="0.8 0.5"/>
        <text x="0" y="${-h*1.6}" text-anchor="middle" font-size="${h*1.1}" fill="${it.color}" font-family="Arial">PORTAIL</text>`;
    },
    props: [
      { key: "largeur", label: "Largeur libre (m)", type: "number", step: 0.1 },
      { key: "usage", label: "Usage", type: "select", options: ["Public", "Véhicules secours", "Livraison", "Personnel"] },
      { key: "surveillance", label: "Surveillé / condamné", type: "checkbox" },
    ],
    defaults: { largeur: 3.4, usage: "Véhicules secours", surveillance: true },
  },

  /* ================= CHAPITEAUX & TENTES ================= */
  {
    type: "tente3", name: "Tente 3×3 m", cat: "Chapiteaux & tentes", layer: "structures",
    w: 3, h: 3, color: "#38bdf8", refPrefix: "TEN",
    pic: pic('<rect x="-10" y="-10" width="20" height="20" fill="#38bdf8" fill-opacity=".3" stroke="#38bdf8" stroke-width="2"/><line x1="-10" y1="-10" x2="10" y2="10" stroke="#38bdf8" stroke-width="1.4"/><line x1="10" y1="-10" x2="-10" y2="10" stroke="#38bdf8" stroke-width="1.4"/>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${it.color}" fill-opacity="0.18" stroke="${it.color}" stroke-width="0.25"/>
        <line x1="${-w/2}" y1="${-h/2}" x2="${w/2}" y2="${h/2}" stroke="${it.color}" stroke-width="0.14"/>
        <line x1="${w/2}" y1="${-h/2}" x2="${-w/2}" y2="${h/2}" stroke="${it.color}" stroke-width="0.14"/>
        <circle cx="0" cy="0" r="0.3" fill="${it.color}"/>`;
    },
    props: [
      { key: "nom", label: "Nom", type: "text" },
      { key: "lestage", label: "Lestage (kg/pied)", type: "number", step: 10 },
      { key: "ancrage", label: "Ancrage / lestage conforme", type: "checkbox" },
    ],
    defaults: { nom: "Tente 3×3", lestage: 40, ancrage: true },
  },
  {
    type: "tente5", name: "Tente 5×5 m", cat: "Chapiteaux & tentes", layer: "structures",
    w: 5, h: 5, color: "#38bdf8", refPrefix: "TEN",
    pic: pic('<rect x="-12" y="-12" width="24" height="24" fill="#38bdf8" fill-opacity=".3" stroke="#38bdf8" stroke-width="2"/><line x1="-12" y1="-12" x2="12" y2="12" stroke="#38bdf8" stroke-width="1.4"/><line x1="12" y1="-12" x2="-12" y2="12" stroke="#38bdf8" stroke-width="1.4"/>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${it.color}" fill-opacity="0.18" stroke="${it.color}" stroke-width="0.25"/>
        <line x1="${-w/2}" y1="${-h/2}" x2="${w/2}" y2="${h/2}" stroke="${it.color}" stroke-width="0.14"/>
        <line x1="${w/2}" y1="${-h/2}" x2="${-w/2}" y2="${h/2}" stroke="${it.color}" stroke-width="0.14"/>
        <circle cx="0" cy="0" r="0.35" fill="${it.color}"/>`;
    },
    props: [
      { key: "nom", label: "Nom", type: "text" },
      { key: "lestage", label: "Lestage (kg/pied)", type: "number", step: 10 },
      { key: "ancrage", label: "Ancrage / lestage conforme", type: "checkbox" },
    ],
    defaults: { nom: "Tente 5×5", lestage: 80, ancrage: true },
  },
  {
    type: "chapiteau", name: "Chapiteau 10×10 m", cat: "Chapiteaux & tentes", layer: "structures",
    w: 10, h: 10, color: "#0ea5e9", refPrefix: "CHA",
    pic: pic('<rect x="-14" y="-14" width="28" height="28" fill="#0ea5e9" fill-opacity=".3" stroke="#0ea5e9" stroke-width="2"/><circle cx="0" cy="0" r="4" fill="none" stroke="#0ea5e9" stroke-width="1.6"/><line x1="-14" y1="0" x2="14" y2="0" stroke="#0ea5e9" stroke-width="1.2"/><line x1="0" y1="-14" x2="0" y2="14" stroke="#0ea5e9" stroke-width="1.2"/>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${it.color}" fill-opacity="0.15" stroke="${it.color}" stroke-width="0.3"/>
        <rect x="${-w/2 + 0.4}" y="${-h/2 + 0.4}" width="${w - 0.8}" height="${h - 0.8}" fill="none" stroke="${it.color}" stroke-width="0.15"/>
        <circle cx="0" cy="0" r="${Math.min(w,h)*0.12}" fill="none" stroke="${it.color}" stroke-width="0.18"/>
        <line x1="${-w/2}" y1="0" x2="${w/2}" y2="0" stroke="${it.color}" stroke-width="0.12"/>
        <line x1="0" y1="${-h/2}" x2="0" y2="${h/2}" stroke="${it.color}" stroke-width="0.12"/>`;
    },
    props: [
      { key: "nom", label: "Nom", type: "text" },
      { key: "effectif", label: "Effectif maxi (pers.)", type: "number", step: 10 },
      { key: "issues", label: "Issues de secours (nb)", type: "number", step: 1 },
      { key: "largeurIssue", label: "Largeur issue (m)", type: "number", step: 0.1 },
      { key: "erp", label: "Classé ERP (5e cat.)", type: "checkbox" },
    ],
    defaults: { nom: "Chapiteau", effectif: 300, issues: 2, largeurIssue: 1.4, erp: true },
  },

  /* ================= RESTAURATION ================= */
  {
    type: "bar", name: "Bar", cat: "Restauration & bars", layer: "restauration",
    w: 6, h: 4, color: "#fb7185", refPrefix: "BAR",
    pic: pic('<rect x="-14" y="-8" width="28" height="16" fill="#fb7185" fill-opacity=".3" stroke="#fb7185" stroke-width="2"/><line x1="-14" y1="-3" x2="14" y2="-3" stroke="#fb7185" stroke-width="2.4"/><circle cx="-9" cy="3" r="1.6" fill="#fb7185"/><circle cx="9" cy="3" r="1.6" fill="#fb7185"/>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${it.color}" fill-opacity="0.22" stroke="${it.color}" stroke-width="0.28"/>
        <line x1="${-w/2}" y1="${-h*0.15}" x2="${w/2}" y2="${-h*0.15}" stroke="${it.color}" stroke-width="0.5"/>
        <circle cx="${-w*0.3}" cy="${h*0.18}" r="0.35" fill="none" stroke="${it.color}" stroke-width="0.2"/>
        <circle cx="${w*0.3}" cy="${h*0.18}" r="0.35" fill="none" stroke="${it.color}" stroke-width="0.2"/>
        <text x="0" y="${h*0.05}" text-anchor="middle" font-size="${Math.min(w,h)*0.24}" font-weight="700" fill="${it.color}" font-family="Arial">BAR</text>`;
    },
    props: [
      { key: "nom", label: "Nom", type: "text" },
      { key: "serviettes", label: "Nb de servants", type: "number", step: 1 },
      { key: "frigo", label: "Frigo / chambre froide", type: "checkbox" },
      { key: "gaz", label: "Alimentation gaz (norme)", type: "checkbox" },
    ],
    defaults: { nom: "Bar 1", servants: 4, frigo: true, gaz: false },
  },
  {
    type: "foodtruck", name: "Food truck", cat: "Restauration & bars", layer: "restauration",
    w: 6, h: 2.5, color: "#f43f5e", refPrefix: "FT",
    pic: pic('<rect x="-14" y="-6" width="28" height="12" rx="2" fill="#f43f5e" fill-opacity=".35" stroke="#f43f5e" stroke-width="2"/><rect x="-14" y="-6" width="7" height="12" rx="2" fill="#f43f5e"/>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="0.4" fill="${it.color}" fill-opacity="0.3" stroke="${it.color}" stroke-width="0.25"/>
        <line x1="${-w/2 + w*0.25}" y1="${-h/2}" x2="${-w/2 + w*0.25}" y2="${h/2}" stroke="${it.color}" stroke-width="0.3"/>
        <text x="${w*0.12}" y="${h*0.08}" text-anchor="middle" font-size="${h*0.32}" fill="${it.color}" font-family="Arial">FOOD</text>`;
    },
    props: [
      { key: "nom", label: "Nom / enseigne", type: "text" },
      { key: "gaz", label: "Bouteilles GPL (nb)", type: "number", step: 1 },
      { key: "extincteur", label: "Extincteur embarqué", type: "checkbox" },
    ],
    defaults: { nom: "Food truck", gaz: 2, extincteur: true },
  },

  /* ================= MOBILIER ================= */
  {
    type: "tableR", name: "Table ronde", cat: "Mobilier", layer: "mobilier",
    w: 1.5, h: 1.5, color: "#9ca3af", refPrefix: "MOB", point: true,
    pic: pic('<circle cx="0" cy="0" r="9" fill="none" stroke="#9ca3af" stroke-width="2.4"/><circle cx="-9" cy="0" r="2" fill="#9ca3af"/><circle cx="9" cy="0" r="2" fill="#9ca3af"/><circle cx="0" cy="-9" r="2" fill="#9ca3af"/><circle cx="0" cy="9" r="2" fill="#9ca3af"/>'),
    draw(w, h, it) {
      const r = Math.max(w, h) / 2;
      return `<circle cx="0" cy="0" r="${r}" fill="${it.color}" fill-opacity="0.25" stroke="${it.color}" stroke-width="0.18"/>
        <circle cx="${-r}" cy="0" r="${r*0.18}" fill="${it.color}"/><circle cx="${r}" cy="0" r="${r*0.18}" fill="${it.color}"/>
        <circle cx="0" cy="${-r}" r="${r*0.18}" fill="${it.color}"/><circle cx="0" cy="${r}" r="${r*0.18}" fill="${it.color}"/>`;
    },
    props: [{ key: "places", label: "Places", type: "number", step: 1 }],
    defaults: { places: 8 },
  },
  {
    type: "tableRect", name: "Table rectangulaire", cat: "Mobilier", layer: "mobilier",
    w: 2, h: 0.9, color: "#9ca3af", refPrefix: "MOB",
    pic: pic('<rect x="-11" y="-5" width="22" height="10" fill="none" stroke="#9ca3af" stroke-width="2.2"/><rect x="-14" y="-2" width="3" height="4" fill="#9ca3af"/><rect x="11" y="-2" width="3" height="4" fill="#9ca3af"/>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${it.color}" fill-opacity="0.25" stroke="${it.color}" stroke-width="0.16"/>
        <rect x="${-w/2 - 0.25}" y="${-h*0.25}" width="0.25" height="${h*0.5}" fill="${it.color}"/>
        <rect x="${w/2}" y="${-h*0.25}" width="0.25" height="${h*0.5}" fill="${it.color}"/>`;
    },
    props: [{ key: "places", label: "Places", type: "number", step: 1 }],
    defaults: { places: 6 },
  },

  /* ================= ÉCLAIRAGE ================= */
  {
    type: "mat", name: "Mât d'éclairage", cat: "Éclairage", layer: "eclairage",
    w: 1, h: 1, color: "#f0abfc", refPrefix: "LUM", point: true,
    pic: pic('<circle cx="0" cy="0" r="3" fill="#f0abfc"/><g stroke="#f0abfc" stroke-width="1.6"><line x1="0" y1="-5" x2="0" y2="-11"/><line x1="4" y1="-3" x2="8" y2="-7"/><line x1="4" y1="3" x2="8" y2="7"/><line x1="-4" y1="-3" x2="-8" y2="-7"/><line x1="-4" y1="3" x2="-8" y2="7"/></g>'),
    draw(w, h, it) {
      const s = Math.max(w, h);
      let rays = "";
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        rays += `<line x1="${Math.cos(a) * s * 0.7}" y1="${Math.sin(a) * s * 0.7}" x2="${Math.cos(a) * s * 1.5}" y2="${Math.sin(a) * s * 1.5}" stroke="${it.color}" stroke-width="0.1"/>`;
      }
      return `<circle cx="0" cy="0" r="${s*0.45}" fill="${it.color}"/>${rays}`;
    },
    props: [
      { key: "hauteur", label: "Hauteur mât (m)", type: "number", step: 0.5 },
      { key: "puissance", label: "Puissance (W)", type: "number", step: 100 },
      { key: "type", label: "Type", type: "select", options: ["LED 1000W", "Halogène", "Ballon éclairant", "Mât 6 m", "Mât 9 m"] },
      { key: "zone", label: "Zone éclairée", type: "text" },
    ],
    defaults: { hauteur: 6, puissance: 1000, type: "Mât 6 m", zone: "Allée principale" },
  },
  {
    type: "projecteur", name: "Projecteur / lyre", cat: "Éclairage", layer: "eclairage",
    w: 0.6, h: 0.6, color: "#e879f9", refPrefix: "PROJ", point: true,
    pic: pic('<rect x="-6" y="-4" width="12" height="8" rx="1.5" fill="#e879f9" transform="rotate(-30)"/><line x1="6" y1="-8" x2="12" y2="-13" stroke="#e879f9" stroke-width="1.6"/><line x1="8" y1="-5" x2="15" y2="-8" stroke="#e879f9" stroke-width="1.2"/>'),
    draw(w, h, it) {
      const s = Math.max(w, h);
      return `<rect x="${-s/2}" y="${-s*0.35}" width="${s}" height="${s*0.7}" rx="0.1" fill="${it.color}" transform="rotate(-30)"/>
        <line x1="${s*0.5}" y1="${-s*0.7}" x2="${s*1.3}" y2="${-s*1.5}" stroke="${it.color}" stroke-width="0.1"/>
        <line x1="${s*0.7}" y1="${-s*0.4}" x2="${s*1.6}" y2="${-s*1.1}" stroke="${it.color}" stroke-width="0.08"/>`;
    },
    props: [
      { key: "puissance", label: "Puissance (W)", type: "number", step: 50 },
      { key: "type", label: "Type", type: "select", options: ["PAR LED", "Lyre asservie", "Stroboscope", "Poursuite"] },
      { key: "circuit", label: "Circuit élec", type: "text" },
    ],
    defaults: { puissance: 200, type: "PAR LED", circuit: "ELEC-01" },
  },

  /* ================= SECOURS & SANITAIRE ================= */
  {
    type: "extincteur", name: "Extincteur", cat: "Secours & sanitaire", layer: "secours",
    w: 0.5, h: 0.5, color: "#ef4444", refPrefix: "EXT", point: true,
    pic: pic('<rect x="-4" y="-8" width="8" height="14" rx="2" fill="#ef4444"/><rect x="-2" y="-11" width="4" height="3" fill="#ef4444"/><line x1="2" y1="-10" x2="5" y2="-12" stroke="#ef4444" stroke-width="1.6"/>'),
    draw(w, h, it) {
      const s = Math.max(w, h);
      return `<rect x="${-s*0.32}" y="${-s*0.5}" width="${s*0.64}" height="${s}" rx="${s*0.2}" fill="${it.color}"/>
        <rect x="${-s*0.14}" y="${-s*0.72}" width="${s*0.28}" height="${s*0.24}" fill="${it.color}"/>`;
    },
    props: [
      { key: "typeExt", label: "Type", type: "select", options: ["Eau pulvérisée 6 L", "Eau + additif 9 L", "Poudre ABC 6 kg", "Poudre ABC 9 kg", "CO₂ 2 kg", "CO₂ 5 kg"] },
      { key: "controle", label: "Dernier contrôle", type: "text" },
      { key: "norme", label: "Norme NF EN 3", type: "checkbox" },
      { key: "localisation", label: "Emplacement", type: "text" },
    ],
    defaults: { typeExt: "Poudre ABC 9 kg", controle: "", norme: true, localisation: "Entrée scène" },
  },
  {
    type: "issue", name: "Issue de secours", cat: "Secours & sanitaire", layer: "secours",
    w: 2, h: 1, color: "#22c55e", refPrefix: "ISS", linear: true,
    pic: pic('<rect x="-12" y="-6" width="24" height="12" fill="#22c55e"/><path d="M-2 4 L-2 -4 L4 -4 L4 4 Z" fill="#fff"/><path d="M4 -2 L9 -2 L6 0 Z" fill="#fff"/>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${it.color}"/>
        <path d="M${-w*0.1} ${h*0.3} L${-w*0.1} ${-h*0.3} L${w*0.14} ${-h*0.3} L${w*0.14} ${h*0.3} Z" fill="#fff"/>
        <path d="M${w*0.14} ${-h*0.12} L${w*0.32} 0 L${w*0.14} ${h*0.12} Z" fill="#fff"/>`;
    },
    props: [
      { key: "numero", label: "Numéro d'issue", type: "text" },
      { key: "largeur", label: "Largeur libre (m)", type: "number", step: 0.1 },
      { key: "baes", label: "Balisage BAES", type: "checkbox" },
      { key: "eclairage", label: "Éclairage de sécurité", type: "checkbox" },
      { key: "sens", label: "Sens d'évacuation", type: "text" },
    ],
    defaults: { numero: "1", largeur: 1.4, baes: true, eclairage: true, sens: "Vers l'extérieur" },
  },
  {
    type: "rassemblement", name: "Point de rassemblement", cat: "Secours & sanitaire", layer: "secours",
    w: 4, h: 4, color: "#3b82f6", refPrefix: "PRA", point: true,
    pic: pic('<circle cx="0" cy="0" r="10" fill="none" stroke="#3b82f6" stroke-width="2.4" stroke-dasharray="3 2"/><path d="M0 -8 L0 8 M0 -8 L7 -5 L0 -2" stroke="#3b82f6" stroke-width="2" fill="none"/>'),
    draw(w, h, it) {
      const r = Math.max(w, h) / 2;
      return `<circle cx="0" cy="0" r="${r}" fill="${it.color}" fill-opacity="0.12" stroke="${it.color}" stroke-width="0.22" stroke-dasharray="1.2 0.7"/>
        <line x1="0" y1="${-r*0.55}" x2="0" y2="${r*0.55}" stroke="${it.color}" stroke-width="0.2"/>
        <path d="M0 ${-r*0.55} L${r*0.4} ${-r*0.38} L0 ${-r*0.2} Z" fill="${it.color}"/>
        <text x="0" y="${r*0.18}" text-anchor="middle" font-size="${r*0.22}" font-weight="700" fill="${it.color}" font-family="Arial">PRA</text>`;
    },
    props: [
      { key: "capacite", label: "Capacité (pers.)", type: "number", step: 10 },
      { key: "balisage", label: "Panneau balisage", type: "checkbox" },
    ],
    defaults: { capacite: 500, balisage: true },
  },
  {
    type: "poste", name: "Poste de secours", cat: "Secours & sanitaire", layer: "secours",
    w: 5, h: 4, color: "#ef4444", refPrefix: "PS",
    pic: pic('<rect x="-13" y="-9" width="26" height="18" fill="#ef4444" fill-opacity=".3" stroke="#ef4444" stroke-width="2"/><path d="M-5 0 L5 0 M0 -5 L0 5" stroke="#ef4444" stroke-width="3"/>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${it.color}" fill-opacity="0.25" stroke="${it.color}" stroke-width="0.28"/>
        <path d="M${-w*0.14} 0 L${w*0.14} 0 M0 ${-h*0.2} L0 ${h*0.2}" stroke="#fff" stroke-width="0.6"/>
        <text x="0" y="${h*0.42}" text-anchor="middle" font-size="${Math.min(w,h)*0.26}" font-weight="700" fill="${it.color}" font-family="Arial">SECOURS</text>`;
    },
    props: [
      { key: "effectif", label: "Secouristes", type: "number", step: 1 },
      { key: "ambulance", label: "Emplacement ambulance", type: "checkbox" },
      { key: "acces", label: "Accès direct véhicules", type: "checkbox" },
    ],
    defaults: { effectif: 4, ambulance: true, acces: true },
  },
  {
    type: "sanitaire", name: "Sanitaires", cat: "Secours & sanitaire", layer: "secours",
    w: 4, h: 3, color: "#86efac", refPrefix: "SAN",
    pic: pic('<rect x="-12" y="-8" width="24" height="16" fill="#86efac" fill-opacity=".35" stroke="#16a34a" stroke-width="2"/><text x="0" y="4" text-anchor="middle" font-size="9" fill="#16a34a" font-weight="bold" font-family="Arial">WC</text>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="#86efac" fill-opacity="0.3" stroke="#16a34a" stroke-width="0.25"/>
        <text x="0" y="${h*0.12}" text-anchor="middle" font-size="${Math.min(w,h)*0.34}" font-weight="700" fill="#16a34a" font-family="Arial">WC</text>`;
    },
    props: [
      { key: "nb", label: "Nb de cabines", type: "number", step: 1 },
      { key: "pmr", label: "Cabine PMR", type: "checkbox" },
      { key: "vidange", label: "Raccordement vidange", type: "checkbox" },
    ],
    defaults: { nb: 6, pmr: true, vidange: true },
  },
  {
    type: "dae", name: "Défibrillateur (DAE)", cat: "Secours & sanitaire", layer: "secours",
    w: 0.6, h: 0.6, color: "#f87171", refPrefix: "DAE", point: true,
    pic: pic('<rect x="-7" y="-9" width="14" height="18" rx="2" fill="#f87171"/><path d="M0 -4 L-3 1 L0 1 L-1 5 L3 -1 L0 -1 Z" fill="#fff"/>'),
    draw(w, h, it) {
      const s = Math.max(w, h);
      return `<rect x="${-s*0.5}" y="${-s*0.7}" width="${s}" height="${s*1.4}" rx="${s*0.15}" fill="${it.color}"/>
        <path d="M${s*0.05} ${-s*0.25} L${-s*0.28} ${s*0.12} L${-s*0.02} ${s*0.12} L${-s*0.05} ${s*0.4} L${s*0.28} ${-s*0.02} L${s*0.02} ${-s*0.02} Z" fill="#fff"/>`;
    },
    props: [
      { key: "localisation", label: "Emplacement", type: "text" },
      { key: "signalisation", label: "Signalétique normalisée", type: "checkbox" },
      { key: "verif", label: "Vérification mensuelle", type: "checkbox" },
    ],
    defaults: { localisation: "Entrée principale", signalisation: true, verif: true },
  },

  /* ================= ACCÈS & SIGNALÉTIQUE ================= */
  {
    type: "entree", name: "Entrée public", cat: "Accès & signalétique", layer: "acces",
    w: 6, h: 2, color: "#60a5fa", refPrefix: "ENT", linear: true,
    pic: pic('<path d="M-14 6 L-14 -6 L14 -6 L14 6" fill="none" stroke="#60a5fa" stroke-width="2.4"/><path d="M-5 6 L0 -6 L5 6" fill="none" stroke="#60a5fa" stroke-width="1.6"/>'),
    draw(w, h, it) {
      return `<path d="M${-w/2} ${h/2} L${-w/2} ${-h/2} L${w/2} ${-h/2} L${w/2} ${h/2}" fill="none" stroke="${it.color}" stroke-width="0.35"/>
        <path d="M${-w*0.12} ${h/2} L0 ${-h/2} L${w*0.12} ${h/2}" fill="none" stroke="${it.color}" stroke-width="0.18"/>
        <text x="0" y="${-h*1.2}" text-anchor="middle" font-size="${h*1.3}" font-weight="700" fill="${it.color}" font-family="Arial">ENTRÉE</text>`;
    },
    props: [
      { key: "nom", label: "Nom", type: "text" },
      { key: "controles", label: "Nb postes de contrôle", type: "number", step: 1 },
      { key: "pmr", label: "Accès PMR", type: "checkbox" },
    ],
    defaults: { nom: "Entrée principale", controles: 4, pmr: true },
  },
  {
    type: "parking", name: "Parking", cat: "Accès & signalétique", layer: "acces",
    w: 20, h: 10, color: "#93c5fd", refPrefix: "PK",
    pic: pic('<rect x="-15" y="-9" width="30" height="18" fill="none" stroke="#93c5fd" stroke-width="2" stroke-dasharray="3 2"/><text x="0" y="4" text-anchor="middle" font-size="10" fill="#93c5fd" font-weight="bold" font-family="Arial">P</text>'),
    draw(w, h, it) {
      let rows = "";
      const rh = 2.6;
      for (let y = -h/2 + rh; y < h/2; y += rh) {
        rows += `<line x1="${-w/2 + 0.5}" y1="${y}" x2="${w/2 - 0.5}" y2="${y}" stroke="${it.color}" stroke-width="0.1" stroke-dasharray="1.2 0.8"/>`;
      }
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${it.color}" fill-opacity="0.08" stroke="${it.color}" stroke-width="0.22" stroke-dasharray="2 1"/>
        ${rows}
        <text x="0" y="${Math.min(w,h)*0.1}" text-anchor="middle" font-size="${Math.min(w,h)*0.3}" font-weight="700" fill="${it.color}" font-family="Arial">PARKING</text>`;
    },
    props: [
      { key: "places", label: "Nb de places", type: "number", step: 10 },
      { key: "pmr", label: "Places PMR", type: "number", step: 1 },
    ],
    defaults: { places: 200, pmr: 6 },
  },
  {
    type: "nord", name: "Flèche nord", cat: "Accès & signalétique", layer: "annotations",
    w: 3, h: 3, color: "#e5e7eb", refPrefix: "", point: true, noRef: true,
    pic: pic('<path d="M0 -11 L5 8 L0 4 L-5 8 Z" fill="#e5e7eb"/><text x="0" y="14" text-anchor="middle" font-size="7" fill="#e5e7eb" font-family="Arial">N</text>'),
    draw(w, h, it) {
      const r = Math.max(w, h) / 2;
      return `<path d="M0 ${-r} L${r*0.4} ${r*0.6} L0 ${r*0.3} L${-r*0.4} ${r*0.6} Z" fill="${it.color}"/>
        <text x="0" y="${r*0.95}" text-anchor="middle" font-size="${r*0.4}" font-weight="700" fill="${it.color}" font-family="Arial">N</text>`;
    },
    props: [{ key: "orientation", label: "Orientation réelle", type: "text" }],
    defaults: { orientation: "Nord géographique" },
  },
  {
    type: "texte", name: "Texte / annotation", cat: "Accès & signalétique", layer: "annotations",
    w: 10, h: 1.5, color: "#e5e7eb", refPrefix: "", point: false, noRef: true, textObj: true,
    pic: pic('<text x="0" y="4" text-anchor="middle" font-size="12" fill="#e5e7eb" font-family="Arial" font-weight="bold">T</text>'),
    draw(w, h, it) {
      const fs = Math.max(0.8, h * 0.7);
      return `<text x="0" y="${fs*0.35}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="${it.color}" font-family="Arial">${esc(it.texte || "Texte")}</text>`;
    },
    props: [
      { key: "texte", label: "Texte", type: "text" },
      { key: "taille", label: "Taille (m)", type: "number", step: 0.1 },
    ],
    defaults: { texte: "Zone fumeurs", taille: 1.5 },
  },
];

/* ---------- Extensions : fond de carte image + gamme électricité élargie ---------- */

/* Bloc image de fond (calque "fond", non listé dans la bibliothèque : ajouté via le bouton Fond de carte) */
window.FABPLAN_LIB.push({
  type: "image", name: "Fond de carte (image)", cat: "Accès & signalétique", layer: "fond",
  w: 100, h: 60, color: "#d4d4d8", refPrefix: "", noRef: true, hidden: true, point: false,
  pic: pic('<rect x="-12" y="-9" width="24" height="18" fill="none" stroke="#d4d4d8" stroke-width="2"/><circle cx="-5" cy="-2" r="2.4" fill="#d4d4d8"/><path d="M-12 9 L-4 1 L2 6 L7 2 L12 9 Z" fill="#d4d4d8"/>'),
  draw(w, h, it) {
    const p = it.props || {};
    const op = p.opacity != null ? p.opacity : 0.6;
    let s = "";
    if (p.src) {
      s += `<image href="${esc(p.src)}" x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" opacity="${op}" preserveAspectRatio="none" style="pointer-events:none"/>`;
    } else {
      s += `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="#fafafa" stroke="${it.color}" stroke-width="0.2" stroke-dasharray="2 1"/>`;
    }
    if (p.attribution) s += `<text x="${-w/2 + 0.6}" y="${h/2 - 0.6}" font-size="0.9" fill="#333" font-family="Arial" style="pointer-events:none">${esc(p.attribution)}</text>`;
    return s;
  },
  props: [
    { key: "src", label: "Source image", type: "text" },
    { key: "mpp", label: "Échelle (m/pixel)", type: "number", step: 0.001 },
    { key: "opacity", label: "Opacité", type: "number", step: 0.1 },
    { key: "attribution", label: "Attribution", type: "text" },
  ],
  defaults: { src: "", mpp: 1, opacity: 0.6, attribution: "" },
});

/* Bloc vectoriel (DXF/KML/GeoJSON importé) — calque fond, non listé */
window.FABPLAN_LIB.push({
  type: "vector", name: "Fond vectoriel (DXF/KML/GeoJSON)", cat: "Accès & signalétique", layer: "fond",
  w: 50, h: 50, color: "#334155", refPrefix: "", noRef: true, hidden: true, point: false,
  pic: pic('<path d="M-12 8 L-4 -8 L4 2 L12 -6" fill="none" stroke="#334155" stroke-width="2"/>'),
  draw(w, h, it) {
    const p = it.props || {};
    const bw = Math.max(p.bw || w, 0.001), bh = Math.max(p.bh || h, 0.001);
    const sw = bw / 400;
    let s = `<g transform="translate(${-w/2},${-h/2}) scale(${w / bw},${h / bh})" fill="none" stroke="#1f2937" stroke-width="${sw}">${p.svg || ""}</g>`;
    if (p.attribution) s += `<text x="${-w/2 + 0.6}" y="${h/2 - 0.6}" font-size="0.9" fill="#333" font-family="Arial" style="pointer-events:none">${esc(p.attribution)}</text>`;
    return s;
  },
  props: [
    { key: "attribution", label: "Source", type: "text" },
    { key: "mpp", label: "Échelle (m/unité)", type: "number", step: 0.001 },
  ],
  defaults: { attribution: "", mpp: 1 },
});

/* Fond tuilé multi-résolution (rendu spécial "live" par le moteur : tuiles natives
   au zoom courant -> netteté parfaite à tous les zooms). Non listé dans la bibliothèque. */
window.FABPLAN_LIB.push({
  type: "tiles", name: "Fond de carte tuilé (multi-résolution)", cat: "Accès & signalétique", layer: "fond",
  w: 100, h: 100, color: "#334155", refPrefix: "", noRef: true, hidden: true, point: false,
  pic: pic('<rect x="-12" y="-10" width="10" height="10" fill="#334155"/><rect x="-1" y="-10" width="13" height="10" fill="#334155" opacity=".6"/><rect x="-12" y="1" width="10" height="9" fill="#334155" opacity=".6"/><rect x="-1" y="1" width="13" height="9" fill="#334155" opacity=".3"/>'),
  draw() { return ""; }, // rendu géré par FP.render.renderTiles()
  props: [
    { key: "srcId", label: "Source", type: "text" },
    { key: "lat", label: "Latitude centre", type: "number", step: 0.000001 },
    { key: "lon", label: "Longitude centre", type: "number", step: 0.000001 },
    { key: "zoom", label: "Zoom de référence", type: "number", step: 1 },
    { key: "opacity", label: "Opacité", type: "number", step: 0.1 },
    { key: "attribution", label: "Attribution", type: "text" },
  ],
  defaults: { srcId: "osm", lat: 50.8503, lon: 4.3517, zoom: 17, opacity: 0.6, attribution: "" },
});

/* Point levé (import CSV GPS) */
window.FABPLAN_LIB.push({
  type: "point", name: "Point levé GPS", cat: "Accès & signalétique", layer: "annotations",
  w: 0.6, h: 0.6, color: "#dc2626", refPrefix: "PT", point: true,
  pic: pic('<circle cx="0" cy="0" r="3" fill="none" stroke="#dc2626" stroke-width="2"/><path d="M-7 0 L7 0 M0 -7 L0 7" stroke="#dc2626" stroke-width="1.6"/>'),
  draw(w, h, it) {
    const s = Math.max(w, h);
    return `<circle cx="0" cy="0" r="${s*0.25}" fill="${it.color}"/>
      <path d="M${-s*0.8} 0 L${s*0.8} 0 M0 ${-s*0.8} L0 ${s*0.8}" stroke="${it.color}" stroke-width="${s*0.12}"/>`;
  },
  props: [
    { key: "nom", label: "Nom du point", type: "text" },
    { key: "alt", label: "Altitude (m)", type: "number", step: 0.1 },
  ],
  defaults: { nom: "", alt: "" },
});

/* Fabriques pour la gamme électricité */
function elecCabinet(type, name, size, color, defaults) {
  return {
    type, name, cat: "Électricité", layer: "electricite",
    w: size, h: size, color, refPrefix: "ELEC", point: true,
    pic: pic(`<rect x="${-size * 7}" y="${-size * 7}" width="${size * 14}" height="${size * 14}" rx="1" fill="${color}" stroke="#111" stroke-width="1.4"/><path d="M1 -8 L-5 1 L0 1 L-1 8 L5 -1 L0 -1 Z" fill="#111"/>`),
    draw(w, h, it) {
      const s = Math.max(w, h);
      return `<rect x="${-s/2}" y="${-s/2}" width="${s}" height="${s}" fill="${it.color}" stroke="#111" stroke-width="0.12"/>
        <path d="M${s*0.08} ${-s*0.42} L${-s*0.22} ${s*0.08} L${-s*0.02} ${s*0.08} L${-s*0.08} ${s*0.42} L${s*0.22} ${-s*0.08} L${s*0.02} ${-s*0.08} Z" fill="#111"/>
        <rect x="${-s/2}" y="${s/2 - s*0.14}" width="${s}" height="${s*0.14}" fill="#111" opacity="0.85"/>`;
    },
    props: [
      { key: "tension", label: "Tension (V)", type: "select", options: ["230", "230/400", "400"] },
      { key: "intensite", label: "Intensité (A)", type: "number", step: 1 },
      { key: "puissance", label: "Puissance (kVA)", type: "number", step: 1 },
      { key: "diff", label: "Différentiel 30 mA", type: "checkbox" },
      { key: "section", label: "Section câble (mm²)", type: "number", step: 1 },
      { key: "zone", label: "Zone desservie", type: "text" },
      { key: "nfc", label: "Conformité NFC 15-100", type: "checkbox" },
    ],
    defaults,
  };
}

function ceeSocket(type, name, amperes, color) {
  return {
    type, name, cat: "Électricité", layer: "electricite",
    w: 0.8, h: 0.8, color, refPrefix: "PRC", point: true,
    pic: pic(`<circle cx="0" cy="0" r="8" fill="${color}"/><circle cx="0" cy="0" r="4.5" fill="#111"/><circle cx="-2" cy="-1.5" r="1.2" fill="${color}"/><circle cx="2" cy="-1.5" r="1.2" fill="${color}"/><circle cx="0" cy="2.5" r="1.2" fill="${color}"/>`),
    draw(w, h, it) {
      const s = Math.max(w, h);
      return `<circle cx="0" cy="0" r="${s*0.5}" fill="${it.color}" stroke="#111" stroke-width="0.1"/>
        <circle cx="0" cy="0" r="${s*0.28}" fill="#111"/>
        <circle cx="${-s*0.14}" cy="${-s*0.08}" r="${s*0.07}" fill="${it.color}"/><circle cx="${s*0.14}" cy="${-s*0.08}" r="${s*0.07}" fill="${it.color}"/><circle cx="0" cy="${s*0.15}" r="${s*0.07}" fill="${it.color}"/>`;
    },
    props: [
      { key: "intensite", label: "Intensité (A)", type: "number", step: 1 },
      { key: "tension", label: "Tension (V)", type: "select", options: ["230", "400"] },
      { key: "nb", label: "Nb de prises", type: "number", step: 1 },
      { key: "diff", label: "Différentiel 30 mA", type: "checkbox" },
      { key: "zone", label: "Zone desservie", type: "text" },
      { key: "nfc", label: "Conformité NFC 15-100", type: "checkbox" },
    ],
    defaults: { intensite: amperes, tension: amperes > 16 ? "400" : "230", nb: amperes >= 32 ? 1 : 2, diff: true, zone: "", nfc: true },
  };
}

window.FABPLAN_LIB.push(
  elecCabinet("elec16", "Coffret chantier 16A", 0.8, "#fde047", { tension: "230", intensite: 16, puissance: 3.7, diff: true, section: 2.5, zone: "Chantier", nfc: true }),
  elecCabinet("elec250", "Armoire 250A", 1.8, "#fb923c", { tension: "400", intensite: 250, puissance: 173, diff: true, section: 95, zone: "Site complet", nfc: true }),
  elecCabinet("elec400", "Armoire 400A", 2, "#f97316", { tension: "400", intensite: 400, puissance: 277, diff: true, section: 150, zone: "Site complet", nfc: true }),
  elecCabinet("tableau", "Tableau divisionnaire", 1.2, "#eab308", { tension: "230/400", intensite: 63, puissance: 43, diff: true, section: 16, zone: "Local technique", nfc: true }),
  ceeSocket("cee16", "Borne CEE 16A", 16, "#facc15"),
  ceeSocket("cee32", "Borne CEE 32A", 32, "#fbbf24"),
  ceeSocket("cee63", "Borne CEE 63A", 63, "#f59e0b"),
  {
    type: "transfo", name: "Raccordement réseau / transfo", cat: "Électricité", layer: "electricite",
    w: 4, h: 3, color: "#a16207", refPrefix: "TR", point: false,
    pic: pic('<rect x="-13" y="-8" width="26" height="16" rx="2" fill="#a16207"/><circle cx="-5" cy="0" r="4" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="5" cy="0" r="4" fill="none" stroke="#fff" stroke-width="1.6"/>'),
    draw(w, h, it) {
      return `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="0.3" fill="${it.color}" fill-opacity="0.25" stroke="${it.color}" stroke-width="0.28"/>
        <circle cx="${-w*0.18}" cy="0" r="${Math.min(w,h)*0.16}" fill="none" stroke="#fff" stroke-width="0.25"/>
        <circle cx="${w*0.18}" cy="0" r="${Math.min(w,h)*0.16}" fill="none" stroke="#fff" stroke-width="0.25"/>
        <text x="0" y="${h*0.42}" text-anchor="middle" font-size="${Math.min(w,h)*0.24}" font-weight="700" fill="${it.color}" font-family="Arial">HT/BT</text>`;
    },
    props: [
      { key: "puissance", label: "Puissance souscrite (kVA)", type: "number", step: 10 },
      { key: "tension", label: "Tension de livraison", type: "select", options: ["230/400 V", "20 kV (HTA)"] },
      { key: "puissanceInstallee", label: "Puissance installée (kVA)", type: "number", step: 10 },
      { key: "zone", label: "Zone desservie", type: "text" },
      { key: "acces", label: "Accès 24/7 (ENEDIS)", type: "checkbox" },
    ],
    defaults: { puissance: 250, tension: "230/400 V", puissanceInstallee: 250, zone: "Site complet", acces: true },
  }
);

window.FABPLAN_LIB_BY_TYPE = {};
window.FABPLAN_LIB.forEach(d => { window.FABPLAN_LIB_BY_TYPE[d.type] = d; });
