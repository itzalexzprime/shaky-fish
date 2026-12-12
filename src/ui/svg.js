// Line icons, one stroke weight. Paths are written by hand, 24x24 grid.
const PATHS = {
  bag: 'M6 8h12l1.2 12H4.8L6 8zM9 8V7a3 3 0 0 1 6 0v1',
  rod: 'M4 21L17 8M17 8c2.6 0 4 1.4 4 4v4M21 16.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  book: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15zM5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 7.5h6',
  lab: 'M9.5 3h5M10.5 3v6L5.2 18.4A1.8 1.8 0 0 0 6.8 21h10.4a1.8 1.8 0 0 0 1.6-2.6L13.5 9V3M8 15h8',
  close: 'M6 6l12 12M18 6L6 18',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M20 14.2A8 8 0 1 1 9.8 4a6.2 6.2 0 0 0 10.2 10.2z',
  map: 'M9 4L4 6v14l5-2 6 2 5-2V4l-5 2-6-2zM9 4v14M15 6v14',
  leaf: 'M5 19C5 10 10 5 19 5c0 9-5 14-14 14zM5 19l8-8',
  sprout: 'M12 20v-8M12 12c0-4-3-6-6-6 0 4 2 6 6 6zM12 14c0-3 2-5 6-5 0 3-2 5-6 5z',
  snowflake: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5',
  cloud: 'M7 18a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.6 1.5A3.3 3.3 0 0 1 17 18H7z',
  rain: 'M7 15a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.6 1.5A3.3 3.3 0 0 1 17 15H7zM9 18l-1 3M13 18l-1 3M17 18l-1 3',
  storm: 'M7 14a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.6 1.5A3.3 3.3 0 0 1 17 14H7zM12.5 14l-2.5 4h3l-2 4',
  fog: 'M4 8h16M6 12h14M4 16h12M8 20h10',
  rainbow: 'M3 18a9 9 0 0 1 18 0M6.5 18a5.5 5.5 0 0 1 11 0M10 18a2 2 0 0 1 4 0',
  stairs: 'M4 20h4v-4h4v-4h4V8h4',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M8 20h8',
  scroll: 'M7 4h11v13a3 3 0 0 1-3 3H6a2 2 0 0 1-2-2v-1h10v1M7 4a2 2 0 0 0-2 2v10M9 9h6M9 12h6',
  boat: 'M3 15h18l-3 5H6l-3-5zM12 3v12M12 4l6 8h-6',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
  calendar: 'M5 6h14v14H5zM5 10h14M9 4v4M15 4v4',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  tree: 'M12 3l4.5 6H14l4 5.5h-3.5l4 4.5H5.5l4-4.5H6L10 9H7.5zM12 19v3',
  gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-3 0-5-1-5-2.5S9 2 12 7zM12 7c3 0 5-1 5-2.5S15 2 12 7z',
};

export function icon(name, size = 18) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', PATHS[name]);
  svg.append(p);
  return svg;
}
