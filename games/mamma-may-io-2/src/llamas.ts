// The llamas you can pick. Whoever you don't pick plays against you.
export type Extra = 'bow' | 'shades' | 'cowboy' | 'flower' | 'party' | 'phones' | 'scarf' | 'horn';
export interface Look {
  name: string;
  wool: string; // land and body colour
  dark: string; // the shaded side of the wool, and the yarn's outline
  extra: Extra;
}
export const LOOKS: Look[] = [
  { name: 'May', wool: '#ff7fb0', dark: '#c43a72', extra: 'bow' },
  { name: 'Biscuit', wool: '#ffb14a', dark: '#c26f0c', extra: 'cowboy' },
  { name: 'Noodle', wool: '#ffe45c', dark: '#c9a10f', extra: 'party' },
  { name: 'Ziggy', wool: '#5fc3ff', dark: '#1f7fc0', extra: 'shades' },
  { name: 'Plum', wool: '#b58bff', dark: '#7446cc', extra: 'flower' },
  { name: 'Cloud', wool: '#fdfaf5', dark: '#a9a3b5', extra: 'scarf' },
  { name: 'Cherry', wool: '#ff6257', dark: '#b3261d', extra: 'phones' },
  { name: 'Cocoa', wool: '#a9714b', dark: '#6b4024', extra: 'horn' },
];
