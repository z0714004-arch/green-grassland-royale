export const WINDOWS = [
  { id: 'w01', slug: 'world-terrain', branch: 'work/w01-world-terrain', title: 'World Terrain & Atmosphere' },
  { id: 'w02', slug: 'goat-village', branch: 'work/w02-goat-village', title: 'Goat Village Architecture' },
  { id: 'w03', slug: 'wolf-castle', branch: 'work/w03-wolf-castle', title: 'Wolf Castle & Landmarks' },
  { id: 'w04', slug: 'characters', branch: 'work/w04-characters', title: '9 Characters & Animations' },
  { id: 'w05', slug: 'player-mobility', branch: 'work/w05-player-mobility', title: 'Player Controller & Mobility' },
  { id: 'w06', slug: 'building-destruction', branch: 'work/w06-building-destruction', title: 'Building & Destruction' },
  { id: 'w07', slug: 'weapons-combat', branch: 'work/w07-weapons-combat', title: 'Weapons & Combat' },
  { id: 'w08', slug: 'ai-bots', branch: 'work/w08-ai-bots', title: 'Smart AI Bots' },
  { id: 'w09', slug: 'modes-rules', branch: 'work/w09-modes-rules', title: 'Game Modes & Rules' },
  { id: 'w10', slug: 'hud-audio-qa', branch: 'work/w10-hud-audio-qa', title: 'HUD, Audio & QA' },
];

export function getWindowSpec(windowId) {
  const normalized = String(windowId || '').toLowerCase().trim();
  const found = WINDOWS.find((w) => w.id === normalized);
  if (!found) {
    throw new Error(`Unknown window id "${windowId}". Expected one of: ${WINDOWS.map((w) => w.id).join(', ')}`);
  }
  return found;
}

export function isAllowedPathForWindow(relPath, spec) {
  const p = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
  const allowedPrefixes = [
    `src/modules/${spec.id}-${spec.slug}/`,
    `tests/${spec.id}-${spec.slug}/`,
  ];
  const allowedExact = [`docs/reports/${spec.id}-report.md`];
  if (allowedExact.includes(p)) return true;
  return allowedPrefixes.some((prefix) => p.startsWith(prefix));
}
