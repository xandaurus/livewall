/* Звук темы «Окно в долину»: запись из ролика пользователя (птицы и дальняя природа) + синтез спокойного течения реки
 * (мягкий журчащий шум и редкие «пузырьки») + погода (дождь, ветер, гром) из общего движка. */
(function () {
  const wx = LW.shared.weatherAudio;
  const b64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  let acc = 0;
  LW.themes['valley-window'].audio = {
    thunder: wx.thunder,
    start(A, env) {
      acc = 0; wx.start(A, env);
      const c = A.ctx, o = A.bus;
      const g = (v) => { const n = c.createGain(); n.gain.value = v; return n; };
      const filt = (type, f, q) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q !== undefined) n.Q.value = q; return n; };
      const link = (...ns) => { for (let i = 0; i < ns.length - 1; i++) ns[i].connect(ns[i + 1]); return ns[ns.length - 1]; };
      // ровное течение: мягкий шум 300–2500 Гц с медленной зыбью громкости и частоты
      const flow = g(0.05), ff = filt('bandpass', 900, 0.6);
      link(A.noise('pink'), ff, filt('lowpass', 2600), flow, o);
      A.lfo(0.17, 0.014, flow.gain); A.lfo(0.23, 260, ff.frequency);
      // журчание: более высокий слой, перекатывается у камней
      const bab = g(0.012), bf = filt('bandpass', 2100, 1.1);
      link(A.noise('white'), bf, bab, o);
      A.lfo(0.41, 0.006, bab.gain); A.lfo(0.31, 500, bf.frequency);
      // тихий низкий плеск воды у берега
      const low = g(0.03); link(A.noise('brown'), filt('lowpass', 330), low, o); A.lfo(0.12, 0.012, low.gain);
      if (!LW.assets || !LW.assets.valleyAudio) return;
      const bus = A.bus;
      const ok = (buf) => {
        if (A.bus !== bus) return;                      // тему уже сменили
        const src = A.ctx.createBufferSource(), hp = A.ctx.createBiquadFilter(), gg = A.ctx.createGain();
        hp.type = 'highpass'; hp.frequency.value = 120;  // срезаем стационарный гул 44 Гц и его гармоники
        src.buffer = buf; src.loop = true; gg.gain.value = 2.2;
        src.connect(hp); hp.connect(gg); gg.connect(bus); src.start(); A._live.push(src);
      };
      try { const p = A.ctx.decodeAudioData(b64(LW.assets.valleyAudio), ok, () => {}); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    },
    update(dt, env, A) {
      wx.update(dt, env, A);
      if (!A.ctx || !A.bus) return;
      acc += dt * 16;                                   // ~16 «пузырьков» в секунду
      while (acc >= 1) {
        acc -= 1;
        const c = A.ctx, t = c.currentTime + Math.random() * 0.06;
        const o = c.createOscillator(), g = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : null;
        const f = 420 + Math.random() * 1400, d = 0.04 + Math.random() * 0.07;
        o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (1.25 + Math.random() * 0.5), t + d);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.004 + Math.random() * 0.010, t + d * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); if (pan) { pan.pan.value = Math.random() * 1.4 - 0.7; g.connect(pan); pan.connect(A.bus); } else g.connect(A.bus);
        o.start(t); o.stop(t + d + 0.02);
      }
    },
  };
})();
