export interface CartoonSkyVibe {
  id: string;
  name: string;
  icon: string;
  badge: string;
  skyGradient: string;
  stageBorderClass: string;
}

export interface CartoonLandscapeLight {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
  tone?: 'warm' | 'cyan' | 'rose';
}

export interface CartoonLandscape {
  id: string;
  name: string;
  shortName: string;
  icon: string;
  backLayerPath: string;
  midLayerPath?: string;
  frontLayerPath: string;
  accentStrokePath?: string;
  accentFillPath?: string;
  lights: CartoonLandscapeLight[];
}

export const CARTOON_SKY_VIBES: CartoonSkyVibe[] = [
  {
    id: 'CHRONO_DAYFLOW',
    name: 'Солнечный День',
    icon: '🌅',
    badge: 'Живой градиент',
    skyGradient:
      'bg-gradient-to-br from-amber-100/75 via-sky-100/60 to-indigo-200/50 dark:from-amber-950/35 dark:via-sky-950/30 dark:to-slate-950/85',
    stageBorderClass: 'border-amber-300/60 dark:border-amber-400/30',
  },
  {
    id: 'COZY_CHILL',
    name: 'Уют & Пастель',
    icon: '🛋️',
    badge: 'Тёплый чилл',
    skyGradient:
      'bg-gradient-to-br from-orange-100/75 via-rose-100/60 to-purple-200/50 dark:from-amber-950/40 dark:via-rose-950/35 dark:to-purple-950/45',
    stageBorderClass: 'border-rose-300/60 dark:border-rose-400/30',
  },
  {
    id: 'SYNTHWAVE',
    name: 'Неоновый Синтвейв',
    icon: '🌌',
    badge: 'Cyber Arena',
    skyGradient:
      'bg-gradient-to-br from-indigo-200/55 via-purple-200/60 to-slate-900/65 dark:from-[#0f1123] dark:via-[#1c1236] dark:to-[#0a0c1a]',
    stageBorderClass: 'border-purple-400/60 dark:border-purple-500/40',
  },
  {
    id: 'NATURE_ZEN',
    name: 'Горный Дзен',
    icon: '🌲',
    badge: 'Эко-баланс',
    skyGradient:
      'bg-gradient-to-br from-emerald-100/70 via-teal-100/55 to-sky-200/55 dark:from-emerald-950/40 dark:via-teal-950/30 dark:to-cyan-950/45',
    stageBorderClass: 'border-emerald-300/60 dark:border-emerald-400/30',
  },
  {
    id: 'PIXELART_URBAN',
    name: 'Пиксель-Сити',
    icon: '🌆',
    badge: '16-bit Retro',
    skyGradient:
      'bg-gradient-to-br from-amber-200/60 via-fuchsia-200/45 to-slate-900/65 dark:from-[#1b122c] dark:via-[#261545] dark:to-[#0a0d1c]',
    stageBorderClass: 'border-fuchsia-400/60 dark:border-fuchsia-500/40',
  },
];

export const CARTOON_LANDSCAPES: CartoonLandscape[] = [
  {
    id: 'URBAN_MINIMAL',
    name: 'Городской горизонт',
    shortName: 'Город',
    icon: '🏙️',
    backLayerPath:
      'M 0 140 L 0 98 L 42 98 L 42 74 L 135 74 L 135 58 L 245 58 L 245 86 L 360 86 L 360 52 L 475 52 L 475 96 L 665 96 L 665 56 L 780 56 L 780 84 L 905 84 L 905 44 L 1020 44 L 1020 80 L 1145 80 L 1145 94 L 1200 94 L 1200 140 Z',
    frontLayerPath:
      'M 0 140 L 0 112 L 50 112 L 50 82 L 105 82 L 105 68 L 160 68 L 160 106 L 230 106 L 230 56 L 285 44 L 330 56 L 330 112 L 430 112 L 430 76 L 520 76 L 520 116 Q 590 88 660 116 L 660 72 L 750 72 L 750 108 L 830 108 L 830 58 L 910 46 L 910 110 L 1010 110 L 1010 60 L 1090 60 L 1090 110 L 1165 110 L 1165 82 L 1200 82 L 1200 140 Z',
    accentStrokePath: 'M 524 90 Q 590 120 656 90 M 528 116 Q 590 78 652 116',
    lights: [
      { id: 'u1', x: 118, y: 78, width: 6, height: 10, rx: 1, tone: 'warm' },
      { id: 'u2', x: 132, y: 78, width: 6, height: 10, rx: 1, tone: 'cyan' },
      { id: 'u3', x: 276, y: 62, width: 14, height: 4, rx: 1, tone: 'warm' },
      { id: 'u4', x: 780, y: 68, width: 8, height: 14, rx: 1, tone: 'warm' },
      { id: 'u5', x: 1042, y: 70, width: 8, height: 14, rx: 1, tone: 'cyan' },
    ],
  },
  {
    id: 'MOUNTAIN_PEAKS',
    name: 'Горная гряда',
    shortName: 'Горы',
    icon: '🏔️',
    backLayerPath:
      'M 0 140 L 0 96 L 110 48 L 220 88 L 340 34 L 460 84 L 580 44 L 710 92 L 830 38 L 960 82 L 1090 42 L 1200 76 L 1200 140 Z',
    frontLayerPath:
      'M 0 140 L 0 112 L 80 72 L 170 108 L 260 58 L 365 112 L 480 62 L 590 110 L 720 112 L 855 54 L 975 108 L 1085 68 L 1200 94 L 1200 140 Z',
    accentFillPath: 'M 340 34 L 372 56 L 344 50 L 314 56 Z M 830 38 L 860 58 L 834 52 L 802 58 Z',
    lights: [
      { id: 'm1', x: 182, y: 108, width: 8, height: 6, rx: 1, tone: 'warm' },
      { id: 'm2', x: 598, y: 108, width: 10, height: 6, rx: 1, tone: 'warm' },
    ],
  },
  {
    id: 'COASTAL_HARBOR',
    name: 'Морской берег',
    shortName: 'Берег',
    icon: '🌊',
    backLayerPath: 'M 0 140 L 0 88 Q 140 66 260 94 Q 560 112 1200 108 L 1200 140 Z',
    frontLayerPath:
      'M 0 140 L 0 104 Q 70 86 135 92 L 150 42 L 162 42 L 170 95 Q 320 118 540 116 Q 820 114 1200 116 L 1200 140 Z',
    accentFillPath: 'M 480 112 L 480 80 L 502 108 Z M 760 112 L 760 74 L 786 106 Z',
    lights: [{ id: 'c1', x: 152, y: 34, width: 8, height: 8, rx: 4, tone: 'warm' }],
  },
  {
    id: 'CYBER_METROPOLIS',
    name: 'Неоновый мегаполис',
    shortName: 'Кибер-Сити',
    icon: '🌃',
    backLayerPath:
      'M 0 140 L 0 92 L 85 50 L 175 50 L 240 88 A 55 55 0 0 1 350 88 L 450 28 L 560 86 L 680 48 L 820 86 L 930 36 L 1060 52 L 1200 92 L 1200 140 Z',
    frontLayerPath:
      'M 0 140 L 0 108 L 65 62 L 145 108 L 225 64 L 340 110 L 405 36 L 495 110 L 660 110 L 710 28 L 760 110 L 905 62 L 1045 40 L 1140 110 L 1200 78 L 1200 140 Z',
    accentStrokePath: 'M 0 98 H 1200 M 710 10 V 28',
    lights: [
      { id: 'cy1', x: 400, y: 58, width: 10, height: 14, rx: 1, tone: 'cyan' },
      { id: 'cy2', x: 706, y: 48, width: 8, height: 18, rx: 1, tone: 'rose' },
      { id: 'cy3', x: 1038, y: 56, width: 12, height: 6, rx: 1, tone: 'warm' },
    ],
  },
  {
    id: 'PIXELART_URBAN',
    name: 'Пиксельный 16-bit',
    shortName: '16-bit',
    icon: '👾',
    backLayerPath:
      'M 0 140 V 88 H 64 V 64 H 128 V 96 H 208 V 48 H 288 V 88 H 400 V 56 H 496 V 96 H 640 V 64 H 736 V 40 H 832 V 88 H 960 V 56 H 1072 V 96 H 1200 V 140 Z',
    frontLayerPath:
      'M 0 140 V 104 H 48 V 72 H 112 V 104 H 176 V 60 H 256 V 104 H 352 V 80 H 448 V 112 H 576 V 68 H 672 V 104 H 784 V 52 H 880 V 104 H 992 V 72 H 1104 V 104 H 1200 V 140 Z',
    lights: [
      { id: 'px1', x: 64, y: 84, width: 8, height: 8, rx: 0, tone: 'warm' },
      { id: 'px2', x: 192, y: 74, width: 8, height: 8, rx: 0, tone: 'cyan' },
      { id: 'px3', x: 800, y: 66, width: 10, height: 10, rx: 0, tone: 'rose' },
    ],
  },
  {
    id: 'NONE',
    name: 'Чистое небо',
    shortName: 'Нет',
    icon: '☁️',
    backLayerPath: '',
    frontLayerPath: '',
    lights: [],
  },
];

export function getCartoonVibe(id?: string | null): CartoonSkyVibe {
  return CARTOON_SKY_VIBES.find((v) => v.id === id) || CARTOON_SKY_VIBES[0];
}

export function getCartoonLandscape(id?: string | null): CartoonLandscape {
  return CARTOON_LANDSCAPES.find((l) => l.id === id) || CARTOON_LANDSCAPES[0];
}

export function getActorBorderClass(accent?: string | null): string {
  switch (accent) {
    case 'rose':
      return 'border-rose-400/80 dark:border-rose-500/70';
    case 'cyan':
      return 'border-cyan-400/80 dark:border-cyan-500/70';
    case 'violet':
      return 'border-violet-400/80 dark:border-violet-500/70';
    case 'emerald':
      return 'border-emerald-400/80 dark:border-emerald-500/70';
    default:
      return 'border-amber-400/80 dark:border-amber-500/70';
  }
}

export function getActorBadgeClass(accent?: string | null): string {
  switch (accent) {
    case 'rose':
      return 'bg-rose-500/15 text-rose-800 dark:text-rose-200 border-rose-400/40';
    case 'cyan':
      return 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 border-cyan-400/40';
    case 'violet':
      return 'bg-violet-500/15 text-violet-800 dark:text-violet-200 border-violet-400/40';
    case 'emerald':
      return 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-400/40';
    default:
      return 'bg-amber-500/15 text-amber-900 dark:text-amber-200 border-amber-400/40';
  }
}

export function getActorEmoji(avatarIcon?: string | null): string {
  switch (avatarIcon) {
    case 'flame':
      return '🔥';
    case 'bolt':
      return '⚡';
    case 'moon':
      return '🌙';
    case 'sparkles':
      return '✨';
    default:
      return '🍋';
  }
}
