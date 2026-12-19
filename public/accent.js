// Builds the CSS for an admin-chosen accent color. Used by the server (so there is no flash) and by the live preview.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.accentCss = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const on = (h) => { const L = lum(rgb(h)); return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.055) ? '#ffffff' : '#0c0e16'; }; // whichever has more contrast
  const mix = (h, to, t) => '#' + rgb(h).map((c, i) => Math.round(c * (1 - t) + to[i] * t).toString(16).padStart(2, '0')).join('');
  return function (hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return '';
    const dark = hex, light = mix(hex, [0, 0, 0], 0.18); // a touch deeper on light backgrounds for contrast
    return `:root{--accent:${light};--on-accent:${on(light)};--accent-2:${mix(light, [139, 92, 246], 0.45)}}` +
      `:root[data-theme="dark"]{--accent:${dark};--on-accent:${on(dark)};--accent-2:${mix(dark, [194, 139, 255], 0.45)}}`;
  };
});
