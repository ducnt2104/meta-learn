(function () {
  try {
    var root = document.documentElement;
    var raw = localStorage.getItem('metalearn_settings');
    var s = raw ? JSON.parse(raw) : null;
    var legacy = localStorage.getItem('metalearn_theme');

    var validThemes = [
      'light', 'dark', 'paper', 'high-contrast',
      'glass-ice', 'cyberpunk', 'synthwave', 'bento-pastel',
      'nord', 'tokyo-night', 'dracula', 'catppuccin',
      'cattien', 'ocean', 'nebula', 'eclipse',
      'tet', 'xmas', 'mid-autumn', 'sakura'
    ];
    var darkThemes = [
      'dark', 'cyberpunk', 'synthwave', 'nord', 'tokyo-night',
      'dracula', 'catppuccin', 'nebula', 'eclipse', 'mid-autumn'
    ];
    var themeColorMap = {
      light: '#F8FAFC',
      dark: '#05070D',
      paper: '#F7F2E7',
      'high-contrast': '#FFFFFF',
      'glass-ice': '#E8F3FC',
      cyberpunk: '#090614',
      synthwave: '#140B29',
      'bento-pastel': '#FAF6FF',
      nord: '#2E3440',
      'tokyo-night': '#1A1B26',
      dracula: '#282A36',
      catppuccin: '#1E1E2E',
      cattien: '#F2F7F4',
      ocean: '#F1F7FC',
      nebula: '#0A0618',
      eclipse: '#08080A',
      tet: '#FFFAF3',
      xmas: '#F3FAF6',
      'mid-autumn': '#0D1326',
      sakura: '#FFF5F8'
    };

    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var themeId = prefersDark ? 'dark' : 'light';
    var festiveVariant = (s && (s.festiveVariant === 'xmas' || s.themePack === 'xmas')) ? 'xmas' : 'tet';

    if (s && s.colorMode === 'system' && (!s.theme || s.theme === 'light' || s.theme === 'dark')) {
      themeId = prefersDark ? 'dark' : 'light';
    } else if (s && s.theme === 'festive') {
      themeId = festiveVariant;
    } else if (s && typeof s.theme === 'string' && validThemes.indexOf(s.theme) !== -1) {
      themeId = s.theme;
    } else if (s && (s.themePack === 'tet' || s.themePack === 'xmas')) {
      themeId = s.themePack;
    } else if (s && (s.colorMode === 'dark' || (s.colorMode === 'system' && prefersDark))) {
      themeId = 'dark';
    } else if (legacy === 'system') {
      themeId = prefersDark ? 'dark' : 'light';
    } else if (legacy === 'festive') {
      themeId = festiveVariant;
    } else if (legacy && validThemes.indexOf(legacy) !== -1) {
      themeId = legacy;
    }

    root.setAttribute('data-theme', themeId);
    var savedTier = parseInt(localStorage.getItem('metalearn_graphics_tier') || '', 10);
    var defaultTier = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 1 : 3;
    var initialTier = (savedTier >= 1 && savedTier <= 5) ? savedTier : defaultTier;
    var ultraSmooth = localStorage.getItem('metalearn_ultra_smooth_mode') === '1';
    root.setAttribute('data-graphics-tier', String(ultraSmooth ? 2 : initialTier));
    root.setAttribute('data-ultra-smooth', ultraSmooth ? 'true' : 'false');
    if (themeId === 'tet' || themeId === 'xmas') {
      root.setAttribute('data-festive-variant', themeId);
      root.classList.toggle('theme-tet', themeId === 'tet');
      root.classList.toggle('theme-xmas', themeId === 'xmas');
    } else {
      root.removeAttribute('data-festive-variant');
      root.classList.remove('theme-tet', 'theme-xmas');
    }

    var isDark =
      darkThemes.indexOf(themeId) !== -1 ||
      (themeId === 'high-contrast' && s && s.highContrastDark === true);
    root.classList.toggle('dark', isDark);

    var radius = 'rounded';
    if (s && (s.borderRadius === 'sharp' || s.borderRadius === 'rounded' || s.borderRadius === 'pill')) {
      radius = s.borderRadius;
    }
    root.setAttribute('data-radius', radius);

    var scale = 'md';
    if (s && (s.fontScale === 'sm' || s.fontScale === 'md' || s.fontScale === 'lg' || s.fontScale === 'xl')) {
      scale = s.fontScale;
    } else if (s && typeof s.fontSize === 'number') {
      scale = s.fontSize <= 15 ? 'sm' : s.fontSize <= 17 ? 'md' : s.fontSize <= 19 ? 'lg' : 'xl';
    }
    root.setAttribute('data-font-scale', scale);

    var lowSpec = Boolean(s && s.lowSpecMode);
    root.setAttribute('data-low-spec', lowSpec ? 'true' : 'false');

    var reduceMotion =
      lowSpec ||
      (s && typeof s.reduceMotion === 'boolean'
        ? s.reduceMotion
        : Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches));
    root.setAttribute('data-reduce-motion', reduceMotion ? 'true' : 'false');

    var fontMap = {
      inter: "'Inter', 'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif",
      lexend: "'Lexend', 'Be Vietnam Pro', 'Inter', system-ui, sans-serif",
      serif: "'Merriweather', Georgia, serif",
      mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace"
    };
    if (s && s.fontFamily && fontMap[s.fontFamily]) {
      root.style.setProperty('--app-font-family', fontMap[s.fontFamily]);
    }

    var metaColor = document.querySelector('meta[name="theme-color"]');
    if (metaColor) {
      var bgHex = themeId === 'high-contrast' && isDark ? '#000000' : (themeColorMap[themeId] || '#F8FAFC');
      metaColor.setAttribute('content', bgHex);
    }
  } catch (err) {
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[MetaLearn] Early theme init skipped:', err);
    }
  }
})();
