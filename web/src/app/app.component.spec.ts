import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';
import { RecordsApiService } from './core/services/records-api.service';

describe('AppComponent (Lemon Records Free Cartoon Board)', () => {
  const mockApi = {
    listHeroes: async () => [
      { id: 'actor-hades', name: 'Аид', avatarIcon: 'flame', accentColor: 'rose' },
    ],
    listBoards: async () => [
      {
        id: 'board-main-tops',
        slug: 'main-tops',
        title: 'Главный Экран Топов',
        icon: '👑',
        colorTheme: 'amber',
        vibeId: 'CHRONO_DAYFLOW',
        landscapeId: 'URBAN_MINIMAL',
        boardMode: 'FREE_CANVAS',
        rankingMode: 'HYBRID',
        valueFormat: 'INTEGER',
        unitLabel: '',
        sortDirection: 'DESC',
        overwriteRule: 'STRICT_IMPROVE',
        canvasWidth: 2400,
        canvasHeight: 1400,
        isMain: true,
        privacy: 'PRIVATE',
        seasonsStreamSlug: 'lemon-records',
        seasonsFeedSlug: 'tops-main-tops',
        sortOrder: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    getActorStandings: async () => [],
    getBoardView: async () => ({
      board: {
        id: 'board-main-tops',
        slug: 'main-tops',
        title: 'Главный Экран Топов',
        icon: '👑',
        colorTheme: 'amber',
        vibeId: 'CHRONO_DAYFLOW',
        landscapeId: 'URBAN_MINIMAL',
        boardMode: 'FREE_CANVAS',
        rankingMode: 'HYBRID',
        valueFormat: 'INTEGER',
        unitLabel: '',
        sortDirection: 'DESC',
        overwriteRule: 'STRICT_IMPROVE',
        canvasWidth: 2400,
        canvasHeight: 1400,
        isMain: true,
        privacy: 'PRIVATE',
        seasonsStreamSlug: 'lemon-records',
        seasonsFeedSlug: 'tops-main-tops',
        sortOrder: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      window: 'all',
      podium: [],
      entries: [
        {
          id: 'entry-1',
          boardId: 'board-main-tops',
          entryKind: 'LIVING_RECORD',
          actorId: 'actor-hades',
          actorName: 'Аид',
          actorAvatar: 'flame',
          actorAccent: 'rose',
          title: 'Overwatch 45 frags',
          text: 'Free 2D placed card',
          numericValue: 45,
          unitLabel: 'фрагов',
          mediaAttachments: [],
          tags: ['overwatch'],
          metadata: {},
          posX: 240,
          posY: 160,
          zIndex: 2,
          cardScale: 1,
          pinStyle: 'TROPHY_HALO',
          isStreakActive: false,
          streakEntries: [],
          likesCount: 3,
          revisionCount: 1,
          recordedAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      pins: [],
      events: [],
    }),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideHttpClient(), { provide: RecordsApiService, useValue: mockApi }],
    }).compileComponents();
  });

  it('renders free 2D cartoon board without timeline road bar', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Lemon Records');
    expect(el.textContent).toContain('Overwatch 45 frags');
    expect(el.textContent).not.toContain('Хроно-Шкала');
  });

  it('spawns Miro-style inline draft bubble when clicking empty cartoon canvas', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const canvasSection = el.querySelector('app-record-free-canvas section') as HTMLElement;
    expect(canvasSection).toBeTruthy();

    canvasSection.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 360, clientY: 280 }));
    fixture.detectChanges();

    expect(el.textContent).toContain('Новая точка');
    expect(el.textContent).toContain('Прикрепить');
  });
});
