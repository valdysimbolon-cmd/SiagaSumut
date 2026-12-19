alter table public.risk_forecasts
  add column if not exists weather_source text not null default 'Open-Meteo Forecast API';
