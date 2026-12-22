#!/usr/bin/env bash
# Nasazení webu, aplikace a serveru do prostředí TEST nebo OSTRY (L0). Podrobně: docs/prostredi.md
#
#   ./nasadit.sh test                         web + aplikace na test.oshpz.cz (tento repozitář, větev main)
#   ./nasadit.sh ostry [--cname novy.oshpz.cz] [--cil ../web-ostry]
#                                             sestavení do repozitáře oshpz/web-ostry (doména podle webUrl v prostredi/ostry.config.js)
#   ./nasadit.sh ostry --nanecisto [složka]   jen sestaví do složky a zkontroluje, nic necommituje
#   ./nasadit.sh server test|ostry            Apps Script: clasp push + nové nasazení verze (URL se nemění)
#   ./nasadit.sh spustit [--domena novy.oshpz.cz|oshpz.cz]
#                                             ostrý provoz: co je hotové a co chybí (nic nemění)
#   ./nasadit.sh spustit --provest […]        … a rovnou udělá vše, co jde z počítače (docs/spusteni-ostre.md)
#
# Odmítne nasadit, když jsou v repozitáři necommitnuté změny nebo když konfigurace obsahuje DOPLNIT.
set -euo pipefail
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Chybí Node.js (https://nodejs.org) – potřebuje ho sestavení." >&2; exit 1; }
exec node prostredi/nasadit.mjs "$@"
