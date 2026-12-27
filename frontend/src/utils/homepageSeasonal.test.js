import {
  getHomepageSeasonalMessage,
  getHomepageFestiveState,
  getScheduledFinalMatches
} from './homepageSeasonal';
import { getConfirmedFinalWinner } from './competition';

describe('homepage seasonal messages', () => {
  test.each([
    ['2026-12-27T12:00:00+01:00', 'Christmas greetings'],
    ['2026-12-31T23:59:00+01:00', 'Christmas greetings'],
    ['2027-01-01T00:00:00+01:00', 'New Year message'],
    ['2027-01-15T23:59:00+01:00', 'New Year message']
  ])('shows the correct message on %s', (date, label) => {
    expect(getHomepageSeasonalMessage(new Date(date))).toMatchObject({ label });
  });

  test.each([
    '2026-12-26T23:59:00+01:00',
    '2027-01-16T00:00:00+01:00'
  ])('has no festive message outside the window on %s', date => {
    expect(getHomepageSeasonalMessage(new Date(date))).toBeNull();
  });

  test('uses the Lagos calendar date at the UTC year boundary', () => {
    expect(getHomepageSeasonalMessage(new Date('2026-12-31T23:30:00Z')))
      .toMatchObject({ label: 'New Year message' });
  });

  test('controls the hat and seasonal decorations over the same inclusive period', () => {
    expect(getHomepageFestiveState(new Date('2026-12-27T00:00:00+01:00')))
      .toBe('christmas');
    expect(getHomepageFestiveState(new Date('2027-01-15T23:59:00+01:00')))
      .toBe('new-year');
    expect(getHomepageFestiveState(new Date('2027-01-16T00:00:00+01:00')))
      .toBeNull();
  });
});

describe('homepage competition finale helpers', () => {
  test('only confirms a completed final with an official winner', () => {
    expect(getConfirmedFinalWinner(null)).toBeNull();
    expect(getConfirmedFinalWinner({
      stage: 'FINAL',
      status: 'FINISHED',
      home_team_id: 'home',
      away_team_id: 'away',
      home_score: 2,
      away_score: 1
    })).toBe('home');

    expect(getConfirmedFinalWinner({
      stage: 'FINAL',
      status: 'LIVE',
      home_team_id: 'home',
      away_team_id: 'away',
      home_score: 2,
      away_score: 1
    })).toBeNull();
    expect(getConfirmedFinalWinner({
      stage: 'FINAL',
      status: 'FINISHED',
      home_score: ' ',
      away_score: 1
    })).toBeNull();
  });

  test('requires a valid penalty winner for a drawn final', () => {
    const match = {
      stage: 'FINAL',
      status: 'FINISHED',
      home_score: 1,
      away_score: 1,
      penalty_home: 4,
      penalty_away: 5
    };

    expect(getConfirmedFinalWinner(match)).toBe('away');
    expect(getConfirmedFinalWinner({ ...match, penalty_home: 5, penalty_away: 5 }))
      .toBeNull();
  });

  test('confirms awarded finals only when the awarded winner is a finalist', () => {
    expect(getConfirmedFinalWinner({
      stage: 'FINAL',
      status: 'AWARDED',
      home_team_id: 'home',
      away_team_id: 'away',
      awarded_winner_team_id: 'away'
    })).toBe('away');
    expect(getConfirmedFinalWinner({
      stage: 'FINAL',
      status: 'AWARDED',
      home_team_id: 'home',
      away_team_id: 'away',
      awarded_winner_team_id: 'other'
    })).toBeNull();
  });

  test('lists only scheduled finals on or after today in date and kickoff order', () => {
    const matches = [
      { id: 'later', stage: 'FINAL', status: 'SCHEDULED', match_date: '2027-01-03', kickoff_time: '10:00' },
      { id: 'first-late', stage: 'FINAL', status: 'SCHEDULED', match_date: '2027-01-02', kickoff_time: '12:00' },
      { id: 'first', stage: 'FINAL', status: 'SCHEDULED', match_date: '2027-01-02', kickoff_time: '09:00' },
      { id: 'pending', stage: 'FINAL', status: 'SCHEDULE_PENDING', match_date: '2027-01-02' },
      { id: 'old', stage: 'FINAL', status: 'SCHEDULED', match_date: '2027-01-01' },
      { id: 'group', stage: 'GROUP', status: 'SCHEDULED', match_date: '2027-01-02' }
    ];

    expect(getScheduledFinalMatches(matches, '2027-01-02').map(match => match.id))
      .toEqual(['first', 'first-late', 'later']);
  });
});
