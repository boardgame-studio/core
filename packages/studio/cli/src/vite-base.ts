/**
 * For every use of Vite. A game has no configuration of other tools, also when one is in its folder
 * or in a folder above it: Vite would run that code, and the same game would become another one on
 * another computer.
 */
export const OWN_SETTINGS = {
  configFile: false,
  // Files such as `.env` are for programs of the developer, and not for the game.
  envDir: false,
  // Without this, Vite looks for a configuration of PostCSS up to the root of the disk.
  css: { postcss: {} },
} as const;
