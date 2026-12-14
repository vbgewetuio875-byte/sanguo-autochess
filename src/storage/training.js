import { normalizeTraining } from "../core/training.js";

const key = "sanguo.training.v1";

export function loadTraining() {
  try {
    return normalizeTraining(JSON.parse(localStorage.getItem(key)));
  } catch {
    return normalizeTraining();
  }
}

export function saveTraining(data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
