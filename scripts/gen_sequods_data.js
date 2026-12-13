// Génère sequods/seq_data.js : les séquences de 3 et 4 lettres qui ne figurent
// que dans UNE entrée de l'ODS9 (et ses propres flexions), sans compter le mot
// que forme la séquence elle-même.
//
//   node scripts/gen_sequods_data.js
//
// À relancer seulement si data.js change. Le calcul est fait ici plutôt qu'au
// démarrage de l'app : il appelle findLemma() sur des dizaines de milliers de
// formes, trop lent sur un téléphone.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');

// data.js + dict-core.js + le filtre des vedettes-flexions de FLASHODS,
// évalués dans un même contexte (dict-core.js est en 'use strict').
const app = fs.readFileSync(path.join(ROOT, 'flashods/app.js'), 'utf8');
const a = app.indexOf('const _POS_ONLY='), b = app.indexOf('function buildData(');
if (a < 0 || b < 0) throw new Error('isMereInflectionEntry introuvable dans flashods/app.js');
const src = [
  fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8'),
  fs.readFileSync(path.join(ROOT, 'shared/dict-core.js'), 'utf8'),
  'var CANON_ALL;',
  'const _fnorm = w => (w||"").toUpperCase().replace(/Œ/g,"OE").replace(/Æ/g,"AE").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/[^A-Z]/g,"");',
  app.slice(a, b),
  'CANON_ALL=new Map(); window.SEQODS_DATA.c.forEach((c,i)=>{ (CANON_ALL.get(c)||CANON_ALL.set(c,[]).get(c)).push(i); });',
  'this.OUT={ entries:[...CANON_ALL.keys()].filter(c=>!isMereInflectionEntry(c)), d:window.SEQODS_DATA.d, findLemma };',
].join('\n;\n');
const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(src, ctx);
const { entries, d, findLemma } = ctx.OUT;

const lemmaCache = new Map();
const lemma = w => { if (!lemmaCache.has(w)) { let l = null; try { l = findLemma(w); } catch (e) {} lemmaCache.set(w, l); } return lemmaCache.get(w); };

const out = {};
for (const n of [3, 4]) {
  // séquence -> entrées qui la contiennent. Le mot formé par la séquence
  // elle-même ne compte pas comme réponse : WAX n'est contenu que dans WAX,
  // la séquence n'a donc aucune réponse et disparaît ; BAH serait proposé si
  // une seule entrée plus longue (BAHAISME) le contenait.
  const M = new Map();
  for (const w of entries) {
    const seen = new Set();
    for (let i = 0; i + n <= w.length; i++) {
      const s = w.slice(i, i + n);
      if (s === w || seen.has(s)) continue;
      seen.add(s);
      (M.get(s) || M.set(s, []).get(s)).push(w);
    }
  }
  const uniq = new Map([...M].filter(([, ws]) => ws.length === 1).map(([s, ws]) => [s, ws[0]]));

  // Écarter une séquence présente dans une forme jouable qui n'est pas une
  // flexion de la cible : SAIT n'est « unique » qu'à SAITE parmi les entrées,
  // mais ABAISSAIT, ABATARDISSAIT… la contiennent aussi. Le mot-séquence et
  // ses propres flexions (AXE, AXES) ne comptent pas non plus.
  const bad = new Set();
  for (const w of d) {
    for (let i = 0; i + n <= w.length; i++) {
      const s = w.slice(i, i + n);
      const t = uniq.get(s);
      if (!t || bad.has(s) || w === t || w.startsWith(t) || w === s) continue;
      const l = lemma(w);
      if (l !== t && l !== s) bad.add(s);
    }
  }
  const keep = [...uniq].filter(([s]) => !bad.has(s)).sort((x, y) => x[0] < y[0] ? -1 : 1);
  out[n] = keep.map(([s, t]) => s + ':' + t).join('|');
  console.log(n + ' lettres : ' + uniq.size + ' séquences à entrée unique, ' + bad.size +
              ' écartées (présentes dans une autre forme), ' + keep.length + ' retenues');
}

const file = path.join(ROOT, 'sequods/seq_data.js');
fs.writeFileSync(file,
  '// Généré par scripts/gen_sequods_data.js — ne pas modifier à la main.\n' +
  '// Format : "SEQ:ENTREE|SEQ:ENTREE|…" par longueur de séquence.\n' +
  'window.SEQUODS_DATA=' + JSON.stringify(out) + ';\n');
console.log('écrit ' + path.relative(ROOT, file) + ' (' + (fs.statSync(file).size / 1024).toFixed(0) + ' Ko)');
