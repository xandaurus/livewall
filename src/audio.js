/* LiveWall audio: менеджер WebAudio. Звуки синтезируются, файлов нет.
 * Тема может иметь audio:{start(A, env), update(dt, env, A)}; все узлы подключает к A.bus.
 * Источники, созданные через A.noise()/A.lfo()/A.osc(), останавливаются автоматически при смене темы. */
(function () {
  const A = (LW.audio = {
    ctx: null, master: null, analyser: null, bus: null, theme: null,
    vol: 0.7, muted: false, _bufs: {}, _live: [],

    ensure() {
      if (!A.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        A.ctx = new AC();
        A.master = A.ctx.createGain();
        const comp = A.ctx.createDynamicsCompressor();
        A.analyser = A.ctx.createAnalyser();
        A.analyser.fftSize = 1024;
        A.master.connect(comp); comp.connect(A.analyser); A.analyser.connect(A.ctx.destination);
        A._apply(true);
      }
      if (A.ctx.state === 'suspended') A.ctx.resume();
      return true;
    },
    setVolume(v) { A.vol = v; A._apply(); },
    setMuted(m) { A.muted = m; A._apply(); },
    _apply(instant) {
      if (!A.master) return;
      const v = A.muted ? 0 : A.vol * A.vol; // квадратичная кривая громкости
      if (instant) A.master.gain.value = v;
      else A.master.gain.setTargetAtTime(v, A.ctx.currentTime, 0.05);
    },

    buf(type) {
      if (A._bufs[type]) return A._bufs[type];
      const c = A.ctx, len = c.sampleRate * 6, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0, peak = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (type === 'white') d[i] = w;
        else if (type === 'pink') {
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
        } else { last = (last + 0.02 * w) / 1.02; d[i] = last; }
        peak = Math.max(peak, Math.abs(d[i]));
      }
      const k = 0.9 / peak;
      for (let i = 0; i < len; i++) d[i] *= k;
      // шов цикла: короткие fade-in/out по краям, цикл идёт внутри 0.05..5.95 c
      const f = Math.floor(c.sampleRate * 0.02);
      for (let i = 0; i < f; i++) { const t = i / f; d[i] *= t; d[len - 1 - i] *= t; }
      return (A._bufs[type] = b);
    },
    noise(type) {
      const s = A.ctx.createBufferSource();
      s.buffer = A.buf(type); s.loop = true; s.loopStart = 0.05; s.loopEnd = 5.95;
      s.start(0, Math.random() * 5); A._live.push(s); return s;
    },
    osc(type, freq) {
      const o = A.ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.start(); A._live.push(o); return o;
    },
    lfo(freq, depth, param, type) {
      const o = A.osc(type || 'sine', freq), g = A.ctx.createGain();
      g.gain.value = depth; o.connect(g); g.connect(param); return o;
    },
    set(param, v, tc) { param.setTargetAtTime(v, A.ctx.currentTime, tc || 0.6); },

    useTheme(th) {
      if (!A.ctx) return;
      const oldBus = A.bus, oldLive = A._live;
      if (oldBus) {
        oldBus.gain.setTargetAtTime(0, A.ctx.currentTime, 0.12);   // быстрое затухание, затем все источники останавливаются и отключаются
        setTimeout(() => { oldLive.forEach((n) => { try { n.stop(); n.disconnect(); } catch (e) {} }); try { oldBus.disconnect(); } catch (e) {} }, 900);
      }
      A.theme = null; A._live = []; A.bus = null;
      if (!th || !th.audio) return;
      A.bus = A.ctx.createGain(); A.bus.gain.value = 0; A.bus.connect(A.master);
      th.audio.start(A, LW.env);
      A.theme = th.audio;
      A.bus.gain.setTargetAtTime(1, A.ctx.currentTime, 1.2);
    },
    update(dt, env) { if (A.theme && A.theme.update) A.theme.update(dt, env, A); },
    level() { // RMS для проверки
      if (!A.analyser) return 0;
      const d = new Float32Array(A.analyser.fftSize); A.analyser.getFloatTimeDomainData(d);
      let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i];
      return Math.sqrt(s / d.length);
    },
  });
})();
