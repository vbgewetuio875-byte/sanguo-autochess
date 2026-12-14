import { normalizeTraining } from "../core/training.js";

export const TRAINING_KEY = "sanguo.training.v1";

export function loadTraining(storage) {
  try {
    return normalizeTraining(JSON.parse((storage ?? localStorage).getItem(TRAINING_KEY)));
  } catch {
    return normalizeTraining();
  }
}

export function saveTraining(data, storage) {
  try {
    (storage ?? localStorage).setItem(TRAINING_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
