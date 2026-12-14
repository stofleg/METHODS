# METHODS — Contexte projet

## Déploiement
- **Web app PWA installée sur écran d'accueil iPhone** (pas un site web normal)
- Safari iOS traite les PWA home-screen comme une app native avec cache isolé
- Pour forcer la mise à jour : il faut impérativement bumper `CACHE_NAME` dans `sw.js` ET `CURRENT_CACHE` dans le bloc `<script>` en bas de `index.html` — les deux ensemble, même valeur
- Le service worker supprime tous les caches `methods-*` sauf le courant, puis force un reload via `controllerchange`
- **GitHub Pages sert depuis la branche `main`** — toujours merger sur `main` pour déployer

## Architecture
- SPA pure : une seule page `index.html`, pas de serveur backend
- Vues système : `div.view` avec `position:fixed;inset:0` — une seule `.active` à la fois, gérée par `showView(id)` dans `common.js`
- Modules : **ENTREMODS** (`v-entremods`), **THEMODS** (`v-themods`), **RECHERCHE** (`v-recherche`)
- Fichiers JS : `common.js` (partagé), `entremods.js`, `themods.js`, `app.js`
- Données ODS9 : `data.js`, `themods_data.js`, `ods_data.js` (lourds, ne pas modifier)
- Auth : Firestore REST API (pas de SDK Firebase)

## Versionnage
- Version courante : **v5.40**
- Badge version : `#version-badge` dans index.html
- CACHE_NAME suit le schéma `methods-v{majeur*100+mineur}` (ex. v4.0 → methods-v400)
- À chaque release : bumper `CACHE_NAME` dans `sw.js` + `CURRENT_CACHE` + `#version-badge` dans `index.html`

## BlackScrab (sous-app)
- PWA dans `blackscrab/` avec son propre `sw.js` et `manifest.json`
- Dépendances partagées depuis le parent : `../data.js` (SEQODS_DATA pour les définitions), `../ods_data.js`
- Icônes propres : `blackscrab/icon-192.png`, `blackscrab/icon-512.png` (générées depuis `icon.svg`)
- Version courante : **v1.55**
- Badge version : `#version-badge` dans `blackscrab/index.html`
- CACHE_NAME suit le schéma `blackscrab-v{majeur*100+mineur}` (ex. v1.16 → blackscrab-v116)
- À chaque release : bumper `CACHE_NAME` dans `blackscrab/sw.js` + `CURRENT_CACHE` + `#version-badge` dans `blackscrab/index.html`
- **GitHub Pages sert depuis `main`** — merger sur `main` via PR GitHub pour déployer

## Points clés
- `openDef()` dans `common.js` = lookup dictionnaire depuis les jeux (ouvre `#def-modal`)
- `openDictModal()` dans `common.js` = ouvre la vue `#v-recherche` standalone
- `setDictBtnVisible(bool)` contrôle le bouton flottant desktop `#btn-dict` et les boutons `.btn-dict-kb` du clavier mobile
- `.emv.active { overflow:hidden }` — ne jamais ajouter de boutons flex sans `flex-shrink:0` dans les headers ENTREMODS
- Clavier mobile (`em-kb`, `tm-kb`) : visible seulement sur mobile (`max-width:640px`), géré par `wireKeyboard()` dans `common.js`
- Illustrations GM : bouton « 🖼 Illustrer » sous les propositions → recherche d'images en cascade : Google Custom Search (si moteur legacy configuré) → Openverse (`loadOpenverseImgStrip`, sans clé) → Wikimedia (`loadImgStrip`). L'URL choisie est stockée dans `rech_custom/{canon}.img`. NB : Google a supprimé l'option « rechercher sur tout le web » des nouveaux moteurs Custom Search → Openverse est désormais la source principale. Config Google legacy (clé + cx) dans Firestore `config/gcse`, éditable dans Paramètres — jamais dans le dépôt public.
- Coller une image : dans la fiche de définition, bouton « 📋 Coller une image » → révèle `#def-paste-zone` (contenteditable). L'événement `paste` (fiable sur WebKit/iOS, contrairement à `clipboard.read()`) fournit le blob → redimensionné (`_resizeToJpeg`) → `fbStorageUpload("rech_img/{canon}.jpg")` → `_saveCustomImg`. Permet d'utiliser une image copiée depuis Google Images.
- `shared/dict-core.js` est chargé par **5 apps** (METHODS, BlackScrab, FLASHODS, QUIZODS, SEQUODS) — toute modification nécessite de bumper le cache des 5 (sw.js + version.js/CURRENT_CACHE de chacune), pas seulement METHODS. `_findConjLemma(w)` détecte si `w` est une forme conjuguée d'un verbe : vérifie que le lemme candidat a bien une entrée `v.` (via `_getVerbCanons()`) pour éviter les faux positifs entre mots de même terminaison mais nature différente (ex. GONAKIE/GONAKIER, tous deux des noms).

## SEQUODS (sous-app)
- PWA dans `sequods/`, déclinaison de FLASHODS : une séquence de 3 ou 4 lettres s'affiche, il faut trouver l'unique entrée qui la contient (Trouvé / Abandon).
- Liste des séquences précalculée dans `sequods/seq_data.js` par `node scripts/gen_sequods_data.js` (à relancer seulement si `data.js` change) : séquences qu'aucune forme jouable ne contient hors l'entrée cible et ses flexions. Le mot que forme la séquence elle-même ne compte pas comme réponse (WAX, contenue seulement dans WAX, est exclue ; BUZZ → BUZZER est proposée). Réutilise le filtre `isMereInflectionEntry` de `flashods/app.js`.
- Recherche de tirage (🔍) : lettres du tirage, `?` = une lettre en plus (un par lettre), `*` = zéro ou plusieurs lettres en plus ; cherche dans toutes les formes jouables (`d[]`), 300 mots affichés au plus par longueur ; un mot touché ouvre `openDef()`.
- Dépendances partagées : `../data.js`, `../shared/dict-core.js`, `../blackscrab/dict.js` (fiche définition).
- Version : `sequods/version.js` (`SEQUODS_VER`, `SEQUODS_CACHE` = `sequods-v{majeur*100+mineur}`), même valeur que `CACHE_NAME` dans `sequods/sw.js`. Progression en localStorage uniquement (pas de synchro Firestore).

