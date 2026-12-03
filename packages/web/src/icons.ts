/** Emoji stand-ins (system emoji font; no bundled image assets). Unknown keys fall back. */
export const AVATARS: Record<string, string> = {
  owl: '🦉',
  fox: '🦊',
  turtle: '🐢',
  bear: '🐻',
  cat: '🐱',
  dog: '🐶',
  panda: '🐼',
  frog: '🐸',
  rabbit: '🐰',
  lion: '🦁',
};

export const TASK_ICONS: Record<string, string> = {
  tooth: '🪥',
  shirt: '👕',
  bed: '🛏️',
  backpack: '🎒',
  lunch: '🍱',
  bowl: '🥣',
  shoe: '👟',
  paw: '🐾',
  dish: '🍽️',
  laundry: '🧺',
  book: '📚',
  bath: '🛁',
  broom: '🧹',
  plant: '🪴',
  run: '🏃',
};

export const avatar = (key: string) => AVATARS[key] ?? '🙂';
export const taskIcon = (key: string | undefined) => (key ? (TASK_ICONS[key] ?? '✨') : '✨');
