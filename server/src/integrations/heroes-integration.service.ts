import { Injectable, Logger } from '@nestjs/common';
import { RecordHeroProfile } from '@lemon/records-sdk';

const DEFAULT_HEROES: RecordHeroProfile[] = [
  {
    id: 'actor-hades',
    name: 'Аид',
    title: 'Повелитель Олимпа',
    avatarIcon: 'flame',
    accentColor: 'rose',
    category: 'MYTHIC',
  },
  {
    id: 'actor-vector',
    name: 'Вектор',
    title: 'Кибер-стратег',
    avatarIcon: 'bolt',
    accentColor: 'cyan',
    category: 'CYBER',
  },
  {
    id: 'actor-kaiden',
    name: 'Кайден',
    title: 'Спринтер',
    avatarIcon: 'bolt',
    accentColor: 'violet',
    category: 'HUMAN',
  },
  {
    id: 'actor-luna',
    name: 'Луна',
    title: 'Мастер Вайба',
    avatarIcon: 'moon',
    accentColor: 'emerald',
    category: 'SAGE',
  },
  {
    id: 'actor-antigravity-agent',
    name: 'Antigravity',
    title: 'AI Агент',
    avatarIcon: 'sparkles',
    accentColor: 'amber',
    category: 'AGENT',
  },
];

@Injectable()
export class HeroesIntegrationService {
  private readonly logger = new Logger(HeroesIntegrationService.name);
  public readonly heroesApiUrl: string;
  private cachedHeroes: RecordHeroProfile[] = [...DEFAULT_HEROES];
  private lastFetchAt = 0;

  constructor() {
    this.heroesApiUrl = (process.env.LEMON_HEROES_API_URL || 'http://127.0.0.1:3050/api').replace(/\/+$/, '');
  }

  async listHeroes(forceRefresh = false): Promise<RecordHeroProfile[]> {
    const now = Date.now();
    if (!forceRefresh && now - this.lastFetchAt < 30_000 && this.cachedHeroes.length > 0) {
      return this.cachedHeroes;
    }

    try {
      const res = await fetch(`${this.heroesApiUrl}/heroes`, {
        signal: AbortSignal.timeout(1800),
      });
      if (res.ok) {
        const data = (await res.json()) as any;
        const items = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
        if (items.length > 0) {
          this.cachedHeroes = items.map((h: any) => ({
            id: String(h.id),
            name: String(h.name || h.id),
            title: h.title || '',
            avatarIcon: h.avatarIcon || 'sparkles',
            accentColor: h.accentColor || 'amber',
            category: h.category || 'HUMAN',
          }));
          this.lastFetchAt = now;
          return this.cachedHeroes;
        }
      }
    } catch (err) {
      this.logger.debug(
        `Heroes service unreachable (${err instanceof Error ? err.message : String(err)}); using fallback roster.`,
      );
    }

    this.lastFetchAt = now;
    return this.cachedHeroes;
  }

  async resolveActor(actorId: string): Promise<RecordHeroProfile> {
    const heroes = await this.listHeroes();
    const found = heroes.find((h) => h.id === actorId);
    if (found) return found;
    return {
      id: actorId || 'actor-hades',
      name: actorId || 'Мастер',
      title: '',
      avatarIcon: 'sparkles',
      accentColor: 'amber',
    };
  }
}
