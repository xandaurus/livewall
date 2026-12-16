/* Единый список категорий тем и их цветов для меню выбора. */
(function () {
  const LW = (window.LW = window.LW || {});
  LW.themeCategories = [
    {
      id: 'nature',
      name: 'Природа и живой фон',
      color: '#72c7a0',
      settings: 'syncTime,syncWeather,sharpness,parallax,music,muted,volume',
      themes: [
        'photo-waterfall',
        'forest-cottage',
        'castle-storm',
        'gothic-autumn',
        'greenhouse-light',
        'riverside-spring',
        'cozy-autumn',
        'forest-rays',
        'valley-window',
        'fire-garden'
      ]
    },
    {
      id: 'pet-games',
      name: 'Игра для животных',
      color: '#e6ad58',
      settings: 'muted,volume',
      themes: ['laser-cat', 'moving-mouse', 'bell-ball']
    }
  ];
})();
