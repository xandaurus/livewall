/* Стартовое меню: выбор темы, галочки синхронизации, ручные настройки. */
(function () {
  const $ = (id) => document.getElementById(id);
  const st = { theme: 'photo-waterfall', sharpnessByTheme: {}, syncTime: true, syncWeather: true, manualHours: 12, manualWeather: 'clear', volume: 0.7, muted: false, parallax: true, music: '', musicVol: 0.5, fpsLimit: 60 };
  try { Object.assign(st, JSON.parse(localStorage.getItem('lw.settings') || '{}')); } catch (e) {}
  st.fpsLimit = Math.max(25, Math.round((Number(st.fpsLimit) || 60) / 5) * 5);
  const shown = Object.values(LW.themes).filter((t) => !t.hidden);   // скрытые темы (hidden: true) в меню не показываются
  if (!LW.themes[st.theme] || LW.themes[st.theme].hidden) st.theme = shown[0].id;

  const byId = new Map(shown.map((theme) => [theme.id, theme]));
  const categorySelect = $('themeCategory');
  const themeSelect = $('themeName');
  const categories = (LW.themeCategories || []).map((category) => ({
    ...category,
    availableThemes: (category.themes || []).map((id) => byId.get(id)).filter(Boolean)
  })).filter((category) => category.availableThemes.length);
  const placed = new Set(categories.flatMap((category) => category.availableThemes.map((theme) => theme.id)));
  const unassigned = shown.filter((theme) => !placed.has(theme.id));
  if (unassigned.length) categories.push({ id: 'other', name: 'Другие темы', color: '#9aa8b8', availableThemes: unassigned });
  let activeCategory = categories.find((category) => category.availableThemes.some((theme) => theme.id === st.theme)) || categories[0];
  let weatherSettingVisible = false;
  function applyCategorySettings(category) {
    const visible = new Set(String(category?.settings || '').split(',').map((value) => value.trim()).filter(Boolean));
    weatherSettingVisible = visible.has('syncWeather');
    document.querySelectorAll('[data-setting]').forEach((el) => {
      const shouldShow = visible.has(el.dataset.setting);
      el.style.display = shouldShow && !(el.id === 'musicVolRow' && !st.music) ? '' : 'none';
    });
  }

  categories.forEach((category) => categorySelect.add(new Option(category.name, category.id)));
  function fillThemeSelect(preferredTheme) {
    const category = categories.find((item) => item.id === categorySelect.value) || activeCategory;
    activeCategory = category;
    themeSelect.innerHTML = '';
    category.availableThemes.forEach((theme) => themeSelect.add(new Option(theme.name, theme.id)));
    const selected = category.availableThemes.some((theme) => theme.id === preferredTheme)
      ? preferredTheme
      : category.availableThemes[0]?.id;
    if (selected) themeSelect.value = selected;
    return selected;
  }
  function applyTheme(themeId) {
    if (!themeId || !LW.themes[themeId]) return;
    st.theme = themeId;
    activeCategory = categories.find((category) => category.availableThemes.some((theme) => theme.id === themeId)) || activeCategory;
    categorySelect.value = activeCategory.id;
    applyCategorySettings(activeCategory);
    showVp(); fillMusic();
    if (LW.music.current) LW.music.stop();
    refresh();
  }
  categorySelect.value = activeCategory.id;
  applyCategorySettings(activeCategory);
  fillThemeSelect(st.theme);
  themeSelect.value = st.theme;
  // При смене категории сразу активируем первую тему нового списка.
  // Это гарантирует, что кнопка «Запустить» использует видимый выбор.
  categorySelect.onchange = () => {
    const selectedTheme = fillThemeSelect();
    applyCategorySettings(activeCategory);
    if (selectedTheme) applyTheme(selectedTheme);
  };
  themeSelect.onchange = () => applyTheme(themeSelect.value);

  // музыка: список пьес зависит от выбранной темы; по умолчанию — «Отсутствует»
  const msel = $('music');
  function fillMusic() {
    msel.innerHTML = ''; msel.add(new Option('Отсутствует', ''));
    LW.music.forTheme(st.theme).forEach((t) => msel.add(new Option(t.name, t.id)));
    if (!LW.music.forTheme(st.theme).some((t) => t.id === st.music)) st.music = '';
    msel.value = st.music; $('musicVolRow').style.display = st.music ? 'flex' : 'none';
  }
  msel.onchange = () => { st.music = msel.value; $('musicVolRow').style.display = st.music ? 'flex' : 'none'; refresh(); if (LW.audio.ctx && LW.engine.running) LW.music.play(st.music); };
  $('musicVol').oninput = (e) => { st.musicVol = +e.target.value; refresh(); };

  // Ограничитель FPS общий для всех тем; изменение применяется сразу, без перезапуска.
  function updateFpsLimit(delta) {
    st.fpsLimit = Math.max(25, Math.round((Number(st.fpsLimit) || 60) + delta));
    st.fpsLimit = Math.round(st.fpsLimit / 5) * 5;
    $('fpsLimitValue').textContent = st.fpsLimit + ' FPS';
    saveSettings();
  }
  $('fpsMinus').onclick = () => updateFpsLimit(-5);
  $('fpsPlus').onclick = () => updateFpsLimit(5);

  function showVp() { $('vpRow').style.display = st.theme === 'video-pack' ? 'flex' : 'none'; }
  function themeSharpness() { return st.sharpnessByTheme[st.theme] == null ? 0 : st.sharpnessByTheme[st.theme]; }
  $('sharpness').oninput = (e) => {
    st.sharpnessByTheme[st.theme] = +e.target.value;
    $('sharpnessLabel').textContent = (+e.target.value).toFixed(2);
    saveSettings();
  };
  if (LW.videoPack) {
    LW.videoPack.onStatus((n) => { $('vpStatus').textContent = n ? ' загружено роликов: ' + n : ' роликов нет (положите в папку videos/ или выберите файлы)'; });
    $('pickVideos').onclick = () => $('videoFiles').click();
    $('videoFiles').onchange = (e) => { LW.videoPack.addFiles(e.target.files); };
  }
  showVp(); fillMusic();
  const wsel = $('weather');
  Object.entries(LW.sync.labels).forEach(([k, v]) => wsel.add(new Option(v, k)));
  const fmt = (h) => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60)).padStart(2, '0');

  function saveSettings() { try { localStorage.setItem('lw.settings', JSON.stringify(st)); } catch (e) {} }
  function refresh() {
    $('fpsLimitValue').textContent = st.fpsLimit + ' FPS';
    $('syncTime').checked = st.syncTime;
    $('syncWeather').checked = st.syncWeather;
    $('hours').value = st.manualHours;
    $('hoursLabel').textContent = fmt(st.manualHours);
    wsel.value = st.manualWeather;
    $('muted').checked = st.muted;
    $('parallax').checked = st.parallax;
    $('sharpness').value = themeSharpness(); $('sharpnessLabel').textContent = Number(themeSharpness()).toFixed(2);
    $('vol').value = st.volume; $('musicVol').value = st.musicVol; LW.music.setVolume(st.musicVol);
    LW.audio.setVolume(st.volume); LW.audio.setMuted(st.muted);
    $('hours').disabled = st.syncTime;
    wsel.disabled = st.syncWeather;
    $('wstatus').style.display = st.syncWeather && weatherSettingVisible ? 'block' : 'none';
    saveSettings();
  }
  $('syncTime').onchange = (e) => { st.syncTime = e.target.checked; refresh(); };
  $('syncWeather').onchange = (e) => { st.syncWeather = e.target.checked; LW.sync.enable(st.syncWeather && LW.engine.running); refresh(); };
  $('hours').oninput = (e) => { st.manualHours = +e.target.value; refresh(); };
  wsel.onchange = (e) => { st.manualWeather = e.target.value; refresh(); };
  $('parallax').onchange = (e) => { st.parallax = e.target.checked; refresh(); };
  $('muted').onchange = (e) => { st.muted = e.target.checked; refresh(); };
  $('vol').oninput = (e) => { st.volume = +e.target.value; refresh(); };
  LW.sync.onStatus = (s) => { $('wstatus').textContent = s; };

  const menu = $('menu'), gear = $('gear');
  const loader = $('loader'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const setLoad = (f, text) => { if (text) $('loaderText').textContent = text; $('loaderBar').style.width = Math.round(f * 100) + '%'; };
  $('start').onclick = async () => {
    // Последняя страховка: запускаем тему, которая реально выбрана в списке.
    if (themeSelect.value && themeSelect.value !== st.theme) applyTheme(themeSelect.value);
    refresh();
    LW.audio.ensure(); // нужен жест пользователя — это клик по «Запустить»
    const btn = $('start'), label = btn.textContent, th = LW.themes[st.theme];
    const same = LW.engine.theme && LW.engine.theme.id === st.theme;   // та же тема — перезагрузка не нужна
    btn.disabled = true;
    try {
      if (!same) {   // чёрный экран с индикатором, затем плавное появление сцены
        setLoad(0, 'Загрузка «' + th.name + '»…'); loader.classList.remove('slow'); loader.classList.add('show'); await sleep(500);
      }
      menu.classList.add('hidden');
      await LW.start($('scene'), st.theme, st, { progress: (f) => setLoad(f, 'Загрузка «' + th.name + '»…') });
      if (LW.music.current !== st.music) LW.music.play(st.music);
      LW.sync.enable(st.syncWeather);
      if (!same) { await sleep(150); loader.classList.add('slow'); loader.classList.remove('show'); }
    } catch (e) {
      loader.classList.remove('slow'); loader.classList.remove('show'); menu.classList.remove('hidden');
      btn.textContent = 'Ошибка загрузки: ' + e.message; setTimeout(() => (btn.textContent = label), 5000);
    } finally { btn.disabled = false; }
  };
  const toggle = () => menu.classList.toggle('hidden');
  gear.onclick = toggle;
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') toggle();
    if (e.key === 'm' || e.key === 'M' || e.key === 'ь' || e.key === 'Ь') { st.muted = !st.muted; refresh(); }
  });
  window.addEventListener('dblclick', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
    else document.exitFullscreen();
  });
  let hideT;
  window.addEventListener('touchstart', () => { gear.style.opacity = 0.6; }, { passive: true });
  window.addEventListener('mousemove', () => { gear.style.opacity = 1; clearTimeout(hideT); hideT = setTimeout(() => (gear.style.opacity = 0), 2500); });
  refresh();
})();
