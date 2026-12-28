import {
  getMatchDateKey,
  getMatchKickoffDate,
  getMatchStage,
  getMatchStageLabel,
  getMatchStatusCode,
  getMatchStatusLabel,
  getMatchPeriodLabel,
  getMatchCategory,
  getCompetitionCategoryLabel,
  getConfirmedFinalWinner,
  formatMatchSchedule,
  getMatchesForStage,
  isGroupStageMatch,
  isFinalMatch,
  isUnresolvedTeamName,
  getConfirmedFinalists,
  getConfirmedFinalFixtures,
  getHomepageCompetitionProgress,
  HOMEPAGE_CATEGORY_ORDER,
  PUBLIC_CATEGORIES
} from './competition';

const activeSeasonIds = Object.fromEntries(
  HOMEPAGE_CATEGORY_ORDER.map(category => [category, `season-${category}`])
);

function finalFixture(seasonId, overrides = {}) {
  return {
    id: `final-${seasonId}`,
    season_id: seasonId,
    stage: 'FINAL',
    status: 'SCHEDULED',
    home_team_id: `home-${seasonId}`,
    home_team: { id: `home-${seasonId}`, name: 'Home United' },
    away_team_id: `away-${seasonId}`,
    away_team: { id: `away-${seasonId}`, name: 'Away United' },
    ...overrides
  };
}

describe('competition compatibility helpers', () => {
  test('includes Intermediate in public categories', () => {
    expect(PUBLIC_CATEGORIES).toContainEqual({
      value: 'intermediate',
      label: 'Intermediate'
    });
  });

  test('reads and labels competition category separately from match stage', () => {
    const match = {
      season: { category: 'junior_boys' },
      stage: 'SF'
    };

    expect(getMatchCategory(match)).toBe('junior_boys');
    expect(getCompetitionCategoryLabel(getMatchCategory(match))).toBe('Junior Boys');
    expect(getMatchStageLabel(match)).toBe('Semifinals');
  });

  test.each([
    ['SCHEDULED', 'Scheduled'],
    ['LIVE', 'Live'],
    ['FINISHED', 'Full Time'],
    ['AWARDED', 'Awarded'],
    ['POSTPONED', 'Postponed'],
    ['CANCELLED', 'Cancelled'],
    ['ABANDONED', 'Abandoned'],
    ['VOID', 'Void']
  ])('uses the official %s match status', (status, label) => {
    const match = { status };

    expect(getMatchStatusCode(match)).toBe(status);
    expect(getMatchStatusLabel(match)).toBe(label);
  });

  test('does not infer status from scores or dates when status is missing', () => {
    const match = {
      home_score: 2,
      away_score: 1,
      match_date: '2026-10-27'
    };

    expect(getMatchStatusCode(match)).toBeNull();
    expect(getMatchStatusLabel(match)).toBe('Status unavailable');
  });

  test('shows a live match period separately from its status', () => {
    const match = { status: 'LIVE', current_period: 'second_half' };

    expect(getMatchStatusLabel(match)).toBe('Live');
    expect(getMatchPeriodLabel(match)).toBe('Second Half');
  });

  test('keeps unknown status and period values visible without guessing', () => {
    expect(getMatchStatusLabel({ status: 'UNDER_REVIEW' })).toBe('UNDER_REVIEW');
    expect(getMatchPeriodLabel({ current_period: 'VAR_CHECK' })).toBe('VAR_CHECK');
  });

  test('uses explicit stages so a Special match is not mistaken for the final', () => {
    const matches = [
      { id: 'm29', match_number: 29, stage: 'SPECIAL' },
      { id: 'm30', match_number: 30, stage: 'FINAL' }
    ];

    expect(getMatchStage(matches[0])).toBe('SPECIAL');
    expect(getMatchStageLabel(matches[0])).toBe('Special');
    expect(isFinalMatch(matches[0])).toBe(false);
    expect(getMatchesForStage(matches, 'FINAL')).toEqual([matches[1]]);
    expect(isFinalMatch(matches[1])).toBe(true);
  });

  test('recognizes the legacy Django stage labels', () => {
    expect(getMatchStage({ match_stage: 'Quarterfinal' })).toBe('QF');
    expect(getMatchStage({ match_stage: 'Third Place' })).toBe('THIRD_PLACE');
  });

  test('recognizes both GROUP and legacy group-stage aliases consistently', () => {
    expect(isGroupStageMatch({ stage: 'GROUP' })).toBe(true);
    expect(isGroupStageMatch({ stage: 'GROUP STAGE' })).toBe(true);
    expect(isGroupStageMatch({ stage: 'GROUP_STAGE' })).toBe(true);
    expect(isGroupStageMatch({ match_stage: 'Group Stage' })).toBe(true);
    expect(isGroupStageMatch({ stage: 'QF', match_number: 22 })).toBe(false);
    expect(isGroupStageMatch({ match_number: 4 })).toBe(false);
  });

  test('rejects unresolved progression placeholders and accepts both real finalists', () => {
    expect(isUnresolvedTeamName('Winner 26')).toBe(true);
    expect(isUnresolvedTeamName('Loser 15')).toBe(true);
    expect(isUnresolvedTeamName('TBD')).toBe(true);
    expect(isUnresolvedTeamName('Avodim United')).toBe(false);

    expect(getConfirmedFinalists({
      stage: 'FINAL',
      home_team_id: 'team-1',
      home_team_name: 'Avodim United',
      away_team_id: 'team-2',
      away_team_name: 'Winner 27'
    })).toBeNull();

    expect(getConfirmedFinalists({
      stage: 'FINAL',
      home_team_id: 'team-1',
      home_team_name: 'Avodim United',
      away_team_id: 'team-2',
      away_team_name: 'Amuzi United'
    })).toEqual({
      home: { id: 'team-1', name: 'Avodim United' },
      away: { id: 'team-2', name: 'Amuzi United' }
    });

    expect(getConfirmedFinalists({
      stage: 'FINAL',
      home_team_id: 'team-1',
      home_team_name: 'Avodim United',
      away_team_id: null,
      away_team_name: 'Winner 27'
    })).toBeNull();
  });

  test('only lists scheduled finals with two confirmed, real finalists', () => {
    const confirmed = {
      id: 'confirmed',
      stage: 'FINAL',
      status: 'SCHEDULED',
      match_date: '2027-01-03',
      home_team_id: 'team-1',
      home_team_name: 'Avodim United',
      away_team_id: 'team-2',
      away_team_name: 'Amuzi United'
    };
    const unresolved = {
      id: 'unresolved',
      stage: 'FINAL',
      status: 'SCHEDULED',
      match_date: '2027-01-03',
      home_team_id: 'team-1',
      home_team_name: 'Winner 26',
      away_team_id: 'team-2',
      away_team_name: 'Winner 27'
    };

    expect(getConfirmedFinalFixtures([unresolved, confirmed]).map(match => match.id))
      .toEqual(['confirmed']);
  });

  test('uses the date-only field for fixture-day grouping', () => {
    expect(getMatchDateKey({
      match_date: '2026-12-20',
      kickoff_time: '16:00',
      kickoff_at: '2026-12-20T16:00:00+01:00'
    })).toBe('2026-12-20');
  });

  test('combines a sheet date and kickoff time as Lagos local time', () => {
    const match = {
      match_date: '2026-10-27',
      kickoff_time: '14:00'
    };
    const kickoff = getMatchKickoffDate(match);

    expect(kickoff.toISOString()).toBe('2026-10-27T13:00:00.000Z');
    expect(formatMatchSchedule(match)).toContain('2:00 PM');
  });

  test('does not display midnight as a kickoff when only a date is available', () => {
    const match = { match_date: '2026-10-27' };

    expect(getMatchKickoffDate(match)).toBeNull();
    expect(formatMatchSchedule(match)).not.toMatch(/12:00|1:00/);
  });

  test('prefers explicit match stages when determining group-stage fixtures', () => {
    expect(isGroupStageMatch({ stage: 'GROUP', match_number: 30 })).toBe(true);
    expect(isGroupStageMatch({ stage: 'FINAL', match_number: 1 })).toBe(false);
    expect(isGroupStageMatch({ matchday: 21 })).toBe(false);
    expect(isGroupStageMatch({ matchday: 22 })).toBe(false);
  });

  test.each(HOMEPAGE_CATEGORY_ORDER)(
    'keeps %s in Road to the Finals until both finalists are real teams',
    category => {
      const seasonId = activeSeasonIds[category];
      const oneFinalist = finalFixture(seasonId, {
        away_team_id: null,
        away_team: { id: null, name: 'Winner 27' }
      });

      expect(getHomepageCompetitionProgress([], activeSeasonIds).find(
        progress => progress.category === category
      ).state).toBe('ROAD_TO_FINALS');
      expect(getHomepageCompetitionProgress([oneFinalist], activeSeasonIds).find(
        progress => progress.category === category
      ).state).toBe('ROAD_TO_FINALS');
    }
  );

  test.each(HOMEPAGE_CATEGORY_ORDER)(
    'recognizes confirmed finalists independently for %s',
    category => {
      const seasonId = activeSeasonIds[category];
      const progress = getHomepageCompetitionProgress([
        finalFixture(seasonId, { match_date: '2027-01-03', kickoff_time: '15:00' })
      ], { [category]: seasonId }).find(item => item.category === category);

      expect(progress.state).toBe('GRAND_FINAL');
      expect(progress.finalists).toEqual({
        home: { id: `home-${seasonId}`, name: 'Home United' },
        away: { id: `away-${seasonId}`, name: 'Away United' }
      });
      expect(progress.match.match_date).toBe('2027-01-03');
    }
  );

  test.each(['LIVE', 'POSTPONED', 'ABANDONED', 'VOID', 'CANCELLED'])(
    'does not crown a champion for a %s final', status => {
      const match = finalFixture(activeSeasonIds.girls, {
        status,
        home_score: 2,
        away_score: 0
      });
      const progress = getHomepageCompetitionProgress([match], {
        girls: activeSeasonIds.girls
      }).find(item => item.category === 'girls');

      expect(progress.state).toBe('GRAND_FINAL');
      expect(progress.champion).toBeUndefined();
    }
  );

  test('uses the official finished score to identify champion and runner-up', () => {
    const match = finalFixture(activeSeasonIds.intermediate, {
      status: 'FINISHED',
      home_score: 1,
      away_score: 2
    });
    const progress = getHomepageCompetitionProgress([match], {
      intermediate: activeSeasonIds.intermediate
    }).find(item => item.category === 'intermediate');

    expect(progress.state).toBe('CHAMPIONS');
    expect(progress.champion.name).toBe('Away United');
    expect(progress.runnerUp.name).toBe('Home United');
  });

  test('uses penalty scores for a tied final and keeps the match score available', () => {
    const match = finalFixture(activeSeasonIds.senior_boys, {
      status: 'FINISHED',
      home_score: 0,
      away_score: 0,
      home_penalties: 7,
      away_penalties: 6
    });
    const progress = getHomepageCompetitionProgress([match], {
      senior_boys: activeSeasonIds.senior_boys
    }).find(item => item.category === 'senior_boys');

    expect(progress.state).toBe('CHAMPIONS');
    expect(progress.champion.name).toBe('Home United');
    expect(progress.match.home_score).toBe(0);
    expect(progress.match.home_penalties).toBe(7);
    expect(progress.match.away_penalties).toBe(6);
  });

  test('accepts an awarded winner only when the official winner id matches a finalist', () => {
    const match = finalFixture(activeSeasonIds.junior_boys, {
      status: 'AWARDED',
      awarded_winner_team_id: `away-${activeSeasonIds.junior_boys}`
    });
    const [progress] = getHomepageCompetitionProgress([match], {
      junior_boys: activeSeasonIds.junior_boys
    });

    expect(progress.state).toBe('CHAMPIONS');
    expect(progress.champion.name).toBe('Away United');

    const [unresolvedAward] = getHomepageCompetitionProgress([{
      ...match,
      awarded_winner_team_id: 'unrelated-team'
    }], { junior_boys: activeSeasonIds.junior_boys });
    expect(unresolvedAward.state).toBe('GRAND_FINAL');
    expect(unresolvedAward.resultPending).toBe(true);
  });

  test.each([
    ['awarded_winner_team_id', 'team-2'],
    ['awarded_to_id', 'team-2'],
    ['awarded_to', 'team-2'],
    ['awarded_to', { id: 'team-2' }]
  ])('recognizes the official awarded result through %s', (field, value) => {
    const match = {
      stage: 'FINAL',
      status: 'AWARDED',
      home_team_id: 'team-1',
      away_team_id: 'team-2',
      [field]: value
    };

    expect(getConfirmedFinalWinner(match)).toBe('away');
  });

  test('keeps invalid finished scores out of the championship state', () => {
    const match = finalFixture(activeSeasonIds.girls, {
      status: 'FINISHED',
      home_score: 1,
      away_score: 1
    });
    const progress = getHomepageCompetitionProgress([match], {
      girls: activeSeasonIds.girls
    }).find(item => item.category === 'girls');

    expect(progress.state).toBe('GRAND_FINAL');
    expect(progress.resultPending).toBe(true);
  });

  test('isolates mixed progress states by active category season', () => {
    const matches = [
      finalFixture(activeSeasonIds.junior_boys, {
        away_team_name: 'Winner 26',
        away_team: { id: 'away-junior', name: 'Winner 26' }
      }),
      finalFixture(activeSeasonIds.girls, {
        status: 'FINISHED',
        home_score: 1,
        away_score: 0
      }),
      finalFixture(activeSeasonIds.intermediate),
      finalFixture(activeSeasonIds.senior_boys, {
        status: 'FINISHED',
        home_score: 0,
        away_score: 2
      })
    ];
    const progress = getHomepageCompetitionProgress(matches, activeSeasonIds);

    expect(progress.map(item => item.state)).toEqual([
      'ROAD_TO_FINALS',
      'CHAMPIONS',
      'GRAND_FINAL',
      'CHAMPIONS'
    ]);
    expect(progress[1].champion.name).toBe('Home United');
    expect(progress[3].champion.name).toBe('Away United');
  });
});
