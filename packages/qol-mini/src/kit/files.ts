// Paths the kit owns, relative to the Claude Code config dir. `.mjs`: a bare `.js`
// with no package.json beside it is not read as an ES module.
export const STATUSLINE = "statusline-context.mjs";
export const TAB = "hooks/tab-state.mjs";
export const KAIZEN = "hooks/precompact-kaizen.mjs";
export const PLAY = "sounds/play.mjs";
export const SOUNDS = ["needs-you.wav", "done.wav", "silent.wav"];

// Delivered file -> bundle in dist/
export const BUNDLES: Record<string, string> = {
  [STATUSLINE]: "statusline.js",
  [TAB]: "tab-state.js",
  [KAIZEN]: "precompact-kaizen.js",
  [PLAY]: "play.js",
};
