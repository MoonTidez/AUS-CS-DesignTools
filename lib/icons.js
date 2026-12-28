/* ============================================================================
   lib/icons.js — Phosphor Icons, regular weight, version 2.1.1.
   Copyright (c) 2023 Phosphor Icons, MIT License (licenses/MIT-Phosphor.txt).
   https://phosphoricons.com

   Only the icons the tools use are stored here, so nothing loads from a CDN.
   To add one: copy the contents of assets/regular/<name>.svg from the
   @phosphor-icons/core package, unmodified, under the same name.

   In markup:  <span data-icon="check"></span>, then CS.initIcons()
   In script:  CS.icon('check') returns an SVG string.
   Icons take the text colour and are 16px; style .icon to change that. They are
   decorative (aria-hidden), so an icon-only button needs its own aria-label.
   ========================================================================= */
(function (CS) {
CS.ICONS = {
  'arrow-counter-clockwise':
    '<path d="M224,128a96,96,0,0,1-94.71,96H128A95.38,95.38,0,0,1,62.1,197.8a8,8,0,0,1,11-11.63A80,80,0,1,0,71.43,71.39a3.07,3.07,0,0,1-.26.25L44.59,96H72a8,8,0,0,1,0,16H24a8,8,0,0,1-8-8V56a8,8,0,0,1,16,0V85.8L60.25,60A96,96,0,0,1,224,128Z"/>',
  'check':
    '<path d="M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"/>',
  'download-simple':
    '<path d="M224,144v64a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V144a8,8,0,0,1,16,0v56H208V144a8,8,0,0,1,16,0Zm-101.66,5.66a8,8,0,0,0,11.32,0l40-40a8,8,0,0,0-11.32-11.32L136,124.69V32a8,8,0,0,0-16,0v92.69L93.66,98.34a8,8,0,0,0-11.32,11.32Z"/>'
};
CS.icon = name => {
  if (!CS.ICONS[name]) throw new Error(`Unknown icon: ${name}. Add it to lib/icons.js.`);
  return '<svg class="icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false">' +
    CS.ICONS[name] + '</svg>';
};
CS.initIcons = (root = document) => {
  root.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = CS.icon(el.dataset.icon); });
};
})(window.CS = window.CS || {});
