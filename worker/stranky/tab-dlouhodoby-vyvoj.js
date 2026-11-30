// Port scripts/tabs/dlouhodoby-vyvoj.php včetně grafů scripts/grafy/dlouhodoby-vyvoj/30-dni.php, 3-roky.php a roky.php.
// Vše se počítá z denních souhrnů (tabulka dny) jedním dotazem – D1 přečte jen tolik řádků, kolik je dní s měřením.
// Průměr za období = SUM(*_sum) / SUM(n), tedy přesně AVG přes všechna měření období jako v MySQL.
import {
  phpRound, phpNum, formatDnu, posunDen, jednotkaTeploty, jednotkaGrafu, jednotkaVitrSymbol, jednotkaTlakSymbol,
  barvaRameckuTeploty, barvaRameckuSrazkyMesic, barvaRameckuSrazkyRok, uhrnyPoMesicich, uhrnyPoRocich,
} from '../lib.js';
import { SRAZKOVE } from '../normaly.js';

const SQL = `SELECT d, n, t_min, t_max, t_sum, dp_sum, h_sum, p_sum, e_sum, w_sum, rain FROM dny ORDER BY d`;

// MySQL AVG nad DECIMAL(…,1) vrací DECIMAL s 5 desetinnými místy (nad TINYINT se 4), PHP pak dělá round(…, 1)
export function prumer(sum, n, scale = 5) {
  if (!n || sum === null || sum === undefined) return 0;
  return phpRound(phpRound(Number(sum) / n, scale), 1);
}

// Souhrn skupiny dní (jako GROUP BY v MySQL)
export function souhrn(dny) {
  let n = 0, tmin = null, tmax = null;
  const s = { t: 0, dp: 0, h: 0, p: 0, e: 0, w: 0 };
  for (const r of dny) {
    n += r.n;
    if (r.t_min !== null && (tmin === null || r.t_min < tmin)) tmin = r.t_min;
    if (r.t_max !== null && (tmax === null || r.t_max > tmax)) tmax = r.t_max;
    s.t += r.t_sum ?? 0; s.dp += r.dp_sum ?? 0; s.h += r.h_sum ?? 0; s.p += r.p_sum ?? 0; s.e += r.e_sum ?? 0; s.w += r.w_sum ?? 0;
  }
  return {
    n, tmin, tmax,
    tAvg: prumer(s.t, n), dew: prumer(s.dp, n), hum: prumer(s.h, n, 4), qnh: prumer(s.p, n), exp: prumer(s.e, n), wind: prumer(s.w, n),
  };
}

function skupiny(rows, klic) {
  const m = new Map();
  for (const r of rows) { const k = klic(r.d); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return m;
}

// jednotkaTeploty($t, $u, 0) v grafu: číslo (°F zaokrouhlené na 1 desetinné místo)
const tg = (t, u) => (u === 'F' ? phpRound(1.8 * Number(t) + 32, 1) : Number(t));

function rady(souhrny, rain, u) {
  const y = { max: [], avg: [], min: [], rain: [], dew: [], hum: [], qnh: [], exp: [], wind: [] };
  for (const [s, mm] of souhrny.map((x, i) => [x, rain[i]])) {
    y.max.push(tg(s.tmax ?? 0, u));
    y.avg.push(tg(s.tAvg, u));
    y.min.push(tg(s.tmin ?? 0, u));
    y.rain.push(mm);
    y.dew.push(tg(s.dew, u));
    y.hum.push(s.hum);
    y.qnh.push(s.qnh);
    y.exp.push(s.exp);
    y.wind.push(s.wind);
  }
  return y;
}

function graf(id, labels, y, ctx, komentare) {
  const { lang } = ctx;
  const jednotka = jednotkaGrafu(ctx.u);
  const k = (txt) => (komentare ? `\n      // ${txt}` : '');
  const J = JSON.stringify;
  return `<script>
jQuery(function($){
  var chart = new Highcharts.Chart({
    chart: { renderTo:'${id}', zoomType:'x', backgroundColor:'#fff', borderRadius:0 },
    credits:{ enabled:false },
    xAxis: { categories: ${J(labels)}, labels:{ rotation:-45, align:'right' } },
    yAxis: [{${k('Teploty')}
      labels:{ formatter:function(){ return this.value + ' ${jednotka}'; }, style:{ color:'#c4423f' } },
      title:{ text:null, style:{ color:'#c4423f' } }, opposite:false
    },{${k('Srážky')}
      labels:{ formatter:function(){ return this.value + ' mm'; }, style:{ color:'#0066ff' } },
      title:{ text:null, style:{ color:'#0066ff' } }, opposite:true
    },{${k('Vlhkost')}
      labels:{ formatter:function(){ return this.value + ' %'; }, style:{ color:'#33cccc' } },
      title:{ text:null, style:{ color:'#33cccc' } }, max:100, ceiling:100, opposite:true
    },{${k('Tlak')}
      labels:{ formatter:function(){ return this.value + ' ${jednotkaTlakSymbol()}'; }, style:{ color:'#800000' } },
      title:{ text:null, style:{ color:'#800000' } }, opposite:true
    },{${k('Osvit')}
      labels:{ formatter:function(){ return this.value + ' W'; }, style:{ color:'#999900' } },
      title:{ text:null, style:{ color:'#999900' } }, opposite:true
    },{${k('Vítr')}
      labels:{ formatter:function(){ return this.value + ' ${jednotkaVitrSymbol()}'; }, style:{ color:'#3399ff' } },
      title:{ text:null, style:{ color:'#3399ff' } }, opposite:true
    }],
    tooltip:{ shared:true, crosshairs:true },
    legend:{ layout:'horizontal', align:'left', x:6, verticalAlign:'top', y:-5, floating:true, backgroundColor:'#fff' },
    series: [
      { name:'${lang.avg}',  type:'spline', color:'#ebb91f', yAxis:0, data:${J(y.avg)}, marker:{enabled:false} },
      { name:'${lang.max}',  type:'spline', color:'#c01212', yAxis:0, data:${J(y.max)}, marker:{enabled:false} },
      { name:'${lang.min}',  type:'spline', color:'#1260c0', yAxis:0, data:${J(y.min)}, marker:{enabled:false} },
      { name:'${lang.srazky}', type:'column', color:'#0066ff', yAxis:1, data:${J(y.rain)}, marker:{enabled:false} },

      { name:'${lang.rosnybod}',  type:'spline', color:'#009933', yAxis:0, data:${J(y.dew)}, marker:{enabled:false}, visible:false },
      { name:'${lang.vlhkost}',   type:'spline', color:'#33cccc', yAxis:2, data:${J(y.hum)}, marker:{enabled:false}, visible:false },
      { name:'${lang.tlak}',      type:'spline', color:'#800000', yAxis:3, data:${J(y.qnh)}, marker:{enabled:false}, visible:false },
      { name:'${lang.osvit}',     type:'spline', color:'#e6e600', yAxis:4, data:${J(y.exp)}, marker:{enabled:false}, visible:false },
      { name:'${lang.vitr}',      type:'spline', color:'#3399ff', yAxis:5, data:${J(y.wind)}, marker:{enabled:false}, visible:false }
    ]
  });

  $(".tabs > li").on('click', function(){ chart.reflow(); });
});
</script>
`;
}

const nadpis = (text) => `<table class='tabulkaDnes'><tr><td class='radekDnes'>
        <span class='font25 zelena'>${text.toUpperCase()}</span>
      </td></tr></table>`;

function karty(ctx, min, max, popisMin, popisMax, popisSrazky, srazky, barvaSrazky, norm) {
  const { lang, u } = ctx;
  return `
  <div class='karty-wrap karty-wrap--tri'>
    <div class='kartapodgrafy ${barvaRameckuTeploty(min)}'>
      <div class='popis'>${popisMin}</div>
      <div class='aktuamens'>${jednotkaTeploty(min, u, 1)}</div>
    </div>
    <div class='kartapodgrafy ${barvaRameckuTeploty(max)}'>
      <div class='popis'>${popisMax}</div>
      <div class='aktuamens'>${jednotkaTeploty(max, u, 1)}</div>
    </div>
    <div class='kartapodgrafy ${barvaSrazky(srazky)}'>
      <div class='popis'>${popisSrazky}</div>
      <div class='aktuamens'>${phpNum(srazky)} mm${norm}</div>
    </div>
  </div>`;
}

export async function render(ctx) {
  const { db, lang, u, now } = ctx;
  const { results: rows } = await db.prepare(SQL).all();
  if (!rows.length) return 'Nemame data!';

  // denní úhrny srážek (stejně jako denniUhrnySrazek v lib.js, jen bez dalšího čtení tabulky dny)
  const denniRain = {};
  for (const r of rows) denniRain[r.d] = Number(r.rain);
  const mesicniRain = uhrnyPoMesicich(denniRain);
  const rocniRain = uhrnyPoRocich(denniRain);

  const ym = now.ymd.slice(0, 7);
  const rok = now.ymd.slice(0, 4);
  const mesic = parseInt(now.ymd.slice(5, 7), 10);
  const srazkymesic = mesicniRain[ym] ?? 0;
  const srazkyrok = rocniRain[rok] ?? 0;
  // PHP: (float) nad NULL dává 0
  const sm = souhrn(rows.filter((r) => r.d.startsWith(ym)));
  const sr = souhrn(rows.filter((r) => r.d.startsWith(rok)));
  const normMesic = SRAZKOVE[mesic]?.normal19912020 ?? null;
  const normRok = SRAZKOVE[0]?.normal19912020 ?? null;

  let h = '';

  // --- 30 dní: teploty + srážky
  h += nadpis(lang.graf30dniteplota);
  h += "<div class='graf' id='graf-30-dni'>";
  {
    const od = posunDen(now.ymd, -29);
    const dny = rows.filter((r) => r.d >= od);
    if (!dny.length) h += 'Nemame data!';
    else {
      const s = dny.map((r) => souhrn([r]));
      h += graf('graf-30-dni', dny.map((r) => formatDnu(r.d)), rady(s, dny.map((r) => denniRain[r.d] ?? 0), u), ctx, true);
    }
  }
  h += '</div>';
  h += karty(ctx, sm.tmin ?? 0, sm.tmax ?? 0, lang.minmesic, lang.maxmesic, lang.uhrnsrazekmesic, srazkymesic, barvaRameckuSrazkyMesic,
    normMesic !== null ? ` <span class='normal'>(${lang.normalzkr} ${normMesic} mm)</span>` : '');

  // --- 3 roky: měsíční hodnoty
  h += nadpis(lang.graf3rokyteplota);
  h += "<div class='graf' id='graf-3-roky'>";
  {
    const mesice = [...skupiny(rows, (d) => d.slice(0, 7))].slice(-36);
    h += graf('graf-3-roky', mesice.map(([k]) => k), rady(mesice.map(([, v]) => souhrn(v)), mesice.map(([k]) => mesicniRain[k] ?? 0), u), ctx, false);
  }
  h += '</div>';
  h += karty(ctx, sr.tmin ?? 0, sr.tmax ?? 0, lang.minrok, lang.maxrok, lang.uhrnsrazekrok, srazkyrok, barvaRameckuSrazkyRok,
    normRok !== null ? ` <span class='normal'>(${lang.normalzkr} ${normRok} mm/${lang.rokzkr})</span>` : '');

  // --- roky: roční hodnoty
  h += nadpis(lang.grafrokyhodnoty);
  h += "<div class='graf' id='graf-roky'>";
  {
    const roky = [...skupiny(rows, (d) => d.slice(0, 4))];
    const labels = roky.map(([y]) => (y === '2024' ? `${y} (${lang.rok2024poznamka ?? 'od 13. 11.'})` : y));
    h += graf('graf-roky', labels, rady(roky.map(([, v]) => souhrn(v)), roky.map(([y]) => rocniRain[y] ?? 0), u), ctx, false);
  }
  h += '</div>';
  return h;
}
