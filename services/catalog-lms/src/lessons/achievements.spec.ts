import { computeAchievements, saudiDay, streaks, type CompletionEvent } from '@masaqy/contracts';

const at = (iso: string, minutes = 10, field = 'ROBOTICS'): CompletionEvent => ({
  at: new Date(iso),
  minutes,
  field,
});
const byKey = (list: ReturnType<typeof computeAchievements>) =>
  Object.fromEntries(list.map((a) => [a.key, a]));
const now = new Date('2027-01-10T12:00:00Z');

describe('achievements', () => {
  it('earns nothing with no learning', () => {
    const a = byKey(computeAchievements([], [], now));
    expect(Object.values(a).every((x) => !x.earned && x.current === 0)).toBe(true);
  });

  it('counts lessons and dates each badge by the lesson that earned it', () => {
    const events = [1, 2, 3, 4, 5, 6].map((d) => at(`2027-01-0${d}T10:00:00Z`));
    const a = byKey(computeAchievements(events, [], now));
    expect(a['first-lesson']).toMatchObject({
      earned: true,
      earnedAt: '2027-01-01T10:00:00.000Z',
      current: 1,
    });
    expect(a['five-lessons']).toMatchObject({
      earned: true,
      earnedAt: '2027-01-05T10:00:00.000Z',
      current: 5,
    });
    expect(a['twenty-lessons']).toMatchObject({ earned: false, current: 6, target: 20 });
  });

  it('adds up minutes, fields and finished courses', () => {
    const events = [at('2027-01-01T10:00:00Z', 30, 'AI'), at('2027-01-02T10:00:00Z', 40, 'CODING')];
    const a = byKey(computeAchievements(events, [new Date('2027-01-02T11:00:00Z')], now));
    expect(a['hour-of-learning']).toMatchObject({
      earned: true,
      earnedAt: '2027-01-02T10:00:00.000Z',
      current: 60,
    });
    expect(a['two-fields']).toMatchObject({ earned: true, current: 2 });
    expect(a['first-course']).toMatchObject({ earned: true, earnedAt: '2027-01-02T11:00:00.000Z' });
  });

  it('measures streaks in Saudi days', () => {
    // 22:30 UTC on the 1st is already the 2nd in Riyadh
    expect(saudiDay(new Date('2027-01-01T22:30:00Z'))).toBe('2027-01-02');
    const events = [
      at('2027-01-01T22:30:00Z'),
      at('2027-01-03T09:00:00Z'),
      at('2027-01-04T09:00:00Z'),
    ];
    const s = streaks(events, 3, new Date('2027-01-04T15:00:00Z'));
    expect(s).toMatchObject({ longest: 3, current: 3 });
    expect(s.reachedAt?.toISOString()).toBe('2027-01-04T09:00:00.000Z');
    // a gap breaks it; an old streak still counts as the longest, not as the current one
    const later = streaks(events, 3, new Date('2027-01-09T12:00:00Z'));
    expect(later).toMatchObject({ longest: 3, current: 0 });
  });

  it('keeps the current streak alive until the end of the next day', () => {
    const events = [at('2027-01-08T09:00:00Z'), at('2027-01-09T09:00:00Z')];
    expect(streaks(events, 1, now).current).toBe(2); // learned yesterday, not yet today
  });
});
