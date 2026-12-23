# Spuštění ostrého provozu – kontrolní seznam

Pro: Michal (správce Workspace). Plán: úkoly **L1** (ostrý účet a data), **L3** (přesměrování starých adres), **L4** (schválení VV), **L5** (přepnutí oshpz.cz) a **L6** (starý web jen pro čtení). Jak prostředí fungují: [prostredi.md](prostredi.md).

Od 22. 12. 2026 dělají většinu práce dva skripty. Oba jdou spouštět opakovaně, navážou tam, kde se skončilo, a nic nezdvojí:

| Skript | Kde | Co dělá |
|---|---|---|
| `./nasadit.sh spustit` | počítač (Claude) | zjistí stav a vypíše, co chybí; s `--provest` nahraje a nasadí server, doplní konfiguraci, založí repozitář `web-ostry`, nasadí web, zapne GitHub Pages a HTTPS a zkontroluje DNS |
| menu **OSH data → Ostrý provoz: 1., 2., 3.** | ostrá tabulka (Michal) | doplní Nastavení, založí kalendář, převezme data z testu, spustí časovače a kontrolu prostředí |

Test (test.oshpz.cz) i starý web na oshpz.cz běží celou dobu beze změny.

## 1. Co už je hotové (ověřeno 22. 12. 2026)

- Disk **OSHPZ** (`DISK_DATA_ID`) a na něm tabulka **OSH data** se strukturou a Nastavením v režimu OSTRY. Členové: admin@, michal.kalian@, spojka@.
- Disk **VEŘEJNÉ** (dokumenty orgánů, `DISK_ID` = složka VEŘEJNÉ), disk evidence majetku, tabulka Sbory (Skupiny OSH) i testovací tabulka: spojka@ má potřebná práva.
- Projekt Apps Script ostré tabulky, ID v `apps-script/.clasp.ostry.json`.

Proč dva disky: člen sdíleného disku vidí všechno, co na něm je. Na VEŘEJNÉ je víc lidí a složka je sdílená odkazem, proto tam nesmí tabulka, zálohy, přílohy žádostí ani podklady VV.

## 2. Souběh na novy.oshpz.cz (L1)

1. **(Claude)** `clasp login -u spojka` – pošle odkaz. **Michal** ho otevře na stejném Macu, zvolí **spojka@oshpz.cz** a povolí přístup.
2. **(Claude)** `./nasadit.sh spustit --provest` – nahraje kód, založí nasazení serveru a repozitář `oshpz/web-ostry`. **Hotovo 22. 12. 2026**, server odpovídá v režimu OSTRY.
3. **Hotovo 22. 12. 2026** (server zapsal `data/web.json` i `data/kalendar.ics`). **Michal – token pro data webu:** github.com → Settings → Developer settings → **Fine-grained tokens → Generate new token** → Resource owner **oshpz**, *Only select repositories*: **web-ostry**, *Repository permissions → Contents: Read and write* → Generate → zkopírovat.
4. **Hotovo 22. 12. 2026** (převzato 72 sborů, 67 členů orgánů, 13 uživatelů, 20 akcí, 5 termínů, školení, kvalifikace a jednání VV; dokumenty a příspěvky zatím prázdné). **Michal – ostrá tabulka** (přihlášený jako spojka@, obnovit stránku F5):
   1. **OSH data → Ostrý provoz: 1. připravit** → povolit oprávnění (Pokročilé → Přejít na OSH data → Povolit). Skript se zeptá na `TURNSTILE_SECRET` a `GITHUB_TOKEN`, pokud chybí – uloží je jen do Vlastností skriptu.
   2. Projít list **Převod z testu**. Zaškrtnuté se převezme; u nezaškrtnutých je důvod. Hlavně řádky *Uživatelé* – kdo má mít v ostrém provozu přístup.
   3. **OSH data → Ostrý provoz: 2. převzít zaškrtnuté**. Na konci otevře list **Kontrola prostředí**.
5. **Hotovo 23. 12. 2026.** **Michal – Forpsi:** DNS oshpz.cz → přidat **CNAME**, název `novy`, hodnota `oshpz.github.io`.
6. **Michal – Cloudflare:** Turnstile → widget → **Hostname management** → přidat `oshpz.cz`, `www.oshpz.cz`, `novy.oshpz.cz`.
7. **Michal – alias prispevky@:** admin.google.com → **Adresář → Uživatelé** → admin@ → *Alternativní e-mailové adresy* → odebrat `prispevky`, pak u **spojka@** přidat `prispevky`. V **testovací** tabulce v Nastavení vymazat `PRISPEVKY_EMAIL`.
8. **Hotovo 23. 12. 2026.** **(Claude)** `./nasadit.sh spustit --provest` znovu – nasadí web a zapne HTTPS. Když GitHub certifikát nezačne vystavovat (`https_certificate` je prázdné, protože doména byla zadaná dřív než DNS), doménu v nastavení Pages odebrat a znovu zadat – certifikát pak byl do minuty.
9. **Michal:** ostrá tabulka → **Kontrola prostředí**. Pak vyzkoušet https://novy.oshpz.cz: web bez proužku „Testovací verze“, přihlášení kódem, portál sboru, správa okresu, příspěvek na prispevky@.
10. V Nastavení zkontrolovat částky `PRISPEVEK_*` a `ODVOD_*` (1. krok vypíše rozdíly proti testu) a v listu Uživatelé role podle usnesení VV (**Kontrola rolí**).

**Vyhledávače a odkazy při souběhu:** novy.oshpz.cz má `noindex`. Po přepnutí domény jeho adresy přestanou platit a uživatelé se přihlásí znovu, proto na něj neposílat sborům odkazy, přihlášky ani odběr kalendáře – jen zkoušet.

**Pošta při souběhu:** `POSTA_ZADRZET` = ANO. Oznámení, připomínky a upozornění jdou místo sborů na spravci@ s předmětem `[SOUBĚH → …]`. Přihlašovací kódy a pošta VV a školení (`VV_POSTA_PRIMO`, `SKOLENI_POSTA_PRIMO`) chodí skutečným lidem.

**Dokumenty orgánů:** první kontrola Disku zapíše všechny soubory ze složek orgánů jako „ke schválení“ (přes 100). Na web nic nepustí, dokud je někdo neschválí. Hromadně: list Dokumenty → označit řádky → **Dokumenty: zveřejnit označené**. Nejdřív projít, co ve složkách je – nesmí se zveřejnit tabulky odpovědí formulářů a jiné osobní údaje.

## 3. Co se z testu převádí

| List | Převod |
| --- | --- |
| Sbory, Kontakty sborů, Členové orgánů, Nabídka majetku, Druhy kvalifikací, Otázky testů | celé |
| Uživatelé, Akce, Termíny, VV – Jednání | po řádcích – vybírá se v listu Převod z testu; proběhlé akce, testy a rozpracované soutěže nejsou zaškrtnuté |
| Školení, Účastníci školení, Pokusy testů, Kvalifikace | k převzatým akcím (kurz vedoucích mládeže 15. 11. 2026 je skutečný) |
| VV – Body, Hlasy, Podklady, Připomínky | k převzatým jednáním; soubory se zkopírují na disk OSHPZ |
| Dokumenty | ne – ostrý skript si soubory z disku VEŘEJNÉ najde sám |
| Příspěvky | ne – import z Joomly (`importJoomla`, B15) |
| Žádosti, Rezervace, Změny sborů, Soutěže, Členské přihlášky, Přestupy, Lidé sborů | ne – testovací. Údaje přihlášek na Můj disk admin@ po skončení testu smazat |
| Nastavení | jen chybějící ID společná pro obě prostředí |

Převzaté akce mají vyplněné *Oznámeno*, takže se sborům neoznámí znovu. Kdo změní data v testu před přepnutím, spustí kroky 1 a 2 znovu: nové řádky se přidají, u změněných se skript zeptá zaškrtnutím.

**Import aktualit z Joomly:** složku `migrace/` (JOOMLA_SLOZKA) sdílet z admin@ se spojka@ (Čtenář), pak v editoru spustit `importJoomla`. Starý web mezitím přibývá, proto před importem **(Claude)** zopakuje přípravu dat.

## 4. Přepnutí oshpz.cz na nový web (L4 → L5)

**Kdy:**
- po schválení VV (L4);
- po aspoň týdnu bezchybného souběhu na novy.oshpz.cz;
- s hotovým přesměrováním starých adres (L3);
- ve všední den dopoledne, ne před akcí okresu.

**Den předem:**
1. Forpsi → DNS oshpz.cz → **zapsat si (vyfotit) současné záznamy** `@` (A, případně AAAA) a `www`. To je cesta zpět.
2. TTL záznamů `@` a `www` snížit na **300** s, aby se změna i návrat projevily rychle.
3. Starý web na archivní adrese, třeba `archiv.oshpz.cz`: u Forpsi přidat alias hostingu a v Joomle (`configuration.php`, `$live_site`) adresu, je-li vyplněná. Odkaz „původní web“ v `index.html` pak **(Claude)** přesměruje na archiv.

**Přepnutí:**
1. **Michal:** ostrá tabulka → znovu **Ostrý provoz: 1.** a **2.** (převezme, co mezitím přibylo v testu).
2. **(Claude)** `./nasadit.sh spustit --domena oshpz.cz` – vypíše současné DNS záznamy a co se změní. Pak totéž s `--provest`: nasadí web s adresou oshpz.cz. Od té chvíle novy.oshpz.cz přestane fungovat (GitHub Pages obslouží jen jednu doménu), proto hned navázat krokem 3.
3. **Michal – Forpsi DNS** podle výpisu:
   - záznam `@` typu **A** nahradit čtyřmi: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`;
   - **AAAA**: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`;
   - `www` jako **CNAME** `oshpz.github.io.`;
   - záznamy MX a TXT (pošta) neměnit.
4. **(Claude)** `./nasadit.sh spustit --domena oshpz.cz --provest` znovu – vynutí HTTPS (certifikát může trvat hodinu) a přesměruje skript skupin a kontaktů (`skupiny-script/Kontakty.gs`: `OSH_DATA_ID`, `ARES_URL`) z testovací tabulky na ostrou.
5. **Michal:** ostrá tabulka → **Ostrý provoz: 3. přepnout na oshpz.cz** – změní `WEB_URL`, opraví odkazy příspěvků a pustí poštu skutečným sborům.

**Návrat zpět (kdyby něco nešlo):** vrátit v DNS záznamy z kroku „Den předem“ 1. Díky TTL 300 se projeví do několika minut a běží zase starý web. Nový web pak znovu na dočasnou adresu: `./nasadit.sh spustit --provest` (doména novy.oshpz.cz).

## 5. Přesměrování starých adres (L3, navazuje na B15)

GitHub Pages neumí přesměrování na serveru. Staré adresy `oshpz.cz/index.php/…` proto zachytí stránka **404.html** v ostrém webu a přesměruje je skriptem:
- **článek** převedený v B15 → `?clanek=<adresa>` (adresa z původní URL);
- **sekce** (orgány, sbory, kalendář, mládež…) → odpovídající stránka nového webu;
- **ostatní** → úvod s odkazem na archiv starého webu.

Základní `404.html` (česká stránka „nenašli jsme“ s rozcestníkem, bez skriptu) je v repozitáři od 28. 11. 2026. **(Claude)** do ní v rámci L3 doplní přesměrování a tabulku nejnavštěvovanějších adres (stránka pak bude potřebovat skript – upravit její CSP). Seznam adres dodá okres z hostingu Forpsi (statistiky přístupů) nebo z Google Search Console. Musí být hotové před kapitolou 4.

### Odkazy na starý web v novém webu
Před přepnutím domény projít `grep -n "www.oshpz.cz" index.html`:
- **Dokumenty → Směrnice** (`dokumenty` v `renderVals`) vede na `www.oshpz.cz/index.php/smernice` – po přepnutí přestane existovat. **(okres)** určí, kam má vést (složka na sdíleném disku VEŘEJNÉ, nebo stránka dokumentů orgánu); **(Claude)** odkaz přepíše.
- „Starší zprávy najdete na původním webu“ – po importu aktualit (B15) text zmizí sám (`prBezArchivu`); jinak nahradit adresou archivu starého webu.
- Vestavěné ukázkové zprávy s adresami starého webu se v ostrém provozu nezobrazují.

Vyhledávače: `robots.txt` a `sitemap.xml` vytváří `./nasadit.sh ostry` sám (v TESTu `robots.txt` zakazuje vše).

## 6. Po spuštění (L6)

- Po měsíci provozu: Joomla jen pro čtení (zrušit účty redaktorů), archiv ponechat.
- Testovací prostředí dál slouží k vývoji. Nové verze jdou nejdřív `./nasadit.sh test`, po ověření `./nasadit.sh ostry` a `./nasadit.sh server ostry`.
