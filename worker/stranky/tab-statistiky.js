// Port scripts/tabs/statistiky.php včetně grafů scripts/grafy/statistiky/srazky.php, teplota.php a chardny.php.
// Vše z denních souhrnů (tabulka dny) jedním dotazem; normály jsou konstanty v normaly.js.
import { e, phpRound, jednotkaSymbol, uhrnyPoMesicich } from '../lib.js';
import { TEPLOTNI, SRAZKOVE } from '../normaly.js';
import { prumer } from './tab-dlouhodoby-vyvoj.js';

const SQL = `SELECT d, n, t_min, t_max, t_sum, rain FROM dny ORDER BY d`;

const tg = (t, u) => (u === 'F' ? phpRound(1.8 * Number(t) + 32, 1) : Number(t));
const nadpis = (text) => `<table class='tabulkaDnes'><tr><td class='radekDnes'>
        <span class='font25 zelena'>${text.toUpperCase()}</span>
      </td></tr></table>`;
const J = JSON.stringify;

function grafNormaly(id, labels, jednotkaOsy, barvaOsy, nazev, data, d4, d2, d3, lang, mezery) {
  const [a, b] = mezery;
  return `<script>
jQuery(function($){
  var chart = new Highcharts.Chart({
    chart:{ renderTo:'${id}', zoomType:'x', backgroundColor:'#fff', borderRadius:0 },
    title: {text: '.'},
    credits:{ enabled:false },
    xAxis:{ categories: ${J(labels)}, labels:{ rotation:-45, align:'right' } },
    yAxis:[{
      title:{ text:null, style:{ color:'${barvaOsy}' } },
      labels:{ formatter:function(){ return this.value + ' ${jednotkaOsy}'; }, style:{ color:'${barvaOsy}' } },
      opposite:false
    }],
    tooltip:{ shared:true, crosshairs:true },
    legend:{ layout:'horizontal', align:'left', x:6, verticalAlign:'top', y:-5, floating:true, backgroundColor:'#fff' },
    series:[
      { name:'${nazev}',${a}type:'column', color:'#c01212', yAxis:0, data: ${J(data)},  marker:{enabled:false} },
      { name:'${lang.normal19912020}',${b}type:'column', color:'#2f9e44', yAxis:0, data: ${J(d4)}, marker:{enabled:false} },
      { name:'${lang.normal19812010}',${b}type:'column', color:'#ebb91f', yAxis:0, data: ${J(d2)}, marker:{enabled:false} },
      { name:'${lang.normal19611990}',${b}type:'column', color:'#1260c0', yAxis:0, data: ${J(d3)}, marker:{enabled:false} }
    ]
  });
  $(".tabs > li").on('click', function(){ chart.reflow(); });
});
</script>
`;
}

// srazky.php: měsíční úhrny z přírůstků za posledních 36 měsíců + srážkové normály
function grafSrazky(denniRain, lang) {
  const mesicni = Object.entries(uhrnyPoMesicich(denniRain)).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)).slice(-36);
  if (!mesicni.length) return 'Nemame data!';
  const n = (ym, sl) => SRAZKOVE[parseInt(ym.slice(5, 7), 10)]?.[sl] ?? null;
  return grafNormaly('graf-stat-srazky', mesicni.map(([ym]) => ym), 'mm', '#0066ff', lang.skutecnost ?? 'Skutečnost',
    mesicni.map(([, mm]) => mm), mesicni.map(([ym]) => n(ym, 'normal19912020')), mesicni.map(([ym]) => n(ym, 'normal19812010')),
    mesicni.map(([ym]) => n(ym, 'normal19611990')), lang, ['      ', '  ']);
}

// teplota.php: měsíční průměr teploty za posledních 36 měsíců + teplotní normály
function grafTeplota(rows, lang, u) {
  const mesice = new Map();
  for (const r of rows) {
    const k = r.d.slice(0, 7);
    const m = mesice.get(k) ?? { n: 0, s: 0 };
    m.n += r.n; m.s += r.t_sum ?? 0;
    mesice.set(k, m);
  }
  const posledni = [...mesice].slice(-36);
  if (!posledni.length) return 'Nemame data!';
  const n = (ym, sl) => tg(TEPLOTNI[parseInt(ym.slice(5, 7), 10)][sl], u);
  return grafNormaly('graf-stat-teplota', posledni.map(([ym]) => ym), jednotkaSymbol(u), '#c4423f', lang.prumteplota ?? 'Průměr',
    posledni.map(([, m]) => tg(prumer(m.s, m.n), u)), posledni.map(([ym]) => n(ym, 'normal19912020')),
    posledni.map(([ym]) => n(ym, 'normal19812010')), posledni.map(([ym]) => n(ym, 'normal19611990')), lang, ['             ', '']);
}

// chardny.php: počty charakteristických dní po měsících
function grafCharDny(rows, lang) {
  if (!rows.length) return 'Nemame data!';
  const labels = [];
  const y = [[], [], [], [], [], []];
  let c = [0, 0, 0, 0, 0, 0];
  let mesicpredtim = null; let datumpredtim = null;
  const uloz = () => { labels.push(datumpredtim.slice(0, 7)); c.forEach((v, i) => y[i].push(v)); };
  for (const r of rows) {
    const m = parseInt(r.d.slice(5, 7), 10);
    if (mesicpredtim !== null && m !== mesicpredtim) { uloz(); c = [0, 0, 0, 0, 0, 0]; }
    const max = Number(r.t_max ?? 0); const min = Number(r.t_min ?? 0);
    if (max >= 25) c[0]++;
    if (max >= 30) c[1]++;
    if (min >= 20) c[2]++;
    if (min < 0) c[3]++;
    if (max < 0) c[4]++;
    if (max < -10) c[5]++;
    mesicpredtim = m;
    datumpredtim = r.d;
  }
  if (datumpredtim) uloz();
  return `<script>
jQuery(function($){
  var chart = new Highcharts.Chart({
    chart:{ renderTo:'graf-stat-chardny', zoomType:'x', backgroundColor:'#fff', borderRadius:0 },
    credits:{ enabled:false },
    xAxis:{ categories: ${J(labels)}, labels:{ rotation:-45, align:'right' } },
    yAxis:[{
      title:{ text:null, style:{ color:'#c4423f' } },
      labels:{ formatter:function(){ return this.value; }, style:{ color:'#c4423f' } },
      opposite:false
    }],
    tooltip:{ shared:true, crosshairs:true },
    legend:{ layout:'horizontal', align:'left', x:6, verticalAlign:'top', y:-5, floating:true, backgroundColor:'#fff' },
    series:[
      { name:'${lang.letnidny}',    type:'column', color:'#ff6600', yAxis:0, data: ${J(y[0])}, marker:{enabled:false} },
      { name:'${lang.tropickedny}', type:'column', color:'#ff3300', yAxis:0, data: ${J(y[1])}, marker:{enabled:false} },
      { name:'${lang.tropickenoci}',type:'column', color:'#ff944d', yAxis:0, data: ${J(y[2])}, marker:{enabled:false}, visible:false },
      { name:'${lang.mrazovedny}',  type:'column', color:'#83b2e3', yAxis:0, data: ${J(y[3])}, marker:{enabled:false} },
      { name:'${lang.ledovedny}',   type:'column', color:'#4c8aca', yAxis:0, data: ${J(y[4])}, marker:{enabled:false} },
      { name:'${lang.arktickedny}', type:'column', color:'#3573b1', yAxis:0, data: ${J(y[5])}, marker:{enabled:false} }
    ]
  });
  $(".tabs > li").on('click', function(){ chart.reflow(); });
});
</script>
`;
}

export async function render(ctx) {
  const { db, lang, u } = ctx;
  const { results: rows } = await db.prepare(SQL).all();
  // denní úhrny srážek (stejně jako denniUhrnySrazek v lib.js, jen bez dalšího čtení tabulky dny)
  const denniRain = {};
  for (const r of rows) denniRain[r.d] = Number(r.rain);

  let h = '';
  // ── Srážky
  h += `${nadpis(lang.grafstatistikysrazky)}
      <div class='graf' id='graf-stat-srazky'>`;
  h += grafSrazky(denniRain, lang);
  h += '</div>';

  // ── Teplota
  h += `${nadpis(lang.grafstatistikyteplota)}
      <div class='graf' id='graf-stat-teplota'>`;
  h += grafTeplota(rows, lang, u);
  h += '</div>';

  const url = 'https://www.chmi.cz/historicka-data/pocasi/uzemni-teploty';
  h += `<div style="text-align:left">${e(lang.statistikyzdroj_prefix)} `
    + `<a href="${e(url)}" target="_blank" rel="noopener" style="color:#00a186;text-decoration:underline">${e(lang.statistikyzdroj_label)}</a>`
    + '</div>';

  // ── Charakteristické dny
  h += `${nadpis(lang.grafcharakteristickedny)}
      <div class='graf' id='graf-stat-chardny'>`;
  h += grafCharDny(rows, lang);
  h += '</div>';

  const legenda = [
    ['#ff6600', lang.legend_summer_day],
    ['#ff3300', lang.legend_tropical_day],
    ['#ff944d', lang.legend_tropical_night],
    ['#83b2e3', lang.legend_frost_day],
    ['#4c8aca', lang.legend_ice_day],
    ['#3573b1', lang.legend_arctic_day],
  ];
  h += '<div style="text-align:left">';
  h += `<strong>${e(lang.legend_title)}</strong>`;
  h += '<ul class="legend-list">';
  for (const [c, t] of legenda) {
    h += `<li class="legend-item"><span class="legend-swatch" style="background-color:${e(c)}"></span><span>${e(t)}</span></li>`;
  }
  h += '</ul></div>';
  return h;
}
