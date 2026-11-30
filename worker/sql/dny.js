// Přepočet denních souhrnů (tabulka dny) z minutových měření pro dny >= od (YYYY-MM-DD).
// Přírůstek srážek: první řádek dne bere rain_daily předchozího měření (i z minulého dne), jako LAG v MySQL.
export const PREPOCET_DNU = `
INSERT INTO dny (d, n, t_min, t_max, t_sum, a_min, a_max, a_sum, dp_min, dp_max, dp_sum, h_min, h_max, h_sum,
                 p_min, p_max, p_sum, w_max, w_sum, g_max, e_max, e_sum, uvi_max, rr_max, re_max, rain)
SELECT substr(date_time, 1, 10) AS d, COUNT(*),
       MIN(temperature), MAX(temperature), SUM(temperature),
       MIN(temperature_apparent), MAX(temperature_apparent), SUM(temperature_apparent),
       MIN(dew_point), MAX(dew_point), SUM(dew_point),
       MIN(NULLIF(humidity, 0)), MAX(humidity), SUM(humidity),
       MIN(NULLIF(pressure_QNH, 0)), MAX(pressure_QNH), SUM(pressure_QNH),
       MAX(wind_speed), SUM(wind_speed), MAX(wind_gust),
       MAX(exposure), SUM(exposure), MAX(uvi), MAX(rain_rate), MAX(rain_event),
       ROUND(SUM(CASE WHEN prev IS NULL THEN rain_daily WHEN rain_daily >= prev THEN rain_daily - prev ELSE rain_daily END), 2)
FROM (
  SELECT m.*, LAG(rain_daily) OVER (ORDER BY date_time) AS prev
  FROM mereni m
  WHERE date_time >= (SELECT COALESCE(MAX(date_time), ?1) FROM mereni WHERE date_time < ?1)
) x
WHERE date_time >= ?1
GROUP BY substr(date_time, 1, 10)
ON CONFLICT(d) DO UPDATE SET n = excluded.n, t_min = excluded.t_min, t_max = excluded.t_max, t_sum = excluded.t_sum,
  a_min = excluded.a_min, a_max = excluded.a_max, a_sum = excluded.a_sum, dp_min = excluded.dp_min, dp_max = excluded.dp_max,
  dp_sum = excluded.dp_sum, h_min = excluded.h_min, h_max = excluded.h_max, h_sum = excluded.h_sum, p_min = excluded.p_min,
  p_max = excluded.p_max, p_sum = excluded.p_sum, w_max = excluded.w_max, w_sum = excluded.w_sum, g_max = excluded.g_max,
  e_max = excluded.e_max, e_sum = excluded.e_sum, uvi_max = excluded.uvi_max, rr_max = excluded.rr_max,
  re_max = excluded.re_max, rain = excluded.rain`;
