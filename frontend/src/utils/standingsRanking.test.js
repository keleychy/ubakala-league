import {
  getFairPlayPoints,
  getQualificationResolution,
  getStandingMatchPoints,
  isValidAwardedWinner,
  isEligibleStandingMatch,
  rankGroupStandings
} from './standingsRanking';

function team(id, fairPlayPoints, fairPlayComplete = true) {
  return {
    team_id: id,
    points: 4,
    goal_diff: 2,
    goals_for: 5,
    fair_play_points: fairPlayPoints,
    fair_play_complete: fairPlayComplete
  };
}

function draw(homeId, awayId) {
  return {
    home_team_id: homeId,
    away_team_id: awayId,
    home_score: 1,
    away_score: 1,
    status: 'FINISHED'
  };
}

test('calculates weighted Fair Play points using competition card values', () => {
  expect(getFairPlayPoints({
    home_fair_play_yellow_only: 1,
    home_fair_play_second_yellow_red: 1,
    home_fair_play_direct_red: 1,
    home_fair_play_yellow_direct_red: 1
  }, 'home')).toBe(13);
});

test('uses fewer Fair Play points only after overall and head-to-head ties', () => {
  const teams = [
    team('team-more-cards', 3),
    team('team-fewer-cards', 1)
  ];

  expect(rankGroupStandings(teams, [draw('team-more-cards', 'team-fewer-cards')])
    .map(item => item.team_id))
    .toEqual(['team-fewer-cards', 'team-more-cards']);
});

test('head-to-head ranking takes precedence over Fair Play points', () => {
  const teams = [
    team('team-more-cards', 20),
    team('team-fewer-cards', 0)
  ];
  const headToHead = {
    home_team_id: 'team-more-cards',
    away_team_id: 'team-fewer-cards',
    home_score: 2,
    away_score: 1,
    status: 'FINISHED'
  };

  expect(rankGroupStandings(teams, [headToHead]).map(item => item.team_id))
    .toEqual(['team-more-cards', 'team-fewer-cards']);
});

test('does not use Fair Play to break a tie when card records are incomplete', () => {
  const teams = [
    team('team-incomplete', 0, false),
    team('team-complete', 8, true)
  ];

  expect(rankGroupStandings(teams, [draw('team-incomplete', 'team-complete')])
    .map(item => item.team_id))
    .toEqual(['team-incomplete', 'team-complete']);
});

test('does not treat missing or invalid card counts as zero', () => {
  expect(getFairPlayPoints({
    home_fair_play_yellow_only: 0,
    home_fair_play_second_yellow_red: 0,
    home_fair_play_direct_red: 0
  }, 'home')).toBeNull();
  expect(getFairPlayPoints({
    home_fair_play_yellow_only: -1,
    home_fair_play_second_yellow_red: 0,
    home_fair_play_direct_red: 0,
    home_fair_play_yellow_direct_red: 0
  }, 'home')).toBeNull();
});

test('only FINISHED and AWARDED fixtures are eligible', () => {
  expect(isEligibleStandingMatch({
    status: 'FINISHED',
    home_score: 1,
    away_score: 0
  })).toBe(true);
  expect(isEligibleStandingMatch({
    status: 'AWARDED',
    home_team_id: 'home',
    away_team_id: 'away',
    awarded_winner_team_id: 'home',
    home_score: 1,
    away_score: 0
  })).toBe(true);
  expect(isEligibleStandingMatch({
    status: 'POSTPONED',
    home_score: 2,
    away_score: 0
  })).toBe(false);
  expect(isEligibleStandingMatch({
    status: 'CANCELLED',
    home_score: 1,
    away_score: 0
  })).toBe(false);
  expect(isEligibleStandingMatch({
    status: 'VOID',
    home_score: 1,
    away_score: 0
  })).toBe(false);
  expect(isEligibleStandingMatch({
    status: 'LIVE',
    home_score: 2,
    away_score: 1
  })).toBe(false);
  expect(isEligibleStandingMatch({
    status: 'ABANDONED',
    home_score: 2,
    away_score: 1
  })).toBe(false);
  expect(isEligibleStandingMatch({
    status: 'FINISHED',
    home_score: '',
    away_score: 0
  })).toBe(false);
  expect(isEligibleStandingMatch({
    status: 'FINISHED',
    home_score: 1.5,
    away_score: 0
  })).toBe(false);
});

test('AWARDED points follow the official winner even when the score conflicts', () => {
  const match = {
    status: 'AWARDED',
    home_team_id: 'home',
    away_team_id: 'away',
    home_score: 0,
    away_score: 2,
    awarded_winner_team_id: 'home'
  };

  expect(getStandingMatchPoints(match, 'home')).toBe(3);
  expect(getStandingMatchPoints(match, 'away')).toBe(0);
});

test('validates AWARDED winners against both participating teams', () => {
  const validHome = {
    status: 'AWARDED',
    home_team_id: 'home',
    away_team_id: 'away',
    awarded_winner_team_id: 'home'
  };
  const validAway = {
    status: 'AWARDED',
    home_team_id: 'home',
    away_team_id: 'away',
    awarded_winner_team_id: 'away'
  };
  const missingWinner = {
    status: 'AWARDED',
    home_team_id: 'home',
    away_team_id: 'away'
  };
  const unrelatedWinner = {
    status: 'AWARDED',
    home_team_id: 'home',
    away_team_id: 'away',
    awarded_winner_team_id: 'third-team'
  };
  const missingParticipantIds = {
    status: 'AWARDED',
    home_team_id: '',
    away_team_id: 'away',
    awarded_winner_team_id: 'away'
  };

  expect(isValidAwardedWinner(validHome)).toBe(true);
  expect(isValidAwardedWinner(validAway)).toBe(true);
  expect(isValidAwardedWinner(missingWinner)).toBe(false);
  expect(isValidAwardedWinner(unrelatedWinner)).toBe(false);
  expect(isValidAwardedWinner(missingParticipantIds)).toBe(false);
  expect(isEligibleStandingMatch({
    ...missingWinner,
    home_score: 1,
    away_score: 0
  })).toBe(false);
  expect(isEligibleStandingMatch({
    ...unrelatedWinner,
    home_score: 1,
    away_score: 0
  })).toBe(false);
});

test('identifies unresolved and resolved top-two qualification positions', () => {
  const unresolved = [
    team('first-tied-a', 0),
    team('first-tied-b', 0)
  ];
  unresolved.forEach(item => {
    item.points = 3;
    item.goal_diff = 1;
    item.goals_for = 1;
  });
  const unresolvedMatches = [draw('first-tied-a', 'first-tied-b')];

  expect(getQualificationResolution(unresolved, unresolvedMatches))
    .toEqual(expect.objectContaining({ resolved: false, first: null, second: null }));

  const resolved = [
    team('leader', 0),
    team('runner-up', 0)
  ];
  resolved[0].points = 6;
  resolved[1].points = 3;

  expect(getQualificationResolution(resolved, []))
    .toEqual(expect.objectContaining({
      resolved: true,
      first: expect.objectContaining({ team_id: 'leader' }),
      second: expect.objectContaining({ team_id: 'runner-up' })
    }));
});
