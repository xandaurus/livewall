/* LiveWall core: реестр тем, окружение (время/погода), цикл отрисовки.
 * Тема = объект {id, name, description, init(env), update(dt, env), draw(ctx, env, t), audio?}
 * Виртуальный холст 1600x900, масштабируется "cover" под экран. */
(function () {
  const LW = (window.LW = window.LW || {});
  LW.themes = {};
  LW.registerTheme = (t) => { LW.themes[t.id] = t; };
  LW.W = 1600;
  LW.H = 900;

  const U = (LW.util = {
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    lerp: (a, b, t) => a + (b - a) * t,
    smooth(a, b, x) { const t = U.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); },
    rng(seed) {
      let s = seed >>> 0;
      return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    mixRGB: (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)),
    rgb: (c, a) => (a === undefined ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`),
  });

  LW.sun = { rise: 6.5, set: 18.5 };
  LW.env = {
    hours: 12,
    day: 1,   // 0 ночь .. 1 день
    glow: 0,  // 0..1 рассвет/закат
    weather: { cloud: 0.15, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.25, temp: 15 },
  };

  function updateEnv(dt) {
    const E = LW.engine, o = E.opts, env = LW.env;
    if (o.syncTime) {
      const d = new Date();
      env.hours = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
    } else env.hours = o.manualHours;
    const target = o.syncWeather ? LW.sync.weather : LW.sync.presets[o.manualWeather] || LW.sync.presets.clear;
    const k = 1 - Math.exp(-dt * 0.8);
    for (const key in target) env.weather[key] = U.lerp(env.weather[key], target[key], k);
    const { rise, set } = LW.sun;
    env.day = U.smooth(rise - 1, rise + 1, env.hours) * (1 - U.smooth(set - 1, set + 1, env.hours));
    const bell = (c) => Math.exp(-(((env.hours - c) / 0.9) ** 2));
    env.glow = Math.max(bell(rise), bell(set));
  }

  // Резкость применяется ОДИН РАЗ к исходной статичной фототекстуре
  // перед загрузкой в WebGL. В игровом цикле дополнительных операций нет.
  const sharpCache = new WeakMap();
  LW.getSharpness = function (themeId) {
    const opts = LW.engine && LW.engine.opts || {};
    const values = opts.sharpnessByTheme || {};
    const value = values[themeId || (LW.engine.theme && LW.engine.theme.id)];
    return U.clamp(value == null ? 0 : Number(value) || 0, 0, 1.5);
  };
  LW.prepareSharpTexture = function (image) {
    const amount = LW.getSharpness();
    if (amount < 0.01 || !image) return image;
    const cached = sharpCache.get(image);
    if (cached && cached.amount === amount) return cached.canvas;
    const width = image.naturalWidth || image.videoWidth || image.width;
    const height = image.naturalHeight || image.videoHeight || image.height;
    if (!width || !height) return image;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0, width, height);
      const frame = ctx.getImageData(0, 0, width, height);
      const src = frame.data, out = new Uint8ClampedArray(src.length);
      const k = amount * 0.22;
      // Лёгкая 4-соседняя unsharp-свёртка. Выполняется только при загрузке.
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          const up = (Math.max(0, y - 1) * width + x) * 4;
          const down = (Math.min(height - 1, y + 1) * width + x) * 4;
          const left = (y * width + Math.max(0, x - 1)) * 4;
          const right = (y * width + Math.min(width - 1, x + 1)) * 4;
          for (let c = 0; c < 3; c++) {
            out[i + c] = src[i + c] * (1 + 4 * k) - k * (src[up + c] + src[down + c] + src[left + c] + src[right + c]);
          }
          out[i + 3] = src[i + 3];
        }
      }
      frame.data.set(out); ctx.putImageData(frame, 0, 0);
      sharpCache.set(image, { amount, canvas });
      return canvas;
    } catch (err) {
      console.warn('LiveWall: не удалось подготовить резкость текстуры', err);
      return image;
    }
  };
  LW.setSharpness = function () { const canvas = document.getElementById('scene'); if (canvas) canvas.style.filter = 'none'; };

  const E = (LW.engine = { running: false, theme: null, canvas: null, ctx: null, opts: {}, t: 0 });

  function resize() {
    const c = E.canvas, dpr = Math.min(window.devicePixelRatio || 1, E.dprCap || 2);
    c.width = Math.round(window.innerWidth * dpr);
    c.height = Math.round(window.innerHeight * dpr);
    E.scale = Math.max(c.width / LW.W, c.height / LW.H);
    E.ox = (c.width - LW.W * E.scale) / 2;
    E.oy = (c.height - LW.H * E.scale) / 2;
  }

  let last = 0;
  function loop(now) {
    // Ограничиваем именно обновление и отрисовку сцены, а не только визуальную частоту.
    // RAF может вызываться чаще, но тяжёлый код тем запускается не чаще заданного FPS.
    const fpsLimit = Math.max(25, Math.round(Number(E.opts && E.opts.fpsLimit) || 60));
    const frameInterval = 1000 / fpsLimit;
    if (last && now - last < frameInterval - 0.5) {
      requestAnimationFrame(loop);
      return;
    }
    const frameStart = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    E.t += dt;
    // Адаптивное качество оценивает реальную стоимость рендера, а не интервал FPS:
    // низкий установленный лимит сам по себе не должен ухудшать качество.
    updateEnv(dt);
    if (LW.audio) LW.audio.update(dt, LW.env);
    const ctx = E.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, E.canvas.width, E.canvas.height);
    ctx.setTransform(E.scale, 0, 0, E.scale, E.ox, E.oy);
    if (E.theme) {
      E.theme.update && E.theme.update(dt, LW.env);
      E.theme.draw(ctx, LW.env, E.t);
    }
    const renderCost = (performance.now() - frameStart) / 1000;
    E.ema = (E.ema || renderCost) * 0.97 + renderCost * 0.03;
    if (E.ema > 0.034 && (E.dprCap || 2) > 1 && E.t - (E.lastDrop || 0) > 4) {
      E.dprCap = (E.dprCap || 2) > 1.5 ? 1.5 : 1; E.lastDrop = E.t; E.ema = 0.016; resize();
    }
    requestAnimationFrame(loop);
  }

  // ---- модули данных темы: загрузка по требованию и ВЫГРУЗКА при смене темы ----
  // В сборке-папке модуль — отдельный .js: при выгрузке тег удаляется и данные освобождаются.
  // В livewall-single.html модули встроены в страницу: освобождается всё, что построено из них (текстуры, звук, WebGL),
  // а исходный текст остаётся в странице и при возврате к теме выполняется повторно.
  const loaded = {}, gone = {};
  const modsOf = (th) => (th.assets || []).map((n) => 'themes/' + (th.dataId || th.id) + '/data/' + n + '.js');
  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    const inl = document.querySelector('script[data-src="' + src + '"]');
    if (inl && !gone[src]) return (loaded[src] = Promise.resolve());
    return (loaded[src] = new Promise((res, rej) => {
      const s = document.createElement('script');
      if (inl) { s.textContent = inl.textContent; document.head.appendChild(s); s.remove(); delete gone[src]; res(); return; }
      s.src = src; s.dataset.ext = src; s.onload = res;
      s.onerror = () => { delete loaded[src]; s.remove(); rej(new Error('Не загрузился ' + src)); };
      document.head.appendChild(s);
    }));
  }
  function dropScript(src) {
    delete loaded[src];
    if (document.querySelector('script[data-src="' + src + '"]')) gone[src] = true;
    else document.querySelectorAll('script[data-ext="' + src + '"]').forEach((e) => e.remove());
  }
  LW.loadAssets = (th, onProgress) => {
    const m = modsOf(th); let n = 0; if (!m.length && onProgress) onProgress(1);
    return Promise.all(m.map((s) => loadScript(s).then(() => { n++; if (onProgress) onProgress(n / m.length); })));
  };
  // полностью останавливает текущую тему: звук, музыка, GPU-ресурсы, данные
  LW.unload = function () {
    const th = E.theme; if (!th) return;
    E.theme = null;                                   // цикл рисует чёрный кадр
    if (LW.audio) LW.audio.useTheme(null);            // гасит все источники звука темы
    if (LW.music) LW.music.stop();
    try { if (th.dispose) th.dispose(); } catch (e) { console.warn('dispose', e); }
    (th.assetKeys || []).forEach((k) => { if (LW.assets) delete LW.assets[k]; });
    modsOf(th).forEach(dropScript);
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // hooks.progress(0..1) — прогресс загрузки; промис завершается, когда сцена готова к показу
  LW.start = async function (canvas, themeId, opts, hooks) {
    hooks = hooks || {};
    const th = LW.themes[themeId]; if (!th) return;
    E.canvas = canvas; E.ctx = canvas.getContext('2d'); E.opts = opts; // живая ссылка: меню меняет значения на лету
    const sharpness = LW.getSharpness(themeId);
    if (E.theme && E.theme.id === themeId && E.sharpnessValue === sharpness) return; // та же тема и та же резкость
    LW.unload();
    await LW.loadAssets(th, (f) => hooks.progress && hooks.progress(f * 0.8));
    E.theme = th;
    E.sharpnessValue = sharpness;
    th.init(LW.env);
    resize();
    if (!E.resizeBound) { window.addEventListener('resize', resize); E.resizeBound = true; }
    if (!E.running) { E.running = true; last = performance.now(); requestAnimationFrame(loop); }
    const t0 = performance.now();                     // текстуры и маски декодируются асинхронно — ждём готовности
    while (th.ready && !th.ready() && performance.now() - t0 < 20000) await sleep(50);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (LW.audio) LW.audio.useTheme(th);              // звук начинает плавно нарастать вместе с появлением сцены
    if (hooks.progress) hooks.progress(1);
  };
})();
