// Spuštění ostrého provozu jedním příkazem (L1, L5): ./nasadit.sh spustit [--provest] [--domena novy.oshpz.cz|oshpz.cz]
// Zjistí skutečný stav (clasp, Apps Script, GitHub, DNS, web), udělá, co jde udělat z počítače, a vypíše, co zbývá ručně. Jde spouštět opakovaně.
// Bez --provest nic nemění. Protějšek v tabulce (nastavení, data, časovače): apps-script/SpusteniOstre.gs. Postup: docs/spusteni-ostre.md.
import { execFileSync, spawnSync } from 'node:child_process';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import { najdiUcet } from './clasp-ucet.mjs';

const REPO = 'oshpz/web-ostry', OSTRA_DOMENA = 'oshpz.cz';
const PAGES_A = ['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153'];

/** Úprava ostry.config.js: jen zadané klíče, zbytek souboru (komentáře) zůstane. */
export function upravKonfig(text, hodnoty) {
  return Object.entries(hodnoty).reduce((t, [k, v]) => {
    const re = new RegExp('(^\\s*' + k + ":\\s*')[^']*(')", 'm');
    if (!re.test(t)) throw new Error('V ostry.config.js chybí klíč ' + k + '.');
    return t.replace(re, (m, a, z) => a + v + z);
  }, text);
}

/** Ze seznamu nasazení (clasp --json list-deployments) nejnovější webová aplikace – ne @HEAD, který má každý projekt. */
export function vyberNasazeni(seznam) {
  return seznam.filter(d => d.versionNumber).sort((a, b) => b.versionNumber - a.versionNumber)[0] || null;
}

export async function spustit(o, KOREN) {
  const provest = !!o.provest, domena = o.domena || 'novy.oshpz.cz';
  if (!['novy.oshpz.cz', OSTRA_DOMENA].includes(domena)) throw new Error('--domena může být novy.oshpz.cz (souběh), nebo oshpz.cz (přepnutí).');
  const soubory = { clasp: path.join(KOREN, 'apps-script/.clasp.ostry.json'), konfig: path.join(KOREN, 'prostredi/ostry.config.js'), kontakty: path.join(KOREN, 'skupiny-script/Kontakty.gs') };
  const klon = path.resolve(KOREN, o.cil || '../web-ostry');
  const vysledky = [], rucne = [];
  const zapis = (stav, co, detail) => { vysledky.push(stav); console.log(stav.padEnd(8) + co + (detail ? ' – ' + detail : '')); };
  const potrebaRucne = (co, postup) => { rucne.push([co, postup]); zapis('RUČNĚ', co); };
  const cti = (cmd, args, cwd = KOREN) => { const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' }); return { ok: r.status === 0, out: String(r.stdout || '').trim(), err: String(r.stderr || (r.error && r.error.message) || '').trim() }; };
  const delej = (cmd, args, cwd = KOREN) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
  const json = t => { try { return JSON.parse(String(t).slice(Math.max(0, String(t).search(/[[{]/)))); } catch (e) { return null; } }; // clasp umí před JSON vypsat hlášku
  const git = (...a) => cti('git', a), claspCfg = () => JSON.parse(fs.readFileSync(soubory.clasp, 'utf8'));
  const konec = () => {
    if (rucne.length) { console.log('\nZbývá udělat ručně:'); rucne.forEach(([co, p], i) => console.log('\n' + (i + 1) + '. ' + co + '\n' + p.map(x => '   • ' + x).join('\n'))); }
    const ceka = vysledky.filter(s => s === 'UDĚLÁM').length;
    console.log('\n' + (ceka ? 'Nic se nezměnilo. Provést: ./nasadit.sh spustit --provest' + (domena === OSTRA_DOMENA ? ' --domena ' + domena : '') : rucne.length ? 'Po ručních krocích spusťte stejný příkaz znovu – naváže tam, kde skončil.' : 'Počítačová část je hotová. Poslední slovo má Kontrola prostředí v ostré tabulce.'));
  };

  console.log('Ostrý provoz na ' + domena + (provest ? '' : ' – jen kontrola, nic se nemění') + '\n');

  // 1) repozitář – rozpracované změny by se dostaly do nasazení; vlastní soubory spuštění si skript commitne sám
  const vlastni = ['apps-script/.clasp.ostry.json', 'prostredi/ostry.config.js'];
  const zmeny = cti('git', ['status', '--porcelain', '-z']).out.split('\0').filter(Boolean).map(x => x.replace(/^.{1,2} /, '')).filter(f => !vlastni.includes(f));
  if (zmeny.length) { zapis('CHYBA', 'Repozitář', 'necommitnuté změny: ' + zmeny.join(', ')); if (provest) return konec(); } else zapis('OK', 'Repozitář', 'bez rozpracovaných změn');
  const commit = zprava => {
    delej('git', ['add', '--', ...vlastni]);
    if (git('diff', '--cached', '--quiet').ok) return;
    delej('git', ['commit', '-q', '-m', zprava]); delej('git', ['pull', '--rebase', '-q']); delej('git', ['push', '-q']);
  };

  // 2) Apps Script pod účtem spojka@ – pod jiným účtem by aplikace běžela a posílala poštu za něj
  if (!fs.existsSync(soubory.clasp)) { zapis('CHYBA', 'apps-script/.clasp.ostry.json', 'chybí – zkopírujte .clasp.ostry.json.example a doplňte ID skriptu'); return konec(); }
  let ucet = najdiUcet('ostry', KOREN);
  if (!ucet.args && provest && process.stdout.isTTY) { console.log('Přihlášení vypršelo – v prohlížeči zvolte účet spojka@oshpz.cz.'); spawnSync('clasp', ['login', '-u', 'spojka'], { cwd: path.join(KOREN, 'apps-script'), stdio: 'inherit' }); ucet = najdiUcet('ostry', KOREN); }
  let nasazeni = '';
  if (!ucet.args) {
    potrebaRucne('Přihlášení clasp jako spojka@' + (ucet.prihlaseni.length ? ' (teď je přihlášeno: ' + ucet.prihlaseni.join(', ') + ')' : ''), ['V Terminálu ve složce apps-script/: clasp login -u spojka', 'V prohlížeči zvolit spojka@oshpz.cz a povolit přístup.']);
  } else {
    zapis('OK', 'Účet Apps Script', ucet.email);
    const c = claspCfg(), r = cti('clasp', [...ucet.args, '-P', soubory.clasp, '--json', 'list-deployments'], path.join(KOREN, 'apps-script'));
    if (!r.ok) { zapis('CHYBA', 'Projekt Apps Script', (r.err || r.out).slice(0, 200)); return konec(); }
    const seznam = json(r.out) || [];
    if (/DOPLNIT/.test(c.deploymentId || 'DOPLNIT')) {
      const uz = vyberNasazeni(seznam);
      if (uz && provest) { c.deploymentId = uz.deploymentId; fs.writeFileSync(soubory.clasp, JSON.stringify(c, null, 2) + '\n'); }
      if (uz) zapis(provest ? 'HOTOVO' : 'UDĚLÁM', 'Nasazení serveru', 'v projektu už je @' + uz.versionNumber + ' – jen se zapíše jeho ID');
      else if (!provest) zapis('UDĚLÁM', 'Nasazení serveru', 'nahraje kód a založí webovou aplikaci');
    }
    const id = claspCfg().deploymentId || '', nas = seznam.find(d => d.deploymentId === id), hash = ((nas && nas.description) || '').split(' ')[0];
    const aktualni = /^[0-9a-f]{7,}$/.test(hash) && git('diff', '--quiet', hash, 'HEAD', '--', 'apps-script/*.gs', 'apps-script/appsscript.json').ok;
    if (aktualni) zapis('OK', 'Kód serveru', 'nasazená verze @' + nas.versionNumber + ' odpovídá repozitáři');
    else if (provest) {
      commit('Ostrý provoz: projekt Apps Script');
      delej(process.execPath, [path.join(KOREN, 'prostredi/nasadit.mjs'), 'server', 'ostry', '--zalozit']);
      zapis('HOTOVO', 'Kód serveru', 'nahráno a nasazeno');
    } else if (nas) zapis('UDĚLÁM', 'Kód serveru', 'nahraje aktuální verzi');
    if (!/DOPLNIT/.test(claspCfg().deploymentId || 'DOPLNIT')) nasazeni = claspCfg().deploymentId;
  }

  // 3) odpovídá server v ostrém režimu? Než někdo v tabulce poprvé povolí oprávnění, vrací /exec přihlašovací stránku Googlu
  let ping = null;
  if (nasazeni) {
    try { ping = json(await (await fetch('https://script.google.com/macros/s/' + nasazeni + '/exec?co=ping')).text()); } catch (e) {}
    if (ping && ping.rezim === 'OSTRY') zapis('OK', 'Server odpovídá', 'režim OSTRY');
    else potrebaRucne('Server ještě neodpovídá v ostrém režimu' + (ping ? ' (vrátil: ' + (ping.rezim || ping.chyba) + ')' : ''), ['Jako spojka@ otevřít ostrou tabulku OSH data, obnovit stránku (F5).', 'Menu OSH data → Ostrý provoz: 1. připravit → povolit oprávnění.', 'Zkontrolovat list „Převod z testu“ → menu Ostrý provoz: 2. převzít zaškrtnuté.']);
  }

  // 4) konfigurace webu
  const web = 'https://' + domena, puvodni = fs.readFileSync(soubory.konfig, 'utf8'), hodnoty = { webUrl: web, aplikaceUrl: web + '/Aplikace%20OSH.dc.html', kalendarId: '' };
  if (nasazeni) hodnoty.apiUrl = 'https://script.google.com/macros/s/' + nasazeni + '/exec';
  if (ping && ping.turnstile) hodnoty.turnstileSitekey = ping.turnstile;
  const novy = upravKonfig(puvodni, hodnoty), uplna = !/: '[^']*DOPLNIT/.test(novy);
  if (novy === puvodni) zapis('OK', 'Konfigurace webu', web);
  else if (provest) { fs.writeFileSync(soubory.konfig, novy); commit('Ostrý provoz: konfigurace webu pro ' + domena); zapis('HOTOVO', 'Konfigurace webu', web + (uplna ? '' : ' (zbytek po rozběhnutí serveru)')); }
  else zapis('UDĚLÁM', 'Konfigurace webu', web);

  // 5) repozitář ostrého webu a jeho klon
  const gh = cti('gh', ['auth', 'status']).ok;
  if (!gh) potrebaRucne('Přihlášení GitHub CLI', ['V Terminálu: gh auth login (účet se správou organizace oshpz).']);
  let repo = gh && cti('gh', ['api', 'repos/' + REPO, '--jq', '.full_name']).ok;
  if (gh && !repo) {
    if (provest) { delej('gh', ['repo', 'create', REPO, '--public', '--add-readme', '--description', 'Web OSH Praha-západ – ostrý provoz (jen sestavení z oshpz/web)']); repo = true; zapis('HOTOVO', 'Repozitář ' + REPO, 'založen'); }
    else zapis('UDĚLÁM', 'Repozitář ' + REPO, 'založí veřejný repozitář');
  } else if (repo) zapis('OK', 'Repozitář ' + REPO);
  if (repo && !fs.existsSync(path.join(klon, '.git'))) { if (provest) { delej('git', ['clone', '-q', 'https://github.com/' + REPO + '.git', klon]); zapis('HOTOVO', 'Klon', klon); } else zapis('UDĚLÁM', 'Klon', klon); }

  // 6) nasazení webu – až když server odpovídá, jinak by web hlásil výpadek
  if (!uplna || !ping || ping.rezim !== 'OSTRY') zapis('ČEKÁ', 'Nasazení webu', 'až poběží server');
  else if (provest && repo) { commit('Ostrý provoz: projekt Apps Script a konfigurace'); delej(process.execPath, [path.join(KOREN, 'prostredi/nasadit.mjs'), 'ostry', '--cname', domena, '--cil', klon]); zapis('HOTOVO', 'Nasazení webu', web); }
  else zapis('UDĚLÁM', 'Nasazení webu', web);

  // 7) DNS
  const zaznam = async (typ, d) => { try { return await dns.resolve(d, typ); } catch (e) { return []; } };
  let dnsOk;
  if (domena === OSTRA_DOMENA) {
    const a = await zaznam('A', domena), www = await zaznam('CNAME', 'www.' + domena);
    dnsOk = a.length > 0 && a.every(x => PAGES_A.includes(x)) && www.some(x => /^oshpz\.github\.io\.?$/i.test(x));
    if (!dnsOk) potrebaRucne('DNS u Forpsi: přepnout ' + domena, ['Opsat si současné záznamy (cesta zpět): @ A = ' + (a.join(', ') || 'žádný') + ', www = ' + (www.join(', ') || (await zaznam('A', 'www.' + domena)).join(', ') || 'žádný') + '.', 'Záznam @ typu A nahradit čtyřmi: ' + PAGES_A.join(', ') + '.', 'Záznam www: CNAME → oshpz.github.io.', 'Záznamy MX a TXT (pošta) neměnit.']);
  } else {
    dnsOk = (await zaznam('CNAME', domena)).some(x => /^oshpz\.github\.io\.?$/i.test(x));
    if (!dnsOk) potrebaRucne('DNS u Forpsi: přidat ' + domena, ['Administrace domény oshpz.cz → DNS záznamy → Přidat.', 'Typ CNAME, název novy, hodnota oshpz.github.io.']);
  }
  if (dnsOk) zapis('OK', 'DNS', domena + ' vede na GitHub Pages');

  // 8) GitHub Pages a HTTPS
  if (repo) {
    const stav = () => json(cti('gh', ['api', 'repos/' + REPO + '/pages']).out);
    let p = stav(); if (p && !p.source) p = null;
    if (!p && fs.existsSync(path.join(klon, 'index.html'))) {
      if (provest) { delej('gh', ['api', '-X', 'POST', 'repos/' + REPO + '/pages', '-f', 'source[branch]=main', '-f', 'source[path]=/', '--silent']); p = stav(); zapis('HOTOVO', 'GitHub Pages', 'zapnuto'); } else zapis('UDĚLÁM', 'GitHub Pages', 'zapne z větve main');
    } else if (!p) zapis('ČEKÁ', 'GitHub Pages', 'po prvním nasazení webu');
    else zapis('OK', 'GitHub Pages', p.cname || 'bez domény');
    if (p && dnsOk && !p.https_enforced) {
      if (!p.https_certificate || p.https_certificate.state !== 'approved') zapis('ČEKÁ', 'HTTPS', 'GitHub vystavuje certifikát (do hodiny) – pak příkaz zopakujte');
      else if (provest) { delej('gh', ['api', '-X', 'PUT', 'repos/' + REPO + '/pages', '-F', 'https_enforced=true', '--silent']); zapis('HOTOVO', 'HTTPS', 'vynuceno'); } else zapis('UDĚLÁM', 'HTTPS', 'vynutí');
    } else if (p && p.https_enforced) zapis('OK', 'HTTPS', 'vynuceno');
  } else if (gh) zapis('ČEKÁ', 'GitHub Pages', 'po založení repozitáře');

  // 9) přepnutí: skript skupin a kontaktů musí psát do ostré tabulky, jinak by změny kontaktů končily v testu
  if (domena === OSTRA_DOMENA) {
    const spravce = najdiUcet('test', KOREN), tab = claspCfg().tabulkaId, t = fs.readFileSync(soubory.kontakty, 'utf8');
    if (!tab) zapis('CHYBA', 'Skript skupin', 'v .clasp.ostry.json chybí tabulkaId (ID ostré tabulky)');
    else {
      const n = t.replace(/(OSH_DATA_ID: ')[^']*('.*)/, (m, a, z) => a + tab + z.replace('OSH data TEST', 'OSH data')).replace(/(ARES_URL: 'https:\/\/)[^/]*/, (m, a) => a + domena);
      if (n === t) zapis('OK', 'Skript skupin', 'píše do ostré tabulky');
      else if (!provest) zapis('UDĚLÁM', 'Skript skupin', 'přesměruje na ostrou tabulku (účet admin@)');
      else if (!dnsOk) zapis('ČEKÁ', 'Skript skupin', 'po přepnutí DNS');
      else if (!spravce.args) potrebaRucne('Přihlášení clasp jako admin@ (skript skupin)', ['V Terminálu ve složce apps-script/: clasp login', 'V prohlížeči zvolit admin@oshpz.cz a povolit přístup.']);
      else { fs.writeFileSync(soubory.kontakty, n); vlastni.push('skupiny-script/Kontakty.gs'); commit('Ostrý provoz: skript skupin a kontaktů pracuje s ostrou tabulkou'); delej('clasp', [...spravce.args, 'push', '-f'], path.join(KOREN, 'skupiny-script')); zapis('HOTOVO', 'Skript skupin'); }
    }
  }

  // 10) výsledek pohledem návštěvníka
  if (dnsOk) {
    let t = ''; try { const r = await fetch(web + '/config.js', { cache: 'no-store' }); if (r.ok) t = await r.text(); } catch (e) {}
    if (/prostredi: 'OSTRY'/.test(t) && nasazeni && t.includes(nasazeni)) zapis('OK', 'Web běží', web); else zapis('ČEKÁ', 'Web ' + web, 'zatím nevrací ostrou konfiguraci (Pages 1–2 min, certifikát do hodiny)');
  }
  if (domena === OSTRA_DOMENA && dnsOk) potrebaRucne('Dokončit přepnutí v ostré tabulce', ['Menu OSH data → Ostrý provoz: 3. přepnout na oshpz.cz (adresa webu, odkazy, pošta skutečným sborům).']);
  konec();
}
