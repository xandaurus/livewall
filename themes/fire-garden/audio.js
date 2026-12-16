/* Звук темы «Костёр в осеннем саду»: спокойная нейлоновая гитара (арпеджио), ветер, далёкие птицы + синтез живого огня:
 * мягкий низкий гул пламени и редкие потрескивания поленьев, плюс погода (ветер, дождь, гром) из общего движка. */
(function () {
  const base = LW.shared.weatherAudio;
  const b64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  let acc = 0, tNote = 0, tBird = 0, step = 0, rev = null, mel = null, padOsc = [], chordT = 0, arp = 0;
  const CH = [[110, 164.81, 220, 261.63, 329.63], [87.31, 130.81, 174.61, 220, 261.63], [130.81, 196, 261.63, 329.63, 392], [98, 146.83, 196, 246.94, 392]];
  const PAT = [0, 2, 3, 4, 3, 2, 1, 2, 3, 4, 3, 2];
  const SC = [[220, 261.63, 329.63, 440, 523.25, 659.25], [174.61, 220, 261.63, 349.23, 440, 523.25], [261.63, 329.63, 392, 523.25, 659.25, 784], [196, 246.94, 293.66, 392, 493.88, 587.33]];

  // щипок нейлоновой струны: сумма гармоник с разным затуханием, мягкая атака
  function pluck(A, f, vel, dest) {
    const c = A.ctx, t = c.currentTime + 0.03, gn = c.createGain(), lpf = c.createBiquadFilter();
    lpf.type = 'lowpass'; lpf.frequency.setValueAtTime(3200, t); lpf.frequency.exponentialRampToValueAtTime(700, t + 1.2); gn.connect(lpf);
    [[1, 1, 2.6], [2, 0.42, 1.6], [3, 0.20, 1.0], [4, 0.09, 0.6], [5, 0.04, 0.4]].forEach((p) => {
      const os = c.createOscillator(), og = c.createGain();
      os.type = 'sine'; os.frequency.value = f * p[0] * (1 + (Math.random() - 0.5) * 0.0008);
      og.gain.setValueAtTime(p[1], t); og.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
      os.connect(og); og.connect(gn); os.start(t); os.stop(t + p[2] + 0.1);
    });
    gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(0.024, t + 0.006); gn.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    let out = lpf; if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = Math.random() * 0.3 - 0.15; lpf.connect(pn); out = pn; }
    out.connect(dest);
  }
  LW.themes['fire-garden'].audio = {
    thunder: base.thunder,
    start(A, env) {
      acc = 0; base.start(A, env);
      const c = A.ctx, o = A.bus;
      const g = (v) => { const n = c.createGain(); n.gain.value = v; return n; };
      const filt = (type, f, q) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q !== undefined) n.Q.value = q; return n; };
      const link = (...ns) => { for (let i = 0; i < ns.length - 1; i++) ns[i].connect(ns[i + 1]); return ns[ns.length - 1]; };
      // гул пламени: тёплый шум 150–900 Гц с медленными порывами
      const roar = g(0.035), rf = filt('bandpass', 420, 0.5);
      link(A.noise('pink'), rf, filt('lowpass', 1100), roar, o); A.lfo(0.19, 0.012, roar.gain); A.lfo(0.13, 120, rf.frequency);
      // спокойная гитара (нейлон): медленные арпеджио Am–F–C–G с мягкой реверберацией, тихий ветер, далёкие птицы
      const len = Math.floor(c.sampleRate * 2.6), ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let k = 0; k < len; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / len, 3); }
      rev = c.createConvolver(); rev.buffer = ir; const rg = g(0.7); link(rev, rg, o);
      mel = g(1); mel.connect(o); mel.connect(rev);
      padOsc = [];
      const wnd = g(0.010); link(A.noise('pink'), filt('lowpass', 480), wnd, o); A.lfo(0.07, 0.006, wnd.gain);
      tNote = 1; tBird = 6; step = 0; chordT = 0; arp = 0;
    },
    update(dt, env, A) {
      base.update(dt, env, A);
      if (!A.ctx || !A.bus) return;
      chordT += dt;
      const ci = Math.floor(chordT / 8) % 4;
      tNote -= dt;
      if (tNote <= 0 && mel) {                                                // арпеджио: нота каждые ~0.7 с, лёгкая неровность, редкие паузы
        tNote = 0.62 + Math.random() * 0.18 + (Math.random() < 0.08 ? 1.2 : 0);
        const f = CH[ci][PAT[arp++ % PAT.length]] * (arp % 12 === 1 ? 1 : 1);
        if (Math.random() > 0.07) pluck(A, f, 0.05 + 0, mel);
      }
      tBird -= dt;
      if (tBird <= 0 && (env && env.weather ? env.weather.rain : 0) < 0.5) {  // далёкая птица
        tBird = 5 + Math.random() * 9;
        const c = A.ctx, t0 = c.currentTime + 0.05, n = 2 + Math.floor(Math.random() * 3), base = 2300 + Math.random() * 1500, pan = Math.random() * 1.6 - 0.8;
        for (let k = 0; k < n; k++) {
          const t = t0 + k * 0.16, os = c.createOscillator(), gn = c.createGain();
          os.type = 'sine'; os.frequency.setValueAtTime(base, t); os.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.3), t + 0.09);
          gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(0.0035, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
          let out = gn; os.connect(gn); if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = pan; gn.connect(pn); out = pn; }
          out.connect(A.bus); if (rev) out.connect(rev); os.start(t); os.stop(t + 0.14);
        }
      }
      const wet = env && env.weather ? env.weather.rain : 0;
      acc += dt * (5 + Math.random() * 6) * (1 - 0.4 * wet);               // потрескивания: ~5–11 в секунду
      while (acc >= 1) {
        acc -= 1;
        const c = A.ctx, t = c.currentTime + Math.random() * 0.05;
        const src = c.createBufferSource(), bp = c.createBiquadFilter(), gn = c.createGain();
        src.buffer = A.buf('white'); bp.type = 'bandpass'; bp.frequency.value = 1200 + Math.random() * 3200; bp.Q.value = 1.5 + Math.random() * 3;
        const amp = (Math.random() < 0.12 ? 0.05 : 0.010) + Math.random() * 0.022, dur = 0.008 + Math.random() * (Math.random() < 0.12 ? 0.05 : 0.02);
        gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(amp, t + 0.002); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(bp); bp.connect(gn);
        let out = gn;
        if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = Math.random() * 0.8 - 0.4; gn.connect(pn); out = pn; }
        out.connect(A.bus); src.start(t, Math.random() * 3, dur + 0.02);
      }
    },
  };
})();
