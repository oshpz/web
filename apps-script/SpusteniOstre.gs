/**
 * Spuštění ostrého provozu (L1) z menu ostré tabulky: OSH data → „Ostrý provoz: 1. připravit“ a „2. převzít zaškrtnuté“.
 * Nahrazuje ruční vyplňování Nastavení a kopírování listů z testu. Postup: docs/spusteni-ostre.md, protějšek na počítači: ./nasadit.sh spustit.
 *
 * 1. ostryPripravit – založí strukturu, doplní prázdné hodnoty Nastavení (z testovací tabulky a z Disku), opraví DISK_ID, založí kalendář,
 *    zeptá se na chybějící tajné klíče a vypíše list „Převod z testu“: co se převezme (zaškrtnuté) a proč. Data zatím nepřevádí.
 * 2. ostryPrevzit – převezme zaškrtnuté, spustí časovače, načte členství skupin a provede kontrolu prostředí.
 * 3. ostryPrepnout – až při přepnutí domény (L5): adresa webu v Nastavení i v odkazech příspěvků, pošta začne chodit skutečným adresátům.
 *
 * Všechno jde spustit opakovaně: řádek se pozná podle klíče (ID, e-mail…), nic se nezdvojí. Řádky, které v ostré tabulce už jsou a liší se,
 * se přepíší jen po zaškrtnutí. Testovací tabulku skript jen čte. V testovací tabulce se funkce odmítnou spustit.
 */

const OSP_TEST_TABULKA = '1efB7L11PVpybZi_j-YILtJ_U3sCP58ESg3eKqKJP0Tg'; // OSH data TEST – jen čtení (docs/nastaveni-test.md)
const OSP_LIST = 'Převod z testu';
const OSP_SLOUPCE = ['Převzít', 'List', 'Co', 'Podrobnosti', 'Stav', 'Klíč (neměnit)'];
const OSP_WEB_SOUBEH = 'https://novy.oshpz.cz', OSP_WEB_OSTRY = 'https://oshpz.cz';
const OSP_KALENDAR = 'OSH Praha-západ';

/* Co se převádí. klic = sloupce, podle kterých se řádek pozná; radky = v náhledu každý řádek zvlášť; prepsat = lišící se řádky přepsat (výchozí zaškrtnutí);
 * podle = [nadřazený list, sloupec s jeho ID] – jen řádky, jejichž nadřazený záznam se převádí nebo v ostré tabulce už je; vynechat = sloupce, které zůstanou prázdné.
 * Neuvedené listy se nepřevádějí (testovací data, nebo vzniknou znovu) – důvody v docs/spusteni-ostre.md, kap. 3. */
const OSP_PREVOD = [
  { list: 'Sbory', klic: ['Skupina'] },
  { list: 'Kontakty sborů', klic: ['Skupina', 'Jméno', 'Funkce'] },
  { list: 'Členové orgánů', klic: ['Orgán', 'Jméno'] },
  { list: 'Uživatelé', klic: ['E-mail'], radky: true },
  { list: 'Nabídka majetku', klic: ['Majetek – ID'] },
  { list: 'Druhy kvalifikací', klic: ['Kód'], prepsat: true }, // ostrá tabulka má jen výchozí katalog, upravený je v testu
  { list: 'Otázky testů', klic: ['ID'] },
  { list: 'Akce', klic: ['ID'], radky: true, vynechat: ['Kalendář – událost'] },
  { list: 'Termíny', klic: ['ID'], radky: true, vynechat: ['Kalendář – událost'] },
  { list: 'Školení', klic: ['Akce – ID'], podle: ['Akce', 'Akce – ID'] },
  { list: 'Účastníci školení', klic: ['ID'], podle: ['Akce', 'Akce – ID'] },
  { list: 'Pokusy testů', klic: ['ID'], podle: ['Akce', 'Akce – ID'] },
  { list: 'Kvalifikace', klic: ['ID'], podle: ['Akce', 'Akce – ID'] },
  { list: 'VV – Jednání', klic: ['ID'], radky: true },
  { list: 'VV – Body', klic: ['ID'], podle: ['VV – Jednání', 'Jednání – ID'] },
  { list: 'VV – Hlasy', klic: ['ID'], podle: ['VV – Jednání', 'Jednání – ID'] },
  { list: 'VV – Podklady', klic: ['ID'], podle: ['VV – Jednání', 'Jednání – ID'] },
  { list: 'VV – Připomínky', klic: ['ID'], podle: ['VV – Jednání', 'Jednání – ID'] }
];
// sloupce, které si každé prostředí vede samo – při porovnání řádků se nepočítají a při přepsání zůstanou ostré
const OSP_VLASTNI = ['Vytvořeno', 'Vytvořil', 'Upraveno', 'Upravil', 'Kalendář – událost', 'Oznámeno', 'Připomenuto', 'Upozorněno', 'Složka podkladů – ID', 'Záznam PDF – ID', 'Soubor – ID'];
// z testu se do prázdných hodnot Nastavení přebírá jen to, co je pro obě prostředí stejné
const OSP_NASTAVENI = ['TURNSTILE_SITEKEY', 'MAJETEK_CISELNIKY_ID', 'MAJETEK_TABULKA_ID', 'MAJETEK_VYPUJCKY_ID', 'MAJETEK_FOTO_DISK', 'SKUPINY_TABULKA_ID', 'OKRES_UCET', 'JOOMLA_SLOZKA'];
const OSP_POROVNAT = ['PRISPEVEK_DOSPELY', 'PRISPEVEK_MH', 'ODVOD_DOSPELY', 'ODVOD_MH', 'PRIPOMINKY_DNY', 'SKOLENI_UPOZORNIT_DNY'];

/** Pojistka: jen v ostré tabulce. */
function ospJenOstra_() {
  const ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error('Spusťte z menu ostré tabulky (OSH data → Ostrý provoz…).');
  if (ss.getId() === OSP_TEST_TABULKA || /TEST/i.test(ss.getName())) throw new Error('Tohle je testovací tabulka – funkce patří jen do ostré tabulky OSH data.');
  if (prostrediTabulky_(ss) !== 'OSTRY') throw new Error('Tabulka není nastavená jako ostrá (Vlastnost skriptu PROSTREDI nebo Nastavení REZIM musí být OSTRY).');
  return ss;
}

/** Řádky listu jako objekty podle hlavičky + hlavička. Chybějící list = prázdno. */
function ospNacist_(ss, list) {
  const sh = ss.getSheetByName(list);
  if (!sh || !sh.getLastRow()) return { sh: sh, h: [], v: [] };
  const v = sh.getDataRange().getValues(), h = v.shift().map(String);
  return { sh: sh, h: h, v: v.map((r, i) => ({ n: i + 2, r: r })).filter(x => x.r.some(y => y !== '')) };
}
function ospHodnota_(h, r, k) { const i = h.indexOf(k); return i < 0 ? '' : r[i]; }
function ospText_(x) { return x instanceof Date ? x.toISOString() : String(x == null ? '' : x).trim(); }
/** Klíč řádku; skupina sboru se bere bez domény (sdh-x i sdh-x@oshpz.cz je totéž). */
function ospKlic_(def, h, r) { return def.klic.map(k => { const t = ospText_(ospHodnota_(h, r, k)).toLowerCase(); return k === 'Skupina' ? t.split('@')[0] : t; }).join(' | '); }
function ospLisiSe_(def, hz, z, hc, c) {
  return hz.filter(k => k && hc.indexOf(k) >= 0 && OSP_VLASTNI.indexOf(k) < 0 && (def.vynechat || []).indexOf(k) < 0)
    .filter(k => ospText_(ospHodnota_(hz, z, k)) !== ospText_(ospHodnota_(hc, c, k)));
}

/* ---------- 1. připravit ---------- */

function ostryPripravit() {
  const ss = ospJenOstra_();
  // datum se mezi tabulkami přenáší jako okamžik – s jiným pásmem by se posunulo o den
  if (ss.getSpreadsheetTimeZone() !== 'Europe/Prague') ss.setSpreadsheetTimeZone('Europe/Prague');
  zalozitStrukturu();
  vycistitMezipamet_('Nastavení');
  const hlaseni = ospNastaveni_(ss).concat(ospTajne_());
  const n = ospNahled_(ss);
  const text = (hlaseni.length ? hlaseni.map(x => '• ' + x).join('\n') : 'Nastavení už bylo úplné.') + '\n\nList „' + OSP_LIST + '“: ' + n.zaskrtnuto + ' položek k převzetí, ' + n.nezaskrtnuto + ' nezaškrtnutých. Zkontrolujte ho a spusťte 2. krok.';
  console.log(text);
  try { SpreadsheetApp.getUi().alert('Ostrý provoz: příprava hotová', text, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
}

/** Doplní prázdné hodnoty Nastavení. Vyplněné nemění – výjimky: DISK_ID bez složky orgánů a WEB_URL před přepnutím domény. */
function ospNastaveni_(ss) {
  const hlaseni = [], N = k => nastaveni_(k), zapis = (k, v, proc) => { ospZapsatNastaveni_(ss, k, v); hlaseni.push(k + ' = ' + v + (proc ? ' (' + proc + ')' : '')); };
  const t = ospNacist_(SpreadsheetApp.openById(OSP_TEST_TABULKA), 'Nastavení'), test = {};
  t.v.forEach(x => { test[String(x.r[0])] = String(x.r[1] == null ? '' : x.r[1]).trim(); });
  OSP_NASTAVENI.forEach(k => { if (!N(k) && test[k]) zapis(k, test[k], 'z testu'); });

  // DISK_ID musí být složka, ve které přímo leží SLOZKA_ORGANY – když tam není, najde ji o úroveň níž (disk VEŘEJNÉ → složka VEŘEJNÉ)
  const organy = N('SLOZKA_ORGANY') || 'Orgány OSH PZ';
  if (!N('DISK_ID')) hlaseni.push('CHYBÍ DISK_ID – vložte ID disku nebo složky VEŘEJNÉ a krok zopakujte');
  else try {
    const koren = DriveApp.getFolderById(N('DISK_ID'));
    if (!koren.getFoldersByName(organy).hasNext()) {
      const it = koren.getFolders(); let nalezena = null;
      while (it.hasNext() && !nalezena) { const f = it.next(); if (f.getFoldersByName(organy).hasNext()) nalezena = f; }
      if (nalezena) zapis('DISK_ID', nalezena.getId(), 'složka „' + nalezena.getName() + '“, ve které je „' + organy + '“'); else hlaseni.push('CHYBÍ složka „' + organy + '“ v DISK_ID');
    }
  } catch (e) { hlaseni.push('CHYBA DISK_ID: ' + e.message); }
  // data aplikace = sdílený disk, na kterém leží tato tabulka
  if (!N('DISK_DATA_ID')) {
    const d = Drive.Files.get(ss.getId(), { supportsAllDrives: true, fields: 'driveId' }).driveId;
    if (d) zapis('DISK_DATA_ID', d, 'disk, na kterém leží tato tabulka'); else hlaseni.push('CHYBÍ DISK_DATA_ID – tabulka neleží na sdíleném disku');
  }
  if (!N('KALENDAR_ID')) {
    const k = CalendarApp.getOwnedCalendarsByName(OSP_KALENDAR)[0] || CalendarApp.createCalendar(OSP_KALENDAR, { timeZone: 'Europe/Prague', summary: 'Akce a termíny okresu – zapisuje aplikace Spojka.' });
    zapis('KALENDAR_ID', k.getId(), 'kalendář „' + OSP_KALENDAR + '“');
  }
  if (PropertiesService.getScriptProperties().getProperty('OSP_PREPNUTO') !== 'ANO' && N('WEB_URL') !== OSP_WEB_SOUBEH) zapis('WEB_URL', OSP_WEB_SOUBEH, 'do přepnutí domény');
  OSP_POROVNAT.forEach(k => { const a = N(k), b = test[k] || ''; if (a !== b) hlaseni.push('Ke kontrole: ' + k + ' je tady „' + a + '“, v testu „' + b + '“ (nic se neměnilo)'); });
  vycistitMezipamet_('Nastavení');
  return hlaseni;
}

/** Hodnota Nastavení vždy jako text – „14,3“ by Tabulky jinak uložily jako číslo 14,3. */
function ospZapsatNastaveni_(ss, klic, hodnota) {
  const sh = ss.getSheetByName('Nastavení'), v = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  let n = v.findIndex(r => r[0] === klic) + 1;
  if (!n) { sh.appendRow([klic, '']); n = sh.getLastRow(); }
  sh.getRange(n, 2).setNumberFormat('@').setValue(String(hodnota));
}

/** Tajné klíče jdou rovnou do Vlastností skriptu – nikdy do tabulky ani protokolu. */
function ospTajne_() {
  const pp = PropertiesService.getScriptProperties(), out = [];
  let ui = null; try { ui = SpreadsheetApp.getUi(); } catch (e) {}
  [['TURNSTILE_SECRET', 'Tajný klíč Cloudflare Turnstile (Cloudflare → Turnstile → widget → Settings → Secret Key).'],
    ['GITHUB_TOKEN', 'Token GitHubu pro repozitář oshpz/web-ostry (Contents: Read and write). Když ho ještě nemáte, dejte Zrušit a krok později zopakujte.']].forEach(([k, popis]) => {
    if (pp.getProperty(k)) return;
    if (ui) {
      const o = ui.prompt('Chybí ' + k, popis + '\n\nVložte hodnotu:', ui.ButtonSet.OK_CANCEL), v = String(o.getResponseText() || '').trim();
      if (o.getSelectedButton() === ui.Button.OK && v) { pp.setProperty(k, v); out.push(k + ' uložen do Vlastností skriptu'); return; }
    }
    out.push('CHYBÍ ' + k + ' – doplňte při dalším spuštění 1. kroku');
  });
  return out;
}

/** List „Převod z testu“: co se převezme. Jen čte testovací tabulku, do dat ostré nezasahuje. */
function ospNahled_(ss) {
  const zdroj = SpreadsheetApp.openById(OSP_TEST_TABULKA), radky = [], dnes = new Date(); dnes.setHours(0, 0, 0, 0);
  const soutez = {}, skoleni = {};
  ospNacistSloupec_(zdroj, 'Soutěže', 'Akce – ID').forEach(x => { soutez[x] = true; });
  ospNacistSloupec_(zdroj, 'Školení', 'Akce – ID').forEach(x => { skoleni[x] = true; });
  OSP_PREVOD.forEach(def => {
    const z = ospNacist_(zdroj, def.list), c = ospNacist_(ss, def.list), jsou = {};
    if (!c.sh) { radky.push([false, def.list, 'list v ostré tabulce chybí', '', 'CHYBA', '']); return; }
    c.v.forEach(x => { jsou[ospKlic_(def, c.h, x.r)] = x; });
    const G = (x, k) => ospHodnota_(z.h, x.r, k), datum = x => x instanceof Date ? Utilities.formatDate(x, 'Europe/Prague', 'd. M. yyyy') : '';
    if (def.radky) {
      z.v.forEach(x => {
        const klic = ospKlic_(def, z.h, x.r), id = String(G(x, 'ID') || ''), nazev = String(G(x, 'Název') || G(x, 'Jméno') || G(x, 'E-mail') || ''), od = G(x, 'Od') || G(x, 'Datum'), doo = G(x, 'Do') || od;
        let ano = true, proc = def.list === 'Uživatelé' ? ROLE_SLOUPCE.filter(k => { const v = String(G(x, k) || '').trim(); return v && v.toUpperCase() !== 'NE'; }).map(k => { const v = String(G(x, k)); return ano_(v) ? k : k + ' (' + v + ')'; }).join(', ') : datum(od);
        const ne = d => { ano = false; proc = d + (proc ? ' · ' + proc : ''); };
        if (/TEST/.test(id) || TEST_SLOVO.test(nazev)) ne('testovací název');
        else if (soutez[id]) ne('soutěž rozpracovaná jen v testu – v ostrém ji založte znovu');
        else if ((def.list === 'Akce' || def.list === 'Termíny') && doo instanceof Date && doo < dnes && !skoleni[id]) ne('už proběhlo');
        else if (def.list === 'Uživatelé' && !ano_(G(x, 'Aktivní'))) ne('neaktivní');
        let stav = 'nové';
        if (jsou[klic]) { const l = ospLisiSe_(def, z.h, x.r, c.h, jsou[klic].r); if (!l.length) return; ano = false; stav = 'v ostré je a liší se: ' + l.slice(0, 6).join(', ') + ' – zaškrtnutím se přepíše'; }
        radky.push([ano, def.list, nazev.slice(0, 120), proc, stav, klic]);
      });
    } else {
      const nove = z.v.filter(x => !jsou[ospKlic_(def, z.h, x.r)]).length, jine = z.v.filter(x => { const m = jsou[ospKlic_(def, z.h, x.r)]; return m && ospLisiSe_(def, z.h, x.r, c.h, m.r).length; }).length;
      const pozn = def.podle ? 'jen k převzatým záznamům z listu ' + def.podle[0] : 'celý list';
      if (nove) radky.push([true, def.list, 'přidat chybějící řádky', pozn, 'nové: ' + nove, '*nove']);
      if (jine) radky.push([!!def.prepsat, def.list, 'přepsat řádky, které se liší', pozn, 'liší se: ' + jine, '*prepsat']);
    }
  });
  let sh = ss.getSheetByName(OSP_LIST);
  if (sh) { sh.clear(); sh.getRange(1, 1, sh.getMaxRows(), 1).clearDataValidations(); } else sh = ss.insertSheet(OSP_LIST);
  sh.getRange(1, 1, 1, OSP_SLOUPCE.length).setValues([OSP_SLOUPCE]).setFontWeight('bold').setBackground('#f3f2f2');
  sh.setFrozenRows(1);
  if (radky.length) {
    sh.getRange(2, 2, radky.length, OSP_SLOUPCE.length - 1).setNumberFormat('@');
    sh.getRange(2, 1, radky.length, OSP_SLOUPCE.length).setValues(radky.map(r => r.map(bezVzorce_)));
    sh.getRange(2, 1, radky.length, 1).insertCheckboxes();
  }
  [80, 160, 320, 420, 320, 200].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  try { ss.setActiveSheet(sh); } catch (e) {}
  return { zaskrtnuto: radky.filter(r => r[0]).length, nezaskrtnuto: radky.filter(r => !r[0]).length };
}
function ospNacistSloupec_(ss, list, sloupec) { const t = ospNacist_(ss, list); return t.v.map(x => String(ospHodnota_(t.h, x.r, sloupec) || '')).filter(Boolean); }

/* ---------- 2. převzít ---------- */

function ostryPrevzit() {
  const ss = ospJenOstra_(), sh = ss.getSheetByName(OSP_LIST), zacatek = Date.now();
  if (!sh || sh.getLastRow() < 2) throw new Error('Nejdřív spusťte „Ostrý provoz: 1. připravit“ (list „' + OSP_LIST + '“ je prázdný).');
  const vyber = {};
  sh.getRange(2, 1, sh.getLastRow() - 1, OSP_SLOUPCE.length).getValues().forEach(r => { if (r[0] === true) (vyber[r[1]] = vyber[r[1]] || {})[String(r[5])] = true; });
  const vysledek = [], lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Právě běží jiná úloha skriptu, zkuste to za minutu.');
  try {
    const zdroj = SpreadsheetApp.openById(OSP_TEST_TABULKA);
    OSP_PREVOD.forEach(def => {
      if (!vyber[def.list]) return;
      try { vysledek.push(ospPrevestList_(ss, zdroj, def, vyber[def.list])); }
      catch (e) { console.error(def.list + ': ' + e.message + '\n' + e.stack); vysledek.push('CHYBA ' + def.list + ': ' + e.message); }
    });
    SpreadsheetApp.flush();
    ['Nastavení', 'Uživatelé', 'Sbory'].forEach(vycistitMezipamet_); vycistitCache_();
  } finally { lock.releaseLock(); }
  // další kroky mají vlastní zámky; chyba jednoho nesmí zastavit ostatní (vše doběhne i samo časovači)
  const krok = (nazev, fn) => {
    if (Date.now() - zacatek > 240000) { vysledek.push(nazev + ': přeskočeno (časový limit) – udělá časovač, nebo 2. krok zopakujte'); return; }
    try { fn(); vysledek.push(nazev + ': hotovo'); } catch (e) { console.error(nazev + ': ' + e.message); vysledek.push('CHYBA ' + nazev + ': ' + e.message); }
  };
  krok('Podklady VV na ostrém disku', ospVvSoubory_);
  krok('Časovače', nastavitSpousteni);
  krok('Členství skupin', obnovitClenstvi);
  krok('Kalendář', synchronizovatKalendar);
  try { zaznamZmeny_(Session.getActiveUser().getEmail() || 'ostrý provoz', OSP_LIST, '', 'upraveno', '', vysledek.join('; ').slice(0, 1000)); } catch (e) {}
  krok('Kontrola prostředí (list „' + LIST_KONTROLA_PROSTREDI + '“)', kontrolaProstredi);
  const text = vysledek.join('\n');
  console.log(text);
  try { SpreadsheetApp.getUi().alert('Ostrý provoz: převzetí dat', text, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
}

/** Převede jeden list. Hodnoty se přiřazují podle názvu sloupce, takže na pořadí sloupců nezáleží. */
function ospPrevestList_(ss, zdroj, def, vyber) {
  const z = ospNacist_(zdroj, def.list), c = ospNacist_(ss, def.list), jsou = {};
  if (!c.sh || !c.h.length) throw new Error('list v ostré tabulce chybí – spusťte Založit / doplnit strukturu');
  c.v.forEach(x => { jsou[ospKlic_(def, c.h, x.r)] = x; });
  // nadřazené záznamy už jsou převedené (pořadí v OSP_PREVOD) – platí to, co je teď v ostré tabulce
  let rodice = null;
  if (def.podle) { rodice = {}; const d = OSP_PREVOD.find(x => x.list === def.podle[0]); ospNacistSloupec_(ss, d.list, d.klic[0]).forEach(x => { rodice[x] = true; }); }
  const nove = []; let prepsano = 0, bezRodice = 0;
  z.v.forEach(x => {
    const klic = ospKlic_(def, z.h, x.r), cil = jsou[klic];
    if (def.radky ? !vyber[klic] : !vyber[cil ? '*prepsat' : '*nove']) return;
    if (/TEST/.test(String(ospHodnota_(z.h, x.r, 'ID') || ''))) return;
    if (rodice) { const id = String(ospHodnota_(z.h, x.r, def.podle[1]) || ''); if (id && !rodice[id]) { bezRodice++; return; } }
    if (cil) {
      if (!ospLisiSe_(def, z.h, x.r, c.h, cil.r).length) return;
      const r = c.h.map((k, i) => k && z.h.indexOf(k) >= 0 && OSP_VLASTNI.indexOf(k) < 0 && (def.vynechat || []).indexOf(k) < 0 ? ospHodnota_(z.h, x.r, k) : cil.r[i]);
      c.sh.getRange(cil.n, 1, 1, c.h.length).setValues([r.map(bezVzorce_)]); prepsano++;
      return;
    }
    const r = c.h.map(k => k && z.h.indexOf(k) >= 0 && (def.vynechat || []).indexOf(k) < 0 ? ospHodnota_(z.h, x.r, k) : '');
    // bez data v Oznámeno by časovač rozeslal „Nová akce“ všem sborům
    const iOzn = c.h.indexOf('Oznámeno'); if (iOzn >= 0 && !r[iOzn]) r[iOzn] = 'neposíláno (převzato z testu)';
    jsou[klic] = { n: 0, r: r }; nove.push(r.map(bezVzorce_));
  });
  if (nove.length) {
    const od = c.sh.getLastRow() + 1, chybi = od + nove.length - 1 - c.sh.getMaxRows();
    if (chybi > 0) c.sh.insertRowsAfter(c.sh.getMaxRows(), chybi);
    c.sh.getRange(od, 1, nove.length, c.h.length).setValues(nove);
  }
  return def.list + ': přidáno ' + nove.length + (prepsano ? ', přepsáno ' + prepsano : '') + (bezRodice ? ', vynecháno ' + bezRodice + ' (nadřazený záznam se nepřevádí)' : '');
}

/** Soubory převzatých jednání VV (záznam o hlasování, podklady) zkopíruje z testovacího disku na ostrý. Už zkopírované pozná podle disku. */
function ospVvSoubory_() {
  const diskId = Drive.Files.get(diskData_().getId(), { supportsAllDrives: true, fields: 'id,driveId' }).driveId;
  const naOstrem = id => { const d = Drive.Files.get(id, { supportsAllDrives: true, fields: 'driveId' }).driveId; return !!d && d === diskId; };
  const tj = vvTab_(VV_L_JEDNANI), tp = vvTab_(VV_L_PODKLADY), vady = [];
  tj.v.forEach((r, i) => {
    const jid = String(r[tj.col('ID')] || ''), zaznam = String(r[tj.col('Záznam PDF – ID')] || '');
    const podklady = tp.v.map((p, n) => ({ p: p, n: n + 2 })).filter(x => String(x.p[tp.col('Jednání – ID')]) === jid && x.p[tp.col('Soubor – ID')]);
    if (!jid || (!zaznam && !podklady.length)) return;
    try {
      const kPrenosu = [zaznam].concat(podklady.map(x => String(x.p[tp.col('Soubor – ID')]))).filter(id => id && !naOstrem(id));
      if (!kPrenosu.length) return;
      const x = { t: tj, r: r, n: i + 2 }, j = { slozka: '', termin: r[tj.col('Termín')], nazev: String(r[tj.col('Název')] || jid) };
      const slozka = vvSlozka_(x, j), kopie = id => { const f = DriveApp.getFileById(id); return f.makeCopy(f.getName(), slozka).getId(); };
      if (kPrenosu.indexOf(zaznam) >= 0) tj.sh.getRange(i + 2, tj.col('Záznam PDF – ID') + 1).setValue(kopie(zaznam));
      podklady.forEach(q => { const id = String(q.p[tp.col('Soubor – ID')]); if (kPrenosu.indexOf(id) >= 0) tp.sh.getRange(q.n, tp.col('Soubor – ID') + 1).setValue(kopie(id)); });
    } catch (e) { vady.push(jid + ': ' + e.message); }
  });
  if (vady.length) throw new Error(vady.join('; '));
}

/* ---------- 3. přepnutí domény (L5) ---------- */

/** Až když oshpz.cz vede na nový web: adresa v Nastavení i v odkazech příspěvků a konec zadržování pošty. */
function ostryPrepnout() {
  const ss = ospJenOstra_(), ui = SpreadsheetApp.getUi();
  const res = UrlFetchApp.fetch(OSP_WEB_OSTRY + '/config.js', { muteHttpExceptions: true, followRedirects: true });
  if (res.getResponseCode() !== 200 || !/prostredi:\s*'OSTRY'/.test(res.getContentText())) throw new Error(OSP_WEB_OSTRY + ' zatím nevede na nový web (config.js, HTTP ' + res.getResponseCode() + '). Nejdřív přepněte DNS – docs/spusteni-ostre.md, kap. 4.');
  if (ui.alert('Přepnout na ' + OSP_WEB_OSTRY + '?', 'Odkazy povedou na ' + OSP_WEB_OSTRY + ' a oznámení, připomínky a upozornění začnou chodit skutečným sborům.', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  ospZapsatNastaveni_(ss, 'WEB_URL', OSP_WEB_OSTRY); ospZapsatNastaveni_(ss, 'POSTA_ZADRZET', 'NE');
  PropertiesService.getScriptProperties().setProperty('OSP_PREPNUTO', 'ANO');
  const t = ospNacist_(ss, 'Příspěvky'), i = t.h.indexOf('Odkaz'); let n = 0;
  if (i >= 0 && t.v.length) {
    const rng = t.sh.getRange(2, i + 1, t.sh.getLastRow() - 1, 1), v = rng.getValues();
    v.forEach(r => { const s = String(r[0] || ''); if (s.indexOf(OSP_WEB_SOUBEH + '/') === 0) { r[0] = OSP_WEB_OSTRY + s.slice(OSP_WEB_SOUBEH.length); n++; } });
    if (n) rng.setValues(v);
  }
  vycistitMezipamet_('Nastavení'); vycistitCache_();
  zaznamZmeny_(Session.getActiveUser().getEmail() || 'ostrý provoz', 'Nastavení', 'WEB_URL', 'upraveno', OSP_WEB_SOUBEH, OSP_WEB_OSTRY + ', pošta skutečným adresátům, odkazů příspěvků ' + n);
  kontrolaProstredi();
  ui.alert('Přepnuto', 'WEB_URL = ' + OSP_WEB_OSTRY + ', opraveno odkazů příspěvků: ' + n + '. Pošta už chodí skutečným adresátům.', ui.ButtonSet.OK);
}
