-- Minutová měření ze stanice Ecowitt (stejné sloupce jako MySQL tabulka history_cron_padarovice).
-- date_time = místní čas Europe/Prague zarovnaný na minutu, 'YYYY-MM-DD HH:MM:00' (stejně jako v MySQL).
CREATE TABLE IF NOT EXISTS mereni (
  date_time            TEXT PRIMARY KEY,
  humidity             INTEGER,
  pressure_QNH         REAL,
  exposure             REAL,
  uvi                  INTEGER,
  temperature          REAL,
  wind_speed           REAL,
  wind_direction       INTEGER,
  dew_point            REAL,
  rain_rate            REAL,
  rain_event           REAL,
  rain_daily           REAL,
  rain_hourly          REAL,
  rain_weekly          REAL,
  rain_monthly         REAL,
  rain_yearly          REAL,
  temperature_apparent REAL,
  wind_gust            REAL
) WITHOUT ROWID;
