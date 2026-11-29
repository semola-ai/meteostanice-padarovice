// Port scripts/head.php (+ scripts/info_a_astro.php a scripts/rekordy.php): tři sloupce nad záložkami
// – aktuální hodnoty (ajax-aktualne), info o stanici s astronomií (ipgeolocation.io) a absolutní rekordy.
import {
  e, phpNum, numberFormat, formatDnu0, jednotkaTeploty, jednotkaVitr, jednotkaTlak,
  barvaRameckuTeploty, barvaRameckuTlak, barvaRameckuVitr, barvaRameckuVlhkost, barvaRameckuSrazky,
} from '../lib.js';
import { render as renderAktualne, souradnice, nactiJson } from './ajax-aktualne.js';

// ---------- info_a_astro.php

// Astronomie z ipgeolocation.io (v mezipaměti 6 hodin, klíč obsahuje datum, ať se po půlnoci načte nový den).
// Bez klíče nebo při chybě null → výpis jako v PHP při neúspěchu API.
async function nactiAstro(ctx) {
  const apiKey = ctx.env?.IPGEO_API_KEY;
  if (!apiKey) return null;
  const { lat, lon } = souradnice(ctx.env);
  const q = new URLSearchParams({ apiKey, lat, long: lon }).toString().replace(/\+/g, '%20');
  // PHP (get_geolocation) nekontroluje HTTP kód: chybová odpověď API se dekóduje a hodnoty zůstanou prázdné
  const data = await nactiJson(`https://api.ipgeolocation.io/astronomy?${q}`, {
    klic: `${ctx.url.origin}${ctx.base}/__cache/ipgeo-astronomy?d=${ctx.now.ymd}&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`,
    ttl: 6 * 3600,
    ok: (d) => d && typeof d === 'object' && d.sunrise,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    jenHttpOk: false,
  });
  return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
}

const jeCislo = (v) => v !== '' && v !== null && /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/.test(String(v));

function infoAAstro(ctx, astro) {
  const { lang } = ctx;
  const val = (k) => (astro && astro[k] !== undefined && astro[k] !== null ? String(astro[k]) : '');
  const fmtKM = (m) => (jeCislo(m) ? `${numberFormat(Math.round(Number(m) / 1000), 0, ',', ' ')} tis. km` : '—');
  const fmtLen = (s) => {
    if (!s) return '—';
    const p = s.split(':');
    if (p.length >= 2) return `${String(parseInt(p[0], 10) || 0).padStart(2, '0')}:${String(parseInt(p[1], 10) || 0).padStart(2, '0')}`;
    return s;
  };
  // "Waning Crescent" → "WANING_CRESCENT"; prázdná fáze → NEW_MOON (tak to dělalo PHP)
  const moonKey = (f) => (f ? f.replace(/ /g, '_').toUpperCase() : 'NEW_MOON');

  // počet dní od začátku měření (13. 11. 2024)
  const [y, mo, d] = ctx.now.ymd.split('-').map(Number);
  const dobaMereniDni = Math.round((Date.UTC(y, mo - 1, d) - Date.UTC(2024, 10, 13)) / 86400000);

  const osvitRaw = val('moon_illumination_percentage');
  const osvitMesice = jeCislo(osvitRaw)
    ? `<div class='tooltip'>${phpNum(Number(osvitRaw))} %<span class='tooltiptext siroky'>${e(lang.osvitmesice_co)}<ul>`
      + `<li>${e(lang.osvitmesice_dorusta)}</li><li>${e(lang.osvitmesice_couva)}</li><li>${e(lang.osvitmesice_meze)}</li>`
      + '</ul></span></div>'
    : '—';
  const faze = val('moon_phase');

  return `<table class='tabulkaVHlavicce'>
  <tr class='radek zelenyRadek'>
    <td colspan='2'>${lang.info}</td>
  </tr>
  <tr>
    <td align='right'>${lang.typstanice}:</td>
    <td>GoGEN ME 3900</td>
  </tr>
  <tr>
    <td align='right'>${lang.umisteni}:</td>
    <td>${lang.pilinkov}</td>
  </tr>
  <tr>
    <td align='right'>${lang.nadmvyska}:</td>
    <td>300 m n.m.</td>
  </tr>
  <tr>
    <td align='right'>${lang.merenood}:</td>
    <td>13. 11. 2024 (${dobaMereniDni} ${lang.dni})</td>
  </tr>

  <tr class='radek zelenyRadekStredovy'>
    <td colspan='2'>${lang.astronomie}</td>
  </tr>
  <tr>
    <td align='right'>${lang.vychodslunce}:</td>
    <td>${val('sunrise') || '—'}</td>
  </tr>
  <tr>
    <td align='right'>${lang.zapadslunce}:</td>
    <td>${val('sunset') || '—'}</td>
  </tr>
  <tr>
    <td align='right'>${lang.delkadne}:</td>
    <td>${fmtLen(val('day_length'))}</td>
  </tr>
  <tr>
    <td align='right'>${lang.slunecnipoledne}:</td>
    <td>${val('solar_noon') || '—'}</td>
  </tr>
  <tr>
    <td align='right'>${lang.vzdalenostslunce}:</td>
    <td><div class='tooltip'>${fmtKM(val('sun_distance'))}<span class='tooltiptext'>${lang.strednivzdalenostslunce}</span></div></td>
  </tr>
  <tr>
    <td align='right'>${lang.osvitmesice}:</td>
    <td>${osvitMesice}</td>
  </tr>
  <tr>
    <td align='right'>${lang.fazemesice}:</td>
    <td>${lang[moonKey(faze)] ?? (faze || '—')}</td>
  </tr>
  <tr>
    <td align='right'>${lang.vychodmesice}:</td>
    <td>${val('moonrise') || '—'}</td>
  </tr>
  <tr>
    <td align='right'>${lang.zapadmesice}:</td>
    <td>${val('moonset') || '—'}</td>
  </tr>
  <tr>
    <td align='right'>${lang.vzdalenostmesice}:</td>
    <td><div class='tooltip'>${fmtKM(val('moon_distance'))}<span class='tooltiptext'>${lang.strednivzdalenostmesice}</span></div></td>
  </tr>
</table>`;
}

// ---------- rekordy.php

// [klíč, sloupec, směr]; tie-break date_time ASC = první výskyt hodnoty (kvůli přetečení srážek přes půlnoc).
// Každý dotaz jde po indexu (sloupec, date_time) a čte jen pár řádků.
const EXTREMY = [
  ['maxteplota', 'temperature', 'DESC'],
  ['minteplota', 'temperature', 'ASC'],
  ['maxpocteplota', 'temperature_apparent', 'DESC'],
  ['minpocteplota', 'temperature_apparent', 'ASC'],
  ['maxrosnybod', 'dew_point', 'DESC'],
  ['minrosnybod', 'dew_point', 'ASC'],
  ['minvlhkost', 'humidity', 'ASC'],
  ['maxvitr', 'wind_speed', 'DESC'],
  ['maxnaraz', 'wind_gust', 'DESC'],
  ['maxtlak', 'pressure_QNH', 'DESC'],
  ['mintlak', 'pressure_QNH', 'ASC'],
  // nejvyšší denní úhrn: globální MAX počitadla je vůči přetečení přes půlnoc odolný, datum řeší tie-break
  ['maxdenniuhrn', 'rain_daily', 'DESC'],
];

async function nactiRekordy(db) {
  const stmts = EXTREMY.map(([, col, ord]) => db.prepare(
    `SELECT ${col} AS v, date_time AS d FROM mereni ORDER BY ${col} ${ord}, date_time ASC LIMIT 1`,
  ));
  const res = await db.batch(stmts);
  const out = {};
  EXTREMY.forEach(([k], i) => {
    const row = res[i]?.results?.[0];
    const v = row && row.v !== null && row.v !== undefined && Number.isFinite(Number(row.v)) ? Number(row.v) : null;
    out[k] = [v, row?.d ? formatDnu0(row.d) : '—'];
  });
  return out;
}

function rekordy(ctx, r) {
  const { lang, u } = ctx;
  const box = (cls, label, valueHtml) => `<div class='aktualneMensi${cls}'>
    <div class='aktualneOdskok'>
      ${label}<br>
      ${valueHtml}
    </div>
  </div>`;
  const tip = (hodnota, datum) => `<div class='aktuamens tooltip'>${hodnota}<span class='tooltiptext'>${datum}</span></div>`;
  const t = (k) => jednotkaTeploty(r[k][0], u, 1);
  let h = `<table width='100%' class='tabulkaVHlavicce'>
  <tr class='radek zelenyRadek'>
    <td colspan='3'>${lang.rekordy}</td>
  </tr>
</table>`;
  h += box(barvaRameckuTeploty(r.maxteplota[0] ?? 0), lang.nejvyssiteplota, tip(t('maxteplota'), r.maxteplota[1]));
  h += box(` vpravo${barvaRameckuTeploty(r.minteplota[0] ?? 0)}`, lang.nejnizsiteplota, tip(t('minteplota'), r.minteplota[1]));
  h += box(barvaRameckuTeploty(r.maxpocteplota[0] ?? 0), lang.nejvyssipocteplota, tip(t('maxpocteplota'), r.maxpocteplota[1]));
  h += box(` vpravo${barvaRameckuTeploty(r.minpocteplota[0] ?? 0)}`, lang.nejnizsipocteplota, tip(t('minpocteplota'), r.minpocteplota[1]));
  h += box(barvaRameckuTeploty(r.maxrosnybod[0] ?? 0), lang.nejvyssirosnybod, tip(t('maxrosnybod'), r.maxrosnybod[1]));
  h += box(` vpravo${barvaRameckuTeploty(r.minrosnybod[0] ?? 0)}`, lang.nejnizsirosnybod, tip(t('minrosnybod'), r.minrosnybod[1]));
  h += box(barvaRameckuTlak(r.maxtlak[0] ?? 0), lang.nejvyssitlak, tip(jednotkaTlak(r.maxtlak[0], true), r.maxtlak[1]));
  h += box(` vpravo${barvaRameckuTlak(r.mintlak[0] ?? 0)}`, lang.nejnizsitlak, tip(jednotkaTlak(r.mintlak[0], true), r.mintlak[1]));
  h += box(barvaRameckuVitr(r.maxvitr[0] ?? 0), lang.nejrychlejsivitr, tip(jednotkaVitr(r.maxvitr[0], true), r.maxvitr[1]));
  h += box(` vpravo${barvaRameckuVitr(r.maxnaraz[0] ?? 0)}`, lang.nejprudsinaraz, tip(jednotkaVitr(r.maxnaraz[0], true), r.maxnaraz[1]));
  h += box(barvaRameckuVlhkost(r.minvlhkost[0] ?? 0), lang.nejnizsivlhkost,
    tip(r.minvlhkost[0] !== null ? `${phpNum(r.minvlhkost[0])} %` : '—', r.minvlhkost[1]));
  h += box(` vpravo${barvaRameckuSrazky(r.maxdenniuhrn[0] ?? 0)}`, lang.nejvyssiuhrn,
    tip(r.maxdenniuhrn[0] !== null ? `${phpNum(r.maxdenniuhrn[0])} mm` : '—', r.maxdenniuhrn[1]));
  return h;
}

function rekordyChyba(lang) {
  return `<table width='100%' class='tabulkaVHlavicce'><tr class='radek zelenyRadek'><td colspan='3'>${lang.rekordy}</td></tr></table>`
    + "<div class='aktualne'><div class='aktualneOdskok'>DB je dočasně nedostupná.</div></div>";
}

// ---------- head.php

export async function render(ctx) {
  const [aktualne, astro, rek] = await Promise.all([
    renderAktualne(ctx),
    nactiAstro(ctx),
    nactiRekordy(ctx.db).catch((err) => { console.error('meteo rekordy', err?.message ?? err); return null; }),
  ]);
  return `<div class='roztahovak-vrsek'>
  <div id='tri' class='row'>
    <div class='container'><div class='col-md-4'>
        <div class='sloupekAktualne'>
          <div class='ajaxrefresh'>${aktualne}    </div>
        </div>
      </div><div class='col-md-4'>
        <div class='sloupekAktualne'>${infoAAstro(ctx, astro)}    </div>
      </div><div class='col-md-3'>
        <div class='sloupekAktualne'>${rek ? rekordy(ctx, rek) : rekordyChyba(ctx.lang)}    </div>
      </div>
    </div>
  </div>
</div>`;
}
