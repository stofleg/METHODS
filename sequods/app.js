'use strict';
/* ═══ SEQUODS — déclinaison de FLASHODS ═══
   On propose une séquence de 3 ou 4 lettres ; il faut trouver l'unique entrée
   de l'ODS9 qui la contient, puis valider « Trouvé » ou « Abandon ».
   Les séquences viennent de seq_data.js (scripts/gen_sequods_data.js) : seules
   y figurent celles qu'aucune forme jouable ne contient en dehors de l'entrée
   cible et de ses propres flexions ; le mot que forme la séquence elle-même
   ne compte pas comme réponse (WAX seul ne suffit pas).
   Persistance : localStorage seulement (pas de synchro entre appareils). */

const LS_KEY = "sequods-v1";
let store = { rate:{}, seen:{} };   // rate:{SEQ:1} · seen:{"n:g":{SEQ:1}}
function load(){
  try{ store = JSON.parse(localStorage.getItem(LS_KEY)||"{}"); }catch{ store = {}; }
  store.rate = store.rate||{}; store.seen = store.seen||{};
}
function save(){ try{ localStorage.setItem(LS_KEY, JSON.stringify(store)); }catch{} }

/* ── Données ── */
const GROUP_LABELS = {
  1:{name:"Réponse courte",  sub:"entrée de 6 lettres au plus"},
  2:{name:"Réponse moyenne", sub:"entrée de 7 ou 8 lettres"},
  3:{name:"Réponse longue",  sub:"entrée de 9 lettres et plus"},
};
const groupOfLen = L => L<=6 ? 1 : L<=8 ? 2 : 3;
let GROUPS = {3:{1:[],2:[],3:[]}, 4:{1:[],2:[],3:[]}};   // séquences par groupe
const TARGET = new Map();                                 // séquence -> entrée
let CANON_ALL;                                            // entrée -> index dans c/e/f

function buildData(){
  const D=window.SEQODS_DATA;
  CANON_ALL=new Map();
  D.c.forEach((c,i)=>{ (CANON_ALL.get(c)||CANON_ALL.set(c,[]).get(c)).push(i); });
  const S=window.SEQUODS_DATA||{};
  for(const n of [3,4]){
    for(const pair of String(S[n]||"").split("|")){
      const [seq,word]=pair.split(":");
      if(!seq || !word || !CANON_ALL.has(word)) continue;
      TARGET.set(seq,word);
      GROUPS[n][groupOfLen(word.length)].push(seq);
    }
  }
}

/* ── Définitions : on suit les renvois quand l'entrée n'a pas de glose propre ── */
const _POS=/^(?:(?:n|v|adj|adv|prép|prep|conj|interj|art|pron|dét|det|loc|part|préf|suff|aff|sym|m|f|pl)\.(?:\s+et\s+(?:n|v|adj|adv|prép|prep|conj|interj|art|pron|dét|det|loc|part|préf|suff|aff|sym|m|f|pl)\.)*\s*)+/i;
const _fnorm = w => (w||"").toUpperCase().replace(/Œ/g,"OE").replace(/Æ/g,"AE")
  .normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^A-Z]/g,"");
function hasGloss(def){
  let s=String(def||"").replace(/\[[^\]]*\]/g," ").replace(/\(=\s*[^)]*\)/g," ")
    .replace(/-->[^.]*\.?/g," ").replace(/\s+/g," ").trim();
  s=s.replace(_POS,"").replace(/\b\d+\.?/g," ").replace(/\s+/g," ").trim();
  return s.length>3 && /[A-Za-zÀ-ÿ]{4}/.test(s);
}
function refsOf(def){
  const out=[], s=String(def||"");
  (s.match(/\(=\s*([^)]*)\)/g)||[]).forEach(seg=>
    seg.replace(/\(=\s*|\)/g,"").split(/[,;]/).forEach(x=>{ const c=_fnorm(x); if(c) out.push(c); }));
  const r=/-->\s*([A-Za-zà-ÿ]+)/.exec(s); if(r){ const c=_fnorm(r[1]); if(c) out.push(c); }
  return out;
}
function firstDef(c){ const i=(CANON_ALL.get(c)||[])[0]; return i===undefined?"":(window.SEQODS_DATA.f[i]||""); }
function resolveDef(def){
  if(hasGloss(def)) return def;
  const seen=new Set(), q=refsOf(def); let n=0;
  while(q.length && n<8){
    const c=q.shift(); if(seen.has(c)) continue; seen.add(c); n++;
    const d=firstDef(c); if(!d) continue;
    if(hasGloss(d)) return d;
    refsOf(d).forEach(x=>{ if(!seen.has(x)) q.push(x); });
  }
  return def;
}
const cleanDef = d => String(d||"").replace(/\[[^\]]*\]\s*/g,"").replace(/\s+/g," ").trim();

/* ── Utilitaires ── */
function shuffle(arr){
  const a=[...arr];
  for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
const el=(tag,cls,txt)=>{ const e=document.createElement(tag); if(cls)e.className=cls; if(txt!=null)e.textContent=txt; return e; };
const $home=()=>document.getElementById("view-home");
const $game=()=>document.getElementById("view-game");
function seenSet(n,group){ const k=n+":"+group; return store.seen[k]||(store.seen[k]={}); }
function seenCount(n,group){ const s=seenSet(n,group); return GROUPS[n][group].filter(q=>s[q]).length; }
function rateCount(n,group){ return GROUPS[n][group].filter(q=>store.rate[q]).length; }
function tilesEl(seq){ const t=el("div","tirage"); seq.split("").forEach(c=>t.appendChild(el("div","tile",c))); return t; }

/* ── Navigation ── */
let g=null;   // {n, group, mode, queue, pos, total, baseDone}
function showHome(){ g=null; $game().classList.add("hidden"); $home().classList.remove("hidden");
  document.getElementById("btn-home").classList.add("hidden"); renderHome(); }
function showGame(){ $home().classList.add("hidden"); $game().classList.remove("hidden");
  document.getElementById("btn-home").classList.remove("hidden"); }

/* ── Accueil ── */
let curN=3;
function renderHome(){
  const m=$home(); m.innerHTML="";
  const seg=el("div","seg");
  [3,4].forEach(n=>{
    const b=el("button",n===curN?"active":"",n+" lettres");
    b.addEventListener("click",()=>{ curN=n; renderHome(); });
    seg.appendChild(b);
  });
  m.appendChild(seg);

  let rkAll=0;
  for(const gid of [1,2,3]){
    const total=GROUPS[curN][gid].length, done=seenCount(curN,gid), rk=rateCount(curN,gid);
    rkAll+=rk;
    const b=el("button","grp-btn"); b.disabled=total===0;
    const left=el("div");
    left.appendChild(el("div","g-name",GROUP_LABELS[gid].name));
    left.appendChild(el("div","g-sub",GROUP_LABELS[gid].sub));
    let prog="vues "+done+" / "+total+(done>=total&&total>0?" ✓":"");
    if(rk) prog+=" · "+rk+" ratée"+(rk>1?"s":"");
    left.appendChild(el("div","g-prog",prog));
    b.appendChild(left);
    b.appendChild(el("div","g-count",String(total)));
    b.addEventListener("click",()=>startPlay(curN,gid,"group"));
    m.appendChild(b);
  }
  if(rkAll){
    const b=el("button","start-btn","↻ Revoir les ratées ("+rkAll+")");
    b.style.width="100%"; b.style.margin="8px 0 0";
    b.addEventListener("click",()=>startPlay(curN,0,"rate"));
    m.appendChild(b);
  }
  m.appendChild(el("p",null,"Une séquence de "+curN+" lettres s'affiche : trouve l'unique entrée de l'ODS9 "+
    "qui la contient. Le mot que forme la séquence elle-même, s'il existe, ne compte pas."));
}

/* ── Partie ── */
function startPlay(n,group,mode){
  if(mode==="rate"){
    const pool=group ? GROUPS[n][group] : [1,2,3].flatMap(gid=>GROUPS[n][gid]);
    const keys=pool.filter(q=>store.rate[q]);
    if(!keys.length){ showHome(); return; }
    g={n,group,mode,queue:shuffle(keys),pos:0,total:keys.length,baseDone:0};
    showGame(); renderCard(); return;
  }
  const seen=seenSet(n,group), all=GROUPS[n][group];
  const unseen=all.filter(q=>!seen[q]);
  g={n,group,mode:"group",queue:shuffle(unseen),pos:0,total:all.length,baseDone:all.length-unseen.length};
  showGame();
  if(!unseen.length) endScreen(); else renderCard();
}
function gameScreen(){
  const m=$game(); m.innerHTML="";
  const scroll=el("div","g-scroll"), foot=el("div","g-foot");
  m.appendChild(scroll); m.appendChild(foot);
  return {scroll,foot};
}
function progEl(){
  const label=g.mode==="rate"?"Ratées · ":"";
  return el("div","prog",label+((g.baseDone||0)+g.pos+1)+" / "+g.total);
}
function renderCard(){
  const {scroll,foot}=gameScreen();
  const seq=g.queue[g.pos];
  const wrap=el("div","card-wrap");
  wrap.appendChild(progEl());
  wrap.appendChild(tilesEl(seq));
  const lab=GROUP_LABELS[groupOfLen(TARGET.get(seq).length)];
  wrap.appendChild(el("div","hint","Trouve l'unique entrée qui contient cette séquence ("+lab.sub+")."));
  scroll.appendChild(wrap);
  const act=el("div","actions");
  const bGive=el("button","btn-give","Abandon"), bFound=el("button","btn-found","Trouvé");
  bGive.addEventListener("click",()=>reveal(false));
  bFound.addEventListener("click",()=>reveal(true));
  act.appendChild(bGive); act.appendChild(bFound);
  foot.appendChild(act);
}
function reveal(found){
  const seq=g.queue[g.pos], word=TARGET.get(seq);
  if(found) delete store.rate[seq]; else store.rate[seq]=1;
  if(g.mode==="group") seenSet(g.n,g.group)[seq]=1;
  save();

  const {scroll,foot}=gameScreen();
  const wrap=el("div","card-wrap");
  wrap.appendChild(progEl());
  wrap.appendChild(tilesEl(seq));

  const box=el("div","sol");
  const top=el("div","sol-top");
  const w=el("span","sol-word");
  const i=word.indexOf(seq);
  w.appendChild(document.createTextNode(word.slice(0,i)));
  w.appendChild(el("mark",null,seq));
  w.appendChild(document.createTextNode(word.slice(i+seq.length)));
  w.addEventListener("click",()=>{ try{ openDef(word); }catch(e){} });
  top.appendChild(w);
  top.appendChild(el("span","sol-tag",word.length+" lettres"));
  box.appendChild(top);

  const D=window.SEQODS_DATA, idxs=CANON_ALL.get(word)||[];
  idxs.forEach(k=>{
    const line=el("div","def-line");
    const disp=(D.e[k]||"").replace(/\*/g,"").trim();
    if(idxs.length>1 || (disp && _fnorm(disp.split(",")[0])!==word || disp.includes(",")))
      line.appendChild(el("div","def-entry",disp||word));
    line.appendChild(el("div","sol-def",cleanDef(resolveDef(D.f[k]||""))||"(définition absente)"));
    box.appendChild(line);
  });
  wrap.appendChild(box);
  wrap.appendChild(el("div","hint",found?"✓ Trouvé":"Ratée — elle reviendra dans « Revoir les ratées »."));
  scroll.appendChild(wrap);

  const rv=el("div","rv-actions");
  const bR=el("button","btn-markrate"+(store.rate[seq]?" on":""),store.rate[seq]?"✓ ratée":"Ratée");
  bR.addEventListener("click",()=>{
    if(store.rate[seq]) delete store.rate[seq]; else store.rate[seq]=1;
    save();
    bR.textContent=store.rate[seq]?"✓ ratée":"Ratée"; bR.classList.toggle("on",!!store.rate[seq]);
  });
  const last=g.pos+1>=g.queue.length;
  const bN=el("button","btn-next",last?"Terminer":"Suivant");
  bN.addEventListener("click",next);
  rv.appendChild(bR); rv.appendChild(bN);
  foot.appendChild(rv);
}
function next(){
  if(g.pos+1<g.queue.length){ g.pos++; renderCard(); }
  else endScreen();
}
function endScreen(){
  const m=$game(); m.innerHTML="";
  const e=el("div","end");
  if(g.mode==="rate"){
    e.appendChild(el("h2",null,"Révision terminée"));
    const rk=[1,2,3].reduce((s,gid)=>s+rateCount(g.n,gid),0);
    e.appendChild(el("div","hint","Encore ratées : "+rk));
  } else {
    e.appendChild(el("h2",null,"Groupe terminé !"));
    e.appendChild(el("div","hint",GROUPS[g.n][g.group].length+" séquences vues. Ratées dans ce groupe : "+rateCount(g.n,g.group)));
  }
  const box=el("div"); box.style.marginTop="18px";
  const rk=g.mode==="rate" ? [1,2,3].reduce((s,gid)=>s+rateCount(g.n,gid),0) : rateCount(g.n,g.group);
  if(rk){
    const b=el("button","start-btn","↻ Revoir les ratées ("+rk+")");
    b.addEventListener("click",()=>startPlay(g.n,g.mode==="rate"?0:g.group,"rate"));
    box.appendChild(b);
  }
  if(g.mode==="group"){
    const again=el("button","start-btn sec","Recommencer le groupe (remet à zéro)");
    again.addEventListener("click",()=>{ delete store.seen[g.n+":"+g.group]; save(); startPlay(g.n,g.group,"group"); });
    box.appendChild(again);
  }
  const home=el("button","start-btn sec","Accueil");
  home.addEventListener("click",showHome);
  box.appendChild(home);
  e.appendChild(box);
  m.appendChild(e);
}

/* ── Recherche de tirage ──
   Les lettres tapées doivent toutes figurer dans le mot :
     AEINRST   → mots de 7 lettres formés exactement de ces lettres
     AEINRST?  → une lettre en plus (un ? par lettre ajoutée)
     AEINRST*  → autant de lettres en plus qu'on veut (zéro ou davantage)
   Toutes les formes jouables sont cherchées (data.js d[]), pas seulement les
   entrées ; un mot touché ouvre sa fiche (lemme si c'est une forme fléchie). */
let srchBuf="";
let _byLen=null;   // longueur -> formes jouables triées
function wordsByLen(){
  if(_byLen) return _byLen;
  _byLen=[];
  for(const w of window.SEQODS_DATA.d) (_byLen[w.length]||(_byLen[w.length]=[])).push(w);
  _byLen.forEach(a=>a&&a.sort());
  return _byLen;
}
let _entrySet=null;
const isEntry=w=>(_entrySet||(_entrySet=new Set(window.SEQODS_DATA.c))).has(w);

function solveRack(q){
  const letters=q.replace(/[^A-Z]/g,""), jokers=(q.match(/\?/g)||[]).length, star=q.includes("*");
  const n=letters.length, B=wordsByLen();
  const need=new Int8Array(26); for(const c of letters) need[c.charCodeAt(0)-65]++;
  const tmp=new Int8Array(26), groups=[];
  const maxL=star ? B.length-1 : n+jokers;
  for(let L=n+jokers; L<=maxL; L++){
    const hits=[];
    for(const w of B[L]||[]){
      tmp.set(need); let used=0;
      for(let i=0;i<L;i++){ const k=w.charCodeAt(i)-65; if(tmp[k]>0){ tmp[k]--; used++; } }
      if(used===n) hits.push(w);
    }
    if(hits.length) groups.push({L, extra:L-n, words:hits});
  }
  return {letters, groups};
}
// Lettres du mot qui ne viennent pas du tirage (les « rajouts »), triées
function extraLetters(w, letters){
  const t=new Int8Array(26); for(const c of letters) t[c.charCodeAt(0)-65]++;
  let x=""; for(const c of w){ const k=c.charCodeAt(0)-65; if(t[k]>0) t[k]--; else x+=c; }
  return [...x].sort().join("");
}

const SHOW_MAX=300;   // mots affichés par longueur (au-delà : « et N autres »)
function updateSrchDisp(){
  const d=document.getElementById("search-disp"); if(!d) return;
  d.innerHTML="";
  for(const c of srchBuf) d.appendChild(el("span", /[?*]/.test(c)?"s-wild":null, c));
}
function doRackSearch(){
  const res=document.getElementById("search-res"); if(!res) return;
  res.innerHTML=""; res.scrollTop=0;
  const nLetters=srchBuf.replace(/[^A-Z]/g,"").length;
  if(nLetters<2){
    res.appendChild(el("div","search-help",
      "Tape les lettres du tirage.\n? = une lettre en plus (un ? par lettre).\n* = autant de lettres en plus qu'on veut.\nTouche un mot pour sa définition."));
    return;
  }
  const {letters, groups}=solveRack(srchBuf);
  const total=groups.reduce((s,g)=>s+g.words.length,0);
  if(!total){ res.appendChild(el("div","search-msg no","✗ aucun mot")); return; }
  res.appendChild(el("div","search-msg ok", total+" mot"+(total>1?"s":"")));
  const showExtra=/[?*]/.test(srchBuf);
  for(const g of groups){
    const sec=el("div","s-grp");
    const head=el("div","s-grp-h");
    head.appendChild(el("span",null,g.L+" lettres"));
    head.appendChild(el("span","s-grp-n",(g.extra?"+"+g.extra+" · ":"")+g.words.length));
    sec.appendChild(head);
    const box=el("div","s-words");
    g.words.slice(0,SHOW_MAX).forEach(w=>{
      const a=el("button","s-word"+(isEntry(w)?"":" form"));
      a.appendChild(document.createTextNode(w));
      if(showExtra && g.extra) a.appendChild(el("span","s-plus","+"+extraLetters(w,letters)));
      a.addEventListener("click",()=>{ try{ openDef(w); }catch(e){} });
      box.appendChild(a);
    });
    if(g.words.length>SHOW_MAX) box.appendChild(el("span","s-more","et "+(g.words.length-SHOW_MAX)+" autres"));
    sec.appendChild(box);
    res.appendChild(sec);
  }
}
function openSearch(){
  srchBuf=""; updateSrchDisp(); doRackSearch();
  document.getElementById("search-ov").classList.add("open");
}
function closeSearch(){ document.getElementById("search-ov").classList.remove("open"); }
function searchKey(k){
  if(k==="CLR") srchBuf="";
  else if(k==="DEL") srchBuf=srchBuf.slice(0,-1);
  else if(srchBuf.length>=15) return;
  else if(k==="*"){ if(srchBuf.includes("*")) return; srchBuf+="*"; }
  else if(k==="?" || /^[A-Z]$/.test(k)) srchBuf+=k;
  else return;
  updateSrchDisp(); doRackSearch();
}
function wireSearch(){
  document.getElementById("btn-search").addEventListener("click",openSearch);
  document.getElementById("search-close").addEventListener("click",closeSearch);
  const kb=document.getElementById("search-kb");
  const press=e=>{ const b=e.target.closest(".skk"); if(!b) return; e.preventDefault(); searchKey(b.dataset.k); };
  kb.addEventListener("touchstart",press,{passive:false});
  kb.addEventListener("mousedown",press);
  // Clavier physique (ordinateur)
  document.addEventListener("keydown",e=>{
    if(!document.getElementById("search-ov").classList.contains("open")) return;
    if(document.getElementById("def-modal")?.classList.contains("open")) return;   // Échap ferme d'abord la fiche
    if(e.key==="Backspace"){ e.preventDefault(); searchKey("DEL"); return; }
    if(e.key==="Escape"){ e.preventDefault(); closeSearch(); return; }
    if(e.key==="?" || e.key==="*"){ e.preventDefault(); searchKey(e.key); return; }
    if(/^[a-zA-Z]$/.test(e.key)) searchKey(e.key.toUpperCase());
  });
}

function init(){
  if(!window.SEQODS_DATA || !window.SEQUODS_DATA){
    $home().innerHTML="<p style='color:var(--red);padding:20px'>Données introuvables.</p>"; return;
  }
  load();
  buildData();
  if(typeof wireDefModal==="function") wireDefModal();
  document.getElementById("btn-home").addEventListener("click",showHome);
  wireSearch();
  showHome();
}
document.addEventListener("DOMContentLoaded", init);
