// Port scripts/ajax/aktualne.php: aktuální hodnoty (boxy v hlavičce, obnovuje je ajax každou minutu).
// PHP volalo při každém zobrazení Ecowitt API; tady se bere poslední řádek z mereni (Worker ho ukládá každou minutu).
// Stav oblohy z Open-Meteo zůstává (v mezipaměti 10 minut).
import {
  e, phpNum, jednotkaTeploty, jednotkaVitr, jednotkaTlak, SmerVetru, Pocasi, pocasiZOpenMeteo,
  barvaRameckuTeploty, barvaRameckuVlhkost, barvaRameckuSrazky, barvaRameckuVitr, barvaRameckuTlak,
  barvaRameckuUV, barvaRameckuOsvit, barvaRameckuAktualizovano, textAktualizovano,
} from '../lib.js';

// Souřadnice stanice ($ipgeo['lat'/'long'] z config.php). Přepíšou je proměnné Workeru METEO_LAT a METEO_LON.
const LAT = '50.6037';
const LON = '15.0462';
export function souradnice(env) {
  return { lat: String(env?.METEO_LAT ?? LAT).trim(), lon: String(env?.METEO_LON ?? LON).trim() };
}

// GET JSON s mezipamětí Workeru (caches.default) na ttl sekund; klíč je adresa bez tajných parametrů.
// Při chybě (síť, HTTP >= 400 nebo neplatný JSON, je-li jenHttpOk) vrací null a nic neukládá.
export async function nactiJson(url, { klic, ttl, ok = () => true, headers = {}, jenHttpOk = true } = {}) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = klic ? new Request(klic) : null;
  if (cache && key) {
    try {
      const hit = await cache.match(key);
      if (hit) return await hit.json();
    } catch { /* mezipaměť je jen pomůcka */ }
  }
  let data = null;
  try {
    const r = await fetch(url, {
      headers: { Accept: 'application/json, */*;q=0.1', 'User-Agent': 'MeteostanicePadarovice/1.0 (+https://tomaskrupicka.cz)', ...headers },
      signal: AbortSignal.timeout(5000),
    });
    if (jenHttpOk && r.status >= 400) return null;
    const text = await r.text();
    data = text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
  if (cache && key && data !== null && ok(data)) {
    try {
      await cache.put(key, new Response(JSON.stringify(data), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ttl}` },
      }));
    } catch { /* nevadí */ }
  }
  return data;
}

// Kód stavu oblohy (1–6) z Open-Meteo, nebo null
async function stavOblohy(ctx) {
  const { lat, lon } = souradnice(ctx.env);
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon)) || lat === '' || lon === '') return null;
  const q = new URLSearchParams({ latitude: lat, longitude: lon, current: 'weather_code,cloud_cover', timezone: 'auto' });
  const om = await nactiJson(`https://api.open-meteo.com/v1/forecast?${q.toString().replace(/\+/g, '%20')}`, {
    klic: `${ctx.url.origin}${ctx.base}/__cache/open-meteo?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`,
    ttl: 600,
    ok: (d) => d && typeof d.current === 'object',
  });
  if (om && om.current && typeof om.current === 'object') {
    return pocasiZOpenMeteo(om.current.weather_code ?? null, om.current.cloud_cover ?? null);
  }
  return null;
}

const toFloat = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

// date('d.m.Y G:i') z místního 'YYYY-MM-DD HH:MM:SS'
function formatAktualizace(dt) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(String(dt));
  return m ? `${m[3]}.${m[2]}.${m[1]} ${parseInt(m[4], 10)}:${m[5]}` : String(dt);
}

function boxy(v, lang, u) {
  const uviCerna = v.uvi > 2 && v.uvi <= 7 ? ' cerna' : '';
  const osvitCerna = v.osvit < 250 ? '' : ' cerna';
  return `<div class='aktualne jen jen${barvaRameckuTeploty(v.teplota)}'>
        <div class='aktualneOdskok'>
          ${lang.aktualnipocasi}<br>
          <span class='aktua jen'>${jednotkaTeploty(v.teplota, u, 1)}</span><br>${v.pocasi}</div>
      </div>

      <div class='aktualneMensi${barvaRameckuTeploty(v.pocitovka)}'>
        <div class='aktualneOdskok'>
          ${lang.pocteplota}<br>
          <span class='aktuamens'>${jednotkaTeploty(v.pocitovka, u, 1)}</span>
        </div>
      </div>

      <div class='aktualneMensi vpravo${barvaRameckuTeploty(v.rosny)}'>
        <div class='aktualneOdskok'>
          ${lang.rosnybod}<br>
          <span class='aktuamens'>${jednotkaTeploty(v.rosny, u, 1)}</span>
        </div>
      </div>

      <div class='aktualneMensi${barvaRameckuVlhkost(v.vlhkost)}'>
        <div class='aktualneOdskok'>
          ${lang.vlhkost}<br>
          <span class='aktuamens'>${phpNum(v.vlhkost)} %</span>
        </div>
      </div>

      <div class='aktualneMensi vpravo${barvaRameckuSrazky(v.srazky)}'>
        <div class='aktualneOdskok'>
          ${lang.srazky}<br>
          <span class='aktuamens'>${phpNum(v.srazky)} mm</span>
        </div>
      </div>

      <div class='aktualneMensi${barvaRameckuVitr(v.vitr)}'>
        <div class='aktualneOdskok'>
          ${lang.vitr}<br>
          <span class='aktuamens'>${jednotkaVitr(v.vitr, true)}</span>
        </div>
      </div>

      <div class='aktualneMensi vpravo${barvaRameckuVitr(v.naraz)}'>
        <div class='aktualneOdskok'>
          ${lang.narazy}<br>
          <span class='aktuamens'>${jednotkaVitr(v.naraz, true)}</span>
        </div>
      </div>

      <div class='aktualneMensi aktualneMensiVitr'>
        <div class='aktualneOdskok'>
          ${lang.smervetru}<br>
          <span class='aktuamens'>${SmerVetru(v.smer)}</span>
        </div>
      </div>

      <div class='aktualneMensi vpravo${barvaRameckuTlak(v.tlak)}'>
        <div class='aktualneOdskok'>
          ${lang.tlak}<br>
          <span class='aktuamens'>${jednotkaTlak(v.tlak, true)}</span>
        </div>
      </div>

      <div class='aktualneMensi${barvaRameckuUV(v.uvi)}'>
        <div class='aktualneOdskok'>
          ${lang.uvi}<br>
          <span class='aktuamens${uviCerna}'>${phpNum(v.uvi)}</span>
        </div>
      </div>

      <div class='aktualneMensi vpravo${barvaRameckuOsvit(v.osvit)}'>
        <div class='aktualneOdskok'>
          ${lang.osvit}<br>
          <span class='aktuamens${osvitCerna}'>${phpNum(v.osvit)} W</span>
        </div>
      </div>

      <div class='${barvaRameckuAktualizovano(v.dt)}'>
        <span>${lang.posledniaktualizace} ${formatAktualizace(v.dt)} (${textAktualizovano(v.dt)})</span>
      </div>`;
}

export async function render(ctx) {
  const { db, lang, u } = ctx;
  // poslední měření (1 řádek přes primární klíč) a stav oblohy souběžně
  const [t, sky] = await Promise.all([
    db.prepare('SELECT * FROM mereni ORDER BY date_time DESC LIMIT 1').first().catch(() => undefined),
    stavOblohy(ctx),
  ]);
  if (t === undefined) return `<div class="aktualne"><div class="aktualneOdskok">${e(lang.err_ajax_db ?? 'DB error')}</div></div>`;
  if (!t) return `<div class="aktualne"><div class="aktualneOdskok">${e(lang.err_ajax_nodata ?? '')}</div></div>`;
  const pocasi = sky === null ? '—' : (lang[Pocasi(sky)] ?? Pocasi(sky));
  return boxy({
    teplota: toFloat(t.temperature),
    vlhkost: toFloat(t.humidity),
    rosny: toFloat(t.dew_point),
    pocitovka: toFloat(t.temperature_apparent),
    tlak: toFloat(t.pressure_QNH),
    osvit: toFloat(t.exposure),
    uvi: toFloat(t.uvi),
    vitr: toFloat(t.wind_speed),
    naraz: toFloat(t.wind_gust),
    smer: toFloat(t.wind_direction),
    srazky: toFloat(t.rain_daily),
    pocasi,
    dt: t.date_time ?? ctx.now.dt,
  }, lang, u);
}
