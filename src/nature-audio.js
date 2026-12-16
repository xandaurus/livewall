/* Общий звук природы (синтез): водопад, ветер, плеск, листья, дождь, птицы, сверчки, свеча, гром.
 * Слои: водопад (шум+гул+шипение), ветер, плеск озера, шелест листьев, дождь,
 * птицы (днём), сверчки (ночью), потрескивание свечи. Громкость слоёв зависит от env. */
(function () {
  const U = LW.util;
  let N = null, birdT = 2, crackT = 1;

  const T = (LW.shared = LW.shared || {});   // общий модуль: используется темами фото-реализма и видео-пака
  // «только погода» для интерьерных тем (оранжерея, кабинет): без водопада, озера, птиц и сверчков — только дождь, ветер, шелест листвы и гром
  let WN = null;
  T.weatherAudio = {
    thunder(A, d) { T.audio.thunder(A, d); },
    start(A) {
      const c = A.ctx, o = A.bus;
      const g = (v) => { const n = c.createGain(); n.gain.value = v; return n; };
      const filt = (type, f, q) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q !== undefined) n.Q.value = q; return n; };
      const link = (...ns) => { for (let i = 0; i < ns.length - 1; i++) ns[i].connect(ns[i + 1]); return ns[ns.length - 1]; };
      WN = {};
      WN.wind = g(0); WN.windF = filt('bandpass', 420, 0.9); link(A.noise('pink'), WN.windF, WN.wind, o); A.lfo(0.07, 160, WN.windF.frequency);
      WN.leaves = g(0); link(A.noise('white'), filt('bandpass', 3600, 0.8), WN.leaves, o);
      WN.rain = g(0); link(A.noise('pink'), filt('highpass', 350), filt('lowpass', 3800), WN.rain, o);          // мягкий фон дождя (без шипения)
      WN.patter = g(0); link(A.noise('pink'), filt('bandpass', 1300, 0.6), WN.patter, o); A.lfo(0.21, 0.008, WN.patter.gain);
      WN.dropT = 0;
      WN.low = g(0); link(A.noise('brown'), filt('lowpass', 300), WN.low, o);                                  // глухой гул ливня
    },
    update(dt, env, A) {
      if (!WN) return;
      const w = env.weather, set = (p, v, tc) => A.set(p, v, tc);
      set(WN.wind.gain, Math.max(0, w.wind - 0.3) * 0.14);
      set(WN.leaves.gain, Math.max(0, w.wind - 0.25) * 0.05);
      set(WN.rain.gain, w.rain * 0.075); set(WN.patter.gain, w.rain * 0.03); set(WN.low.gain, w.rain * w.rain * 0.05);
      // отдельные капли: редкие мягкие «тапы» разной высоты и громкости, слева и справа
      if (w.rain > 0.03 && A.ctx && A.bus) {
        WN.dropT -= dt;
        let guard = 0;
        while (WN.dropT <= 0 && guard++ < 6) {
          WN.dropT += 1 / (6 + 26 * w.rain) * (0.5 + Math.random());
          const c = A.ctx, t = c.currentTime + Math.random() * 0.04;
          const src = c.createBufferSource(), bp = c.createBiquadFilter(), gn = c.createGain();
          src.buffer = A.buf('pink'); bp.type = 'bandpass'; bp.frequency.value = 900 + Math.random() * Math.random() * 3200; bp.Q.value = 2 + Math.random() * 3;
          const amp = (0.012 + Math.random() * 0.04) * (0.5 + w.rain * 0.7), dur = 0.02 + Math.random() * 0.05;
          gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(amp, t + 0.004); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          src.connect(bp); bp.connect(gn);
          let out = gn;
          if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = Math.random() * 1.6 - 0.8; gn.connect(pn); out = pn; }
          out.connect(A.bus); src.start(t, Math.random() * 3, dur + 0.03);
        }
      }
    },
  };
  T.audio = {
    // гром: низкий рокот из коричневого шума + короткий треск в начале; delay — секунды после вспышки
    thunder(A, delay) {
      if (!A.ctx || !A.bus) return;                       // тема уже выгружена — гром не играем
      const c = A.ctx, t = c.currentTime + (delay || 0.5);
      const s = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain();
      s.buffer = A.buf('brown'); lp.type = 'lowpass'; lp.frequency.value = 220;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(1.1, t + 0.25); g.gain.linearRampToValueAtTime(0.45, t + 1.0);
      g.gain.linearRampToValueAtTime(0.8, t + 1.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 5);
      s.connect(lp); lp.connect(g); g.connect(A.bus); s.start(t, Math.random() * 0.5, 5.2);
      const k = c.createBufferSource(), bp = c.createBiquadFilter(), kg = c.createGain();
      k.buffer = A.buf('white'); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.7;
      kg.gain.setValueAtTime(0.0001, t); kg.gain.linearRampToValueAtTime(0.3, t + 0.02); kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      k.connect(bp); bp.connect(kg); kg.connect(A.bus); k.start(t, Math.random() * 4, 0.4);
    },
    start(A) {
      T.audio.realOn = false;
      const c = A.ctx, o = A.bus;
      const g = (v) => { const n = c.createGain(); n.gain.value = v; return n; };
      const filt = (type, f, q) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q !== undefined) n.Q.value = q; return n; };
      const link = (...ns) => { for (let i = 0; i < ns.length - 1; i++) ns[i].connect(ns[i + 1]); return ns[ns.length - 1]; };
      N = {};

      // водопад: основной шум, низкий гул, высокое шипение
      N.fall = g(0.4); link(A.noise('pink'), filt('lowpass', 2400, 0.7), N.fall, o);
      N.rumble = g(0.5); link(A.noise('brown'), filt('lowpass', 260), N.rumble, o);
      N.hiss = g(0.05); link(A.noise('white'), filt('bandpass', 5200, 0.6), N.hiss, o);
      A.lfo(0.13, 0.05, N.fall.gain); A.lfo(0.31, 0.012, N.hiss.gain);

      // ветер
      N.wind = g(0.05); N.windF = filt('bandpass', 450, 0.9);
      link(A.noise('pink'), N.windF, N.wind, o);
      A.lfo(0.07, 180, N.windF.frequency); A.lfo(0.11, 0.03, N.wind.gain);

      // озеро
      N.lake = g(0.05); link(A.noise('pink'), filt('lowpass', 700), N.lake, o);
      A.lfo(0.23, 0.02, N.lake.gain);

      // листья
      N.leaves = g(0.01); link(A.noise('white'), filt('bandpass', 3600, 0.8), N.leaves, o);
      A.lfo(0.4, 0.006, N.leaves.gain);

      // дождь
      N.rain = g(0); link(A.noise('pink'), filt('highpass', 350), filt('lowpass', 4200), N.rain, o);

      // сверчки: несущая 4.4 кГц с пульсацией 13 Гц и группами ~0.6 Гц
      const cr = A.osc('sine', 4400), pulse = g(0.5), group = g(0.5);
      N.cric = g(0);
      link(cr, pulse, group, N.cric, o);
      A.lfo(13, 0.5, pulse.gain, 'square'); A.lfo(0.6, 0.5, group.gain, 'square');
    },

    update(dt, env, A) {
      if (!N) return;
      const w = env.weather, day = env.day, set = (p, v, tc) => A.set(p, v, tc);
      const kf = T.audio.realOn ? 0.12 : 1;   // когда играет настоящая запись, синтез водопада почти не нужен
      set(N.fall.gain, 0.36 * kf * (1 + w.rain * 0.3));
      set(N.rumble.gain, 0.45 * kf * (1 + w.rain * 0.4));
      set(N.wind.gain, 0.03 + w.wind * 0.28);
      set(N.leaves.gain, 0.008 + w.wind * 0.07);
      set(N.rain.gain, w.rain * 0.12);
      set(N.cric.gain, (1 - day) * (1 - w.rain) * (w.temp > 5 ? 0.025 : 0) * (1 - w.wind * 0.6), 1.5);

      const t = A.ctx.currentTime;
      // птицы
      birdT -= dt;
      if (birdT <= 0) {
        birdT = (1.5 + Math.random() * 5) / Math.max(0.2, day);
        if (day > 0.5 && w.rain < 0.4 && w.wind < 0.85 && w.snow < 0.3) {
          const pan = c2pan(A), notes = 2 + Math.floor(Math.random() * 4), base = 2200 + Math.random() * 2200, up = Math.random() > 0.5;
          for (let i = 0; i < notes; i++) {
            const ts = t + 0.02 + i * (0.09 + Math.random() * 0.05);
            const osc = A.ctx.createOscillator(), env2 = A.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(base * (up ? 0.9 : 1.15), ts);
            osc.frequency.exponentialRampToValueAtTime(base * (up ? 1.2 : 0.85), ts + 0.07);
            env2.gain.setValueAtTime(0.0001, ts);
            env2.gain.exponentialRampToValueAtTime(0.045 * day * (1 - w.rain), ts + 0.012);
            env2.gain.exponentialRampToValueAtTime(0.0001, ts + 0.09);
            osc.connect(env2); env2.connect(pan); osc.start(ts); osc.stop(ts + 0.12);
          }
        }
      }
      // свеча
      crackT -= dt;
      if (crackT <= 0) {
        crackT = 0.3 + Math.random() * 2.2;
        const s = A.ctx.createBufferSource(), bp = A.ctx.createBiquadFilter(), gg = A.ctx.createGain();
        s.buffer = A.buf('white'); bp.type = 'bandpass'; bp.frequency.value = 2500 + Math.random() * 3000; bp.Q.value = 1.2;
        const d = 0.015 + Math.random() * 0.03;
        gg.gain.setValueAtTime(0.05 + Math.random() * 0.05, t); gg.gain.exponentialRampToValueAtTime(0.0001, t + d);
        s.connect(bp); bp.connect(gg); gg.connect(A.bus); s.start(t, Math.random() * 4, d + 0.01);
      }
    },
  };

  function c2pan(A) {
    const p = A.ctx.createStereoPanner ? A.ctx.createStereoPanner() : A.ctx.createGain();
    if (p.pan) p.pan.value = Math.random() * 1.6 - 0.8;
    p.connect(A.bus);
    return p;
  }
})();
