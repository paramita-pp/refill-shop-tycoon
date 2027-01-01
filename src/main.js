import { createInitialGameState } from "./state/game-state.js";
import { loadSnapshot, resetGame, saveSnapshot } from "./state/save-manager.js";

const output = document.querySelector("#state-output");
const newGameButton = document.querySelector("#new-game");
const resetButton = document.querySelector("#reset-game");
const status = document.querySelector("#app-status");

const loaded = loadSnapshot(window.localStorage);
if (loaded.ok) {
  output.textContent = JSON.stringify(loaded.state, null, 2);
  status.textContent = `M01 state restored: Day ${loaded.state.shop.currentDay}, ${loaded.state.shop.phase}.`;
} else if (loaded.error === "No save found.") {
  status.textContent = "M01 project setup is active. No saved game exists yet; initialize a game state.";
} else {
  status.textContent = `Save could not be restored: ${loaded.error}`;
}

newGameButton.addEventListener("click", () => {
  const existing = loadSnapshot(window.localStorage);
  if (existing.ok && !window.confirm("Replace the existing saved game with a new game?")) {
    status.textContent = "New game cancelled. The existing save was kept.";
    return;
  }
  if (!existing.ok && existing.error !== "No save found." && !window.confirm(
    `The existing save could not be loaded (${existing.error}). Replace it with a new game?`
  )) {
    status.textContent = "New game cancelled. The existing save was kept.";
    return;
  }

  const state = createInitialGameState({ seed: "m01-demo" });
  const result = saveSnapshot(window.localStorage, state);
  if (!result.ok) {
    status.textContent = result.error;
    return;
  }
  output.textContent = JSON.stringify(state, null, 2);
  status.textContent = "New M01 game state initialized and saved (Day 1, planning).";
});

resetButton.addEventListener("click", () => {
  const confirmed = window.confirm("Delete this game's saved state? This cannot be undone.");
  const result = resetGame(window.localStorage, { confirmed });
  if (!result.ok) {
    status.textContent = result.error;
    return;
  }
  if (result.cancelled) {
    status.textContent = "Reset cancelled. The existing save was kept.";
    return;
  }
  output.textContent = "";
  status.textContent = "Saved game reset. Initialize a new game state to continue.";
});
