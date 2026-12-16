/* Звук темы «Замок в грозу»: настоящая запись из ролика пользователя (бесшовный цикл 13,4 с: ветер, дождь, гром)
 * + живой гром при вспышках молний (синтез, с задержкой по расстоянию). */
(function () {
  const b64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  LW.themes['castle-storm'].audio = {
    thunder(A, delay) { const sa = LW.shared && LW.shared.audio; if (sa && sa.thunder && A && A.ctx && A.bus) sa.thunder(A, delay); },
    start(A) {
      if (!LW.assets || !LW.assets.castleAudio) return;
      const bus = A.bus;
      const ok = (buf) => {
        if (A.bus !== bus) return;
        const src = A.ctx.createBufferSource(), g = A.ctx.createGain();
        src.buffer = buf; src.loop = true; g.gain.value = 1.8;
        src.connect(g); g.connect(bus); src.start(); A._live.push(src);
      };
      try { const p = A.ctx.decodeAudioData(b64(LW.assets.castleAudio), ok, () => {}); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    },
    update() {},
  };
})();
