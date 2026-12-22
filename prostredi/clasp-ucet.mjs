// Účet clasp podle e-mailu, ne podle jména uloženého přihlášení. Nasazená webová aplikace běží pod tím, kdo ji nasadil – pod jiným účtem
// server přestane odpovídat („Přístup zamítnut“; stalo se 22. 12. 2026, když se dvě přihlášení prohodila).
import { spawnSync } from 'node:child_process';

export const UCTY = { test: ['admin@oshpz.cz'], ostry: ['spojka@oshpz.cz', 'aplikace@oshpz.cz'] }; // aplikace@ = dřívější název a dnes alias spojka@

/** Vrátí { args: přepínače pro clasp, email } přihlášení, které patří k prostředí, nebo { args: null, prihlaseni: [e-maily] }. */
export function najdiUcet(prostredi, cwd) {
  const prihlaseni = [];
  for (const args of [[], ['-u', 'spojka']]) {
    const r = spawnSync('clasp', [...args, '--json', 'show-authorized-user'], { cwd, encoding: 'utf8' });
    const email = (/"email":\s*"([^"]+)"/.exec(String(r.stdout || '')) || [])[1];
    if (email && UCTY[prostredi].includes(email.toLowerCase())) return { args, email };
    if (email) prihlaseni.push(email);
  }
  return { args: null, prihlaseni };
}
