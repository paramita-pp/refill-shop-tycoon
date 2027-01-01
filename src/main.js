import { createInitialGameState } from "./state/game-state.js";
import { loadSnapshot, saveSnapshot } from "./state/save-manager.js";

const output = document.querySelector("#state-output");
const newGameButton = document.querySelector("#new-game");

const loaded = loadSnapshot(window.localStorage);
if (loaded.ok) {
  output.textContent = JSON.stringify(loaded.snapshot, null, 2);
}

newGameButton.addEventListener("click", () => {
  const state = createInitialGameState({ seed: "m01-demo" });
  const result = saveSnapshot(window.localStorage, state);
  output.textContent = JSON.stringify(result.ok ? state : { error: result.error }, null, 2);
});
