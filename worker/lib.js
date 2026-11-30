// Sdílené funkce (port scripts/fce.php a scripts/variableCheck.php).
// Pozor na formát čísel: MySQL vracel DECIMAL(…,1) jako text s jedním desetinným místem („0.0“, „-2.1“),
// D1 vrací čísla. Pro shodný výstup s PHP použij db1() u hodnot, které PHP vypisovalo přímo z databáze.
import { LANG } from './lang.js';

export const JAZYKY = { cz: 'cz', en: 'en' };
export const JEDNOTKY = { C: '°C', F: '°F' };
export const TZ = 'Europe/Prague';

// htmlspecialchars(ENT_QUOTES)
export function e(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

// PHP round(): zaokrouhlení od nuly (JS Math.round zaokrouhluje -0.5 na -0)
export function phpRound(v, dec = 0) {
  const f = 10 ** dec;
  const x = Math.abs(v) * f;
  const r = Math.round(x + 1e-9 * Math.max(1, x)) / f;
  return v < 0 ? -r : r;
}

// Jak PHP vypíše float (echo): 3.0 → „3“, 2.50 → „2.5“
export function phpNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  if (Object.is(n, -0)) return '-0';   // PHP vypisuje záporou nulu jako „-0“ (např. −17,8 °C ve °F)
  return String(Number.isInteger(n) ? n : Number(n.toPrecision(15)));
}

// Hodnota DECIMAL(…,dec) tak, jak ji vracel MySQL (text s pevným počtem desetinných míst)
export function db1(v, dec = 1) {
  if (v === null || v === undefined) return null;
  return Number(v).toFixed(dec);
}

// number_format($v, $dec, $dp, $ts)
export function numberFormat(v, dec = 0, dp = '.', ts = ',') {
  const n = phpRound(Number(v), dec);
  const [i, f] = Math.abs(n).toFixed(dec).split('.');
  const ii = i.replace(/\B(?=(\d{3})+(?!\d))/g, ts);
  return (n < 0 && Number(n.toFixed(dec)) !== 0 ? '-' : '') + ii + (dec > 0 ? dp + f : '');
}

// Parametry z URL (ja = jazyk, je = jednotka teploty), stejné výchozí hodnoty jako config.php
export function nastaveni(url) {
  const ja = url.searchParams.get('ja');
  const je = url.searchParams.get('je');
  const l = JAZYKY[ja] ? ja : 'cz';
  const u = JEDNOTKY[je] ? je : 'C';
  return { l, u, lang: LANG[l], q: `ja=${l}&je=${u}` };
}

export function SmerVetru(deg) {
  let d = Number(deg);
  if (!Number.isFinite(d)) return 'chyba';
  d = ((d % 360) + 360) % 360;
  if (d >= 337.5 || d < 22.5) return 'S &#8595;';
  if (d < 67.5) return 'SV &#8601;';
  if (d < 112.5) return 'V &#8592;';
  if (d < 157.5) return 'JV &#8598;';
  if (d < 202.5) return 'J &#8593;';
  if (d < 247.5) return 'JZ &#8599;';
  if (d < 292.5) return 'Z &#8594;';
  if (d < 337.5) return 'SZ &#8600;';
  return 'chyba';
}

export function Pocasi(cislo) {
  return { 1: 'jasno', 2: 'skorojasno', 3: 'polojasno', 4: 'zatazeno', 5: 'prehanky', 6: 'dest' }[parseInt(cislo, 10)] ?? 'chyba';
}

export function pocasiZOpenMeteo(weatherCode, cloudCover) {
  const wc = Number.isFinite(Number(weatherCode)) && weatherCode !== null ? parseInt(weatherCode, 10) : null;
  const cc = Number.isFinite(Number(cloudCover)) && cloudCover !== null ? Number(cloudCover) : null;
  if (wc !== null) {
    if ([80, 81, 82, 85, 86].includes(wc)) return 5;
    if ((wc >= 51 && wc <= 77) || wc >= 95) return 6;
    if (wc === 45 || wc === 48) return 4;
  }
  if (cc === null) return null;
  if (cc <= 12) return 1;
  if (cc <= 37) return 2;
  if (cc <= 75) return 3;
  return 4;
}

// 'YYYY-MM-DD…' → 'j. n. Y'
export function formatDnu(datum) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(datum));
  return m ? `${parseInt(m[3], 10)}. ${parseInt(m[2], 10)}. ${m[1]}` : String(datum);
}
// 'YYYY-MM-DD…' → 'd. m. Y'
export function formatDnu0(datum) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(datum));
  return m ? `${m[3]}. ${m[2]}. ${m[1]}` : '—';
}

// jednotkaTeploty($teplota, $jednotka, $znak)
export function jednotkaTeploty(teplota = '', jednotka = 'C', znak = 0) {
  if (teplota === '' || teplota === null || teplota === undefined) return '-';
  const fmt = (v, s) => (znak ? `${v} ${s}` : v);
  if (jednotka === 'F') return fmt(phpNum(phpRound(1.8 * Number(teplota) + 32, 1)), '&deg;F');
  return fmt(typeof teplota === 'number' ? phpNum(teplota) : teplota, '&deg;C');
}
export function jednotkaSymbol(u) { return u === 'F' ? '&deg;F' : '&deg;C'; }

// Vítr jen v km/h a tlak jen v hPa (rozhodnutí Tomáše 2026-11-29), funkce zůstávají kvůli shodnému formátu
export function jednotkaVitrSymbol() { return 'km/h'; }
export function jednotkaVitr(v, withUnit = false, dec = 1) {
  if (v === null || v === '' || v === undefined || !Number.isFinite(Number(v))) return '—';
  const out = Number(phpRound(Number(v), dec)).toFixed(dec);
  return withUnit ? `${out} km/h` : out;
}
export function jednotkaTlakSymbol() { return 'hPa'; }
export function jednotkaTlak(v, withUnit = false, dec = 1) {
  if (v === null || v === '' || v === undefined || !Number.isFinite(Number(v))) return '—';
  const out = Number(phpRound(Number(v), dec)).toFixed(dec);
  return withUnit ? `${out} hPa` : out;
}

export function barvaRameckuTeploty(t) {
  let trida = ' teplota-30';
  for (const s of [-30, -25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25, 30, 35]) if (t >= s) trida = ` teplota${s}`;
  return trida;
}
export function barvaRameckuOsvit(o) {
  let trida = ' osvitneni';
  for (const s of [0, 100, 250, 500]) if (o > s) trida = ` osvit${s}`;
  return trida;
}
export function barvaRameckuVlhkost(v) {
  let trida = ' vlhkost0';
  for (const s of [20, 30, 40, 50, 60, 70, 80, 90]) if (v > s) trida = ` vlhkost${s}`;
  return trida;
}
const BARVY_SRAZKY = ['srazky0', 'srazky3', 'srazky6', 'srazky10', 'srazky15', 'srazky20', 'srazky25', 'srazky30', 'srazky35', 'srazky40', 'srazky45'];
function barvaRameckuSrazkyStupnice(s, skoky) {
  let trida = ' srazkynejsou';
  skoky.forEach((k, i) => { if (s > k && BARVY_SRAZKY[i]) trida = ` ${BARVY_SRAZKY[i]}`; });
  return trida;
}
export const barvaRameckuSrazky = (s) => barvaRameckuSrazkyStupnice(s, [0, 3, 6, 10, 15, 20, 25, 30, 35, 40, 45]);
export const barvaRameckuSrazkyMesic = (s) => barvaRameckuSrazkyStupnice(s, [0, 10, 20, 35, 50, 65, 80, 100, 125, 160, 200]);
export const barvaRameckuSrazkyRok = (s) => barvaRameckuSrazkyStupnice(s, [0, 150, 300, 450, 600, 750, 900, 1050, 1200, 1400, 1700]);
export function barvaRameckuTlak(t) {
  let trida = ' tlak-990';
  for (const s of [990, 1000, 1010, 1020, 1030]) if (t > s) trida = ` tlak${s}`;
  return trida;
}
export function barvaRameckuVitr(v) {
  let trida = ' vitr0';
  for (const s of [2, 4, 8, 12, 16, 22]) if (v > s) trida = ` vitr${s}`;
  return trida;
}
export function barvaRameckuUV(u) {
  if (u <= 2) return ' uvi0';
  if (u <= 5) return ' uvi3';
  if (u <= 7) return ' uvi6';
  if (u <= 10) return ' uvi8';
  return ' uvi11';
}

// Místní čas Europe/Prague: { ymd: 'YYYY-MM-DD', hms, dt: 'YYYY-MM-DD HH:MM:SS', epoch } pro teď nebo zadanou epochu (s)
export function mistniCas(epochSec = Math.floor(Date.now() / 1000)) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(epochSec * 1000)).map((x) => [x.type, x.value]));
  const ymd = `${p.year}-${p.month}-${p.day}`;
  const hms = `${p.hour}:${p.minute}:${p.second}`;
  return { ymd, hms, dt: `${ymd} ${hms}`, epoch: epochSec };
}
// 'YYYY-MM-DD HH:MM:SS' v místním čase → epocha (s); řeší letní čas
export function mistniNaEpochu(dt) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(dt);
  if (!m) return NaN;
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) / 1000;
  let guess = utc;
  for (let i = 0; i < 2; i++) {
    const loc = mistniCas(guess).dt;
    const lm = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(loc);
    const locUtc = Date.UTC(+lm[1], +lm[2] - 1, +lm[3], +lm[4], +lm[5], +lm[6]) / 1000;
    guess += utc - locUtc;
  }
  return guess;
}
// posun data 'YYYY-MM-DD' o n dní
export function posunDen(ymd, n) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// barvaRameckuAktualizovano / textAktualizovano: data mladší než 3000 s = online
export function barvaRameckuAktualizovano(akt) {
  return Date.now() / 1000 - mistniNaEpochu(akt) < 3000 ? 'aktualneAktualizovano' : 'aktualneNeaktualizovano';
}
export function textAktualizovano(akt) {
  return Date.now() / 1000 - mistniNaEpochu(akt) < 3000 ? 'online' : 'offline';
}

// --- srážky (port denniUhrnySrazek a spol.): denní úhrny bere z tabulky dny
export async function denniUhrnySrazek(db) {
  const { results } = await db.prepare('SELECT d, rain AS mm FROM dny ORDER BY d').all();
  const out = {};
  for (const r of results) out[r.d] = Number(r.mm);
  return out;
}
function uhrnyPoObdobich(denni, delka) {
  const out = {};
  for (const [d, mm] of Object.entries(denni)) { const k = d.slice(0, delka); out[k] = (out[k] ?? 0) + mm; }
  for (const k of Object.keys(out)) out[k] = phpRound(out[k], 1);
  return out;
}
export const uhrnyPoMesicich = (denni) => uhrnyPoObdobich(denni, 7);
export const uhrnyPoRocich = (denni) => uhrnyPoObdobich(denni, 4);
export function klouzaveTydenniUhrny(denni) {
  return Object.keys(denni).map((d) => {
    let suma = 0;
    for (let i = 0; i < 7; i++) suma += denni[posunDen(d, -i)] ?? 0;
    return { d, mm: phpRound(suma, 1) };
  });
}

// --- menu (jazyk a jednotka teploty; vítr a tlak už bez přepínače)
function urlWithParams(url, override) {
  const p = new URLSearchParams(url.search);
  for (const [k, v] of Object.entries(override)) { if (v === null || v === '') p.delete(k); else p.set(k, v); }
  const qs = p.toString().replace(/\+/g, '%20');
  return url.pathname + (qs ? `?${qs}` : '');
}
export function renderMenuJazyky(url, vybrany) {
  let h = `<li><a href="#" aria-haspopup="true">${vybrany.toUpperCase()}</a><ul class="jazyk">`;
  for (const j of Object.keys(JAZYKY)) {
    if (j !== vybrany) h += `<li><a href="${e(urlWithParams(url, { ja: j }))}" hreflang="${j}">${j.toUpperCase()}</a></li>`;
  }
  return `${h}</ul></li>`;
}
export function renderMenuJednotky(url, vybrana) {
  const cur = JEDNOTKY[vybrana] ?? vybrana;
  let h = `<li><a href="#" aria-haspopup="true" title="${e(cur)}">${e(cur)}</a><ul class="teplota">`;
  for (const [k, label] of Object.entries(JEDNOTKY)) {
    if (k !== vybrana) h += `<li><a href="${e(urlWithParams(url, { je: k }))}" title="${e(label)}">${e(label)}</a></li>`;
  }
  return `${h}</ul></li>`;
}

// Jednotka teploty pro grafy (init.php): '°C' / '°F'
export function jednotkaGrafu(u) { return u === 'F' ? '°F' : '°C'; }
