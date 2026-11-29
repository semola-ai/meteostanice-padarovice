// Vstupní stránka (port index.php): hlavička s aktuálními hodnotami, záložky Aktuálně a Historie vložené rovnou,
// ostatní záložky si stránka dočítá (scripts/tabs/*.php). Přepínače jednotek větru a tlaku zrušené (km/h, hPa).
import { e, renderMenuJazyky, renderMenuJednotky } from '../lib.js';
import * as hlavicka from './hlavicka.js';
import * as tabAktualne from './tab-aktualne.js';
import * as tabHistorie from './tab-historie.js';

const OBNOVENI_STRANKY = 360;   // s (config.php $obnoveniStranky)
const AJAX_REFRESH_SEC = 60;    // s (config.php $ajaxRefreshSec)

// json_encode(…, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS)
function jsonHex(s) {
  return JSON.stringify(String(s)).replace(/</g, '\\u003C').replace(/>/g, '\\u003E').replace(/&/g, '\\u0026').replace(/'/g, '\\u0027');
}

export async function render(ctx) {
  const { url, l, u, lang, q, base } = ctx;
  const htmlLang = l === 'en' ? 'en' : 'cs';
  const canonicalUrl = `https://${url.host}${url.pathname}`;
  const faviconHref = `${base}/favicon.png`;
  const [hlavickaHtml, aktualneHtml, historieHtml] = await Promise.all([
    hlavicka.render(ctx), tabAktualne.render(ctx), tabHistorie.render(ctx),
  ]);
  return `<!doctype html>
<html lang="${e(htmlLang)}">
<head>
  <meta charset="utf-8">
  <script>
    // Odsekneme hash z URL drive, nez prohlizec scrollne ke kotve panelu.
    // Hodnotu si pamatujeme a po nactenni dome ji znovu nastavime pres replaceState
    // (replaceState scroll netriggeruje), takze tab zustane otevreny a viewport se nepohne.
    if (window.location.hash) {
      window.__initialHash = window.location.hash;
      try {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch (e) {}
    }
  </script>
  <title>${e(lang.titulekstranky ?? 'Meteostanice')}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="canonical" href="${e(canonicalUrl)}">
  <meta name="description" content="${e(lang.popisstranky ?? '')}">
  <meta name="author" content="Tomáš Krupička, Michal Ševčík">
  <link rel="icon" href="${e(faviconHref)}" type="image/png">
  <meta http-equiv="refresh" content="${OBNOVENI_STRANKY}">

  <!-- CSS -->
  <link rel="stylesheet" href="css/css.css">
  <link rel="stylesheet"
      href="https://code.jquery.com/ui/1.13.3/themes/base/jquery-ui.css"
      integrity="sha256-DcjZoj+4EdXndbnrXsdWkiAgx9N0PiUYY0cPl2ni7vg="
      crossorigin="anonymous">

  <script src="https://code.jquery.com/jquery-3.7.1.min.js"
          integrity="sha256-/JqT3SQfawRcv/BIHPThkBvs0OEvtFFmqPF/lYI/Cxo="
          crossorigin="anonymous"></script>

  <script src="https://code.jquery.com/ui/1.13.3/jquery-ui.min.js"
          crossorigin="anonymous"></script>

<!-- Highcharts -->
<script src="https://code.highcharts.com/11.4.7/highcharts.js"></script>
<script src="https://code.highcharts.com/11.4.7/highcharts-more.js"></script>
<script src="https://code.highcharts.com/11.4.7/modules/exporting.js"></script>
<script src="https://code.highcharts.com/11.4.7/modules/accessibility.js"></script>

<script>
  // Lazy načítání obsahu do tabů
  var loadingImage = '<p><img src="./images/loading.gif" alt="Načítání…"></p>';
  var TAB_LOAD_ERR = ${jsonHex(lang.err_tab_load ?? '')};

  function loadTab(tabId) {
    var $el = $('#' + tabId);
    if (!$el.length || $el.data('loaded')) return;

    $el.html(loadingImage).load('scripts/tabs/' + tabId + '.php?${q}', function (resp, status) {
      if (status === 'success') {
        $el.data('loaded', true);
        // reflow všech grafů po načtení
        if (window.Highcharts) setTimeout(function(){
          Highcharts.charts.forEach(function(c){ if(c && c.reflow) c.reflow(); });
        }, 0);
        // pokud jsme právě načetli historii, inicializuj datepicker
        if (tabId === 'historie') setTimeout(initHistorieWidgets, 0);
      } else {
        $el.html('<p>' + TAB_LOAD_ERR + '</p>');
      }
    });
  }

  function initHistorieWidgets() {
    if (!window.jQuery || !jQuery.fn.datepicker) return;
    var $den = jQuery('#den');
    if (!$den.length || $den.data('dp-init')) return;
    $den.datepicker({
      dateFormat: "yy-mm-dd",
      maxDate: -1,
      minDate: new Date(2019, 5, 1),
      changeMonth: true,
      changeYear: true
    });
    $den.data('dp-init', 1);
  }

  function showTab(hash) {

    // zvýrazni záložku
    $('.tabs a').removeClass('current');
    $('.tabs a[href="'+hash+'"]').addClass('current');

    // přepni panely
    $('.panely > div').hide();
    var id = hash.replace('#','');
    $('#'+id).show();

    // lazy-load jen u těchto tabů
    var lazyIds = ['dlouhodoby-vyvoj','statistiky','rekordy'];
    if (lazyIds.includes(id) && !$('#'+id).data('loaded')) {
      loadTab(id);
    }

    // historie: ujisti se, že datepicker je inicializovaný
    if (id === 'historie') setTimeout(initHistorieWidgets, 0);

    // reflow grafů
    if (window.Highcharts) {
      setTimeout(function(){ Highcharts.charts.forEach(function(c){ if(c && c.reflow) c.reflow(); }); }, 50);
    }

    // udrž hash v URL
    if (location.hash !== hash) history.replaceState(null, '', hash);
  }

  document.addEventListener('DOMContentLoaded', function () {
    // click na záložky → vše přes showTab()
    $('.tabs a').on('click', function (e) {
      e.preventDefault();
      showTab(this.getAttribute('href'));
    });

    // Pri kliku na prepinac v menu (jazyk/jednotky) zachovame aktualni tab
    // tak, ze do odkazu doplnime hash teprve tesne pred navigaci. Diky tomu
    // server-side generovane odkazy zustavaji ciste a hash si bere aktualni hodnotu.
    $('#menu a').on('click', function () {
      var href = this.getAttribute('href');
      if (!href || href === '#' || href.indexOf('#') !== -1) return;
      var h = location.hash || (window.__initialHash || '#aktualne');
      this.setAttribute('href', href + h);
    });

    // otevři podle hash, jinak #aktualne (preferuj hash zachyceny pred strip-em)
    showTab(window.__initialHash || location.hash || '#aktualne');

    // Auto-refresh ajax části (interval z configu)
    var ajaxRefreshMs = ${AJAX_REFRESH_SEC} * 1000;
    if (window.jQuery && ajaxRefreshMs > 0) {
      setInterval(function () {
        var $refresh = jQuery('.ajaxrefresh');
        $refresh.addClass('ajax-loading');
        jQuery.get('scripts/ajax/aktualne.php?${q}', function (data) {
          $refresh.html(data).removeClass('ajax-loading');
        }).fail(function () {
          $refresh.removeClass('ajax-loading');
        });
      }, ajaxRefreshMs);
    }
  });
</script>

</head>
<body>

  <header class="roztahovak-modry">
    <div class="hlavicka container">
      <div id="nadpis"><h1>${lang.hlavninadpis ?? 'Meteostanice Padařovice'} | <a href="https://tomaskrupicka.cz">ZPĚT NA BLOG</a></h1></div>
      <nav id="menu">
        <ul>
          ${renderMenuJazyky(url, l)}${renderMenuJednotky(url, u)}
        </ul>
      </nav>
    </div>
  </header>

  ${hlavickaHtml}

  <!-- ───────────────────────────── Tabs ───────────────────────────── -->
  <div id="hlavni" class="container">
    <div id="oblastzalozek">
      <ul class="tabs">
        <li><a href="#aktualne">${e(lang.aktualne ?? 'Aktuálně')}</a></li>
        <li><a href="#dlouhodoby-vyvoj">${e(lang.dlouhodobyvyvoj ?? 'Dlouhodobý vývoj')}</a></li>
        <li><a href="#statistiky">${e(lang.statistikytab ?? 'Statistiky')}</a></li>
        <li><a href="#rekordy">${e(lang.rekordytab ?? 'Rekordy')}</a></li>
        <li><a href="#historie">${e(lang.historie ?? 'Historie')}</a></li>
      </ul>

      <div class="panely">
        <!-- 1) Aktuálně – načítáme rovnou -->
        <div id="aktualne">
          ${aktualneHtml}
        </div>

        <!-- 2) Dlouhodobý vývoj – lazy -->
        <div id="dlouhodoby-vyvoj"></div>

        <!-- 3) Statistiky – lazy -->
        <div id="statistiky"></div>

        <!-- 4) Rekordy – lazy -->
        <div id="rekordy"></div>

        <!-- 5) Historie – načítáme rovnou (pokud chceš, může být i lazy) -->
        <div id="historie">
          ${historieHtml}
        </div>
      </div>
    </div>
  </div>
  <!-- ─────────────────────────────────────────────────────────────── -->

  <footer class="roztahovak-modry">
    <div class="paticka container">
      <p>${e(lang.paticka ?? '')}<a href="http://multi.tricker.cz" target="_blank">multi.tricker.cz</a>.</p>
    </div>
  </footer>

</body>
</html>
`;
}
