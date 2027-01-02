/** The guides of docs/ on the website, in the order of the menu: the file, and its address. */
export const SECTIONS = [
  {
    label: 'Make a game',
    guides: [
      { file: 'GAME_SDK.md', slug: 'rules', label: 'The rules' },
      { file: 'GAME_FOLDER.md', slug: 'game-folder' },
      { file: 'BOTS.md', slug: 'bots' },
      { file: 'METRICS.md', slug: 'metrics' },
      { file: 'TEACHING.md', slug: 'teaching' },
      { file: 'TESTING.md', slug: 'tests' },
    ],
  },
  {
    label: 'What players see',
    guides: [
      { file: 'CLIENTS.md', slug: 'clients' },
      { file: 'ACCESSIBILITY.md', slug: 'accessibility' },
      { file: 'PLUGINS.md', slug: 'plugins' },
    ],
  },
  {
    label: 'Run and publish',
    guides: [
      { file: 'CLI.md', slug: 'command-line' },
      { file: 'STUDIO.md', slug: 'studio' },
      { file: 'BUNDLE.md', slug: 'bundle' },
    ],
  },
  {
    label: 'How it works',
    guides: [
      { file: 'ARCHITECTURE.md', slug: 'architecture' },
      { file: 'PACKAGES.md', slug: 'packages' },
    ],
  },
];

export const GUIDE_PAGES = SECTIONS.flatMap(({ guides }) => guides);
