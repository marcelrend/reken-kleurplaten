import { PLATES_A } from './plates-a.js';
import { PLATES_B, PLATE_BEER_STRIKJE } from './plates-b.js';

export const PLATES = [PLATE_BEER_STRIKJE, ...PLATES_A, ...PLATES_B];

export function getPlateById(id) {
  return PLATES.find((plate) => plate.id === id) || PLATES[0];
}

export function getPlateIndex(id) {
  const idx = PLATES.findIndex((plate) => plate.id === id);
  return idx >= 0 ? idx : 0;
}

export const CATEGORIES = ['Alles', 'Dieren', 'Voertuigen', 'Fantasie', 'Natuur'];
