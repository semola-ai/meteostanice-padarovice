// Záložka Historie (port scripts/tabs/historie.php včetně grafu scripts/grafy/historie.php).
// Den přichází v URL jako v PHP: ?den=YYYY-MM-DD&typ=0 (formulář posílá GET na index.php#historie, chybí-li den, bere se včerejšek).
// Čte jen řádky vybraného dne (rozsah textového date_time = primární klíč), jeden dotaz.
import { e, phpRound, phpNum, jednotkaTeploty, jednotkaGrafu, jednotkaVitrSymbol, jednotkaTlakSymbol, formatDnu, barvaRameckuTeploty, posunDen } from '../lib.js';

// 10min buckety jako v PHP (SEC_TO_TIME(FLOOR(TIME_TO_SEC(TIME(date_time))/600)*600)).
// LAG jen v rámci dne jako v PHP (WHERE je uvnitř poddotazu): první měření dne má přírůstek srážek 0.
// Průměry počítá JS ze SUM a COUNT, aby zaokrouhlení odpovídalo AVG nad DECIMAL v MySQL.
const SQL = `
SELECT substr(date_time, 12, 4) || '0' AS b,
  SUM(temperature) AS s_t, COUNT(temperature) AS c_t,
  SUM(temperature_apparent) AS s_a, COUNT(temperature_apparent) AS c_a,
  SUM(humidity) AS s_h, COUNT(humidity) AS c_h,
  SUM(dew_point) AS s_d, COUNT(dew_point) AS c_d,
  SUM(CASE WHEN prev IS NULL THEN 0 WHEN rain_daily >= prev THEN rain_daily - prev ELSE rain_daily END) AS rain_inc,
  SUM(pressure_QNH) AS s_p, COUNT(pressure_QNH) AS c_p,
  SUM(exposure) AS s_e, COUNT(exposure) AS c_e,
  SUM(wind_speed) AS s_w, COUNT(wind_speed) AS c_w,
  MIN(temperature) AS t_min, MAX(temperature) AS t_max
FROM (
  SELECT date_time, temperature, temperature_apparent, humidity, dew_point, rain_daily, pressure_QNH, exposure, wind_speed,
         LAG(rain_daily) OVER (ORDER BY date_time) AS prev
  FROM mereni
  WHERE date_time >= ?1 AND date_time < ?2
) x
GROUP BY b
ORDER BY b`;

// AVG nad DECIMAL(…,scale) v MySQL: přesný podíl zaokrouhlený (half-up) na scale + 4 desetinná místa; bez hodnot NULL → 0 po (float)
function mysqlAvg(sum, count, scale = 1) {
  if (!count || sum === null || sum === undefined) return 0;
  const num = Math.round(Number(sum) * 10 ** scale) * 10 ** 4; // jednotky 10^-(scale+4)
  const a = Math.abs(num);
  let q = Math.floor(a / count);
  if (2 * (a - q * count) >= count) q += 1;
  return (num < 0 ? -q : q) / 10 ** (scale + 4);
}

// výpis floatu jako PHP (včetně „-0“)
const pf = (v) => (Object.is(v, -0) ? '-0' : phpNum(v));
// jednotkaTeploty(v, u, 1), ale s „-0 °F“ jako v PHP (lib.js by vypsal „0“)
const teplotaZnak = (v, u) => (u === 'F' && Object.is(phpRound(1.8 * v + 32, 1), -0) ? '-0 &deg;F' : jednotkaTeploty(v, u, 1));

function graf(rows, ctx) {
  const { lang, u } = ctx;
  const labels = []; const yT = []; const yApp = []; const yHum = []; const yDew = []; const yRain = [];
  const yPress = []; const yExpo = []; const yWind = [];
  // round(jednotkaTeploty(v, $u, 0), 1); přímo, ať zůstane „-0“ jako v PHP
  const tepl = (v) => {
    const x = u === 'F' ? phpRound(1.8 * v + 32, 1) : v;
    return Object.is(x, -0) ? -0 : phpRound(x, 1);
  };
  for (const r of rows) {
    labels.push(r.b);
    yT.push(tepl(mysqlAvg(r.s_t, r.c_t)));
    yApp.push(tepl(mysqlAvg(r.s_a, r.c_a)));
    yHum.push(phpRound(mysqlAvg(r.s_h, r.c_h, 0), 1));
    yDew.push(tepl(mysqlAvg(r.s_d, r.c_d)));
    yRain.push(phpRound(Math.max(0, Number(r.rain_inc ?? 0)), 2));
    yPress.push(phpRound(mysqlAvg(r.s_p, r.c_p), 1));
    yExpo.push(phpRound(mysqlAvg(r.s_e, r.c_e), 1));
    yWind.push(phpRound(mysqlAvg(r.s_w, r.c_w), 1));
  }
  const data = (a) => a.map(pf).join(', ');
  const jednotka = jednotkaGrafu(u);
  const jednotkaVit = jednotkaVitrSymbol();
  const jednotkaTl = jednotkaTlakSymbol();
  return `<script type="text/javascript">
  $(function () {
    var chart;
    $(document).ready(function () {
      chart = new Highcharts.Chart({
        chart: {renderTo: 'graf-historie', zoomType: 'x', backgroundColor: '#ffffff', borderRadius: 0},
        credits: {enabled: 0},
        xAxis: {
          categories: ['${labels.join("','")}'],
          labels: {rotation: -45, align: 'right', step: 3}
        },
        yAxis: [{
          labels: { formatter: function(){ return this.value + ' ${jednotka}'; }, style: {color: '#c4423f'} },
          title: { text: null, style: {color: '#c4423f'} },
          opposite: false
        }, {
          title: { text: null, style: {color: '#33cccc'} },
          labels: { formatter: function(){ return this.value + ' %'; }, style: {color: '#33cccc'} },
          opposite: true, max: 100, ceiling: 100
        }, {
          title: { text: null, style: {color: '#0066ff'} },
          labels: { formatter: function(){ return this.value + ' mm'; }, style: {color: '#0066ff'} },
          opposite: true
        }, {
          title: { text: null, style: {color: '#800000'} },
          labels: { formatter: function(){ return this.value + ' ${jednotkaTl}'; }, style: {color: '#800000'} },
          opposite: true
        }, {
          title: { text: null, style: {color: '#999900'} },
          labels: { formatter: function(){ return this.value + ' W'; }, style: {color: '#999900'} },
          opposite: true
        }, {
          title: { text: null, style: {color: '#3399ff'} },
          labels: { formatter: function(){ return this.value + ' ${jednotkaVit}'; }, style: {color: '#3399ff'} },
          opposite: true
        }],
        tooltip: {
          formatter: function () {
            var unit = {
              '${lang.teplota}': '${jednotka}',
              '${lang.pocteplota}': '${jednotka}',
              '${lang.vlhkost}': '%',
              '${lang.rosnybod}': '${jednotka}',
              '${lang.srazky}': ' mm',
              '${lang.tlak}': ' ${jednotkaTl}',
              '${lang.osvit}': ' W',
              '${lang.vitr}': ' ${jednotkaVit}'
            }[this.series.name];
            return '<b>' + this.x + '</b><br /><b>' + this.y + ' ' + unit + '</b>';
          },
          crosshairs: true
        },
        legend: {
          layout: 'horizontal', align: 'left', x: 6,
          verticalAlign: 'top', y: -5, floating: true, backgroundColor: '#FFFFFF'
        },
        series: [{
          name: '${lang.teplota}',
          type: 'spline', color: '#c4423f', yAxis: 0,
          data: [${data(yT)}],
          marker: {enabled: false}
        }, {
          name: '${lang.pocteplota}',
          type: 'spline', color: '#990099', yAxis: 0,
          data: [${data(yApp)}],
          marker: {enabled: false}, visible: false
        }, {
          name: '${lang.vlhkost}',
          type: 'spline', color: '#33cccc', yAxis: 1,
          data: [${data(yHum)}],
          marker: {enabled: false}, visible: false
        }, {
          name: '${lang.rosnybod}',
          type: 'spline', color: '#009933', yAxis: 0,
          data: [${data(yDew)}],
          marker: {enabled: false}, visible: false
        }, {
          name: '${lang.srazky}',
          type: 'column', color: '#0066ff', yAxis: 2,
          data: [${data(yRain)}],
          marker: {enabled: false}        }, {
          name: '${lang.tlak}',
          type: 'spline', color: '#800000', yAxis: 3,
          data: [${data(yPress)}],
          marker: {enabled: false}, visible: false
        }, {
          name: '${lang.osvit}',
          type: 'spline', color: '#e6e600', yAxis: 4,
          data: [${data(yExpo)}],
          marker: {enabled: false}, visible: false
        }, {
          name: '${lang.vitr}',
          type: 'spline', color: '#3399ff', yAxis: 5,
          data: [${data(yWind)}],
          marker: {enabled: false}, visible: false
        }]
      });

      $(".tabs > li").on('click', function(){ chart.reflow(); });
    });
  });
</script>
`;
}

export async function render(ctx) {
  const { db, url, lang, l, u, now } = ctx;
  const denParam = url.searchParams.get('den');
  const den = denParam !== null && /^\d{4}-\d{2}-\d{2}$/.test(denParam) ? denParam : posunDen(now.ymd, -1);

  let h = `<form method='GET' action='#historie'>
  <fieldset>
    <legend>${lang.zobrazitden}</legend>
    <input type='hidden' name='ja' value='${e(l)}'>
    <input type='hidden' name='je' value='${e(u)}'>
    <input type='hidden' name='typ' value='0'>
    <p>
      <label for='den'>${lang.den}:</label>
      <input type='text' name='den' id='den' value='${e(den)}' autocomplete='off'>
      <input type='submit' class='submit' name='odeslani' value='${lang.zobrazit}'>
    </p>
  </fieldset>
</form>`;

  if (url.searchParams.get('typ') !== '0') return h;

  h += `<table class='tabulkaVHlavicce'><tr>
          <td class='radekDnes'><span class='font25 zelena'>${formatDnu(den)}</span></td>
        </tr></table>`;

  // řádky jednoho dne: 'YYYY-MM-DD 00:00:00' ≤ date_time < 'YYYY-MM-DD 99' (index primárního klíče)
  const { results: rows } = await db.prepare(SQL).bind(`${den} 00:00:00`, `${den} 99`).all();

  h += "<div class='graf' id='graf-historie'>";
  h += rows.length ? graf(rows, ctx) : 'Nemame data!';
  h += '</div>';

  // min/max teplota dne (PHP: druhý dotaz MIN/MAX nad stejným dnem)
  let minT = null; let maxT = null;
  for (const r of rows) {
    if (r.t_min !== null && r.t_min !== undefined && (minT === null || Number(r.t_min) < minT)) minT = Number(r.t_min);
    if (r.t_max !== null && r.t_max !== undefined && (maxT === null || Number(r.t_max) > maxT)) maxT = Number(r.t_max);
  }
  if (minT !== null) {
    h += `<div class='aktualneMensi${barvaRameckuTeploty(minT)}'>
              <div class='aktualneOdskok'>
                ${lang.nejnizsiteplota}<br>
                <font class='aktuamens'>${teplotaZnak(minT, u)}</font>
              </div>
            </div>`;
  }
  if (maxT !== null) {
    h += `<div class='aktualneMensi vpravo${barvaRameckuTeploty(maxT)}'>
              <div class='aktualneOdskok'>
                ${lang.nejvyssiteplota}<br>
                <font class='aktuamens'>${teplotaZnak(maxT, u)}</font>
              </div>
            </div>`;
  }
  return h;
}
