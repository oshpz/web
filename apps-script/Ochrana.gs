/**
 * OSH data – F3 ochrana veřejných formulářů a přihlášení.
 * Nový soubor „Ochrana“ ve stejném projektu.
 *
 * Turnstile (Cloudflare): veřejný klíč (site key) v listu Nastavení → TURNSTILE_SITEKEY (web si ho vezme z ?co=ping),
 *   tajný klíč jen ve Vlastnostech skriptu → TURNSTILE_SECRET (nikdy do tabulky ani do repozitáře).
 *   Povolené domény: Nastavení → TURNSTILE_DOMENY (čárkou), prázdné = doména z WEB_URL.
 *   Chybí klíč, token nebo nesedí doména → odmítnutí (v OSTRÉM režimu vždy, v TESTu pokud není Nastavení TURNSTILE_PRISNE = NE).
 *   Neplatný token (Cloudflare ho odmítl) se odmítá vždy.
 * Limity: pevná okna v CacheService, překročení se zapíše do Záznamu změn (jednou za okno).
 * Kontrola vstupů: délka, žádné HTML, žádný vzorec na začátku; soubory jen povolené typy a velikost.
 */

/* ---------- Turnstile ---------- */

function ostryRezim_() { return nastaveniWeb_('REZIM') === 'OSTRY'; }
/** Na začátek každé funkce, která vkládá testovací data – v ostrém provozu by psala skutečným sborům. */
function jenVTestu_() { if (nastaveniWeb_('REZIM') !== 'TEST') throw new Error('Testovací data jdou vložit jen v režimu TEST.'); }
/** Vynucovat Turnstile: v OSTRÉM režimu vždy, v TESTu také (revize 10/2026, S6) – vypnout jde jen v TESTu: TURNSTILE_PRISNE = NE. */
function turnstilePrisne_() { return ostryRezim_() || String(nastaveniWeb_('TURNSTILE_PRISNE') || 'ANO').trim().toUpperCase() !== 'NE'; }

/** Vrátí null, když je vše v pořádku (nebo v TESTu jen varování), jinak text chyby pro uživatele. */
function overitTurnstile_(token, akce) {
  const secret = PropertiesService.getScriptProperties().getProperty('TURNSTILE_SECRET');
  const varovat = duvod => {
    console.warn('Turnstile (' + akce + '): ' + duvod + (turnstilePrisne_() ? ' – odmítnuto.' : ' – režim TEST bez vynucení, jen varování.'));
    return turnstilePrisne_() ? 'Ověření proti robotům se nepodařilo. Obnovte stránku a zkuste to znovu. Pokud máte blokátor reklam nebo skriptů, povolte pro tuto stránku challenges.cloudflare.com.' : null;
  };
  if (!secret) return varovat('chybí TURNSTILE_SECRET ve vlastnostech skriptu');
  if (!token) return varovat('chybí token z prohlížeče');
  const res = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',
    { method: 'post', payload: { secret: secret, response: String(token).slice(0, 2048) }, muteHttpExceptions: true });
  let j = {};
  try { j = JSON.parse(res.getContentText()); } catch (e) { return varovat('Cloudflare neodpověděl (' + res.getResponseCode() + ')'); }
  if (!j.success) { console.warn('Turnstile (' + akce + '): neplatný token ' + JSON.stringify(j['error-codes'] || [])); return 'Ověření proti robotům se nepodařilo. Obnovte stránku a zkuste to znovu.'; }
  const domeny = (nastaveniWeb_('TURNSTILE_DOMENY') || hostitel_(nastaveniWeb_('WEB_URL'))).split(/[,;\s]+/).filter(Boolean).map(x => x.toLowerCase());
  if (domeny.length && domeny.indexOf(String(j.hostname || '').toLowerCase()) < 0) return varovat('doména ' + j.hostname + ' není v ' + domeny.join(', '));
  if (j.action && akce && j.action !== akce) return varovat('akce ' + j.action + ' místo ' + akce);
  return null;
}

/**
 * Zápis pod společným zámkem skriptu. Řádek, který se mění, načtěte až uvnitř fn – mezi načtením a zápisem ho jinak může změnit nebo posunout někdo jiný.
 * flush na začátku zahodí dřív načtené hodnoty, na konci zapíše změny dřív, než zámek dostane další. Nevnořovat (fn si zámek nesmí brát znovu).
 */
function seZamkem_(fn) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { SpreadsheetApp.flush(); return fn(); }
  finally { try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); } }
}

function hostitel_(url) { const m = String(url || '').match(/^https?:\/\/([^\/:?#]+)/i); return m ? m[1] : ''; }

/* ---------- limity ---------- */

/** Pevné okno: vrátí true, když je limit překročen. Překročení zapíše do Záznamu změn jednou za okno. */
function limit_(nazev, kdo, max, oknoS) {
  const c = CacheService.getScriptCache(), okno = Math.floor(Date.now() / (oknoS * 1000)), klic = 'l_' + nazev + '_' + otisk_(kdo).slice(0, 32) + '_' + okno;
  const n = Number(c.get(klic) || 0);
  if (n >= max) {
    if (!c.get(klic + '_z')) {
      c.put(klic + '_z', '1', oknoS);
      try { zaznamZmeny_(kdo, 'Přihlášení', '', 'přihlášení', '', 'limit překročen: ' + nazev + ' (' + max + ' za ' + Math.round(oknoS / 60) + ' min)'); } catch (e) { console.error(e); }
    }
    return true;
  }
  c.put(klic, String(n + 1), oknoS);
  return false;
}

/** Blokace e-mailu po chybných kódech. */
function blokovan_(email) { return !!CacheService.getScriptCache().get('b_' + otisk_(email)); }
function zablokovat_(email, sekund) {
  CacheService.getScriptCache().put('b_' + otisk_(email), '1', sekund);
  try { zaznamZmeny_(email, 'Přihlášení', '', 'přihlášení', '', 'blokováno na ' + Math.round(sekund / 60) + ' min po ' + KOD_POKUSU + ' chybných kódech'); } catch (e) { console.error(e); }
}

/* ---------- kontrola vstupů ---------- */

const HTML_VZOR = /<\s*[a-z!\/?]|&#|javascript:/i, VZOREC_VZOR = /^[=+\-@]/;

/** Zkontroluje textová pole. pravidla = { 'Název': 200, … } (max. délka). Vrací text chyby nebo null. */
function kontrolaTextu_(data, pravidla) {
  for (const k in pravidla) {
    if (!(k in data) || data[k] == null || data[k] === '') continue;
    const v = String(data[k]);
    if (v.length > pravidla[k]) return 'Pole „' + k + '“ je příliš dlouhé (nejvýše ' + pravidla[k] + ' znaků).';
    if (HTML_VZOR.test(v)) return 'Pole „' + k + '“ nesmí obsahovat HTML značky.';
    if (VZOREC_VZOR.test(v.trim())) return 'Pole „' + k + '“ nesmí začínat znakem =, +, - ani @.';
  }
  return null;
}

function kontrolaVolby_(hodnota, povolene, pole) {
  return hodnota == null || hodnota === '' || povolene.indexOf(String(hodnota)) >= 0 ? null : 'Neplatná hodnota v poli „' + pole + '“.';
}

function kontrolaData_(hodnota, pole) {
  if (hodnota == null || hodnota === '') return null;
  const d = new Date(hodnota);
  return isNaN(d.getTime()) || d.getFullYear() < 1990 || d.getFullYear() > new Date().getFullYear() + 5 ? 'Neplatné datum v poli „' + pole + '“.' : null;
}

function kontrolaOdkazu_(hodnota, pole) {
  return !hodnota || /^https:\/\/[^\s<>"']{3,490}$/i.test(String(hodnota)) ? null : 'Pole „' + pole + '“ musí být odkaz začínající https://.';
}

/** Soubory z veřejných formulářů (B7 přihláška člena, skeny): jen tyto typy a velikost. Vrací text chyby nebo null. */
const SOUBORY_POVOLENE = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic', 'image/webp': 'webp' };
const SOUBOR_MAX_MB = 10;
// povolene = jiný seznam typů { mime: přípona } (např. přílohy příspěvků PDF, DOCX, XLSX); výchozí SOUBORY_POVOLENE
// bajty (nepovinné) = obsah souboru: typ se ověří i podle začátku souboru, ne jen podle toho, co tvrdí prohlížeč
function overitSoubor_(nazev, mime, velikost, povolene, bajty) {
  const typy = povolene || SOUBORY_POVOLENE;
  if (!typy[mime]) return 'Soubor „' + nazev + '“ má nepovolený typ. Povolené jsou ' + Object.keys(typy).map(k => typy[k].toUpperCase()).filter((x, i, a) => a.indexOf(x) === i).join(', ') + '.';
  if (!(velikost > 0) || velikost > SOUBOR_MAX_MB * 1024 * 1024) return 'Soubor „' + nazev + '“ je větší než ' + SOUBOR_MAX_MB + ' MB.';
  if (String(nazev).length > 200 || /[\/\\<>:"|?*\x00-\x1f]/.test(String(nazev))) return 'Název souboru obsahuje nepovolené znaky.';
  if (bajty && !obsahOdpovidaTypu_(mime, bajty)) return 'Soubor „' + nazev + '“ neodpovídá svému typu (' + typy[mime].toUpperCase() + '). Uložte ho znovu a nahrajte.';
  return null;
}

/** Podpis na začátku souboru („magic bytes“) podle typu. Neznámý typ = bez kontroly. */
function obsahOdpovidaTypu_(mime, bajty) {
  const b = i => bajty.length > i ? bajty[i] & 255 : -1, ascii = (od, t) => t.split('').every((c, j) => b(od + j) === c.charCodeAt(0));
  if (mime === 'application/pdf') { for (let i = 0; i < 1024 && i < bajty.length; i++) if (ascii(i, '%PDF')) return true; return false; } // hlavička smí být do 1 kB
  if (mime === 'image/jpeg') return b(0) === 0xFF && b(1) === 0xD8 && b(2) === 0xFF;
  if (mime === 'image/png') return b(0) === 0x89 && ascii(1, 'PNG');
  if (mime === 'image/webp') return ascii(0, 'RIFF') && ascii(8, 'WEBP');
  if (mime === 'image/heic') return ascii(4, 'ftyp');
  if (/openxmlformats/.test(mime)) return ascii(0, 'PK') && b(2) === 3 && b(3) === 4;
  return true;
}
