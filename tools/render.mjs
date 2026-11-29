// Vyrenderuje stránku Workeru lokálně proti ostré D1 (přes REST):  node tools/render.mjs '/meteostanice-padarovice/scripts/tabs/rekordy.php?ja=cz&je=C'
import { restDB } from './d1-rest.mjs';
import worker from '../worker/index.js';
const path = process.argv[2] || '/meteostanice-padarovice/';
const env = { DB: restDB, IPGEO_API_KEY: process.env.IPGEO_API_KEY, ASSETS: { fetch: () => new Response('asset', { status: 200 }) } };
const res = await worker.fetch(new Request('https://tomaskrupicka.cz' + path), env, { waitUntil() {}, passThroughOnException() {} });
process.stdout.write(await res.text());
