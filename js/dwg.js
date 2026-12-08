/* FabPlan — lecture des fichiers DWG (AutoCAD, exports Capture, Vectorworks…) directement dans le navigateur.
   Le DWG est converti en DXF par LibreDWG compilé en WebAssembly (paquet @mlightcad/libredwg-web, licence GPL-3.0),
   téléchargé depuis le CDN jsDelivr uniquement la première fois qu'un DWG est ouvert (≈ 8 Mo, mis en cache ensuite).
   Le DXF obtenu suit ensuite exactement le même import que les DXF (calques, unités, géoréférencement). */
"use strict";
(function (root) {
  const FP = (root.FP = root.FP || {});
  const VERSION = "0.9.10";
  const BASE = `https://cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@${VERSION}/wasm/`;
  const CRITICAL = 128; // LibreDWG : codes < 128 = avertissements (objets inconnus…), ≥ 128 = lecture impossible

  let modP = null;
  const DWG = (FP.dwg = {
    VERSION, BASE,
    /* chargement paresseux du module WebAssembly (remplaçable pour les tests) */
    load() {
      if (!modP) modP = import(BASE + "libredwg-web.js").then(m => (m.default || m.createModule)({ locateFile: f => BASE + f }))
        .catch(e => { modP = null; throw new Error("lecteur DWG indisponible (connexion internet nécessaire la première fois) : " + e.message); });
      return modP;
    },
    /* version AutoCAD d'après l'en-tête (AC1032 = 2018…) */
    version(buf) {
      const h = String.fromCharCode(...new Uint8Array(buf).subarray(0, 6));
      const V = { AC1009: "R11/12", AC1012: "R13", AC1014: "R14", AC1015: "2000", AC1018: "2004", AC1021: "2007", AC1024: "2010", AC1027: "2013", AC1032: "2018" };
      return V[h] || h;
    },
    /* DWG (ArrayBuffer) → texte DXF */
    async toDxf(buf) {
      const m = await this.load();
      const inF = "/in.dwg", outF = "/out.dxf";
      try {
        m.FS.writeFile(inF, new Uint8Array(buf));
        const err = m.dwg_write_dxf(inF, outF);
        const ok = m.FS.analyzePath(outF, false).exists;
        if (err >= CRITICAL || !ok) throw new Error(`le DWG n'a pas pu être lu (version ${this.version(buf)}, code ${err})`);
        const out = m.FS.readFile(outF);
        return FP.dxf.decode(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength));
      } finally {
        [inF, outF].forEach(f => { try { if (m.FS.analyzePath(f, false).exists) m.FS.unlink(f); } catch (e) { /* rien */ } });
      }
    },
  });
  if (typeof module !== "undefined") module.exports = DWG;
})(typeof window !== "undefined" ? window : globalThis);
