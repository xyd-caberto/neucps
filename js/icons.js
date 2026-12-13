/* Line icons (24px, stroke style) for the homepage quick links. Plain strings so no icon library is downloaded. */
export const ICONS = {
  "research": "<path d=\"M11 4a7 7 0 105.2 11.7l4.4 4.4M8 11h6M11 8v6\"/>",
  "book": "<path d=\"M5 4h9a4 4 0 014 4v12H9a4 4 0 01-4-4zM5 16a4 4 0 014-4h9\"/>",
  "calendar": "<path d=\"M4 6h16v14H4zM4 10h16M8 3v4M16 3v4\"/>",
  "video": "<path d=\"M4 6h11v12H4zM15 10l5-3v10l-5-3\"/>",
  "news": "<path d=\"M5 4h11v16H7a2 2 0 01-2-2zM16 8h3v10a2 2 0 01-2 2M8 8h5M8 12h5M8 16h3\"/>",
  "people": "<path d=\"M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20a6.5 6.5 0 0113 0M16 4.5a3.5 3.5 0 010 6.500M18 14a6 6 0 013.500 6\"/>",
  "info": "<path d=\"M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 8h.01\"/>"
};
export const iconSvg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.info}</svg>`;
