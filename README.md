# Meteostanice Padařovice

Web s měřeními meteostanice v Padařovicích: aktuální hodnoty, grafy, dlouhodobý vývoj, statistiky, rekordy a historie.

**Živá verze:** [tomaskrupicka.cz/meteostanice-padarovice](https://tomaskrupicka.cz/meteostanice-padarovice/)

## Jak to funguje (od 2026-11, Cloudflare)

- **Worker `tomaskrupicka-meteo`** (`worker/index.js`, nastavení `wrangler.jsonc`):
  - časovač každou minutu stáhne aktuální hodnoty z Ecowitt API a uloží je do D1 (`worker/sber.js`), každých 10 minut přepočítá denní souhrny,
  - stránky pod `/meteostanice-padarovice/` skládá z D1 (`worker/stranky/*.js`, port původních PHP šablon; adresy fragmentů `scripts/tabs/*.php` a `scripts/ajax/aktualne.php` zůstaly kvůli JavaScriptu na stránce),
  - statické soubory (styly, obrázky) jsou v `public/` a jdou mimo Worker.
- **Databáze D1 `meteostanice`**: `mereni` (minutová měření, stejné sloupce jako dřívější MySQL tabulka `history_cron_padarovice`, data od 2024-11-13) a `dny` (denní souhrny pro rekordy, statistiky a dlouhodobé grafy). Schéma v `migrations/`.
- **Texty** v `worker/lang.js` (cz, en), klimatické normály v `worker/normaly.js`, sdílené funkce v `worker/lib.js`.
- Jazyky cz/en a teplota °C/°F (parametry `ja`, `je`). Vítr v km/h, tlak v hPa.
- **Secrets a proměnné** (jen v Cloudflare, ne v repu): `ECOWITT_APPLICATION_KEY`, `ECOWITT_API_KEY`, `ECOWITT_MAC`, `IPGEO_API_KEY`, `METEO_LAT`, `METEO_LON`.

## Vývoj

- Lokální vykreslení stránky proti ostré D1 (přes REST API, potřebuje `CLOUDFLARE_API_TOKEN` a `CLOUDFLARE_ACCOUNT_ID`):
  `node tools/render.mjs '/meteostanice-padarovice/scripts/tabs/rekordy.php?ja=cz&je=C'`
- Nasazení: `npx wrangler deploy` (zatím ručně). Migrace D1: `npx wrangler d1 migrations apply meteostanice --remote`.
- Pozor na denní limit čtení D1 zdarma (5 mil. řádků): stránky čtou hlavně tabulku `dny` a mají mezipaměť. Při testování nečíst opakovaně celou tabulku `mereni`.

Původní PHP verze (MySQL, WEDOS, cron `dbinsert.php`) je v historii gitu. Autorství: Tomáš Krupička, Michal Ševčík; původní koncept [multi.tricker.cz](http://multi.tricker.cz).
