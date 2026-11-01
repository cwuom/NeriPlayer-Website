(function () {
  'use strict';

  var NP = window.NP = window.NP || {};
  if (typeof NP.clearSectionInitial === 'function') NP.clearSectionInitial();
  var root = document.documentElement;
  var version = root.getAttribute('data-section-rendering');
  if (!version || !/^[A-Za-z0-9._-]{1,64}$/.test(version)) return;
  var metadata = root.getAttribute('data-section-widths');
  if (metadata && metadata.length <= 599) {
    var widths = metadata.split(',');
    var valid = widths.length >= 2 && widths.length <= 100;
    for (var index = 0; valid && index < widths.length; index++) {
      var value = widths[index];
      var point = Number(value);
      valid = /^\d+$/.test(value) && isFinite(point) && point >= 320 && point <= 10000 && (!index || point > widths[index - 1]);
      widths[index] = point;
    }
    if (valid) {
      var viewport = window.innerWidth;
      if (typeof viewport === 'number' && isFinite(viewport) && viewport > 0) {
        var initial = document.getElementById('np-section-initial') || document.createElement('style');
        initial.id = 'np-section-initial';
        if (!document.getElementById(initial.id)) document.head.appendChild(initial);
        var clearInitial = function () {
          window.removeEventListener('resize', updateInitial);
          initial.remove();
          if (NP.clearSectionInitial === clearInitial) delete NP.clearSectionInitial;
        };
        var updateInitial = function () {
          if (document.getElementById(initial.id) !== initial) { clearInitial(); return; }
          var currentWidth = window.innerWidth;
          if (typeof currentWidth !== 'number' || !isFinite(currentWidth) || currentWidth <= 0) return;
          var seed = NP.sectionSeed;
          if (seed && (seed.width !== currentWidth || seed.height !== window.innerHeight)) {
            var cache = document.getElementById('np-section-cache');
            if (cache) cache.remove();
            NP.sectionSeed = null;
          }
          var segment = 0;
          while (segment < widths.length - 2 && currentWidth >= widths[segment + 1]) segment++;
          var rule = 'html[data-section-rendering="' + version + '"] .station[data-render-size]{--section-visibility:auto;--sh:var(--sh' + segment + ')}';
          if (initial.textContent !== rule) initial.textContent = rule;
        };
        NP.clearSectionInitial = clearInitial;
        window.addEventListener('resize', updateInitial);
        updateInitial();
      }
    }
  }
  try {
    var raw = window.localStorage.getItem('np-section-layout');
    if (!raw || raw.length > 30000) return;
    var cached = JSON.parse(raw);
    if (!cached || cached.version !== version || cached.lang !== root.lang || cached.width !== window.innerWidth || cached.height !== window.innerHeight) return;
    var sizes = cached.heights;
    if (!sizes || typeof sizes !== 'object' || Array.isArray(sizes)) return;
    var ids = Object.keys(sizes);
    if (!ids.length || ids.length > 100) return;
    var heights = Object.create(null);
    var rules = [];
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      var height = sizes[id];
      if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id) || id === 'play' || id === 'download' || typeof height !== 'number' || !isFinite(height) || height <= 0 || height > 1000000) return;
      heights[id] = height;
      rules.push('html[data-section-rendering] .station[data-render-size]#' + id + '{--section-cache-height:' + height + 'px}');
    }
    var style = document.getElementById('np-section-cache') || document.createElement('style');
    style.id = 'np-section-cache';
    style.textContent = rules.join('');
    if (!document.getElementById(style.id)) document.head.appendChild(style);
    NP.sectionSeed = { version: version, lang: root.lang, width: cached.width, height: cached.height, heights: heights };
  } catch (error) { /* 缓存不可用时仍使用页面自带的尺寸 */ }
})();
