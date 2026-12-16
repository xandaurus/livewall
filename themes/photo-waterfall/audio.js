/* Звук фото-темы: настоящая запись водопада из ролика (бесшовный цикл) + синтез для ветра, дождя, птиц, свечи и грома.
 * Если записи нет или она не декодировалась — работает полностью синтезированный звук. */
(function () {
  const base = LW.shared.audio;
  const b64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  const audio = {
    thunder: base.thunder,
    start(A, env) {
      base.start(A, env);
      if (!LW.assets || !LW.assets.liveAudio) return;
      const bus = A.bus;
      const ok = (buf) => {
        if (A.bus !== bus) return;                    // тему уже сменили
        const src = A.ctx.createBufferSource(), g = A.ctx.createGain();
        src.buffer = buf; src.loop = true; g.gain.value = 0.55;
        src.connect(g); g.connect(bus); src.start(); A._live.push(src);
        base.realOn = true;
      };
      try { const p = A.ctx.decodeAudioData(b64(LW.assets.liveAudio), ok, () => {}); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    },
    update(dt, env, A) { base.update(dt, env, A); },
  };
  LW.themes['photo-waterfall'].audio = audio;
})();
