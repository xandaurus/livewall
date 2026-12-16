/* Тема «Видео-пак»: настоящие зацикленные ролики для каждого времени суток и погоды.
 * Файлы: videos/<время>_<погода>.mp4, время = day|dusk|night, погода = clear|cloudy|rain|fog|snow|storm
 * (любой поднабор; недостающие заменяются ближайшими). Можно также выбрать файлы кнопкой в меню —
 * имя определяет назначение (например day_rain.mp4). Пока роликов нет, показывается фото-тема.
 * Звук — общий синтез из «Тихого водопада» (громкость/mute там же). */
(function () {
  const W = LW.W, H = LW.H;
  const TIMES = ['day', 'dusk', 'night'], WX = ['clear', 'cloudy', 'rain', 'fog', 'snow', 'storm'];
  const clips = {};                // key -> url
  const FADE = 3;                  // секунд на перетекание между роликами
  let A = null, B = null, fadeT = 1, want = null, checkT = 0, probing = false, ready = false;
  let statusCb = null;

  const mk = () => { const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.key = null; return v; };
  const keyOf = (env) => {
    const w = env.weather;
    const time = env.day < 0.3 ? 'night' : env.glow > 0.4 ? 'dusk' : 'day';
    const wx = w.storm > 0.5 ? 'storm' : w.snow > 0.3 ? 'snow' : w.rain > 0.3 ? 'rain' : w.fog > 0.4 ? 'fog' : w.cloud > 0.6 ? 'cloudy' : 'clear';
    return [time, wx];
  };
  // ближайший доступный ролик: то же время суток важнее той же погоды
  function resolve([time, wx]) {
    const order = { day: ['day', 'dusk', 'night'], dusk: ['dusk', 'day', 'night'], night: ['night', 'dusk', 'day'] }[time];
    const wxs = [wx, wx === 'fog' ? 'cloudy' : wx === 'storm' ? 'rain' : wx === 'snow' ? 'cloudy' : 'clear', 'cloudy', 'clear'];
    for (const t of order) for (const w of wxs) if (clips[t + '_' + w]) return t + '_' + w;
    const any = Object.keys(clips); return any.length ? any[0] : null;
  }
  function probe() {
    if (probing) return; probing = true;
    TIMES.forEach((t) => WX.forEach((w) => {
      const key = t + '_' + w; if (clips[key]) return;
      const v = document.createElement('video'); v.preload = 'metadata';
      v.onloadedmetadata = () => { clips[key] = 'videos/' + key + '.mp4'; v.removeAttribute('src'); v.load(); report(); };
      v.onerror = () => {}; v.src = 'videos/' + key + '.mp4';
    }));
  }
  function report() { if (statusCb) statusCb(Object.keys(clips).length); }
  function load(video, key, done) {
    video.key = key; video.src = clips[key];
    const go = () => { video.removeEventListener('canplay', go); const p = video.play(); if (p && p.catch) p.catch(() => {}); done(); };
    video.addEventListener('canplay', go);
    video.load();
  }
  function cover(ctx, v, alpha) {
    const vw = v.videoWidth, vh = v.videoHeight; if (!vw || alpha <= 0) return;
    const s = Math.max(W / vw, H / vh), dw = vw * s, dh = vh * s;
    ctx.globalAlpha = alpha; ctx.drawImage(v, (W - dw) / 2, (H - dh) / 2, dw, dh); ctx.globalAlpha = 1;
  }

  const T = {
    id: 'video-pack',
    hidden: true,   // временно скрыта из меню (нет роликов для ночи/погоды); чтобы вернуть — убрать эту строку
    assets: ['plate', 'masks'],   // запасной вариант — кадр фото-темы без видео и звука
    name: 'Видео-пак (настоящие ролики)',
    description: 'Зацикленные видео для времени суток и погоды. Без роликов показывает фото-тему',
    init(env) {
      const P = LW.themes['photo-waterfall']; if (P && P.init) P.init(env);
      if (!A) { A = mk(); B = mk(); }
      probe();
    },
    update(dt, env) {
      const P = LW.themes['photo-waterfall']; if (P && P.update && !ready) P.update(dt, env);
      checkT -= dt; if (checkT > 0 || fadeT < 1) return; checkT = 1;
      const key = resolve(keyOf(env)); if (!key) return;
      if (!A.key) { load(A, key, () => { ready = true; }); return; }
      if (key !== A.key && key !== want) {
        want = key; load(B, key, () => { fadeT = 0; });
      }
    },
    draw(ctx, env, t) {
      if (!ready || !A.videoWidth) { const P = LW.themes['photo-waterfall']; P.draw(ctx, env, t); return; }
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      if (fadeT < 1) {
        fadeT = Math.min(1, fadeT + 1 / (FADE * 60));
        cover(ctx, A, 1); cover(ctx, B, fadeT);
        if (fadeT >= 1) { const x = A; A = B; B = x; try { B.pause(); } catch (e) {} want = null; }
      } else cover(ctx, A, 1);
    },
    assetKeys: ['plate', 'size', 'mask1', 'mask2', 'sky', 'depth', 'liveAudio'],
    ready() { const P = LW.themes['photo-waterfall']; return !P || !P.ready || P.ready(); },
    dispose() {
      const P = LW.themes['photo-waterfall']; if (P && P.dispose) P.dispose();
      [A, B].forEach((v) => { if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} } }); A = B = null;
    },
    debug() { return { clips: Object.keys(clips), current: A && A.key, fade: fadeT, ready }; },
  };
  LW.registerTheme(T);
  LW.videoPack = {
    onStatus(cb) { statusCb = cb; report(); },
    count() { return Object.keys(clips).length; },
    addFiles(files) {
      let n = 0;
      [...files].forEach((f) => {
        const m = /(day|dusk|night)[_\- ](clear|cloudy|rain|fog|snow|storm)/i.exec(f.name);
        if (m) { clips[m[1].toLowerCase() + '_' + m[2].toLowerCase()] = URL.createObjectURL(f); n++; }
      });
      report(); return n;
    },
  };
})();
