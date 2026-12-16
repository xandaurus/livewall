/* Звук темы «Готический кабинет осенью»: запись из ролика пользователя (фортепиано и скрипка, бесшовный цикл ~12 с)
 * + синтез погоды (ветер, дождь, гром) из общего движка. */
(function () {
  const base = LW.shared.weatherAudio;
  const b64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  LW.themes['gothic-autumn'].audio = {
    thunder: base.thunder,
    start(A, env) {
      base.start(A, env);
      if (!LW.assets || !LW.assets.gothicAudio) return;
      const bus = A.bus;
      const ok = (buf) => {
        if (A.bus !== bus) return;
        const src = A.ctx.createBufferSource(), g = A.ctx.createGain();
        src.buffer = buf; src.loop = true; g.gain.value = 0.9;
        src.connect(g); g.connect(bus); src.start(); A._live.push(src);
      };
      try { const p = A.ctx.decodeAudioData(b64(LW.assets.gothicAudio), ok, () => {}); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    },
    update(dt, env, A) { base.update(dt, env, A); },
  };
})();
