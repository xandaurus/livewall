/* Музыка LiveWall: генеративные спокойные пьесы (WebAudio, без файлов).
 * Каждая пьеса = тональность + последовательность аккордов + слои (pad, bass, arp, melody) + инструменты
 * (piano, pad, bell, pluck, harp, flute). Мелодии случайно «блуждают» по гамме, поэтому пьеса не повторяется буквально.
 * API: LW.music.tracks, LW.music.forTheme(id), LW.music.play(id|''), LW.music.stop(), LW.music.setVolume(v). */
(function () {
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // ---------- пьесы ----------
  const C = (r, t) => ({ r, t });
  const TRACKS = [
    // ===== Водопад =====
    { id: 'wf-mist', theme: 'photo-waterfall', name: 'Утренний туман', bpm: 58, key: 50,
      chords: [C(0, [0, 4, 7, 11]), C(-3, [0, 3, 7, 10]), C(5, [0, 4, 7, 11]), C(7, [0, 4, 7, 9])],
      layers: [
        { type: 'pad', inst: 'pad', oct: 0, vel: 0.11 },
        { type: 'bass', inst: 'pad', vel: 0.10 },
        { type: 'arp', inst: 'piano', oct: 12, vel: 0.15, pat: [0, -1, -1, 2, -1, 1, -1, -1] },
        { type: 'melody', inst: 'piano', scale: [0, 2, 4, 7, 9], center: 74, p: 0.34, vel: 0.17 }] },
    { id: 'wf-stream', theme: 'photo-waterfall', name: 'Горный ручей', bpm: 72, key: 57,
      chords: [C(0, [0, 3, 7, 10, 14]), C(-4, [0, 4, 7, 11]), C(3, [0, 4, 7, 12]), C(-2, [0, 4, 7, 9])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.08 },
        { type: 'bass', inst: 'pad', vel: 0.09 },
        { type: 'arp', inst: 'harp', oct: 12, vel: 0.12, pat: [0, 1, 2, 3, 4, 3, 2, 1] },
        { type: 'melody', inst: 'flute', scale: [0, 3, 5, 7, 10], center: 79, p: 0.28, vel: 0.11, len: [3, 6] }] },
    { id: 'wf-dusk', theme: 'photo-waterfall', name: 'Закатный свет', bpm: 50, key: 51,
      chords: [C(0, [0, 4, 7, 11, 14]), C(-3, [0, 3, 7, 10, 14]), C(5, [0, 4, 7, 11]), C(-5, [0, 5, 7, 10])],
      layers: [
        { type: 'pad', inst: 'pad', oct: 0, vel: 0.15 },
        { type: 'bass', inst: 'pad', vel: 0.12 },
        { type: 'melody', inst: 'bell', scale: [0, 2, 4, 7, 9], center: 79, p: 0.22, vel: 0.13, len: [4, 8] }] },
    // ===== Домик у ручья =====
    { id: 'fc-porch', theme: 'forest-cottage', name: 'Крыльцо', bpm: 66, key: 55,
      chords: [C(0, [0, 4, 7, 11]), C(-3, [0, 3, 7, 10]), C(5, [0, 4, 7, 11]), C(-5, [0, 4, 7, 9])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.07 },
        { type: 'arp', inst: 'pluck', oct: 0, vel: 0.15, pat: [0, 2, 1, 3, 2, 1, 3, 2] },
        { type: 'melody', inst: 'pluck', scale: [0, 2, 4, 7, 9], center: 79, p: 0.18, vel: 0.12, len: [2, 4] }] },
    { id: 'fc-rain', theme: 'forest-cottage', name: 'Дождь по листьям', bpm: 56, key: 52,
      chords: [C(0, [0, 3, 7, 10, 14]), C(-4, [0, 4, 7, 11]), C(3, [0, 4, 7]), C(-2, [0, 5, 7, 9])],
      layers: [
        { type: 'pad', inst: 'pad', oct: 0, vel: 0.10 },
        { type: 'bass', inst: 'piano', vel: 0.14 },
        { type: 'arp', inst: 'piano', oct: 12, vel: 0.12, pat: [0, -1, -1, 1, -1, -1, 2, -1] },
        { type: 'melody', inst: 'piano', scale: [0, 3, 5, 7, 10], center: 76, p: 0.38, vel: 0.17 }] },
    { id: 'fc-fireflies', theme: 'forest-cottage', name: 'Светлячки', bpm: 48, key: 60,
      chords: [C(0, [0, 4, 7, 11]), C(2, [0, 4, 7, 9]), C(4, [0, 3, 7, 10]), C(5, [0, 4, 7, 11])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.10 },
        { type: 'arp', inst: 'bell', oct: 12, vel: 0.10, pat: [0, -1, 2, -1, 3, -1, 1, -1] },
        { type: 'melody', inst: 'bell', scale: [0, 2, 4, 6, 7, 9, 11], center: 84, p: 0.20, vel: 0.09, len: [3, 6] }] },
    // ===== Замок в грозу =====
    { id: 'cs-vigil', theme: 'castle-storm', name: 'Ночной дозор', bpm: 52, key: 45,
      chords: [C(0, [0, 3, 7, 10]), C(-4, [0, 4, 7, 11]), C(-2, [0, 4, 7, 9]), C(-5, [0, 3, 7, 10])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.11 },
        { type: 'bass', inst: 'pad', vel: 0.11 },
        { type: 'melody', inst: 'flute', scale: [0, 2, 3, 5, 7, 8, 10], center: 69, p: 0.22, vel: 0.12, len: [3, 6] }] },
    { id: 'cs-candle', theme: 'castle-storm', name: 'Свеча на парапете', bpm: 60, key: 50,
      chords: [C(0, [0, 3, 7, 10]), C(3, [0, 4, 7, 11]), C(-2, [0, 4, 7, 9]), C(-4, [0, 3, 7, 12])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.08 },
        { type: 'arp', inst: 'harp', oct: 12, vel: 0.12, pat: [0, -1, 2, -1, 1, -1, 3, -1] },
        { type: 'melody', inst: 'piano', scale: [0, 2, 3, 7, 8], center: 72, p: 0.26, vel: 0.15 }] },
    { id: 'cs-thunder', theme: 'castle-storm', name: 'Далёкий гром', bpm: 44, key: 43,
      chords: [C(0, [0, 3, 7]), C(-2, [0, 4, 7, 11]), C(-5, [0, 3, 7, 10]), C(-7, [0, 7, 12])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.13 },
        { type: 'bass', inst: 'piano', vel: 0.13 },
        { type: 'arp', inst: 'bell', oct: 12, vel: 0.08, pat: [0, -1, -1, -1, 2, -1, -1, 1] }] },
    // ===== Готический кабинет осенью =====
    { id: 'ga-study', theme: 'gothic-autumn', name: 'Вечер в кабинете', bpm: 56, key: 52,
      chords: [C(0, [0, 3, 7, 10]), C(-4, [0, 4, 7, 11]), C(-7, [0, 3, 7, 10]), C(-5, [0, 4, 7, 9])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.08 },
        { type: 'arp', inst: 'piano', oct: 0, vel: 0.13, pat: [0, 1, 2, 1, 3, 2, 1, -1] },
        { type: 'melody', inst: 'flute', scale: [0, 2, 3, 5, 7, 8, 10], center: 71, p: 0.22, vel: 0.10, len: [3, 6] }] },
    { id: 'ga-leaves', theme: 'gothic-autumn', name: 'Падающие листья', bpm: 64, key: 57,
      chords: [C(0, [0, 3, 7, 10]), C(-2, [0, 4, 7, 11]), C(-4, [0, 4, 7, 9]), C(-7, [0, 3, 7, 12])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.07 },
        { type: 'arp', inst: 'harp', oct: 12, vel: 0.12, pat: [0, -1, 2, -1, 1, -1, 3, -1] },
        { type: 'melody', inst: 'piano', scale: [0, 2, 3, 7, 8], center: 74, p: 0.24, vel: 0.14 }] },
    { id: 'ga-fog', theme: 'gothic-autumn', name: 'Туман над мостом', bpm: 46, key: 48,
      chords: [C(0, [0, 3, 7]), C(-4, [0, 4, 7, 11]), C(-2, [0, 3, 7, 10]), C(-7, [0, 7, 12])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.12 },
        { type: 'bass', inst: 'piano', vel: 0.11 },
        { type: 'arp', inst: 'bell', oct: 12, vel: 0.07, pat: [0, -1, -1, -1, 2, -1, -1, 1] }] },
    // ===== Костёр в осеннем саду =====
    { id: 'fg-embers', theme: 'fire-garden', name: 'Угли и искры', bpm: 56, key: 48,
      chords: [C(0, [0, 3, 7, 10]), C(-2, [0, 4, 7, 11]), C(-5, [0, 4, 7, 9]), C(-7, [0, 3, 7, 10])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.10 },
        { type: 'arp', inst: 'harp', oct: 0, vel: 0.10, pat: [0, 1, 2, 1, 3, 2, 1, -1] },
        { type: 'melody', inst: 'flute', scale: [0, 2, 3, 7, 8, 10], center: 67, p: 0.20, vel: 0.09, len: [3, 6] }] },
    { id: 'fg-sunset', theme: 'fire-garden', name: 'Закат над садом', bpm: 50, key: 52,
      chords: [C(0, [0, 4, 7, 11]), C(-4, [0, 3, 7, 10]), C(-7, [0, 4, 7, 9]), C(-5, [0, 4, 7])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.10 },
        { type: 'bass', inst: 'piano', vel: 0.10 },
        { type: 'arp', inst: 'bell', oct: 12, vel: 0.08, pat: [0, -1, -1, 2, -1, 1, -1, -1] }] },
    { id: 'fg-leaves', theme: 'fire-garden', name: 'Клён и дым', bpm: 62, key: 50,
      chords: [C(0, [0, 3, 7, 10]), C(-4, [0, 4, 7, 11]), C(-2, [0, 3, 7, 10]), C(-7, [0, 4, 7])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.08 },
        { type: 'arp', inst: 'piano', oct: 0, vel: 0.12, pat: [0, -1, 2, -1, 1, -1, 3, -1] },
        { type: 'melody', inst: 'harp', scale: [0, 2, 3, 7, 8], center: 72, p: 0.22, vel: 0.10 }] },
    // ===== Окно в долину =====
    { id: 'vw-tea', theme: 'valley-window', name: 'Чай у окна', bpm: 64, key: 53,
      chords: [C(0, [0, 4, 7, 11]), C(-5, [0, 4, 7, 9]), C(-3, [0, 3, 7, 10]), C(-7, [0, 4, 7, 12])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.08 },
        { type: 'arp', inst: 'harp', oct: 12, vel: 0.11, pat: [0, 1, 2, 1, 3, 2, 1, -1] },
        { type: 'melody', inst: 'flute', scale: [0, 2, 4, 7, 9], center: 74, p: 0.22, vel: 0.10, len: [3, 6] }] },
    { id: 'vw-valley', theme: 'valley-window', name: 'Утро в долине', bpm: 56, key: 55,
      chords: [C(0, [0, 4, 7, 9]), C(-2, [0, 4, 7, 11]), C(-5, [0, 4, 7, 9]), C(-7, [0, 4, 7])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.09 },
        { type: 'bass', inst: 'piano', vel: 0.09 },
        { type: 'arp', inst: 'bell', oct: 12, vel: 0.08, pat: [0, -1, -1, 2, -1, 1, -1, -1] }] },
    { id: 'vw-curtain', theme: 'valley-window', name: 'Занавески на ветру', bpm: 68, key: 52,
      chords: [C(0, [0, 4, 7, 11]), C(-4, [0, 3, 7, 10]), C(-2, [0, 4, 7, 9]), C(-7, [0, 4, 7])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.07 },
        { type: 'arp', inst: 'piano', oct: 0, vel: 0.12, pat: [0, -1, 2, -1, 1, -1, 3, -1] },
        { type: 'melody', inst: 'harp', scale: [0, 2, 4, 7, 9], center: 76, p: 0.22, vel: 0.10 }] },
    // ===== Лес в лучах =====
    { id: 'fr-dawn', theme: 'forest-rays', name: 'Рассвет в лесу', bpm: 60, key: 50,
      chords: [C(0, [0, 4, 7, 11]), C(-5, [0, 4, 7, 9]), C(-3, [0, 3, 7, 10]), C(-7, [0, 4, 7, 12])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.09 },
        { type: 'arp', inst: 'harp', oct: 12, vel: 0.11, pat: [0, 1, 2, 1, 3, 2, 1, -1] },
        { type: 'melody', inst: 'flute', scale: [0, 2, 4, 7, 9], center: 74, p: 0.22, vel: 0.10, len: [3, 6] }] },
    { id: 'fr-rays', theme: 'forest-rays', name: 'Свет сквозь листву', bpm: 52, key: 55,
      chords: [C(0, [0, 4, 7, 9]), C(-2, [0, 4, 7, 11]), C(-5, [0, 4, 7, 9]), C(-7, [0, 4, 7])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.10 },
        { type: 'bass', inst: 'piano', vel: 0.09 },
        { type: 'arp', inst: 'bell', oct: 12, vel: 0.08, pat: [0, -1, -1, 2, -1, 1, -1, -1] }] },
    { id: 'fr-rain', theme: 'forest-rays', name: 'Тёплый дождь', bpm: 66, key: 52,
      chords: [C(0, [0, 3, 7, 10]), C(-4, [0, 4, 7, 11]), C(-2, [0, 3, 7, 10]), C(-7, [0, 4, 7])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.07 },
        { type: 'arp', inst: 'piano', oct: 0, vel: 0.12, pat: [0, -1, 2, -1, 1, -1, 3, -1] },
        { type: 'melody', inst: 'harp', scale: [0, 2, 4, 7, 9], center: 76, p: 0.22, vel: 0.10 }] },
    // ===== Осенний уголок у окна =====
    { id: 'cz-tea', theme: 'cozy-autumn', name: 'Чай и книга', bpm: 58, key: 50,
      chords: [C(0, [0, 3, 7, 10]), C(-2, [0, 4, 7, 11]), C(-5, [0, 4, 7, 9]), C(-7, [0, 3, 7, 10])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.08 },
        { type: 'arp', inst: 'piano', oct: 0, vel: 0.13, pat: [0, 1, 2, 3, 2, 1, -1, -1] },
        { type: 'melody', inst: 'flute', scale: [0, 2, 3, 5, 7, 8, 10], center: 69, p: 0.20, vel: 0.09, len: [3, 6] }] },
    { id: 'cz-candles', theme: 'cozy-autumn', name: 'Свечи у окна', bpm: 50, key: 55,
      chords: [C(0, [0, 4, 7, 11]), C(-4, [0, 3, 7, 10]), C(-7, [0, 4, 7, 9]), C(-5, [0, 4, 7])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.10 },
        { type: 'bass', inst: 'piano', vel: 0.10 },
        { type: 'arp', inst: 'bell', oct: 12, vel: 0.08, pat: [0, -1, -1, 2, -1, 1, -1, -1] }] },
    { id: 'cz-rain', theme: 'cozy-autumn', name: 'Дождь по стеклу', bpm: 62, key: 52,
      chords: [C(0, [0, 3, 7, 10]), C(-4, [0, 4, 7, 11]), C(-2, [0, 3, 7, 10]), C(-7, [0, 4, 7])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.07 },
        { type: 'arp', inst: 'harp', oct: 12, vel: 0.11, pat: [0, -1, 2, -1, 1, -1, 3, -1] },
        { type: 'melody', inst: 'piano', scale: [0, 2, 3, 7, 8], center: 72, p: 0.22, vel: 0.12 }] },
    // ===== Окно к реке весной =====
    { id: 'rs-morning', theme: 'riverside-spring', name: 'Утро у реки', bpm: 70, key: 55,
      chords: [C(0, [0, 4, 7, 11]), C(-5, [0, 4, 7, 9]), C(-3, [0, 3, 7, 10]), C(-7, [0, 4, 7, 12])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.07 },
        { type: 'arp', inst: 'harp', oct: 12, vel: 0.12, pat: [0, 1, 2, 1, 3, 2, 1, -1] },
        { type: 'melody', inst: 'flute', scale: [0, 2, 4, 7, 9], center: 76, p: 0.22, vel: 0.10, len: [3, 6] }] },
    { id: 'rs-lilac', theme: 'riverside-spring', name: 'Сирень и кофе', bpm: 60, key: 52,
      chords: [C(0, [0, 4, 7, 9]), C(-2, [0, 4, 7, 11]), C(-5, [0, 4, 7, 9]), C(-7, [0, 4, 7])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.07 },
        { type: 'arp', inst: 'piano', oct: 0, vel: 0.12, pat: [0, -1, 2, -1, 1, -1, 3, -1] },
        { type: 'melody', inst: 'bell', scale: [0, 2, 4, 7, 9], center: 79, p: 0.18, vel: 0.07 }] },
    { id: 'rs-petals', theme: 'riverside-spring', name: 'Лепестки на воде', bpm: 54, key: 57,
      chords: [C(0, [0, 4, 7, 11]), C(-4, [0, 3, 7, 10]), C(-7, [0, 4, 7, 9]), C(-5, [0, 4, 7])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.09 },
        { type: 'bass', inst: 'piano', vel: 0.09 },
        { type: 'arp', inst: 'harp', oct: 12, vel: 0.09, pat: [0, -1, -1, 2, -1, 1, -1, -1] }] },
    // ===== Оранжерея в лучах =====
    { id: 'gh-sunbeam', theme: 'greenhouse-light', name: 'Луч сквозь листву', bpm: 66, key: 55,
      chords: [C(0, [0, 4, 7, 11]), C(5, [0, 4, 7, 11]), C(9, [0, 3, 7, 10]), C(7, [0, 4, 7, 10])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.07 },
        { type: 'arp', inst: 'harp', oct: 12, vel: 0.12, pat: [0, 1, 2, 1, 3, 2, 1, -1] },
        { type: 'melody', inst: 'flute', scale: [0, 2, 4, 7, 9], center: 76, p: 0.26, vel: 0.11, len: [2, 5] }] },
    { id: 'gh-petals', theme: 'greenhouse-light', name: 'Лепестки и пыльца', bpm: 58, key: 60,
      chords: [C(0, [0, 4, 7, 9]), C(-3, [0, 4, 7, 11]), C(-5, [0, 4, 7, 9]), C(-7, [0, 4, 7, 10])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.07 },
        { type: 'arp', inst: 'bell', oct: 12, vel: 0.08, pat: [0, -1, 2, -1, 1, -1, 3, -1] },
        { type: 'melody', inst: 'piano', scale: [0, 2, 4, 7, 9], center: 74, p: 0.24, vel: 0.13 }] },
    { id: 'gh-nap', theme: 'greenhouse-light', name: 'Дрёма кошки', bpm: 48, key: 53,
      chords: [C(0, [0, 4, 7, 11]), C(-5, [0, 4, 7, 9]), C(-3, [0, 3, 7, 10]), C(-7, [0, 4, 7])],
      layers: [
        { type: 'pad', inst: 'pad', oct: -12, vel: 0.11 },
        { type: 'bass', inst: 'piano', vel: 0.10 },
        { type: 'melody', inst: 'harp', scale: [0, 2, 4, 7, 9], center: 72, p: 0.18, vel: 0.10 }] },
  ];

  // ---------- инструменты ----------
  function makeVoices(ctx, out) {
    const env = (g, t, a, peak, hold, rel) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + Math.max(0, hold)); g.gain.exponentialRampToValueAtTime(0.0001, t + a + Math.max(0, hold) + rel); return t + a + Math.max(0, hold) + rel + 0.05; };
    const dec = (g, t, a, peak, tail) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + tail); return t + a + tail + 0.05; };
    const osc = (type, f, t, end, dest, detune) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (detune) o.detune.value = detune; o.connect(dest); o.start(t); o.stop(end); return o; };
    const filt = (type, f, q) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; return n; };
    return {
      piano(m, t, dur, v) {
        const f = hz(m), g = ctx.createGain(), lp = filt('lowpass', 2400 + f * 2); lp.connect(g); g.connect(out);
        const end = dec(g, t, 0.006, v, Math.min(4.5, 1.6 + dur * 1.2));
        [[1, 1], [2, 0.38], [3, 0.16], [4, 0.07]].forEach(([k, a], i) => { const x = ctx.createGain(); x.gain.value = a; x.connect(lp); osc('sine', f * k * (i ? 1.0007 : 1), t, end, x); });
        osc('sine', f * 1.002, t, end, (() => { const x = ctx.createGain(); x.gain.value = 0.3; x.connect(lp); return x; })());
      },
      pad(m, t, dur, v) {
        const f = hz(m), g = ctx.createGain(), lp = filt('lowpass', 900 + f * 0.8, 0.6); lp.connect(g); g.connect(out);
        const end = env(g, t, 2.0, v, dur - 2.0, 2.6);
        osc('triangle', f, t, end, lp, -6); osc('triangle', f, t, end, lp, 6); osc('sine', f / 2, t, end, lp);
      },
      bell(m, t, dur, v) {
        const f = hz(m), g = ctx.createGain(); g.connect(out);
        const end = dec(g, t, 0.004, v, 3.4);
        const mod = ctx.createGain(); mod.gain.setValueAtTime(f * 2.2, t); mod.gain.exponentialRampToValueAtTime(0.01, t + 1.6);
        const mo = osc('sine', f * 3.5, t, end, mod); const c = ctx.createOscillator(); c.type = 'sine'; c.frequency.value = f; mod.connect(c.frequency); c.connect(g); c.start(t); c.stop(end);
        osc('sine', f * 2, t, end, (() => { const x = ctx.createGain(); x.gain.value = 0.15; x.connect(g); return x; })());
      },
      pluck(m, t, dur, v) {
        const f = hz(m), g = ctx.createGain(), lp = filt('lowpass', 3400, 0.5); lp.frequency.setValueAtTime(3400, t); lp.frequency.exponentialRampToValueAtTime(500 + f, t + 0.4); lp.connect(g); g.connect(out);
        const end = dec(g, t, 0.003, v, 1.5);
        osc('sawtooth', f, t, end, lp, -4); osc('sawtooth', f, t, end, lp, 5);
        osc('sine', f, t, end, (() => { const x = ctx.createGain(); x.gain.value = 0.7; x.connect(g); return x; })());
      },
      harp(m, t, dur, v) {
        const f = hz(m), g = ctx.createGain(), lp = filt('lowpass', 2800); lp.connect(g); g.connect(out);
        const end = dec(g, t, 0.004, v, 2.0);
        osc('triangle', f, t, end, lp); osc('sine', f * 2, t, end, (() => { const x = ctx.createGain(); x.gain.value = 0.25; x.connect(lp); return x; })());
      },
      flute(m, t, dur, v) {
        const f = hz(m), g = ctx.createGain(), lp = filt('lowpass', 2600); lp.connect(g); g.connect(out);
        const end = env(g, t, 0.18, v, Math.max(0.1, dur - 0.5), 0.6);
        const o = osc('sine', f, t, end, lp); osc('triangle', f * 2, t, end, (() => { const x = ctx.createGain(); x.gain.value = 0.12; x.connect(lp); return x; })());
        const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.2; lg.gain.value = 5; l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(end);
      },
    };
  }

  // ---------- движок воспроизведения ----------
  // sched: вызывается для каждого шага (1/8 такта) и возвращает ноты; engine работает на любом AudioContext (в т. ч. Offline для проверки)
  function createPlayer(ctx, out, track, seed) {
    const V = makeVoices(ctx, out), rnd = mulberry(seed || 1);
    const stepDur = 60 / track.bpm / 2, melState = {};
    let step = 0;
    const chordAt = (bar) => track.chords[bar % track.chords.length];
    const notes = (ch, oct) => ch.t.map((x) => track.key + ch.r + x + (oct || 0));
    function schedule(t) {
      const s = step % 8, bar = Math.floor(step / 8), ch = chordAt(bar), barDur = stepDur * 8;
      track.layers.forEach((L, li) => {
        const play = (inst, m, dur, vel) => V[inst](m, Math.max(t + (rnd() - 0.5) * 0.012, ctx.currentTime), dur, vel * (0.85 + rnd() * 0.3));
        if (L.type === 'pad' && s === 0) notes(ch, L.oct).forEach((m, i) => play(L.inst, m, barDur, L.vel / (1 + i * 0.12)));
        else if (L.type === 'bass' && s === 0) play(L.inst, track.key + ch.r - 12, barDur, L.vel);
        else if (L.type === 'arp') {
          const idx = L.pat[s]; if (idx < 0) return;
          const tones = notes(ch, L.oct); play(L.inst, tones[idx % tones.length] + 12 * Math.floor(idx / tones.length), stepDur * 2, L.vel);
        } else if (L.type === 'melody') {
          const st = melState[li] || (melState[li] = { pos: 0, until: -1 });
          if (step < st.until || s % 2 === 1 || rnd() > L.p) return;
          const sc = L.scale, span = sc.length * 2, c0 = L.center - track.key;
          // положение в гамме: блуждание ±1..2, возврат к центру
          st.pos = Math.max(-sc.length, Math.min(sc.length, st.pos + Math.floor(rnd() * 5) - 2 - Math.sign(st.pos) * (rnd() < 0.3 ? 1 : 0)));
          const o = Math.floor(st.pos / sc.length), d = ((st.pos % sc.length) + sc.length) % sc.length;
          const m = track.key + (c0 - (c0 % 12)) + sc[d] + 12 * o;
          const len = L.len || [2, 4], n = len[0] + Math.floor(rnd() * (len[1] - len[0] + 1)); st.until = step + n;
          play(L.inst, m, stepDur * n, L.vel);
        }
      });
      step++;
    }
    return { schedule, stepDur };
  }

  function reverbIR(ctx, sec) {
    const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); }
    return b;
  }

  // ---------- публичный объект ----------
  const M = (LW.music = {
    tracks: TRACKS, current: '', vol: 0.5, _bus: null, _timer: null, _pl: null,
    forTheme(id) { return TRACKS.filter((t) => t.theme === id); },
    setVolume(v) { M.vol = v; if (M._bus) M._bus.gain.setTargetAtTime(M._g(), LW.audio.ctx.currentTime, 0.08); },
    _g() { return 1.1 * M.vol * M.vol; },
    stop() {
      M.current = '';
      const A = LW.audio; if (!M._bus || !A.ctx) { M._bus = null; return; }
      const bus = M._bus, timer = M._timer; M._bus = null; M._timer = null; M._pl = null; clearInterval(timer);
      bus.gain.setTargetAtTime(0, A.ctx.currentTime, 0.5);
      setTimeout(() => { try { bus.disconnect(); } catch (e) {} }, 4000);   // уже запланированные ноты затихают сами
    },
    play(id) {
      const A = LW.audio; M.stop(); if (!id) return; if (!A.ctx) { M._pending = id; return; }
      const tr = TRACKS.find((t) => t.id === id); if (!tr) return;
      const ctx = A.ctx, bus = ctx.createGain(); bus.gain.value = 0; bus.connect(A.master);
      const dry = ctx.createGain(); dry.gain.value = 0.8; dry.connect(bus);
      const conv = ctx.createConvolver(); conv.buffer = reverbIR(ctx, 3.4); const wet = ctx.createGain(); wet.gain.value = 0.5;
      const wlp = ctx.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 4200; conv.connect(wlp); wlp.connect(wet); wet.connect(bus);
      const input = ctx.createGain(); input.connect(dry); input.connect(conv);
      M._bus = bus; M.current = id; M._pl = createPlayer(ctx, input, tr, (Date.now() & 0xffff) + 1);
      let next = ctx.currentTime + 0.3; const pl = M._pl;
      M._timer = setInterval(() => { while (next < ctx.currentTime + 0.7) { pl.schedule(next); next += pl.stepDur; } }, 120);
      bus.gain.setTargetAtTime(M._g(), ctx.currentTime, 1.2);
    },
    // проверка без звуковой карты: отрисовка пьесы в буфер
    _render(id, sec) {
      const tr = TRACKS.find((t) => t.id === id), ctx = new OfflineAudioContext(2, 44100 * sec, 44100);
      const bus = ctx.createGain(); bus.gain.value = M._g(); bus.connect(ctx.destination);
      const dry = ctx.createGain(); dry.gain.value = 0.8; dry.connect(bus);
      const conv = ctx.createConvolver(); conv.buffer = reverbIR(ctx, 3.4); const wet = ctx.createGain(); wet.gain.value = 0.5; conv.connect(wet); wet.connect(bus);
      const input = ctx.createGain(); input.connect(dry); input.connect(conv);
      const pl = createPlayer(ctx, input, tr, 7); for (let t = 0; t < sec; t += pl.stepDur) pl.schedule(t);
      return ctx.startRendering();
    },
  });
})();
