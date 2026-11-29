// Záložka Rekordy (port scripts/tabs/rekordy.php).
// Denní agregáty se berou z tabulky dny (stejné hodnoty jako první dotaz v PHP), srážky z denniUhrnySrazek (dny.rain).
// Měsíční průměr teploty = SUM(t_sum) / SUM(n), tedy průměr přes všechna měření měsíce jako AVG v MySQL.
// Čte jen tabulku dny (2× řádově stovky řádků), mereni vůbec.
import {
  e, phpRound, phpNum, jednotkaTeploty, jednotkaVitr, jednotkaTlak, formatDnu, mistniCas, mistniNaEpochu,
  barvaRameckuTeploty, barvaRameckuOsvit, barvaRameckuVlhkost, barvaRameckuSrazky, barvaRameckuSrazkyMesic,
  barvaRameckuSrazkyRok, barvaRameckuTlak, barvaRameckuVitr, barvaRameckuUV,
  denniUhrnySrazek, uhrnyPoMesicich, uhrnyPoRocich, klouzaveTydenniUhrny,
} from '../lib.js';

const SHOW_HEADLINE = true;
const TOP_N = 10;

const BARVY = {
  barvaRameckuTeploty, barvaRameckuOsvit, barvaRameckuVlhkost, barvaRameckuSrazky, barvaRameckuSrazkyMesic,
  barvaRameckuSrazkyRok, barvaRameckuTlak, barvaRameckuVitr, barvaRameckuUV,
};

const SQL_DNY = `SELECT d, n, t_min, t_max, t_sum, a_min, a_max, dp_max, h_min, p_min, p_max,
  w_max, w_sum, g_max, e_max, uvi_max, rr_max, re_max FROM dny ORDER BY d`;

const plna = (v) => v !== null && v !== undefined && v !== '';

// TOP N řádků podle klíče (stabilní řazení jako usort v PHP 8), řádky bez hodnoty vynechá
function topN(rows, key, order = 'DESC', limit = TOP_N) {
  const out = rows.filter((r) => plna(r[key]));
  out.sort((x, y) => (order === 'ASC' ? Number(x[key]) - Number(y[key]) : Number(y[key]) - Number(x[key])));
  return out.slice(0, limit);
}
const extrem = (rows, key, order = 'DESC') => topN(rows, key, order, 1)[0] ?? null;
const dnyMesice = (dny, m) => dny.filter((r) => parseInt(String(r.d).slice(5, 7), 10) === m);
const mesiceMesice = (mesice, m) => mesice.filter((r) => parseInt(String(r.ym).slice(5, 7), 10) === m);
const dnuVMesici = (ym) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();

// jen celé naměřené měsíce (měření na začátku i na konci měsíce, ne běžící měsíc)
function uplneMesice(mesice, dny, bezici, okraj = 2) {
  const pokryti = {};
  for (const r of dny) {
    const ym = String(r.d).slice(0, 7);
    (pokryti[ym] ??= {})[parseInt(String(r.d).slice(8, 10), 10)] = true;
  }
  return mesice.filter((r) => {
    const ym = String(r.ym).slice(0, 7);
    if (ym >= bezici) return false;
    const dnyMes = pokryti[ym];
    if (!dnyMes) return false;
    const pocetDnu = dnuVMesici(ym);
    let zacatek = false;
    for (let d = 1; d <= okraj; d++) if (dnyMes[d]) { zacatek = true; break; }
    let konec = false;
    for (let d = pocetDnu; d > pocetDnu - okraj; d--) if (dnyMes[d]) { konec = true; break; }
    return zacatek && konec;
  });
}

// 'YYYY-MM-DD' → 'j. n.' / 'n. Y' / 'Y'
const ymd = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d)); return [m[1], parseInt(m[2], 10), parseInt(m[3], 10)]; };
const fmtJN = (d) => { const [, mo, da] = ymd(d); return `${da}. ${mo}.`; };

export async function render(ctx) {
  const { db, lang, u, now } = ctx;
  const { results: dnyRaw } = await db.prepare(SQL_DNY).all();
  const denniRain = await denniUhrnySrazek(db);

  const dny = dnyRaw.map((r) => ({
    ...r,
    d: String(r.d),
    w_avg: plna(r.w_sum) && r.n ? Number(r.w_sum) / Number(r.n) : null,
    rain: denniRain[String(r.d)] ?? 0,
  }));

  const tydny = klouzaveTydenniUhrny(denniRain);
  const mesRows = Object.entries(uhrnyPoMesicich(denniRain)).map(([ym, mm]) => ({ d: `${ym}-01`, mm }));
  const rokRows = Object.entries(uhrnyPoRocich(denniRain)).map(([y, mm]) => ({ d: `${y}-01-01`, mm }));

  // měsíční agregát (chronologicky jako GROUP BY YEAR, MONTH)
  const mesicniRain = uhrnyPoMesicich(denniRain);
  const mesMap = new Map();
  for (const r of dny) {
    const ym = r.d.slice(0, 7);
    const m = mesMap.get(ym) ?? { ym: `${ym}-01`, s: 0, n: 0, maT: false };
    if (plna(r.t_sum)) { m.s += Number(r.t_sum); m.maT = true; }
    m.n += Number(r.n);
    mesMap.set(ym, m);
  }
  const mesice = [...mesMap.values()].map((m) => ({
    ym: m.ym,
    t_avg: m.maT && m.n ? m.s / m.n : null,
    rain: mesicniRain[m.ym.slice(0, 7)] ?? 0,
  }));

  if (!dny.length) return `<p>${e(lang.err_ajax_nodata)}</p>`;

  const bezici = now.ymd.slice(0, 7);
  const uplne = uplneMesice(mesice, dny, bezici);
  const mesiceUplne = uplne.length ? uplne : mesice;

  // formátovače hodnot (stejný výstup jako PHP)
  // jednotkaTeploty(round(v, 1), $u, 1); PHP vypíše i „-0“ (lib.js by dal „0“)
  const fmtTeplota = (v) => {
    const r = phpRound(Number(v), 1);
    const x = u === 'F' ? phpRound(1.8 * r + 32, 1) : r;
    return Object.is(x, -0) ? `-0 ${u === 'F' ? '&deg;F' : '&deg;C'}` : jednotkaTeploty(r, u, 1);
  };
  const fmtVitr = (v) => jednotkaVitr(Number(v), true);
  const fmtTlak = (v) => jednotkaTlak(Number(v), true);
  const fmtMm = (v) => `${phpNum(phpRound(Number(v), 1))} mm`;
  const fmtMmH = (v) => `${phpNum(phpRound(Number(v), 1))} mm/h`;
  const fmtProcent = (v) => `${phpNum(phpRound(Number(v)))} %`;
  const fmtOsvit = (v) => `${phpNum(phpRound(Number(v)))} W/m<sup>2</sup>`;
  const fmtUvi = (v) => phpNum(phpRound(Number(v), 1));

  let h = '';
  const nadpis = (text) => {
    h += `<table class='tabulkaDnes'>
          <tr><td class='radekDnes'>
            <span class='font25 zelena'>${text.toLocaleUpperCase('cs-CZ')}</span>
          </td></tr>
        </table>`;
  };
  const dlazdice = (barva, popis, hodnota, datum, napoveda = null) => {
    let label = popis.replace(/:+$/, '');
    if (napoveda) {
      const odrazky = napoveda.body.map((radek) => `<li>${e(radek)}</li>`).join('');
      label = `<div class='tooltip'>${label}<span class='tooltiptext siroky'>${e(napoveda.uvod)}<ul>${odrazky}</ul></span></div>`;
    }
    h += `<div class='dlazdice${barva}'>
          <div class='dl-popis'>${label}</div>
          <div class='dl-hodnota'>${hodnota}</div>
          <div class='dl-datum'>${datum}</div>
        </div>`;
  };
  const tabulka = (title, headLeft, headRight, rows, left, right) => {
    h += `<table>
          <tr class='zelenyRadek'><td colspan='2' class='radek'>${title}</td></tr>
          <tr class='modryRadek'>
            <td class='radek'>${headLeft}</td>
            <td class='radek'>${headRight}</td>
          </tr>`;
    for (const r of rows) h += `<tr><td>${left(r)}</td><td>${right(r)}</td></tr>`;
    h += '</table>';
  };
  const tabDny = (title, key, order, head, fmt) => tabulka(title, lang.den, head, topN(dny, key, order, TOP_N),
    (r) => formatDnu(r.d), (r) => fmt(r[key]));
  const tabMesice = (title, key, order, head, fmt) => tabulka(title, lang.mesic, head, topN(mesiceUplne, key, order, TOP_N),
    (r) => String(r.ym).slice(0, 7), (r) => fmt(r[key]));

  // ---- rekordy pro dnešní datum (napříč roky)
  if (SHOW_HEADLINE) {
    const dnesniDen = fmtJN(now.ymd);
    const dnesek = dny.filter((r) => r.d.slice(5) === now.ymd.slice(5));
    if (dnesek.length) {
      // v lang.js je datum zapečené při převodu, PHP ho skládá z date("j. n.")
      nadpis(String(lang.rekordydatum).replace(/\d{1,2}\. \d{1,2}\.$/, dnesniDen));
      h += "<div class='rekordy-tridlazdice'>";
      for (const [key, order, popis, fmt, barva] of [
        ['t_max', 'DESC', lang.nejvyssiteplota, fmtTeplota, barvaRameckuTeploty],
        ['t_min', 'ASC', lang.nejnizsiteplota, fmtTeplota, barvaRameckuTeploty],
        ['rain', 'DESC', lang.nejvyssiuhrn, fmtMm, barvaRameckuSrazky],
      ]) {
        const r = extrem(dnesek, key, order);
        if (!r) continue;
        const v = Number(r[key]);
        dlazdice(barva(v), popis, fmt(v), r.d.slice(0, 4));
      }
      h += '</div>';
    }
  }

  // ---- absolutní rekordy
  nadpis(lang.absolutnirekordy);
  h += "<div class='rekordy-dlazdice'>";
  const absRekordy = [
    [dny, 't_max', 'DESC', lang.nejvyssiteplota, fmtTeplota, 'barvaRameckuTeploty', 'den'],
    [dny, 't_min', 'ASC', lang.nejnizsiteplota, fmtTeplota, 'barvaRameckuTeploty', 'den'],
    [dny, 't_min', 'DESC', lang.nejvyssidennimin, fmtTeplota, 'barvaRameckuTeploty', 'den'],
    [dny, 't_max', 'ASC', lang.nejnizsidennimax, fmtTeplota, 'barvaRameckuTeploty', 'den'],
    [dny, 'a_max', 'DESC', lang.nejvyssipocteplota, fmtTeplota, 'barvaRameckuTeploty', 'den'],

    [dny, 'a_min', 'ASC', lang.nejnizsipocteplota, fmtTeplota, 'barvaRameckuTeploty', 'den'],
    [dny, 'dp_max', 'DESC', lang.nejvyssirosnybod, fmtTeplota, 'barvaRameckuTeploty', 'den'],
    [dny, 'h_min', 'ASC', lang.nejnizsivlhkost, fmtProcent, 'barvaRameckuVlhkost', 'den'],
    [dny, 'p_max', 'DESC', lang.nejvyssitlak, fmtTlak, 'barvaRameckuTlak', 'den'],
    [dny, 'p_min', 'ASC', lang.nejnizsitlak, fmtTlak, 'barvaRameckuTlak', 'den'],

    [dny, 'w_max', 'DESC', lang.nejrychlejsivitr, fmtVitr, 'barvaRameckuVitr', 'den'],
    [dny, 'g_max', 'DESC', lang.nejprudsinaraz, fmtVitr, 'barvaRameckuVitr', 'den'],
    [dny, 'e_max', 'DESC', lang.maxosvit, fmtOsvit, 'barvaRameckuOsvit', 'den'],
    [dny, 'uvi_max', 'DESC', lang.maxuvi, fmtUvi, 'barvaRameckuUV', 'den'],
    [dny, 'rr_max', 'DESC', lang.maxintenzitasrazek, fmtMmH, 'barvaRameckuSrazky', 'den'],

    [dny, 'rain', 'DESC', lang.nejvyssiuhrn, fmtMm, 'barvaRameckuSrazky', 'den'],
    [dny, 're_max', 'DESC', lang.nejvyssiuhrnepizody, fmtMm, 'barvaRameckuSrazky', 'den'],
    [tydny, 'mm', 'DESC', lang.nejvyssityuhrn, fmtMm, 'barvaRameckuSrazkyMesic', 'tyden'],
    [mesRows, 'mm', 'DESC', lang.nejvyssimuhrn, fmtMm, 'barvaRameckuSrazkyMesic', 'mesic'],
    [rokRows, 'mm', 'DESC', lang.nejvyssiruhrn, fmtMm, 'barvaRameckuSrazkyRok', 'rok'],
  ];
  const napovedy = {
    rr_max: { uvod: lang.intenzita_co, body: [lang.intenzita_prumer, lang.intenzita_spicka] },
    re_max: { uvod: lang.epizoda_co, body: [lang.epizoda_zacatek, lang.epizoda_konec, lang.epizoda_presah] },
  };
  for (const [rada, key, order, popis, fmt, barva, format] of absRekordy) {
    const r = extrem(rada, key, order);
    if (!r) {
      h += `<div class='dlazdice'><div class='dl-popis'>${popis.replace(/:+$/, '')}</div><div class='dl-hodnota'>&mdash;</div><div class='dl-datum'>&nbsp;</div></div>`;
      continue;
    }
    const v = Number(r[key]);
    const [y, mo] = ymd(r.d);
    let datum;
    if (format === 'rok') datum = y;
    else if (format === 'mesic') datum = `${mo}. ${y}`;
    else if (format === 'tyden') {
      // PHP: date('j. n.', strtotime($d) - 6 * 86400) – odečítá sekundy, ne kalendářní dny
      datum = `${fmtJN(mistniCas(mistniNaEpochu(`${r.d} 00:00:00`) - 6 * 86400).ymd)} – ${formatDnu(r.d)}`;
    } else datum = formatDnu(r.d);
    dlazdice(BARVY[barva](v), popis, fmt(v), datum, napovedy[key] ?? null);
  }
  h += '</div>';

  // ---- rekordy dle dnů
  nadpis(lang.rekordydlednu);
  h += "<div class='rekordy-grid'>";
  tabDny(lang.nejteplejsidny, 't_max', 'DESC', lang.teplota, fmtTeplota);
  tabDny(lang.nejchladnejsidny, 't_min', 'ASC', lang.teplota, fmtTeplota);
  tabDny(lang.nejnizsimaxima, 't_max', 'ASC', lang.teplota, fmtTeplota);
  tabDny(lang.nejvyssiminima, 't_min', 'DESC', lang.teplota, fmtTeplota);
  tabDny(lang.pocnejteplejsidny, 'a_max', 'DESC', lang.teplota, fmtTeplota);
  tabDny(lang.pocnejchladnejsidny, 'a_min', 'ASC', lang.teplota, fmtTeplota);
  tabDny(lang.nejdestivejsidny, 'rain', 'DESC', lang.srazky, fmtMm);
  tabDny(lang.nejvetrnejsidny, 'w_avg', 'DESC', lang.prumvitr, fmtVitr);
  h += '</div>';

  // ---- rekordy dle měsíců (jen celé měsíce)
  nadpis(lang.rekordydlemesicu);
  h += `<p class='poznamka'>${e(lang.jenuplnemesice)}</p>`;
  h += "<div class='rekordy-grid'>";
  tabMesice(lang.nejteplejsimesice, 't_avg', 'DESC', lang.prumteplota, fmtTeplota);
  tabMesice(lang.nejchladnejsimesice, 't_avg', 'ASC', lang.prumteplota, fmtTeplota);
  tabMesice(lang.nejdestivejsimesice, 'rain', 'DESC', lang.srazky, fmtMm);
  tabMesice(lang.nejsussimesice, 'rain', 'ASC', lang.srazky, fmtMm);
  h += '</div>';

  // ---- měsíční přehledy 1–12
  h += "<div class='rekordy-grid rekordy-grid--tretiny'>";
  for (let i = 1; i <= 12; i++) {
    const dnyM = dnyMesice(dny, i);
    const mesM = mesiceMesice(mesiceUplne, i);
    const nazevMesice = lang[`mesic${i}`] ?? String(i);
    h += `<table>
          <tr class='zelenyRadek'><td colspan='2' class='radek'>${nazevMesice}</td></tr>
          <tr class='modryRadek'>
            <td class='radek'>${lang.velicina}</td>
            <td class='radek'>${lang.datum}</td>
          </tr>`;
    for (const [key, order, popis, fmt] of [
      ['t_max', 'DESC', lang.maxteplota, fmtTeplota],
      ['t_min', 'ASC', lang.minteplota, fmtTeplota],
      ['t_min', 'DESC', lang.nejvyssiminimum, fmtTeplota],
      ['t_max', 'ASC', lang.nejnizsimaximum, fmtTeplota],
      ['rain', 'DESC', lang.nejvyssidennisrazky, fmtMm],
    ]) {
      const r = extrem(dnyM, key, order);
      if (!r) continue;
      h += `<tr><td>${popis}</td><td>${fmt(r[key])} (${formatDnu(r.d)})</td></tr>`;
    }
    for (const [key, order, popis, fmt] of [
      ['t_avg', 'DESC', lang.nejvyssiprumteplota, fmtTeplota],
      ['t_avg', 'ASC', lang.nejnizsiprumteplota, fmtTeplota],
      ['rain', 'DESC', lang.nejvyssimesicnisrazky, fmtMm],
      ['rain', 'ASC', lang.nejnizsimesicnisrazky, fmtMm],
    ]) {
      const r = extrem(mesM, key, order);
      if (!r) continue;
      h += `<tr><td>${popis}</td><td>${fmt(r[key])} (${String(r.ym).slice(0, 4)})</td></tr>`;
    }
    h += '</table>';
  }
  h += '</div>';
  return h;
}
