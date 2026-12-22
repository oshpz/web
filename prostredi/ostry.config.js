/* Prostředí OSTRÝ PROVOZ (oshpz.cz). Z tohoto souboru vytvoří nasadit.sh ostry soubor config.js v repozitáři oshpz/web-ostry.
   Hodnoty doplňuje ./nasadit.sh spustit --provest; dokud některá chybí, ostrý web nejde nasadit. Postup: docs/spusteni-ostre.md.
   Hodnoty jsou veřejné – tajné klíče (TURNSTILE_SECRET, GITHUB_TOKEN) patří do Vlastností skriptu, nikdy sem. */
window.OSH_CONFIG = Object.freeze({
  prostredi: 'OSTRY',
  apiUrl: 'https://script.google.com/macros/s/AKfycbwhtujGbGfQ1wkJw3bdRV17jNpmsMsyXKWgPbCLcM9dfb4IaYfzK_zn_jljhI-rqFyV/exec',
  turnstileSitekey: '0x4AAAAAAFQXzTDrG7tWfz7m',
  webUrl: 'https://novy.oshpz.cz',
  aplikaceUrl: 'https://novy.oshpz.cz/Aplikace%20OSH.dc.html',
  kalendarId: '',
  dataUrl: 'data/web.json'
});
