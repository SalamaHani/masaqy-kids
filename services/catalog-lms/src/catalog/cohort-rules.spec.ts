import { availabilityOf, generateSessionTimes, type AvailabilityInput } from '@masaqy/contracts';

const now = new Date('2027-01-10T12:00:00Z');
const base: AvailabilityInput = {
  status: 'ACTIVE',
  enrollmentClosed: false,
  enrollmentOpensAt: null,
  enrollmentClosesAt: null,
  startsAt: new Date('2027-02-01T13:00:00Z'),
  capacity: 12,
  seatsTaken: 0,
};
const at = (over: Partial<AvailabilityInput>) => availabilityOf({ ...base, ...over }, now);

describe('availability', () => {
  it('is open with seats, an open window and a future start', () => {
    expect(at({})).toBe('open');
    expect(at({ seatsTaken: 11 })).toBe('open');
  });
  it('is full when every seat is taken', () => {
    expect(at({ seatsTaken: 12 })).toBe('full');
  });
  it('is upcoming before registration opens', () => {
    expect(at({ enrollmentOpensAt: new Date('2027-01-15T00:00:00Z') })).toBe('upcoming');
  });
  it('is closed: by the admin, after the close date, once started, when cancelled, without sessions', () => {
    expect(at({ enrollmentClosed: true })).toBe('closed');
    expect(at({ enrollmentClosesAt: new Date('2027-01-10T11:59:00Z') })).toBe('closed');
    expect(at({ startsAt: new Date('2027-01-10T12:00:00Z') })).toBe('closed');
    expect(at({ status: 'CANCELLED' })).toBe('closed');
    expect(at({ startsAt: null })).toBe('closed');
  });
  it('closed wins over full and upcoming', () => {
    expect(at({ enrollmentClosed: true, seatsTaken: 12 })).toBe('closed');
    expect(
      at({ enrollmentClosed: true, enrollmentOpensAt: new Date('2027-01-15T00:00:00Z') }),
    ).toBe('closed');
  });
});

describe('session generation (Saudi time, +03:00)', () => {
  it('follows the weekdays from the start date', () => {
    // 2027-01-03 is a Sunday; Sunday + Tuesday at 16:00 Riyadh = 13:00 UTC
    const times = generateSessionTimes({
      startsOn: '2027-01-03',
      weekdays: [0, 2],
      startTime: '16:00',
      count: 4,
    });
    expect(times).toEqual([
      '2027-01-03T13:00:00.000Z',
      '2027-01-05T13:00:00.000Z',
      '2027-01-10T13:00:00.000Z',
      '2027-01-12T13:00:00.000Z',
    ]);
  });
  it('starts on the first matching day when the start date is not one', () => {
    // 2027-01-04 is a Monday; first Thursday is the 7th
    expect(
      generateSessionTimes({ startsOn: '2027-01-04', weekdays: [4], startTime: '09:30', count: 1 }),
    ).toEqual(['2027-01-07T06:30:00.000Z']);
  });
  it('handles a late evening session crossing UTC midnight backwards', () => {
    // 01:00 Riyadh on a Sunday is 22:00 UTC on Saturday
    expect(
      generateSessionTimes({ startsOn: '2027-01-03', weekdays: [0], startTime: '01:00', count: 1 }),
    ).toEqual(['2027-01-02T22:00:00.000Z']);
  });
});
