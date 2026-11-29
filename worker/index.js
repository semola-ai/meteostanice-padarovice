// Meteostanice Padařovice na Cloudflare.
// - scheduled (každou minutu): stáhne aktuální hodnoty z Ecowitt API a uloží je do D1 (tabulka mereni).
//   Nahrazuje scripts/dbinsert.php volaný z Google Cloud Scheduleru.
// Klíče jsou jen jako secrets Workeru: ECOWITT_APPLICATION_KEY, ECOWITT_API_KEY, ECOWITT_MAC.

const TZ = 'Europe/Prague';

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(zapisMereni(env));
  },
  async fetch(request, env) {
    return new Response('Nenalezeno.', { status: 404 });
  },
};

// Místní čas 'YYYY-MM-DD HH:MM:00' pro epochu v sekundách (zarovnáno na minutu, jako dbinsert.php).
export function mistniMinuta(epoch) {
  const d = new Date((epoch - (epoch % 60)) * 1000);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:00`;
}

// Převod odpovědi Ecowitt API v3 (device/real_time) na řádek tabulky; stejná pravidla jako dbinsert.php.
export function radekZEcowittu(data, now = Math.floor(Date.now() / 1000)) {
  const g = (...path) => path.reduce((n, k) => (n && typeof n === 'object' && k in n ? n[k] : undefined), data);
  const num = (v) => (v !== undefined && v !== null && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : null);
  const clamp = (v, a, b) => (v === null ? null : Math.max(a, Math.min(b, v)));
  const nn = (v) => Math.max(0, v ?? 0);
  const epoch = num(g('time')) ?? now;
  const d = data.data ?? {};
  const v = (...p) => num(g('data', ...p, 'value'));
  const wdir = v('wind', 'wind_direction');
  const row = {
    date_time: mistniMinuta(epoch),
    temperature: v('outdoor', 'temperature'),
    humidity: clamp(v('outdoor', 'humidity'), 0, 100),
    dew_point: v('outdoor', 'dew_point'),
    temperature_apparent: v('outdoor', 'feels_like'),
    pressure_QNH: v('pressure', 'relative'),
    exposure: nn(v('solar_and_uvi', 'solar')),
    uvi: clamp(v('solar_and_uvi', 'uvi'), 0, 50),
    wind_speed: nn(v('wind', 'wind_speed')),
    wind_gust: nn(v('wind', 'wind_gust')),
    wind_direction: wdir === null ? null : ((wdir % 360) + 360) % 360,
    rain_daily: nn(v('rainfall', 'daily')),
    rain_event: nn(v('rainfall', 'event')),
    rain_rate: nn(v('rainfall', 'rain_rate')),
    rain_hourly: nn(v('rainfall', '1_hour')),
    rain_weekly: nn(v('rainfall', 'weekly')),
    rain_monthly: nn(v('rainfall', 'monthly')),
    rain_yearly: nn(v('rainfall', 'yearly')),
  };
  if (!d || (row.pressure_QNH === null && row.temperature === null)) return null;
  // celá čísla jako v MySQL (TINYINT/SMALLINT), chybějící = 0
  row.humidity = row.humidity === null ? 0 : Math.round(row.humidity);
  row.uvi = row.uvi === null ? 0 : Math.round(row.uvi);
  row.wind_direction = row.wind_direction === null ? 0 : Math.round(row.wind_direction);
  return row;
}

const SLOUPCE = ['date_time', 'humidity', 'pressure_QNH', 'exposure', 'uvi', 'temperature', 'wind_speed', 'wind_direction',
  'dew_point', 'rain_rate', 'rain_event', 'rain_daily', 'rain_hourly', 'rain_weekly', 'rain_monthly', 'rain_yearly',
  'temperature_apparent', 'wind_gust'];

async function zapisMereni(env) {
  if (!env.ECOWITT_APPLICATION_KEY || !env.ECOWITT_API_KEY || !env.ECOWITT_MAC) {
    console.error('meteo: chybí secrets ECOWITT_*');
    return;
  }
  const q = new URLSearchParams({
    application_key: env.ECOWITT_APPLICATION_KEY, api_key: env.ECOWITT_API_KEY, mac: env.ECOWITT_MAC,
    temp_unitid: '1', pressure_unitid: '3', wind_speed_unitid: '7', rainfall_unitid: '12',
  });
  let data;
  try {
    const r = await fetch(`https://api.ecowitt.net/api/v3/device/real_time?${q}`, { cf: { cacheTtl: 0 } });
    data = await r.json();
  } catch (e) {
    console.error('meteo: Ecowitt nedostupný', e?.message);
    return;
  }
  if (!data || data.code !== 0 || !data.data || Array.isArray(data.data)) {
    console.error('meteo: Ecowitt odpověď bez dat', data?.code, data?.msg);
    return;
  }
  const row = radekZEcowittu(data);
  if (!row) return;
  const ph = SLOUPCE.map(() => '?').join(', ');
  const upd = SLOUPCE.slice(1).map((c) => `${c} = excluded.${c}`).join(', ');
  await env.DB.prepare(`INSERT INTO mereni (${SLOUPCE.join(', ')}) VALUES (${ph}) ON CONFLICT(date_time) DO UPDATE SET ${upd}`)
    .bind(...SLOUPCE.map((c) => row[c])).run();
}
