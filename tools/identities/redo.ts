import type { FaceAttributes } from '../../src/model/types';

/**
 * Faces made again after a look at the full set, because they came out too much like someone else or could be taken
 * for the wrong gender. Each gets a new seed, and these words in place of the ones drawn for it.
 */
export interface Redo {
  hair: string;
  clothing: string;
  /** Replaces the drawn facial features. */
  features?: string;
  facialHair?: string;
  attrs: Partial<FaceAttributes>;
}

const scarf = (color: string) => ({ hair: `wearing a ${color} hijab headscarf that fully covers her hair, ears and neck`, attrs: {} });

export const REDO: Record<string, Redo> = {
  // Look-alikes
  'vietnam-f0186': { hair: 'buzz-cut black hair', clothing: 'a brown jacket', facialHair: 'a thin mustache', features: 'a long narrow face, a prominent curved nose, deep-set eyes, thin lips', attrs: { hairLength: 'buzz-cut', facialHair: 'a thin mustache' } },
  'vietnam-f0118': { hair: 'medium-length wavy black hair swept back', clothing: 'a checked shirt', facialHair: 'a goatee', features: 'a broad face with wide cheekbones, a wide flat nose, heavy-lidded eyes, bushy eyebrows', attrs: { hairLength: 'medium-length', facialHair: 'a goatee' } },
  'vietnam-f0180': { hair: 'medium-length curly black hair falling over the forehead', clothing: 'a gray t-shirt', features: 'a lean angular face with hollow cheeks, a long straight nose, small narrow eyes, slightly protruding ears', attrs: { hairLength: 'medium-length' } },
  'france-f0112': { hair: 'short curly blond hair', clothing: 'a navy sweater', features: 'a round face with full cheeks, freckles, a small upturned nose, wide-set eyes, light eyebrows', attrs: { hairLength: 'short', hairColor: 'blond' } },
  'france-f0137': { hair: 'short bob-length straight light brown hair with bangs', clothing: 'a cream knit sweater', features: 'a round face with full cheeks, a short rounded nose, heavy-lidded eyes, visible smile lines', attrs: { hairLength: 'short bob-length', hairColor: 'light brown' } },
  'egypt-f0197': { ...scarf('lavender'), clothing: 'a navy blazer', features: 'a round face with full cheeks, a short rounded nose, large round eyes, thin arched eyebrows' },
  'egypt-f0137': { ...scarf('sky blue'), clothing: 'a gray blazer', features: 'a broad square face with a strong jaw, a wide nose, heavy-lidded eyes, a wide mouth' },
  'egypt-f0155': { ...scarf('light gray'), clothing: 'a burgundy sweater', features: 'a round face with full cheeks and dimples, a small upturned nose, wide-set eyes' },
  'egypt-f0167': { ...scarf('olive green'), clothing: 'a mustard cardigan', features: 'a long narrow face, a prominent curved nose, downturned eyes, thin lips' },
  'egypt-f0168': { hair: 'close-cropped black hair', clothing: 'a white dress shirt', facialHair: 'a full beard', features: 'a long narrow face, a prominent curved nose, deep-set eyes', attrs: { hairLength: 'close-cropped', facialHair: 'a full beard' } },
  'egypt-f0116': { hair: 'medium-length curly dark brown hair', clothing: 'a striped shirt', features: 'a round face with full cheeks, a short rounded nose, large round eyes, slightly protruding ears', attrs: { hairLength: 'medium-length', hairColor: 'dark brown' } },
  // Girls and women who could be taken for boys
  'vietnam-f0067': { hair: 'long straight black hair in two low braids', clothing: 'a yellow cardigan', attrs: { hairLength: 'long' } },
  'vietnam-f0113': { hair: 'long wavy black hair', clothing: 'a floral blouse', attrs: { hairLength: 'long' } },
  'vietnam-f0121': { hair: 'shoulder-length wavy dark brown hair', clothing: 'a white blouse', attrs: { hairLength: 'shoulder-length', hairColor: 'dark brown' } },
  'egypt-f0037': { hair: 'long curly dark brown hair', clothing: 'a long-sleeved floral blouse', attrs: { hairLength: 'long', hairColor: 'dark brown' } },
  'egypt-f0077': { hair: 'long wavy black hair tied in a side braid', clothing: 'a light blue long-sleeved shirt', attrs: { hairLength: 'long' } },
};
