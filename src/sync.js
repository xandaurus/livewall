/* Синхронизация погоды: геолокация (или IP-fallback) -> Open-Meteo. */
(function () {
  const U = LW.util;
  const P = (o) => Object.assign({ cloud: 0, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.25, temp: 15 }, o);
  const presets = {
    clear: P({ cloud: 0.12 }),
    partly: P({ cloud: 0.5, wind: 0.35 }),
    cloudy: P({ cloud: 0.9, wind: 0.4 }),
    fog: P({ cloud: 0.8, fog: 0.85, wind: 0.1 }),
    rain: P({ cloud: 0.9, rain: 0.7, wind: 0.5 }),
    storm: P({ cloud: 1, rain: 1, storm: 1, wind: 0.9 }),
    snow: P({ cloud: 0.85, snow: 0.8, wind: 0.3, temp: -3 }),
  };
  const labels = { clear: 'Ясно', partly: 'Переменная облачность', cloudy: 'Пасмурно', fog: 'Туман', rain: 'Дождь', storm: 'Гроза', snow: 'Снег' };

  function fromWmo(code, cloudPct, windKmh, temp) {
    const w = P({ cloud: cloudPct / 100, wind: U.clamp(windKmh / 40, 0, 1), temp });
    const rainMap = { 51: .25, 53: .35, 55: .5, 56: .4, 57: .5, 61: .5, 63: .75, 65: 1, 66: .7, 67: .9, 80: .5, 81: .8, 82: 1 };
    const snowMap = { 71: .4, 73: .7, 75: 1, 77: .4, 85: .6, 86: 1 };
    if (rainMap[code]) w.rain = rainMap[code];
    if (snowMap[code]) w.snow = snowMap[code];
    if (code === 45 || code === 48) w.fog = 0.8;
    if (code >= 95) { w.rain = Math.max(w.rain, 0.9); w.storm = 1; }
    if (w.rain || w.snow || w.storm) w.cloud = Math.max(w.cloud, 0.8);
    return w;
  }

  function getPosition() {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) return rej(new Error('no geolocation'));
      navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lon: p.coords.longitude }), rej, { timeout: 8000, maximumAge: 600000 });
    });
  }
  async function ipPosition() {
    const r = await fetch('https://ipapi.co/json/');
    const j = await r.json();
    if (typeof j.latitude !== 'number') throw new Error('ip fail');
    return { lat: j.latitude, lon: j.longitude };
  }
  const hh = (s) => { const d = new Date(s); return d.getHours() + d.getMinutes() / 60; };

  const S = (LW.sync = {
    weather: Object.assign({}, presets.clear),
    presets, labels, status: '', onStatus: null, timer: null,
    setStatus(s) { S.status = s; S.onStatus && S.onStatus(s); },
    async refresh() {
      S.setStatus('Определяем местоположение…');
      let pos, how = 'GPS';
      try { pos = await getPosition(); } catch (e) {
        try { pos = await ipPosition(); how = 'по IP'; } catch (e2) { S.setStatus('Не удалось определить место — показываю ясную погоду'); return; }
      }
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${pos.lat}&longitude=${pos.lon}&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m&daily=sunrise,sunset&timezone=auto&forecast_days=1`;
        const j = await (await fetch(url)).json();
        const c = j.current;
        S.weather = fromWmo(c.weather_code, c.cloud_cover, c.wind_speed_10m, c.temperature_2m);
        if (j.daily && j.daily.sunrise && j.daily.sunset) LW.sun = { rise: hh(j.daily.sunrise[0]), set: hh(j.daily.sunset[0]) };
        S.setStatus(`${pos.lat.toFixed(1)}, ${pos.lon.toFixed(1)} (${how}) · ${Math.round(c.temperature_2m)}°C · код погоды ${c.weather_code}`);
      } catch (e) { S.setStatus('Не удалось получить погоду — показываю ясную'); }
    },
    enable(on) {
      clearInterval(S.timer);
      if (on) { S.refresh(); S.timer = setInterval(S.refresh, 15 * 60 * 1000); }
    },
  });
})();
