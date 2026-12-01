/* =====================================================================
   icons.js - all icons are inline SVG (no icon font, no downloads),
   so they work offline. They are outlines; the "glass" look comes
   from the .gicon tile in styles.css.
   ===================================================================== */
const ICON_PATHS = {
  sun:     '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  battery: '<rect x="2" y="7" width="18" height="10" rx="2.5"/><path d="M22 11v2M6 10.5v3M10 10.5v3M14 10.5v3"/>',
  bolt:    '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  plug:    '<path d="M9 2v5M15 2v5M7 7h10v4a5 5 0 0 1-10 0zM12 16v6"/>',
  bulb:    '<path d="M9 18h6M10 22h4M12 2a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 2z"/>',
  fan:     '<circle cx="12" cy="12" r="1.6"/><path d="M12 10.4C12 6 13 3 16 3c2 0 2 3 0 5M13.6 12C18 12 21 13 21 16c0 2-3 2-5 0M12 13.6c0 4.4-1 7.4-4 7.4-2 0-2-3 0-5M10.4 12C6 12 3 11 3 8c0-2 3-2 5 0"/>',
  shield:  '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  leaf:    '<path d="M5 19c0-9 5-14 15-15 0 10-5 15-14 15"/><path d="M5 19c3-4 6-7 10-9"/>',
  chart:   '<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/>',
  wifi:    '<path d="M5 12a10 10 0 0 1 14 0M8 15a6 6 0 0 1 8 0"/><path d="M12 19h.01"/>',
  swap:    '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
  spark:   '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17l.7 1.8L21.5 19.5l-1.8.7L19 22l-.7-1.8-1.8-.7 1.8-.7z"/>',
  alert:   '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  clock:   '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  layers:  '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  relay:   '<rect x="3" y="8" width="18" height="8" rx="4"/><circle cx="8" cy="12" r="2.4"/>',
  gauge:   '<path d="M3.5 17a9 9 0 1 1 17 0"/><path d="M12 14l4-4"/><path d="M12 14h.01"/>',
  chip:    '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  sliders: '<path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h10M20 18h0"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  flask:   '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/><path d="M7.5 15h9"/>',
  user:    '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>',
  play:    '<path d="M7 4l13 8-13 8z"/>',
};

function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
         'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
         (ICON_PATHS[name] || ICON_PATHS.bolt) + '</svg>';
}
