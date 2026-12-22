/**
 * Kontrola prostředí (L0): co chybí, aby aplikace v tomto prostředí (TEST / OSTRY) běžela. Nic nemění – jen čte a vypíše.
 * Spuštění: tabulka → OSH data → Kontrola prostředí, nebo Apps Script → vybrat kontrolaProstredi → Spustit.
 * Výsledek je v listu „Kontrola prostředí“ (OK / CHYBÍ / POZOR) a v protokolu. Postup spuštění ostrého provozu: docs/spusteni-ostre.md.
 */

const LIST_KONTROLA_PROSTREDI = 'Kontrola prostředí';
// klíče Nastavení, bez kterých aplikace nefunguje (ostatní mají rozumné výchozí hodnoty)
const PST_POVINNE = ['REZIM', 'DOMENA', 'ODESILATEL', 'DISK_ID', 'SLOZKA_ORGANY', 'KALENDAR_ID', 'WEB_URL', 'TABULKA_ID', 'TURNSTILE_SITEKEY',
  'MAJETEK_CISELNIKY_ID', 'MAJETEK_TABULKA_ID', 'MAJETEK_VYPUJCKY_ID', 'MAJETEK_FOTO_DISK', 'SKUPINY_TABULKA_ID', 'OKRES_UCET'];
const PST_DOPORUCENE = ['TURNSTILE_DOMENY', 'GITHUB_REPO', 'PRISPEVKY_EMAIL'];
const PST_SKUPINY = ['spravci', 'sbory', 'sbory-mh', 'sbory-jsdh', 'sbory-sport'];

function kontrolaProstredi() {
  const ss = dataSs_(), vys = [], pp = PropertiesService.getScriptProperties();
  const ok = (oblast, co, detail) => vys.push(['OK', oblast, co, detail || '']);
  const chybi = (oblast, co, detail) => vys.push(['CHYBÍ', oblast, co, detail || '']);
  const pozor = (oblast, co, detail) => vys.push(['POZOR', oblast, co, detail || '']);
  const zkus = (oblast, co, fn) => { try { const d = fn(); if (d !== false) ok(oblast, co, d || ''); } catch (e) { chybi(oblast, co, e.message); } };
  vycistitMezipamet_('Nastavení');
  const N = k => nastaveniWeb_(k), rezim = N('REZIM'), prostredi = String(pp.getProperty('PROSTREDI') || '').toUpperCase(), ostry = rezim === 'OSTRY';

  // 1) prostředí
  if (rezim !== 'TEST' && rezim !== 'OSTRY') chybi('Prostředí', 'Nastavení REZIM', 'musí být TEST, nebo OSTRY (je „' + rezim + '“)');
  else ok('Prostředí', 'Nastavení REZIM', rezim);
  if (!prostredi) pozor('Prostředí', 'Vlastnost skriptu PROSTREDI', 'není nastavená – doplní ji Založit / doplnit strukturu');
  else if (prostredi !== rezim) chybi('Prostředí', 'Vlastnost skriptu PROSTREDI', prostredi + ' nesouhlasí s REZIM ' + rezim);
  else ok('Prostředí', 'Vlastnost skriptu PROSTREDI', prostredi);
  const ucet = Session.getEffectiveUser().getEmail();
  if (ostry && normEmail_(ucet) !== normEmail_(N('ODESILATEL'))) pozor('Prostředí', 'Účet skriptu', ucet + ' – ostrý projekt má běžet pod ' + N('ODESILATEL') + ' (B9.3)');
  else ok('Prostředí', 'Účet skriptu', ucet);
  if (ostry && /TEST/i.test(ss.getName())) chybi('Prostředí', 'Tabulka', 'ostrý režim, ale tabulka se jmenuje „' + ss.getName() + '“');
  else ok('Prostředí', 'Tabulka', ss.getName());

  // 2) Nastavení a Vlastnosti skriptu
  PST_POVINNE.forEach(k => { if (N(k)) ok('Nastavení', k, k.indexOf('ID') >= 0 || k.indexOf('DISK') >= 0 ? 'vyplněno' : N(k)); else chybi('Nastavení', k, 'prázdné'); });
  PST_DOPORUCENE.forEach(k => { if (N(k)) ok('Nastavení', k, N(k)); else pozor('Nastavení', k, 'prázdné – funkce je vypnutá'); });
  ['PRIPOMINKY_DNY', 'SKOLENI_UPOZORNIT_DNY'].forEach(k => { if (/^\d+\.\d+$/.test(N(k))) chybi('Nastavení', k, 'uloženo jako číslo ' + N(k) + ' místo seznamu dnů – spusťte Založit / doplnit strukturu'); });
  if (N('TABULKA_ID') && N('TABULKA_ID') !== ss.getId()) chybi('Nastavení', 'TABULKA_ID', 'neukazuje na tuto tabulku');
  if (pp.getProperty('TABULKA_ID') !== ss.getId()) chybi('Vlastnosti skriptu', 'TABULKA_ID', 'spusťte Založit / doplnit strukturu');
  else ok('Vlastnosti skriptu', 'TABULKA_ID', 'tato tabulka');
  if (pp.getProperty('TURNSTILE_SECRET')) ok('Vlastnosti skriptu', 'TURNSTILE_SECRET', 'vyplněno'); else chybi('Vlastnosti skriptu', 'TURNSTILE_SECRET', 'bez něj nejde poslat přihlašovací kód ani veřejná přihláška');
  if (pp.getProperty('GITHUB_TOKEN')) ok('Vlastnosti skriptu', 'GITHUB_TOKEN', 'vyplněno'); else pozor('Vlastnosti skriptu', 'GITHUB_TOKEN', 'bez něj se nezapisuje data/web.json (web načte data jen ze serveru)');
  if (ostry && /test\./i.test(N('WEB_URL'))) chybi('Nastavení', 'WEB_URL', 'ostrý režim s testovací adresou ' + N('WEB_URL'));
  if (ostry && N('GITHUB_REPO') === 'oshpz/web') chybi('Nastavení', 'GITHUB_REPO', 'ostrý režim by zapisoval do testovacího repozitáře');

  // 3) přístup k prostředkům
  // DISK_ID = sdílený disk nebo složka na něm (ostrý: složka VEŘEJNÉ, ve které je „Orgány OSH PZ“)
  const pstDisk = id => { const f = Drive.Files.get(id, { supportsAllDrives: true, fields: 'id,name,driveId,capabilities' }); return { f: f, disk: f.driveId ? Drive.Drives.get(f.driveId, { fields: 'name' }).name : '' }; };
  let diskDok = '';
  if (N('DISK_ID')) zkus('Disk', 'Dokumenty orgánů DISK_ID', () => {
    const x = pstDisk(N('DISK_ID')), jm = x.disk ? (x.f.driveId === N('DISK_ID') ? x.disk : x.disk + ' › ' + x.f.name) : x.f.name; diskDok = x.f.driveId || '';
    if (!x.disk) throw new Error('„' + x.f.name + '“ není na sdíleném disku');
    if (ostry && /TEST/i.test(x.disk)) throw new Error('ostrý režim, ale disk se jmenuje „' + x.disk + '“');
    if (!x.f.capabilities || !x.f.capabilities.canAddChildren) throw new Error('„' + jm + '“ – účet skriptu nemá právo přidávat soubory (potřeba Správce obsahu nebo Správce)');
    const it = DriveApp.getFolderById(N('DISK_ID')).getFoldersByName(N('SLOZKA_ORGANY'));
    if (!it.hasNext()) throw new Error('„' + jm + '“ – chybí složka „' + N('SLOZKA_ORGANY') + '“ (DISK_ID musí být složka, ve které leží přímo)');
    const org = it.next(), maji = []; const f = org.getFolders(); while (f.hasNext()) maji.push(f.next().getName());
    const chybiOrg = ORGANY_PORADI.filter(o => maji.indexOf(o) < 0);
    if (chybiOrg.length) throw new Error('ve složce „' + N('SLOZKA_ORGANY') + '“ chybí podsložky ' + chybiOrg.join(', '));
    return jm + ', složky orgánů úplné';
  });
  // aplikační data (zálohy tabulky, přílohy žádostí, podklady VV, soutěže, fotky příspěvků) nesmí vidět všichni členové disku dokumentů
  if (N('DISK_DATA_ID')) zkus('Disk', 'Aplikační data DISK_DATA_ID', () => {
    const x = pstDisk(N('DISK_DATA_ID'));
    if (!x.disk) throw new Error('„' + x.f.name + '“ není na sdíleném disku');
    if (ostry && /TEST/i.test(x.disk)) throw new Error('ostrý režim, ale disk se jmenuje „' + x.disk + '“');
    if (!x.f.capabilities || !x.f.capabilities.canAddChildren) throw new Error('„' + x.disk + '“ – účet skriptu nemá právo přidávat soubory');
    if (diskDok && x.f.driveId === diskDok) { pozor('Disk', 'Aplikační data DISK_DATA_ID', 'je na stejném sdíleném disku jako dokumenty orgánů – zálohy a přílohy uvidí všichni jeho členové'); return false; }
    const lide = []; let token;
    do { const r = Drive.Permissions.list(N('DISK_DATA_ID'), { supportsAllDrives: true, fields: 'nextPageToken,permissions(emailAddress)', pageToken: token }); (r.permissions || []).forEach(p => lide.push(p.emailAddress || '')); token = r.nextPageToken; } while (token);
    return x.disk + ', přístup má ' + lide.length + ': ' + lide.join(', ');
  });
  else if (ostry) pozor('Disk', 'Aplikační data DISK_DATA_ID', 'není nastaveno – zálohy tabulky, přílohy žádostí, podklady VV, soutěže a fotky příspěvků se ukládají na disk dokumentů a vidí je všichni jeho členové');
  if (ostry) zkus('Disk', 'Tabulka OSH data mimo disk dokumentů', () => {
    const t = Drive.Files.get(pp.getProperty('TABULKA_ID'), { supportsAllDrives: true, fields: 'driveId' });
    if (diskDok && t.driveId === diskDok) { pozor('Disk', 'Tabulka OSH data mimo disk dokumentů', 'tabulka leží na disku dokumentů orgánů – vidí ji a mohou upravit všichni jeho členové; přesuňte ji na disk aplikačních dat'); return false; }
    return t.driveId ? 'jiný sdílený disk' : 'Můj disk účtu';
  });
  if (N('DISK_ID')) zkus('Disk', 'Sborové skupiny nejsou členy disku', () => {
    const lide = []; let token;
    do { const r = Drive.Permissions.list(N('DISK_ID'), { supportsAllDrives: true, fields: 'nextPageToken,permissions(emailAddress,role)', pageToken: token }); (r.permissions || []).forEach(x => lide.push(x.emailAddress || '')); token = r.nextPageToken; } while (token);
    const sborove = lide.filter(e => /^(sdh-|okrsek-|sbory)/i.test(e));
    if (sborove.length) throw new Error('na disku jsou sborové skupiny ' + sborove.join(', ') + ' – odeberte je (sdílí se jednotlivé soubory)');
    return lide.length + ' členů disku';
  });
  if (N('KALENDAR_ID')) zkus('Kalendář', 'KALENDAR_ID', () => {
    const c = CalendarApp.getCalendarById(N('KALENDAR_ID'));
    if (!c) throw new Error('účet skriptu kalendář nevidí – sdílejte ho s ním s právem Provádět změny událostí');
    if (ostry && /TEST/i.test(c.getName())) throw new Error('ostrý režim, ale kalendář se jmenuje „' + c.getName() + '“');
    return c.getName();
  });
  [['MAJETEK_CISELNIKY_ID', 'Evidence majetku – číselníky'], ['MAJETEK_TABULKA_ID', 'Evidence majetku'], ['MAJETEK_VYPUJCKY_ID', 'Evidence majetku – výpůjčky'], ['SKUPINY_TABULKA_ID', 'Tabulka Skupiny OSH']].forEach(([k, nazev]) => {
    if (N(k)) zkus('Tabulky', nazev + ' (' + k + ')', () => {
      const f = DriveApp.getFileById(N(k)), pravo = f.getAccess(Session.getEffectiveUser());
      if (pravo !== DriveApp.Permission.EDIT && pravo !== DriveApp.Permission.OWNER && pravo !== DriveApp.Permission.ORGANIZER && pravo !== DriveApp.Permission.FILE_ORGANIZER) throw new Error('„' + f.getName() + '“ – účet skriptu nemá právo úprav');
      return f.getName();
    });
  });
  if (N('MAJETEK_FOTO_DISK')) zkus('Disk', 'Disk fotek majetku (MAJETEK_FOTO_DISK)', () => Drive.Drives.get(N('MAJETEK_FOTO_DISK'), { fields: 'name' }).name);

  // 4) skupiny a pošta
  const dom = N('DOMENA') || 'oshpz.cz';
  PST_SKUPINY.forEach(g => zkus('Skupiny', g + '@' + dom, () => { AdminDirectory.Groups.get(g + '@' + dom); return 'existuje'; }));
  zkus('Skupiny', 'Skupiny sborů sdh-…', () => {
    const r = AdminDirectory.Groups.list({ domain: dom, maxResults: 200, query: 'email:sdh-*' }), n = ((r && r.groups) || []).length;
    if (!n) throw new Error('účet skriptu nevidí žádnou skupinu sdh-… (potřebuje roli správce skupin v Admin konzoli)');
    return n + ' skupin';
  });
  if (N('PRISPEVKY_EMAIL')) zkus('Pošta', 'Alias ' + N('PRISPEVKY_EMAIL'), () => {
    const a = GmailApp.getAliases().map(normEmail_), e = normEmail_(N('PRISPEVKY_EMAIL'));
    if (normEmail_(ucet) !== e && a.indexOf(e) < 0) throw new Error('není alias účtu ' + ucet + ' – přesuňte ho v Admin konzoli (Uživatelé → ' + ucet + ' → Alternativní e-maily)');
    return 'alias účtu ' + ucet;
  });
  zkus('Pošta', 'Denní kvóta e-mailů', () => MailApp.getRemainingDailyQuota() + ' zbývá dnes');
  if (postaZadrzena_()) pozor('Pošta', 'POSTA_ZADRZET', 'souběh: oznámení a připomínky jdou místo sborů na ' + (N('TEST_EMAIL') || '(TEST_EMAIL prázdné)') + ' – po přepnutí domény spusťte „Ostrý provoz: 3. přepnout“');
  if (!ostry) pozor('Pošta', 'Režim TEST', 'e-maily jdou jen na ' + (N('TEST_EMAIL') || '(TEST_EMAIL prázdné)') + (N('TEST_KODY_PRIMO') !== 'NE' ? ', přihlašovací kódy rovnou uživatelům' : ''));

  // 5) časovače
  const bezi = ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction());
  const chybiCas = SPOUSTENI_FUNKCE.filter(f => typeof globalThis[f] === 'function' && bezi.indexOf(f) < 0);
  if (chybiCas.length) chybi('Časovače', 'nastavitSpousteni', 'neběží: ' + chybiCas.join(', ') + ' – spusťte nastavitSpousteni');
  else ok('Časovače', 'nastavitSpousteni', bezi.length + ' spouštění');

  // 6) web a GitHub
  const web = String(N('WEB_URL') || '').replace(/\/+$/, '');
  if (web) zkus('Web', web + '/config.js', () => {
    const res = UrlFetchApp.fetch(web + '/config.js', { muteHttpExceptions: true, followRedirects: true });
    if (res.getResponseCode() !== 200) throw new Error('web neodpovídá (HTTP ' + res.getResponseCode() + ') – nasazený web? DNS?');
    const t = res.getContentText(), pr = (t.match(/prostredi:\s*'([A-Z]+)'/) || [])[1], api = (t.match(/apiUrl:\s*'([^']*)'/) || [])[1], klic = (t.match(/turnstileSitekey:\s*'([^']*)'/) || [])[1];
    const vady = [];
    if (pr !== rezim) vady.push('config.js má prostředí ' + pr + ', server ' + rezim);
    if (klic != null && N('TURNSTILE_SITEKEY') && klic !== N('TURNSTILE_SITEKEY')) vady.push('jiný TURNSTILE_SITEKEY než v Nastavení');
    if (!api) vady.push('config.js nemá apiUrl');
    else {
      const ping = JSON.parse(UrlFetchApp.fetch(api + '?co=ping', { muteHttpExceptions: true }).getContentText() || '{}');
      if (ping.rezim !== rezim) vady.push('apiUrl z config.js vede na server v režimu ' + (ping.rezim || '?') + ' (jiné nasazení?)');
    }
    if (vady.length) throw new Error(vady.join('; '));
    return 'prostředí ' + pr + ', server odpovídá';
  });
  if (N('GITHUB_REPO') && pp.getProperty('GITHUB_TOKEN')) zkus('GitHub', N('GITHUB_REPO'), () => {
    const res = UrlFetchApp.fetch('https://api.github.com/repos/' + N('GITHUB_REPO'), { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + pp.getProperty('GITHUB_TOKEN'), Accept: 'application/vnd.github+json' } });
    if (res.getResponseCode() !== 200) throw new Error('token repozitář nevidí (HTTP ' + res.getResponseCode() + ') – fine-grained token musí mít tento repozitář a Contents: Read and write');
    const j = JSON.parse(res.getContentText());
    if (j.permissions && !j.permissions.push) throw new Error('token nemá právo zápisu (Contents: Read and write)');
    return 'token smí zapisovat';
  });

  // výpis
  const chyb = vys.filter(r => r[0] === 'CHYBÍ').length, varovani = vys.filter(r => r[0] === 'POZOR').length;
  const souhrn = (chyb ? 'Chybí ' + chyb + ' věcí' : 'Vše potřebné je nastavené') + (varovani ? ', ' + varovani + '× pozor' : '') + ' (' + rezim + ', ' + Utilities.formatDate(new Date(), 'Europe/Prague', 'd. M. yyyy H:mm') + ')';
  try {
    let sh = ss.getSheetByName(LIST_KONTROLA_PROSTREDI);
    if (sh) sh.clear(); else sh = ss.insertSheet(LIST_KONTROLA_PROSTREDI);
    sh.getRange(1, 1, 1, 4).setValues([['Výsledek', 'Oblast', 'Co', 'Podrobnosti']]).setFontWeight('bold').setBackground('#f3f2f2');
    sh.getRange(2, 1, vys.length, 4).setValues(vys);
    vys.forEach((r, i) => sh.getRange(i + 2, 1).setBackground(r[0] === 'OK' ? '#d3f9d8' : r[0] === 'POZOR' ? '#fff3bf' : '#ffc9c9'));
    sh.getRange(vys.length + 3, 1).setValue(souhrn).setFontWeight('bold');
    sh.setFrozenRows(1); sh.setColumnWidth(3, 300); sh.setColumnWidth(4, 520);
    try { ss.setActiveSheet(sh); ss.toast(souhrn, 'Kontrola prostředí', 15); } catch (e) {}
  } catch (e) { console.warn('List kontroly nejde zapsat: ' + e.message); }
  const text = souhrn + '\n' + vys.map(r => r[0].padEnd(6) + r[1] + ' › ' + r[2] + (r[3] ? ' – ' + r[3] : '')).join('\n');
  console.log(text);
  return text;
}

/* ---------- kontrola rolí (R2, usnesení VV 3. 12. 2026: u každé role dva lidé) ---------- */

/** Přehled rolí z listu Uživatelé a co neodpovídá pravidlu VV. Nic nemění. Vrací { text, pozor: [...] } (bez e-mailů, jen jména – kde jméno chybí, část e-mailu před @). */
function kontrolaRoliData_() {
  const vse = radky_('Uživatelé').filter(r => String(r['E-mail'] || '').trim()), akt = vse.filter(r => ano_(r['Aktivní']));
  const jm = r => String(r['Jméno'] || '').trim() || String(r['E-mail']).split('@')[0];
  const hod = (r, k) => { const v = String(r[k] == null ? '' : r[k]).trim(); return v && v.toUpperCase() !== 'NE' ? v : ''; };
  const drzi = (k, f) => akt.filter(r => hod(r, k) && (!f || f(hod(r, k).toLowerCase()))).map(r => jm(r) + (ano_(hod(r, k)) ? '' : ' (' + hod(r, k) + ')'));
  const pozor = [], radky = [];
  const role = (nazev, lide, min) => { radky.push(nazev + ': ' + (lide.length ? lide.join(', ') : '—')); if (lide.length < min) pozor.push(nazev + ': ' + lide.length + (lide.length === 1 ? ' člověk' : ' lidí') + ', VV schválil ' + min); };
  ['Akce', 'Majetek', 'Přihlášky', 'Sbory', 'Dokumenty', 'Termíny'].forEach(k => role(k, drzi(k), 2));
  role('Příspěvky – zveřejnit', drzi('Příspěvky', v => v === 'zveřejnit'), 2);
  role('Příspěvky – navrhnout', drzi('Příspěvky', v => v === 'navrhnout'), 0);
  role('Soutěže – mládež', drzi('Soutěže', v => v === 'mh' || v === 'všechny' || v === 'ano'), 2);
  role('Soutěže – dospělí', drzi('Soutěže', v => v === 'dospělí' || v === 'všechny' || v === 'ano'), 2);
  role('Školení – mládež', drzi('Školení', v => v === 'mh' || v === 'všechny' || v === 'ano'), 2);
  role('Školení – dospělí', drzi('Školení', v => v === 'dospělí' || v === 'všechny' || v === 'ano'), 0);
  role('Správce', drzi('Správce'), 2);
  const vv = drzi('VV'), zap = drzi('VV', v => v === 'zapisovatel');
  role('VV (hlasují)', vv, 1);
  if (zap.length !== 1) pozor.push('VV: stálý zapisovatel má být jeden, je jich ' + zap.length);
  try {
    const organ = radky_('Členové orgánů').filter(r => String(r['Orgán'] || '').trim() === 'VV' && String(r['Aktivní'] || '').trim().toUpperCase() !== 'NE').length;
    if (organ && organ !== vv.length) pozor.push('VV: v listu Členové orgánů je ' + organ + ' členů VV, roli VV má ' + vv.length);
  } catch (e) {}
  // řádky, které nedávají smysl
  const videno = {};
  vse.forEach(r => {
    const e = normEmail_(r['E-mail']), maRoli = ROLE_SLOUPCE.some(k => hod(r, k));
    if (videno[e]) pozor.push(jm(r) + ': e-mail je v listu dvakrát – platí první aktivní řádek'); videno[e] = true;
    if (ano_(r['Aktivní']) && !maRoli) pozor.push(jm(r) + ': aktivní, ale bez jakékoli role');
    if (!ano_(r['Aktivní']) && maRoli) pozor.push(jm(r) + ': má role, ale Aktivní není ANO – nepřihlásí se');
    if (!String(r['Jméno'] || '').trim()) pozor.push(jm(r) + ': chybí Jméno (iniciály v hlavičce, podpisy v záznamech)');
    ['Soutěže', 'Školení'].forEach(k => { const v = hod(r, k).toLowerCase(); if (v && ['všechny', 'mh', 'dospělí', 'ano'].indexOf(v) < 0) pozor.push(jm(r) + ': neznámá hodnota „' + hod(r, k) + '“ ve sloupci ' + k); });
    const p = hod(r, 'Příspěvky').toLowerCase(); if (p && ['zveřejnit', 'navrhnout'].indexOf(p) < 0) pozor.push(jm(r) + ': neznámá hodnota „' + hod(r, 'Příspěvky') + '“ ve sloupci Příspěvky');
    const v = hod(r, 'VV').toLowerCase(); if (v && ['ano', 'zapisovatel'].indexOf(v) < 0) pozor.push(jm(r) + ': neznámá hodnota „' + hod(r, 'VV') + '“ ve sloupci VV');
  });
  const text = 'Aktivních uživatelů okresu: ' + akt.length + ' (řádků ' + vse.length + ')\n\n' + radky.join('\n') + '\n\n' + (pozor.length ? 'POZOR (' + pozor.length + '):\n• ' + pozor.join('\n• ') : 'Vše odpovídá: u každé role jsou aspoň dva lidé.');
  return { text: text, pozor: pozor };
}

/** Menu OSH data → Kontrola rolí (kdo má jakou roli, co chybí podle usnesení VV). */
function kontrolaRoli() {
  const d = kontrolaRoliData_();
  console.log(d.text);
  try { SpreadsheetApp.getUi().alert('Kontrola rolí – list Uživatelé', d.text, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return d.text;
}
