-- Denní souhrny z tabulky mereni (pro rekordy, statistiky a dlouhodobé grafy, ať se nečte 300 tisíc řádků).
-- Průměry = *_sum / n (stejně jako AVG v MySQL přes všechna měření dne), h_min a p_min bez nul (NULLIF jako dřív).
-- rain = součet přírůstků rain_daily (viz denniUhrnySrazek v původním fce.php).
-- Plní je Worker (prepocetDnu) a v plném rozsahu dotaz níže.
CREATE TABLE IF NOT EXISTS dny (
  d       TEXT PRIMARY KEY,
  n       INTEGER NOT NULL,
  t_min REAL, t_max REAL, t_sum REAL,
  a_min REAL, a_max REAL, a_sum REAL,
  dp_min REAL, dp_max REAL, dp_sum REAL,
  h_min REAL, h_max REAL, h_sum REAL,
  p_min REAL, p_max REAL, p_sum REAL,
  w_max REAL, w_sum REAL,
  g_max REAL,
  e_max REAL, e_sum REAL,
  uvi_max REAL,
  rr_max REAL,
  re_max REAL,
  rain REAL
) WITHOUT ROWID;

-- indexy pro absolutní rekordy (ORDER BY sloupec LIMIT 1 přečte jeden řádek)
CREATE INDEX IF NOT EXISTS mereni_temperature ON mereni (temperature, date_time);
CREATE INDEX IF NOT EXISTS mereni_apparent ON mereni (temperature_apparent, date_time);
CREATE INDEX IF NOT EXISTS mereni_dew ON mereni (dew_point, date_time);
CREATE INDEX IF NOT EXISTS mereni_humidity ON mereni (humidity, date_time);
CREATE INDEX IF NOT EXISTS mereni_wind ON mereni (wind_speed, date_time);
CREATE INDEX IF NOT EXISTS mereni_gust ON mereni (wind_gust, date_time);
CREATE INDEX IF NOT EXISTS mereni_pressure ON mereni (pressure_QNH, date_time);
CREATE INDEX IF NOT EXISTS mereni_exposure ON mereni (exposure, date_time);
CREATE INDEX IF NOT EXISTS mereni_uvi ON mereni (uvi, date_time);
CREATE INDEX IF NOT EXISTS mereni_rain_rate ON mereni (rain_rate, date_time);
CREATE INDEX IF NOT EXISTS mereni_rain_event ON mereni (rain_event, date_time);
CREATE INDEX IF NOT EXISTS mereni_rain_daily ON mereni (rain_daily, date_time);
