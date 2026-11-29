// Port scripts/tabs/aktualne.php včetně grafů scripts/grafy/aktualne/24-hodin.php a 5-dni.php (Highcharts).
// Jeden dotaz přečte surová měření za posledních 7 dní (~10 tis. řádků, nic víc) a vše se spočítá tady:
// 5min koše (24h graf), 30min koše (7denní graf), min/max teploty dnes a za 7 dní a týdenní úhrn srážek
// z přírůstků rain_daily. Agregace v SQL by D1 počítala dvakrát až čtyřikrát (GROUP BY přes dočasný strom, LAG).
// Časy jsou místní (Europe/Prague) jako text 'YYYY-MM-DD HH:MM:SS'; MySQL NOW() - INTERVAL n DAY = stejný čas před n dny.
import {
  e, phpRound, phpNum, formatDnu, posunDen, mistniCas, jednotkaTeploty, jednotkaSymbol,
  jednotkaVitrSymbol, jednotkaTlakSymbol, barvaRameckuTeploty, barvaRameckuSrazky,
} from '../lib.js';

const SLOUPCE = ['date_time', 'temperature', 'temperature_apparent', 'humidity', 'dew_point', 'rain_rate', 'rain_daily',
  'rain_weekly', 'pressure_QNH', 'exposure', 'wind_speed', 'wind_gust'];
// ?1 = c8 (NOW() - 8 DAY), ?2 = ce (time() - 7×86400), ?3 = c7 (NOW() - 7 DAY).
// Od min(c7, posledního měření se srážkami před ce): to je „předchozí“ hodnota pro první přírůstek (PHP ji bralo
// z řádků od c8); vyhledá se přes primární klíč odzadu, čte jeden řádek.
const SQL = `SELECT ${SLOUPCE.join(', ')} FROM mereni
WHERE date_time >= MIN(?3, COALESCE((SELECT date_time FROM mereni
                                      WHERE date_time >= ?1 AND date_time < ?2 AND rain_daily IS NOT NULL
                                      ORDER BY date_time DESC LIMIT 1), ?2))
ORDER BY date_time`;

const I = Object.fromEntries(SLOUPCE.map((c, i) => [c, i]));
const [T, A, H, D, RR, RD, RW, P, EX, W, G] = [I.temperature, I.temperature_apparent, I.humidity, I.dew_point,
  I.rain_rate, I.rain_daily, I.rain_weekly, I.pressure_QNH, I.exposure, I.wind_speed, I.wind_gust];

// skupina = koš: počty a součty pro AVG (n*, s*), MAX/MIN jako v SQL; pevný tvar objektu kvůli rychlosti (10 tis. řádků)
const novaSkupina = (b, pre = '', pul = false) => ({
  b, pre, pul, mint: null, maxt: null, rr: null, rd: null, rw: null, g: null,
  nt: 0, st: 0, na: 0, sa: 0, nh: 0, sh: 0, nd: 0, sd: 0, np: 0, sp: 0, ne: 0, se: 0, nw: 0, sw: 0,
});
const ok = (v) => v !== null && v !== undefined;

// řádek (pole hodnot v pořadí SLOUPCE) → skupina
function pridej(s, r) {
  let v = r[T];
  if (ok(v)) { s.nt++; s.st += v; if (s.mint === null || v < s.mint) s.mint = v; if (s.maxt === null || v > s.maxt) s.maxt = v; }
  v = r[A]; if (ok(v)) { s.na++; s.sa += v; }
  v = r[H]; if (ok(v)) { s.nh++; s.sh += v; }
  v = r[D]; if (ok(v)) { s.nd++; s.sd += v; }
  v = r[RR]; if (ok(v) && (s.rr === null || v > s.rr)) s.rr = v;
  v = r[RD]; if (ok(v) && (s.rd === null || v > s.rd)) s.rd = v;
  v = r[RW]; if (ok(v) && (s.rw === null || v > s.rw)) s.rw = v;
  v = r[P]; if (ok(v)) { s.np++; s.sp += v; }
  v = r[EX]; if (ok(v)) { s.ne++; s.se += v; }
  v = r[W]; if (ok(v)) { s.nw++; s.sw += v; }
  v = r[G]; if (ok(v) && (s.g === null || v > s.g)) s.g = v;
}

// AVG() jako v MySQL: bez hodnot NULL; výsledek je DECIMAL se 4 desetinnými místy navíc
// (DECIMAL(x,1) → 5 míst, celé číslo → 4 místa), na to se zaokrouhlí, jinak by se °F lišily v setinách na hranách
const avg = (s, n, dec = 5) => (s[n] > 0 ? phpRound(s[`s${n.slice(1)}`] / s[n], dec) : null);
const f = (v) => (v === null || v === undefined ? 0 : Number(v));
// round(jednotkaTeploty((float)$x, $u, 0), 1); druhé zaokrouhlení nic nemění, jen by ztratilo zápornou nulu (PHP „-0“)
const tep = (v, u) => (u === 'F' ? phpRound(1.8 * f(v) + 32, 1) : phpRound(f(v), 1));
// číslo tak, jak ho vypíše PHP (json_encode i implode): -0 zůstává „-0“
const num = (v) => (Object.is(v, -0) ? '-0' : String(v));
const jsonPole = (a) => `[${a.map(num).join(',')}]`;

// řady grafu ze skupin (koše seřazené podle času)
function rady(kose, u) {
  const r = { labels: [], t: [], a: [], h: [], d: [], rate: [], cum: [], cumW: [], p: [], ex: [], w: [], g: [] };
  for (const s of kose) {
    r.labels.push(s.b);
    r.t.push(tep(avg(s, 'nt'), u));
    r.a.push(tep(avg(s, 'na'), u));
    r.h.push(phpRound(f(avg(s, 'nh', 4)), 1));
    r.d.push(tep(avg(s, 'nd'), u));
    r.rate.push(s.rr === null ? 0 : Number(s.rr));
    r.cum.push(s.rd === null ? 0 : phpRound(Number(s.rd), 1));
    r.cumW.push(s.rw === null ? 0 : phpRound(Number(s.rw), 1));
    r.p.push(phpRound(f(avg(s, 'np')), 1));
    r.ex.push(phpRound(f(avg(s, 'ne')), 1));
    r.w.push(phpRound(f(avg(s, 'nw')), 1));
    r.g.push(phpRound(f(s.g), 1));
  }
  return r;
}

const plotLinesOut = (pl) => pl.map((v) => `{ color:'lightgrey', dashStyle:'solid', value:${v}, width:1 }`).join(',');

function graf24(kose, ctx) {
  const { lang, u } = ctx;
  if (!kose.length) return 'Nemáme data!';
  const r = rady(kose, u);
  const plotLines = []; const labelsOut = []; let prevDay = null;
  r.labels.forEach((ts, i) => {
    const day = ts.slice(0, 10);
    if (prevDay !== null && day !== prevDay) plotLines.push(i);
    labelsOut.push(ts.slice(11, 16));
    prevDay = day;
  });
  const jednotka = jednotkaSymbol(u);
  const jednotkaVit = jednotkaVitrSymbol();
  const jednotkaTl = jednotkaTlakSymbol();
  return `<script>
jQuery(function($){
  var chart = new Highcharts.Chart({
    chart: { renderTo:'graf-24-hodin', zoomType:'x', backgroundColor:'#ffffff', borderRadius:0 },
    credits: { enabled:false },
    xAxis: {
      categories: ${JSON.stringify(labelsOut)},
      labels: { rotation:-45, align:'right', step:10 },
      plotLines: [${plotLinesOut(plotLines)}]
    },
    yAxis: [{
      // 0 – teploty
      labels: { formatter:function(){ return this.value + ' ${jednotka}'; }, style:{color:'#c4423f'} },
      title: { text:null, style:{color:'#c4423f'} },
      opposite:false
    },{
      // 1 – vlhkost
      title:{ text:null, style:{color:'#33cccc'} },
      labels:{ formatter:function(){ return this.value + ' %'; }, style:{color:'#33cccc'} },
      opposite:true, max:100, ceiling:100
    },{
      // 2 – srážky intenzita (mm/h)
      title:{ text:null, style:{color:'#0066ff'} },
      labels:{ formatter:function(){ return this.value + ' mm/h'; }, style:{color:'#0066ff'} },
      opposite:true
    },{
      // 3 – tlak
      title:{ text:null, style:{color:'#800000'} },
      labels:{ formatter:function(){ return this.value + ' ${jednotkaTl}'; }, style:{color:'#800000'} },
      opposite:true
    },{
      // 4 – osvit
      title:{ text:null, style:{color:'#999900'} },
      labels:{ formatter:function(){ return this.value + ' W'; }, style:{color:'#999900'} },
      opposite:true
    },{
      // 5 – vítr
      title:{ text:null, style:{color:'#3399ff'} },
      labels:{ formatter:function(){ return this.value + ' ${jednotkaVit}'; }, style:{color:'#3399ff'} },
      opposite:true
    },{
      // 6 – srážky kumulativ (mm)
      title:{ text:null, style:{color:'#0047b3'} },
      labels:{ formatter:function(){ return this.value + ' mm'; }, style:{color:'#0047b3'} },
      opposite:true
    }],
    tooltip: {
      shared:false, // ať se správně zobrazí jednotky pro různé osy
      formatter: function () {
        var unit = {
          '${lang.srazky}'         : ' mm/h',
          '${lang.kumsrazkyden}'   : ' mm',
          '${lang.teplota}'        : ' ${jednotka}',
          '${lang.pocteplotazkratka}' : ' ${jednotka}',
          '${lang.vlhkost}'        : ' %',
          '${lang.rosnybod}'       : ' ${jednotka}',
          '${lang.tlak}'           : ' ${jednotkaTl}',
          '${lang.osvit}'          : ' W',
          '${lang.vitr}'           : ' ${jednotkaVit}',
          '${lang.narazy}'         : ' ${jednotkaVit}'
        }[this.series.name] || '';
        return '<b>' + this.x + '</b><br /><span style="color:'+this.series.color+'">\\u25CF</span> ' +
               this.series.name + ': <b>' + this.y + unit + '</b>';
      },
      crosshairs: true
    },
    legend: { layout:'horizontal', align:'left', x:6, verticalAlign:'top', y:-5, floating:true, backgroundColor:'#FFFFFF' },

    // ─── pořadí sérií: srážky (sloupec + kumulativ) → teploty → ostatní ───
    series: [{
      name:'${lang.teplota}',
      type:'spline', color:'#c4423f', yAxis:0,
      data: ${jsonPole(r.t)}, marker:{enabled:false}
    },{
      name:'${lang.pocteplotazkratka}',
      type:'spline', color:'#990099', yAxis:0,
      data: ${jsonPole(r.a)}, marker:{enabled:false}, visible:false
    },{
      name:'${lang.srazky}',
      type:'column', color:'#0066ff', yAxis:2,
      data: ${jsonPole(r.rate)}, marker:{enabled:false}
    },{
      name:'${lang.kumsrazkyden}',
      type:'spline', color:'#0047b3', yAxis:6,
      data: ${jsonPole(r.cum)}, marker:{enabled:false}, visible:false
    },{
      name:'${lang.vlhkost}',
      type:'spline', color:'#33cccc', yAxis:1,
      data: ${jsonPole(r.h)}, marker:{enabled:false}, visible:false
    },{
      name:'${lang.rosnybod}',
      type:'spline', color:'#009933', yAxis:0,
      data: ${jsonPole(r.d)}, marker:{enabled:false}, visible:false
    },{
      name:'${lang.tlak}',
      type:'spline', color:'#800000', yAxis:3,
      data: ${jsonPole(r.p)}, marker:{enabled:false}, visible:false
    },{
      name:'${lang.osvit}',
      type:'spline', color:'#e6e600', yAxis:4,
      data: ${jsonPole(r.ex)}, marker:{enabled:false}, visible:false
    },{
      name:'${lang.vitr}',
      type:'spline', color:'#3399ff', yAxis:5,
      data: ${jsonPole(r.w)}, marker:{enabled:false}, visible:false
    },{
      name:'${lang.narazy}',
      type:'spline', color:'#1a5f99', yAxis:5,
      data: ${jsonPole(r.g)}, marker:{enabled:false}, visible:false
    }]
  });

  $(".tabs > li").on('click', function(){ chart.reflow(); });
});
</script>
`;
}

function graf7(kose, ctx) {
  const { lang, u } = ctx;
  if (!kose.length) return 'Nemáme data!';
  const r = rady(kose, u);
  const plotLines = []; const labelsOut = []; let prevDay = null;
  r.labels.forEach((ts, i) => {
    const day = ts.slice(0, 10);
    if (prevDay !== null && day !== prevDay) { labelsOut.push(formatDnu(day)); plotLines.push(i); } else labelsOut.push(ts.slice(11, 16));
    prevDay = day;
  });
  const imp = (a) => a.map(num).join(',');
  const jednotka = jednotkaSymbol(u);
  const jednotkaVit = jednotkaVitrSymbol();
  const jednotkaTl = jednotkaTlakSymbol();
  return `<script>
jQuery(function($){
  var chart = new Highcharts.Chart({
    chart: { renderTo:'graf-5-dni', zoomType:'x', backgroundColor:'#ffffff', borderRadius:0 },
    credits: { enabled:false },
    xAxis: {
      categories: ['${labelsOut.map(e).join("','")}'],
      labels: { rotation:-45, align:'right', step:10 },
      plotLines: [${plotLinesOut(plotLines)}]
    },
    yAxis: [{
      // 0 – teploty
      labels: { formatter:function(){ return this.value + ' ${jednotka}'; }, style:{color:'#c4423f'} },
      title: { text:null, style:{color:'#c4423f'} },
      opposite:false
    },{
      // 1 – vlhkost
      title:{ text:null, style:{color:'#33cccc'} },
      labels:{ formatter:function(){ return this.value + ' %'; }, style:{color:'#33cccc'} },
      opposite:true, max:100, ceiling:100
    },{
      // 2 – srážky intenzita (mm/h)
      title:{ text:null, style:{color:'#0066ff'} },
      labels:{ formatter:function(){ return this.value + ' mm/h'; }, style:{color:'#0066ff'} },
      opposite:true
    },{
      // 3 – tlak
      title:{ text:null, style:{color:'#800000'} },
      labels:{ formatter:function(){ return this.value + ' ${jednotkaTl}'; }, style:{color:'#800000'} },
      opposite:true
    },{
      // 4 – osvit
      title:{ text:null, style:{color:'#999900'} },
      labels:{ formatter:function(){ return this.value + ' W'; }, style:{color:'#999900'} },
      opposite:true
    },{
      // 5 – vítr
      title:{ text:null, style:{color:'#3399ff'} },
      labels:{ formatter:function(){ return this.value + ' ${jednotkaVit}'; }, style:{color:'#3399ff'} },
      opposite:true
    },{
      // 6 – srážky kumulativ týdně (mm)
      title:{ text:null, style:{color:'#0047b3'} },
      labels:{ formatter:function(){ return this.value + ' mm'; }, style:{color:'#0047b3'} },
      opposite:true
    }],
    tooltip: {
      shared:false,
      formatter: function () {
        var unit = {
          '${lang.teplota}'         : ' ${jednotka}',
          '${lang.pocteplotazkratka}': ' ${jednotka}',
          '${lang.kumsrazkytyden}'  : ' mm',
          '${lang.vlhkost}'         : ' %',
          '${lang.rosnybod}'        : ' ${jednotka}',
          '${lang.srazky}'          : ' mm/h',
          '${lang.tlak}'            : ' ${jednotkaTl}',
          '${lang.osvit}'           : ' W',
          '${lang.vitr}'            : ' ${jednotkaVit}',
          '${lang.narazy}'          : ' ${jednotkaVit}'
        }[this.series.name] || '';
        return '<b>' + this.x + '</b><br />' +
               '<span style="color:'+this.series.color+'">\\u25CF</span> ' +
               this.series.name + ': <b>' + this.y + unit + '</b>';
      },
      crosshairs: true
    },
    legend: { layout:'horizontal', align:'left', x:6, verticalAlign:'top', y:-5, floating:true, backgroundColor:'#FFFFFF' },

    // ─── pořadí sérií: teploty → kumulativ týdne → ostatní → intenzita srážek ───
    series: [{
      name:'${lang.teplota}',
      type:'spline', color:'#c4423f', yAxis:0,
      data:[${imp(r.t)}], marker:{enabled:false}
    },{
      name:'${lang.pocteplotazkratka}',
      type:'spline', color:'#990099', yAxis:0,
      data:[${imp(r.a)}], marker:{enabled:false}, visible:false
    },{
      name:'${lang.srazky}',
      type:'column', color:'#0066ff', yAxis:2,
      data:[${imp(r.rate)}], marker:{enabled:false}
    },{
      name:'${lang.kumsrazkytyden}',
      type:'spline', color:'#0047b3', yAxis:6,
      data:[${imp(r.cumW)}], marker:{enabled:false}, visible:false
    },{
      name:'${lang.vlhkost}',
      type:'spline', color:'#33cccc', yAxis:1,
      data:[${imp(r.h)}], marker:{enabled:false}, visible:false
    },{
      name:'${lang.rosnybod}',
      type:'spline', color:'#009933', yAxis:0,
      data:[${imp(r.d)}], marker:{enabled:false}, visible:false
    },{
      name:'${lang.tlak}',
      type:'spline', color:'#800000', yAxis:3,
      data:[${imp(r.p)}], marker:{enabled:false}, visible:false
    },{
      name:'${lang.osvit}',
      type:'spline', color:'#e6e600', yAxis:4,
      data:[${imp(r.ex)}], marker:{enabled:false}, visible:false
    },{
      name:'${lang.vitr}',
      type:'spline', color:'#3399ff', yAxis:5,
      data:[${imp(r.w)}], marker:{enabled:false}, visible:false
    },{
      name:'${lang.narazy}',
      type:'spline', color:'#1a5f99', yAxis:5,
      data:[${imp(r.g)}], marker:{enabled:false}, visible:false
    }]
  });

  $(".tabs > li").on('click', function(){ chart.reflow(); });
});
</script>
`;
}

// jednotkaTeploty($v, $u, 1) včetně chování PHP pro NULL (žádná data)
function teplotaKarta(v, u) {
  if (v === null) return u === 'F' ? '32 &deg;F' : ' &deg;C';
  return jednotkaTeploty(v, u, 1);
}

// Řádky za 8 dní se čtou z D1 jednou za 5 minut a sdílí se mezi jazyky a jednotkami (mezipaměť Workeru).
// Jedno načtení stojí ~10 tis. čtených řádků; bez sdílení by běžný provoz vyčerpal denní limit D1 zdarma (5 mil.).
const SLOT = 300;
async function radky(db, slot, c8, ce, c7) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`https://meteo.cache/aktualne-radky/${slot}`);
  if (cache) { const hit = await cache.match(key); if (hit) return hit.json(); }
  const stmt = db.prepare(SQL).bind(c8, ce, c7);
  // raw() = pole hodnot bez názvů sloupců (méně dat z D1); náhrada D1 v tools/ ho nemá
  const rows = typeof stmt.raw === 'function'
    ? await stmt.raw()
    : (await stmt.all()).results.map((o) => SLOUPCE.map((c) => o[c]));
  if (cache) await cache.put(key, new Response(JSON.stringify(rows), { headers: { 'Cache-Control': `public, max-age=${SLOT * 2}` } }));
  return rows;
}

export async function render(ctx) {
  const { db, lang, u } = ctx;
  // výpočet vůči začátku aktuálního 5min okna, ať všechny varianty stránky sdílí stejná data
  const slot = Math.floor(ctx.now.epoch / SLOT) * SLOT;
  const now = mistniCas(slot);
  const cas = now.hms;
  const c1 = `${posunDen(now.ymd, -1)} ${cas}`;
  const c7 = `${posunDen(now.ymd, -7)} ${cas}`;
  const c8 = `${posunDen(now.ymd, -8)} ${cas}`;
  const ce = mistniCas(now.epoch - 7 * 24 * 60 * 60).dt;
  const rows = await radky(db, slot, c8, ce, c7);

  const dnes = `${now.ymd} 00:00:00`;
  let rainWeek = 0; let prevRain = null;
  let minWeek = null; let maxWeek = null; let minToday = null; let maxToday = null;
  const kose24 = []; const kose30 = []; let k24 = null; let k30 = null; let b5 = null; let pre5 = ''; let pul5 = false;
  for (const r of rows) {
    const dt = r[I.date_time];
    // týdenní úhrn srážek (PHP: řádky s rain_daily, přírůstek, při poklesu počitadla celá hodnota)
    const rd = r[RD];
    if (ok(rd)) {
      if (prevRain !== null && dt >= ce) rainWeek += rd >= prevRain ? rd - prevRain : rd;
      prevRain = rd;
    }
    if (dt < c7) continue;
    const t = r[T];
    if (ok(t)) {
      if (minWeek === null || t < minWeek) minWeek = t;
      if (maxWeek === null || t > maxWeek) maxWeek = t;
      if (dt >= dnes) {
        if (minToday === null || t < minToday) minToday = t;
        if (maxToday === null || t > maxToday) maxToday = t;
      }
    }
    // 30min koš (7denní graf): minuty dolů na násobek 30
    const pul30 = dt.charCodeAt(14) >= 51; // desítky minut >= '3'
    if (!k30 || pul30 !== k30.pul || !dt.startsWith(k30.pre)) {
      const pre = dt.slice(0, 14);
      k30 = novaSkupina(`${pre}${pul30 ? '30' : '00'}:00`, pre, pul30);
      kose30.push(k30);
    }
    pridej(k30, r);
    // 24 hodin: 5min koše (FLOOR(UNIX_TIMESTAMP/300)*300) jen z řádků od c1 (koš, do kterého c1 spadá, je proto
    // neúplný jako v MySQL)
    if (dt >= c1) {
      const pul = dt.charCodeAt(15) >= 53; // druhá číslice minut >= '5'
      if (b5 === null || pul !== pul5 || !dt.startsWith(pre5)) {
        pre5 = dt.slice(0, 15); pul5 = pul;
        b5 = `${pre5}${pul ? '5' : '0'}:00`;
        k24 = novaSkupina(b5, pre5, pul);
        kose24.push(k24);
      }
      pridej(k24, r);
    }
  }
  rainWeek = phpRound(rainWeek, 1);

  const nadpis = (t) => `<table class='tabulkaDnes'>
        <tr>
          <td class='radekDnes'><span class='font25 zelena'>${t.toUpperCase()}</span></td>
        </tr>
      </table>`;

  let h = nadpis(lang.graf24hodin);
  h += `<div class='graf' id='graf-24-hodin'>${graf24(kose24, ctx)}</div>`;
  h += `
<div class='karty-wrap'>
  <div class='kartapodgrafy ${barvaRameckuTeploty(minToday)}'>
    <div class='popis'>${lang.mindnes}</div>
    <div class='aktuamens'>${teplotaKarta(minToday, u)}</div>
  </div>

  <div class='kartapodgrafy ${barvaRameckuTeploty(maxToday)}'>
    <div class='popis'>${lang.maxdnes}</div>
    <div class='aktuamens'>${teplotaKarta(maxToday, u)}</div>
  </div>
</div>`;
  h += nadpis(lang.graf5dni);
  h += `<div class='graf' id='graf-5-dni'>${graf7(kose30, ctx)}</div>`;
  h += `
<div class='karty-wrap karty-wrap--tri'>
  <div class='kartapodgrafy ${barvaRameckuTeploty(minWeek)}'>
    <div class='popis'>${lang.nejnizsiteplota.replace(/:+$/, '')}</div>
    <div class='aktuamens'>${teplotaKarta(minWeek, u)}</div>
  </div>

  <div class='kartapodgrafy ${barvaRameckuTeploty(maxWeek)}'>
    <div class='popis'>${lang.nejvyssiteplota.replace(/:+$/, '')}</div>
    <div class='aktuamens'>${teplotaKarta(maxWeek, u)}</div>
  </div>

  <div class='kartapodgrafy ${barvaRameckuSrazky(rainWeek)}'>
    <div class='popis'>${lang.uhrnsrazek ?? 'Úhrn srážek'}</div>
    <div class='aktuamens'>${phpNum(rainWeek)} mm</div>
  </div>
</div>`;
  return h;
}
