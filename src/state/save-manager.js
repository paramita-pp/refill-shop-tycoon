import gameConfig from "../config/game-config.json" with { type: "json" };
import { VALID_PHASES } from "./game-state.js";

export const SAVE_KEY = "refill-shop-tycoon.save";
export const SAVE_FORMAT = "refill-shop-tycoon";

export function serializeSnapshot(state) {
  return JSON.stringify({
    format: SAVE_FORMAT,
    configVersion: state.configVersion,
    schemaVersion: state.schemaVersion,
    savedAt: new Date().toISOString(),
    state
  });
}

export function validateSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") {
    return { ok: false, error: "Malformed save snapshot." };
  }
  if (snapshot.format !== SAVE_FORMAT) {
    return { ok: false, error: "Unsupported save format." };
  }
  if (snapshot.schemaVersion !== gameConfig.schemaVersion) {
    return { ok: false, error: "Unsupported save schema version." };
  }
  if (snapshot.configVersion !== gameConfig.configVersion) {
    return { ok: false, error: "The game configuration for this save is not supported." };
  }
  if (!snapshot.state || typeof snapshot.state !== "object") {
    return { ok: false, error: "Malformed game state." };
  }
  if (
    snapshot.state.schemaVersion !== snapshot.schemaVersion ||
    snapshot.state.configVersion !== snapshot.configVersion
  ) {
    return { ok: false, error: "Save metadata does not match its game state." };
  }

  const shop = snapshot.state.shop;
  if (!shop || !VALID_PHASES.includes(shop.phase)) {
    return { ok: false, error: "Malformed game phase." };
  }
  if (!Number.isInteger(shop.currentDay) || shop.currentDay < 1 || shop.currentDay > gameConfig.durationDays) {
    return { ok: false, error: "Save contains an invalid day." };
  }
  if (!Number.isSafeInteger(shop.cash) || shop.cash < 0) {
    return { ok: false, error: "Save contains invalid cash." };
  }
  if (!Number.isSafeInteger(shop.outstandingExpenses) || shop.outstandingExpenses < 0) {
    return { ok: false, error: "Save contains invalid outstanding expenses." };
  }
  if (
    !shop.randomState ||
    shop.randomState.algorithm !== gameConfig.rngAlgorithm ||
    shop.randomState.algorithmVersion !== gameConfig.rngAlgorithmVersion ||
    !Number.isInteger(shop.randomState.state) ||
    shop.randomState.state < 0 ||
    shop.randomState.state > 0xFFFFFFFF
  ) {
    return { ok: false, error: "Save contains an unsupported random generator state." };
  }
  if (!snapshot.state.inventory || typeof snapshot.state.inventory !== "object") {
    return { ok: false, error: "Malformed inventory state." };
  }
  if (!snapshot.state.days || !Array.isArray(snapshot.state.days)) {
    return { ok: false, error: "Malformed day records." };
  }
  return { ok: true, state: snapshot.state };
}

export function saveSnapshot(storage, state) {
  try {
    const serialized = serializeSnapshot(state);
    storage.setItem(SAVE_KEY, serialized);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: `Save failed: ${error instanceof Error ? error.message : "Unknown storage error"}` };
  }
}

export function loadSnapshot(storage) {
  let raw;
  try {
    raw = storage.getItem(SAVE_KEY);
  } catch (error) {
    return { ok: false, error: `Save could not be read: ${error instanceof Error ? error.message : "Unknown storage error"}` };
  }
  if (raw === null) {
    return { ok: false, error: "No save found." };
  }

  try {
    const snapshot = JSON.parse(raw);
    const validation = validateSnapshot(snapshot);
    if (!validation.ok) {
      return validation;
    }
    return {
      ok: true,
      snapshot,
      state: validation.state
    };
  } catch {
    return { ok: false, error: "Malformed JSON save. Restart or recover the save manually." };
  }
}

export function clearSnapshot(storage) {
  try {
    storage.removeItem(SAVE_KEY);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: `Reset failed: ${error instanceof Error ? error.message : "Unknown storage error"}` };
  }
}

export function resetGame(storage, { confirmed = false } = {}) {
  if (!confirmed) {
    return { ok: true, cancelled: true };
  }
  const result = clearSnapshot(storage);
  return result.ok ? { ok: true, cancelled: false } : result;
}
