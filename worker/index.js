// Meteostanice Padařovice na Cloudflare (port PHP aplikace z WEDOS).
// - scheduled (každou minutu): měření z Ecowitt → D1 (mereni), každých 10 minut přepočet denních souhrnů (dny)
// - fetch: stránky pod /meteostanice-padarovice/ (HTML z D1), statické soubory z assets (css, obrázky)
// Adresy fragmentů zůstávají jako v PHP (scripts/tabs/*.php, scripts/ajax/aktualne.php), aby fungoval původní JavaScript.
// Secrets: ECOWITT_APPLICATION_KEY, ECOWITT_API_KEY, ECOWITT_MAC, IPGEO_API_KEY.
import { nastaveni, mistniCas, posunDen } from './lib.js';
import { PREPOCET_DNU } from './sql/dny.js';
import { zapisMereni } from './sber.js';
import * as stranka from './stranky/index.js';
import * as ajaxAktualne from './stranky/ajax-aktualne.js';
import * as tabAktualne from './stranky/tab-aktualne.js';
import * as tabDlouhodoby from './stranky/tab-dlouhodoby-vyvoj.js';
import * as tabStatistiky from './stranky/tab-statistiky.js';
import * as tabRekordy from './stranky/tab-rekordy.js';
import * as tabHistorie from './stranky/tab-historie.js';

export const BASE = '/meteostanice-padarovice';

// cesta → [modul, doba platnosti v mezipaměti (s)]
const STRANKY = {
  '/': [stranka, 300],
  '/index.php': [stranka, 300],
  '/scripts/ajax/aktualne.php': [ajaxAktualne, 60],
  '/scripts/tabs/aktualne.php': [tabAktualne, 300],
  '/scripts/tabs/dlouhodoby-vyvoj.php': [tabDlouhodoby, 600],
  '/scripts/tabs/statistiky.php': [tabStatistiky, 3600],
  '/scripts/tabs/rekordy.php': [tabRekordy, 600],
  '/scripts/tabs/historie.php': [tabHistorie, 600],
};

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      await zapisMereni(env);
      const min = new Date(event.scheduledTime).getUTCMinutes();
      if (min % 10 === 0) await prepocetDnu(env);
    })());
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname === 'www.tomaskrupicka.cz') { url.hostname = 'tomaskrupicka.cz'; return Response.redirect(url.href, 301); }
    let path = url.pathname;
    if (path === BASE) return Response.redirect(`${url.origin}${BASE}/${url.search}`, 301);
    if (!path.startsWith(`${BASE}/`)) return new Response('Nenalezeno.', { status: 404 });
    path = path.slice(BASE.length);
    if (path === '/scripts/dbinsert.php') return new Response('Zápis měření běží na Cloudflare (časovač Workeru).', { status: 410 });
    const hit = STRANKY[path];
    if (!hit) return env.ASSETS.fetch(request);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
    const [modul, ttl] = hit;

    // mezipaměť podle celé URL (jazyk, jednotka, den historie)
    const cache = typeof caches !== 'undefined' ? caches.default : null;
    const key = new Request(url.href, { method: 'GET' });
    if (cache) { const c = await cache.match(key); if (c) return c; }
    const ctxStr = { env, db: env.DB, url, ...nastaveni(url), now: mistniCas(), base: BASE };
    let html;
    try {
      html = await modul.render(ctxStr);
    } catch (e) {
      console.error('meteo render', path, e?.stack ?? e);
      return new Response('Data jsou dočasně nedostupná.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    const res = new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': `public, max-age=${Math.min(ttl, 60)}`,
        'X-Robots-Tag': url.hostname.endsWith('.workers.dev') ? 'noindex, nofollow' : '',
      },
    });
    if (!url.hostname.endsWith('.workers.dev')) res.headers.delete('X-Robots-Tag');
    if (cache) {
      const toCache = new Response(html, res);
      toCache.headers.set('Cache-Control', `public, max-age=${ttl}`);
      ctx.waitUntil(cache.put(key, toCache));
    }
    return res;
  },
};

// Přepočet denních souhrnů pro dnešek (každých 10 minut); v první hodině po půlnoci i pro včerejšek,
// ať se doplní jeho poslední minuty. Celé dva dny při každém běhu by zbytečně četly ~1 mil. řádků D1 denně.
export async function prepocetDnu(env) {
  const now = mistniCas();
  const od = now.hms < '01:00:00' ? posunDen(now.ymd, -1) : now.ymd;
  await env.DB.prepare(PREPOCET_DNU).bind(od).run();
}
