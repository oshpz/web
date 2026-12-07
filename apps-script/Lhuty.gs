/**
 * OSH data – lhůty výmazu schválené VV 3. 12. 2026 (bod 2 usnesení, docs/zpracovani-udaju.html → Rozhodnutí VV). Předpona lh…
 *
 * Noční údržba (nocniUdrzba → lhUdrzba_):
 *   1. žádost uchazeče čekající na doplnění déle než PRIHLASKY_DOPLNIT_DNY (60)            → zrušeno (pak běží výmaz údajů prhVymazat_)
 *   2. skeny podepsané přihlášky PRIHLASKY_VYMAZ_SKEN_DNY (365) po zápisu do evidence      → celá složka přihlášky do koše
 *   3. řádek přihlášky: nepřijato / zamítnuto / zrušeno po PRIHLASKY_VYMAZ_RADEK_OSTATNI_DNY (365),
 *      zapsáno po PRIHLASKY_VYMAZ_RADEK_ZAPSANO_DNY (1095) – jen když odvod není dlužný   → řádek pryč (i složka)
 *   4. přestup PRESTUPY_VYMAZ_DNY (90) po provedení, zamítnutí nebo zrušení               → řádek i sken pryč
 *   5. žádost sboru ZADOSTI_VYMAZ_DNY (1095) po akci                                       → řádek i složka příloh pryč
 * Měsíčně (archivovatZaznam → lhArchiv_): řádky archivu záznamu změn starší než ZAZNAM_ARCHIV_LET (5) let od záznamu
 *   (usnesení: „záznam změn 5 let“ – 2 roky v tabulce, zbytek v archivu).
 *
 * Každá funkce umí běh nanečisto (nic nezmění, jen vrátí, co by udělala) – menu OSH data → Lhůty výmazu: co by se smazalo.
 * Lhůta 0 nebo nečíselná hodnota v Nastavení = pravidlo vypnuto. Do Záznamu změn jde jen ID a stav, nikdy jména.
 */

const LH_DEN = 864e5;

/** Lhůta ve dnech z Nastavení; prázdné = výchozí, 0 nebo nesmysl = vypnuto (null). */
function lhDny_(klic, vychozi) {
  const t = String(nastaveniWeb_(klic) == null ? '' : nastaveniWeb_(klic)).trim();
  if (t === '') return vychozi;
  const n = Number(t.replace(',', '.'));
  return n > 0 ? n : null;
}

/** Je datum starší než lhůta? Bez platného data nikdy. */
function lhProslo_(datum, dny, ted) { return dny != null && datum instanceof Date && !isNaN(datum) && (ted || Date.now()) - datum.getTime() >= dny * LH_DEN; }

/** List jako { sh, h, col, v } nebo null, když chybí nebo je prázdný. */
function lhTab_(list) {
  const sh = dataSs_().getSheetByName(list); if (!sh || sh.getLastRow() < 2) return null;
  const h = hlavicka_(sh);
  return { sh: sh, h: h, col: k => h.indexOf(k), v: sh.getRange(2, 1, sh.getLastRow() - 1, h.length).getValues() };
}

function lhDoKose_(soubor) { try { soubor.setTrashed(true); return true; } catch (e) { console.error('Lhůty: soubor nejde smazat – ' + e.message); return false; } }
function lhSouborDoKose_(id) { if (!id) return false; try { return lhDoKose_(DriveApp.getFileById(String(id))); } catch (e) { return false; } }
function lhSlozkaDoKose_(id) { if (!id) return false; try { return lhDoKose_(DriveApp.getFolderById(String(id))); } catch (e) { return false; } }

/** Smaže řádky (indexy do t.v) odspodu, aby se čísla řádků neposouvala. */
function lhSmazatRadky_(t, indexy) { indexy.slice().sort((a, b) => b - a).forEach(i => t.sh.deleteRow(i + 2)); }

/* ---------- 1. žádosti čekající na doplnění ---------- */

function lhDoplnit_(nanecisto, ted) {
  const dny = lhDny_('PRIHLASKY_DOPLNIT_DNY', 60), t = lhTab_(LIST_PRIHLASKY); if (dny == null || !t) return [];
  const c = t.col, ids = [], zaznamy = [], posta = [];
  t.v.forEach(r => {
    if (r[c('Stav')] !== 'doplnit' || !lhProslo_(r[c('Stav od')], dny, ted)) return;
    ids.push(String(r[c('ID')]));
    if (nanecisto) return;
    r[c('Stav')] = 'zrušeno'; r[c('Stav od')] = new Date(ted || Date.now());
    r[c('Poznámka')] = 'Zrušeno automaticky – žádost nebyla do ' + dny + ' dnů doplněna.';
    if (c('Upraveno') >= 0) r[c('Upraveno')] = new Date(); if (c('Upravil') >= 0) r[c('Upravil')] = 'noční údržba';
    zaznamy.push(['noční údržba', LIST_PRIHLASKY, r[c('ID')], 'upraveno', 'doplnit', 'zrušeno – bez doplnění ' + dny + ' dnů']);
    posta.push({ email: String(r[c('E-mail')] || ''), sk: String(r[c('Skupina')] || ''), sbor: String(r[c('Sbor')] || ''), jmeno: String(r[c('Jméno')] || '') + ' ' + String(r[c('Příjmení')] || '') });
  });
  if (nanecisto || !ids.length) return ids;
  t.sh.getRange(2, 1, t.v.length, t.h.length).setValues(t.v);
  zaznamZmenyHromadne_(zaznamy);
  posta.forEach(p => {
    try {
      prhPostaUchazeci_(p.email, 'Žádost o členství byla zrušena', 'Dobrý den,\n\nvaši žádost o členství v ' + p.sbor + ' jsme po ' + dny + ' dnech bez doplnění zrušili. ' +
        'Údaje, které jste nám poslali, smažeme. Pokud máte o členství dál zájem, podejte prosím novou žádost na webu nebo se obraťte na sbor.');
      if (p.sk) prhPosta_(p.sk, 'Žádost zrušena bez doplnění: ' + p.jmeno, 'Uchazeč žádost o členství do ' + dny + ' dnů nedoplnil, proto se automaticky zrušila.', 'sbor/' + p.sk + '/clenove');
    } catch (e) { console.error('Lhůty: e-mail o zrušení žádosti – ' + e.message); }
  });
  return ids;
}

/* ---------- 2. skeny podepsaných přihlášek ---------- */

function lhSkeny_(nanecisto, ted) {
  const dny = lhDny_('PRIHLASKY_VYMAZ_SKEN_DNY', 365), t = lhTab_(LIST_PRIHLASKY); if (dny == null || !t) return [];
  const c = t.col, soubory = ['Sken – ID', 'Sken uchazeče – ID', 'PDF – ID', 'Fotka – ID'], ids = [], zaznamy = [];
  t.v.forEach(r => {
    if (r[c('Stav')] !== 'zapsáno' || !lhProslo_(r[c('Stav od')], dny, ted)) return;
    if (!r[c('Složka – ID')] && !soubory.some(k => c(k) >= 0 && r[c(k)])) return; // už smazáno
    ids.push(String(r[c('ID')]));
    if (nanecisto) return;
    soubory.forEach(k => { if (c(k) >= 0 && r[c(k)]) { lhSouborDoKose_(r[c(k)]); r[c(k)] = ''; } });
    if (r[c('Složka – ID')]) { lhSlozkaDoKose_(r[c('Složka – ID')]); r[c('Složka – ID')] = ''; } // i starší skeny a udaje.json, kdyby zbyly
    if (c('Údaje smazány') >= 0 && !r[c('Údaje smazány')]) r[c('Údaje smazány')] = new Date();
    zaznamy.push(['noční údržba', LIST_PRIHLASKY, r[c('ID')], 'smazáno', 'zapsáno', 'sken podepsané přihlášky smazán po ' + dny + ' dnech od zápisu']);
  });
  if (nanecisto || !ids.length) return ids;
  t.sh.getRange(2, 1, t.v.length, t.h.length).setValues(t.v);
  zaznamZmenyHromadne_(zaznamy);
  return ids;
}

/* ---------- 3. řádky přihlášek ---------- */

function lhRadkyPrihlasek_(nanecisto, ted) {
  const dOst = lhDny_('PRIHLASKY_VYMAZ_RADEK_OSTATNI_DNY', 365), dZap = lhDny_('PRIHLASKY_VYMAZ_RADEK_ZAPSANO_DNY', 1095), t = lhTab_(LIST_PRIHLASKY); if (!t) return [];
  const c = t.col, konec = ['nepřijato', 'zamítnuto', 'zrušeno', 'staženo'], ids = [], indexy = [], zaznamy = [];
  t.v.forEach((r, i) => {
    const stav = r[c('Stav')];
    let dny = null;
    if (konec.indexOf(stav) >= 0) dny = dOst;
    else if (stav === 'zapsáno' && !(Number(r[c('Odvod')]) > 0 && !r[c('Odvod přijat')])) dny = dZap; // dlužný odvod = řádek zůstává k dohledání
    if (!lhProslo_(r[c('Stav od')], dny, ted)) return;
    ids.push(String(r[c('ID')])); indexy.push(i);
    if (nanecisto) return;
    if (r[c('Složka – ID')]) lhSlozkaDoKose_(r[c('Složka – ID')]);
    zaznamy.push(['noční údržba', LIST_PRIHLASKY, r[c('ID')], 'smazáno', stav, 'řádek přihlášky smazán po ' + dny + ' dnech']);
  });
  if (nanecisto || !ids.length) return ids;
  lhSmazatRadky_(t, indexy);
  zaznamZmenyHromadne_(zaznamy);
  return ids;
}

/* ---------- 4. přestupy ---------- */

function lhPrestupy_(nanecisto, ted) {
  const dny = lhDny_('PRESTUPY_VYMAZ_DNY', 90), t = lhTab_(LIST_PRESTUPY); if (dny == null || !t) return [];
  const c = t.col, ids = [], indexy = [], zaznamy = [];
  t.v.forEach((r, i) => {
    const stav = r[c('Stav')];
    if (['provedeno', 'zamítnuto', 'zrušeno'].indexOf(stav) < 0 || !lhProslo_(r[c('Stav od')], dny, ted)) return;
    ids.push(String(r[c('ID')])); indexy.push(i);
    if (nanecisto) return;
    if (r[c('Sken – ID')]) {
      // složka Přestupy/<ID> se staršími skeny; když nejde najít, aspoň poslední sken
      let slozka = null;
      try { const it = DriveApp.getFileById(String(r[c('Sken – ID')])).getParents(); if (it.hasNext()) { const f = it.next(); if (f.getName() === String(r[c('ID')])) slozka = f; } } catch (e) {}
      if (!slozka || !lhDoKose_(slozka)) lhSouborDoKose_(r[c('Sken – ID')]);
    }
    zaznamy.push(['noční údržba', LIST_PRESTUPY, r[c('ID')], 'smazáno', stav, 'přestup a sken smazány po ' + dny + ' dnech']);
  });
  if (nanecisto || !ids.length) return ids;
  lhSmazatRadky_(t, indexy);
  zaznamZmenyHromadne_(zaznamy);
  return ids;
}

/* ---------- 5. žádosti sborů ---------- */

function lhZadosti_(nanecisto, ted) {
  const dny = lhDny_('ZADOSTI_VYMAZ_DNY', 1095), t = lhTab_(LIST_ZADOSTI); if (dny == null || !t) return [];
  const c = t.col, ids = [], indexy = [], zaznamy = [];
  const datum = r => ['Do', 'Datum', 'Vyřízeno', 'Upraveno', 'Vytvořeno'].map(k => c(k) >= 0 ? r[c(k)] : null).filter(d => d instanceof Date && !isNaN(d))[0]; // konec akce, jinak poslední známé datum
  t.v.forEach((r, i) => {
    if (!r[c('ID')] || !lhProslo_(datum(r), dny, ted)) return;
    ids.push(String(r[c('ID')])); indexy.push(i);
    if (nanecisto) return;
    const slozka = String(r[c('Přílohy – složka')] || '').match(/folders\/([\w-]+)/);
    if (slozka) lhSlozkaDoKose_(slozka[1]);
    zaznamy.push(['noční údržba', LIST_ZADOSTI, r[c('ID')], 'smazáno', r[c('Stav')], 'žádost sboru a přílohy smazány ' + dny + ' dnů po akci']);
  });
  if (nanecisto || !ids.length) return ids;
  lhSmazatRadky_(t, indexy);
  zaznamZmenyHromadne_(zaznamy);
  return ids;
}

/* ---------- 6. archiv záznamu změn (měsíčně) ---------- */

/** Z archivu „OSH záznam změn archiv“ smaže záznamy starší než ZAZNAM_ARCHIV_LET (5) let od data záznamu. Vrací počet. */
function lhArchiv_(nanecisto, ted) {
  const let_ = lhDny_('ZAZNAM_ARCHIV_LET', 5); if (let_ == null) return 0;
  const it = slozkaZaloh_().getFilesByName(ARCHIV_NAZEV); if (!it.hasNext()) return 0;
  const sh = SpreadsheetApp.openById(it.next().getId()).getSheets()[0]; if (sh.getLastRow() < 2) return 0;
  const hranice = new Date(ted || Date.now()); hranice.setMonth(hranice.getMonth() - Math.round(let_ * 12));
  const sloupcu = sh.getLastColumn(), rng = sh.getRange(2, 1, sh.getLastRow() - 1, sloupcu), v = rng.getValues();
  const zustat = v.filter(r => !(r[0] instanceof Date && r[0] < hranice)), n = v.length - zustat.length;
  if (nanecisto || !n) return n;
  rng.clearContent();
  if (zustat.length) sh.getRange(2, 1, zustat.length, sloupcu).setValues(zustat);
  zaznamZmeny_('archivace', 'Záznam změn', '', 'smazáno', '', 'z archivu smazáno ' + n + ' záznamů starších než ' + let_ + ' let');
  return n;
}

/* ---------- spouštění ---------- */

/** Všechna noční pravidla; chyba jednoho nezastaví ostatní. Vrací { doplnit: [ID…], skeny, radky, prestupy, zadosti }. */
function lhUdrzba_(nanecisto) {
  const kroky = { doplnit: lhDoplnit_, skeny: lhSkeny_, radky: lhRadkyPrihlasek_, prestupy: lhPrestupy_, zadosti: lhZadosti_ }, vysl = {};
  const lock = LockService.getScriptLock(); if (!nanecisto) lock.waitLock(60000);
  try {
    Object.keys(kroky).forEach(k => { try { vysl[k] = kroky[k](!!nanecisto); } catch (e) { vysl[k] = []; console.error('Lhůty (' + k + '): ' + e.message + '\n' + e.stack); } });
  } finally { if (!nanecisto) lock.releaseLock(); }
  if (!nanecisto && (vysl.radky.length || vysl.zadosti.length || vysl.doplnit.length)) vycistitCache_();
  return vysl;
}

/** Menu OSH data → Lhůty výmazu: co by se smazalo (nanečisto). Nic nemění. */
function lhutyNanecisto() {
  const v = lhUdrzba_(true), popis = { doplnit: 'Žádosti bez doplnění → zrušit', skeny: 'Skeny přihlášek → smazat', radky: 'Řádky přihlášek → smazat', prestupy: 'Přestupy → smazat', zadosti: 'Žádosti sborů → smazat' };
  let archiv = 0; try { archiv = lhArchiv_(true); } catch (e) { console.error(e); }
  const text = Object.keys(popis).map(k => popis[k] + ': ' + (v[k].length ? v[k].length + ' (' + v[k].slice(0, 15).join(', ') + (v[k].length > 15 ? '…' : '') + ')' : 'nic')).join('\n') + '\nArchiv záznamu změn → smazat: ' + (archiv || 'nic');
  console.log(text);
  try { SpreadsheetApp.getUi().alert('Lhůty výmazu – nanečisto', 'Příští noční údržba by udělala toto (teď se nic nezměnilo):\n\n' + text, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return text;
}
