/**
 * The tools beside a match, for a page that shows a game itself, such as one of the platform. Their
 * style is `tools.css`, for what is inside an element with the class `studio-tools`.
 */
export { SPEEDS, type Playback } from './game/playback.js';
export { FullScreenButton } from './full-screen.js';
export { DEFAULT_SCREEN, placeScreen, type Screen, type Size } from './game/screens.js';
export { useScreen } from './game/use-screen.js';
export { MatchTools, type ToolControls } from './match-tools.js';
export type { AnalysisState } from './panels/analysis.js';
export { EndScreen } from './panels/end-screen.js';
export { PlayerBar, type BarPlayer } from './panels/player-bar.js';
export { reportOf } from './report-of.js';
export { LoadingGame } from '@boardgame-studio/design-system/loading-game';
export { ProjectMenu, type MenuPage, type OtherGame } from './project-menu.js';
export type { KeptPanel, PanelChoice } from './side-panel.js';
export { SoundButton } from './sound/sound-button.js';
export { onSoundChange, readVolumes } from './sound/volumes.js';
export { readMatchFile, createMatchFile, type MatchFile } from './saves/match-file.js';
