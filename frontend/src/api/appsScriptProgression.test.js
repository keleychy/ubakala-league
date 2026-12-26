const fs = require('fs');
const path = require('path');
const vm = require('vm');

const appsScriptPath = path.resolve(
  __dirname,
  '..',
  '..',
  '..',
  'apps-script-connected',
  'Code.js'
);

function createAppsScriptContext(
  records = [],
  groups = [],
  assignments = [],
  teams = [],
  disqualificationEvents = []
) {
  const context = { console: { warn: jest.fn(), error: jest.fn(), log: jest.fn() } };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(appsScriptPath, 'utf8'), context);

  context.Utilities = {
    formatDate: jest.fn(() => '2026-04-04')
  };
  context.normalizeGroup_ = value => value;
  context.normalizeTeamGroup_ = value => value;
  context.normalizeTeam_ = value => value;
  context.getSheetRecords = jest.fn(sheetName => ({
    Matches: records,
    Groups: groups,
    TeamGroups: assignments,
    Teams: teams,
    Seasons: [{
      id: 'season-1',
      name: 'Test Season',
      category: 'girls',
      active: true,
      archived: false
    }],
    TeamDisqualificationEvents: disqualificationEvents
  })[sheetName] || []);
  context.getTeamDisqualificationEvents_ = jest.fn(() => disqualificationEvents);
  context.updateRecordFieldsAndAudit_ = jest.fn((sheetName, id, updates) => {
    const record = records.find(item => String(item.id) === String(id));
    Object.assign(record, updates);
    return record;
  });
  return context;
}

function makeMatch(overrides = {}) {
  return {
    id: 'target',
    season_id: 'season-1',
    match_number: 2,
    stage: 'SF',
    status: 'PENDING',
    current_period: 'NOT_STARTED',
    home_team_id: '',
    away_team_id: '',
    home_team_name: 'WINNER 1',
    away_team_name: 'LOSER 1',
    home_score: '',
    away_score: '',
    home_penalties: '',
    away_penalties: '',
    official_home_score: '',
    official_away_score: '',
    result_type: '',
    awarded_winner_team_id: '',
    award_reason: '',
    ...overrides
  };
}

function makeKnockoutSource(overrides = {}) {
  return {
    id: 'source',
    season_id: 'season-1',
    match_number: 1,
    stage: 'QF',
    status: 'FINISHED',
    home_team_id: 'team-home',
    away_team_id: 'team-away',
    home_team_name: 'Home FC',
    away_team_name: 'Away FC',
    home_score: 2,
    away_score: 1,
    ...overrides
  };
}

function recalculateKnockout(context) {
  const conflicts = [];
  context.recalculateKnockoutProgression_('season-1', { email: 'admin@example.com' }, conflicts);
  return conflicts;
}

function createQualificationFixture(targetOverrides = {}) {
  const groups = [
    { id: 'group-a', season_id: 'season-1', name: 'A' },
    { id: 'group-b', season_id: 'season-1', name: 'B' }
  ];
  const assignments = [
    { id: 'a1', season_id: 'season-1', group_id: 'group-a', team_id: 'a1' },
    { id: 'a2', season_id: 'season-1', group_id: 'group-a', team_id: 'a2' },
    { id: 'b1', season_id: 'season-1', group_id: 'group-b', team_id: 'b1' },
    { id: 'b2', season_id: 'season-1', group_id: 'group-b', team_id: 'b2' }
  ];
  const teams = [
    { id: 'a1', name: 'Alpha FC' },
    { id: 'a2', name: 'Apex FC' },
    { id: 'b1', name: 'Bravo FC' },
    { id: 'b2', name: 'Borough FC' }
  ];
  const groupMatches = [
    {
      id: 'group-match-a',
      season_id: 'season-1',
      stage: 'GROUP',
      status: 'FINISHED',
      home_team_id: 'a1',
      away_team_id: 'a2',
      home_score: 1,
      away_score: 0
    },
    {
      id: 'group-match-b',
      season_id: 'season-1',
      stage: 'GROUP',
      status: 'FINISHED',
      home_team_id: 'b1',
      away_team_id: 'b2',
      home_score: 1,
      away_score: 0
    }
  ];
  const zeroCards = Object.fromEntries([
    'home_fair_play_yellow_only',
    'home_fair_play_second_yellow_red',
    'home_fair_play_direct_red',
    'home_fair_play_yellow_direct_red',
    'away_fair_play_yellow_only',
    'away_fair_play_second_yellow_red',
    'away_fair_play_direct_red',
    'away_fair_play_yellow_direct_red'
  ].map(field => [field, 0]));
  groupMatches.forEach(match => Object.assign(match, zeroCards));
  const target = makeMatch({
    id: 'quarterfinal',
    match_number: 22,
    stage: 'QF',
    home_team_name: '1st A',
    away_team_name: '2nd B',
    ...targetOverrides
  });
  const records = [...groupMatches, target];
  return {
    context: createAppsScriptContext(records, groups, assignments, teams),
    records,
    target
  };
}

function createCategoryDisqualificationFixture(events) {
  const groups = [
    { id: 'group-a', season_id: 'season-1', name: 'A' },
    { id: 'group-b', season_id: 'season-1', name: 'B' }
  ];
  const assignments = [
    ['group-a', 'a1'], ['group-a', 'a2'],
    ['group-b', 'laguru'], ['group-b', 'amibo'],
    ['group-b', 'amuzu'], ['group-b', 'ezunerim']
  ].map(([groupId, teamId]) => ({
    id: `${groupId}-${teamId}`,
    season_id: 'season-1',
    group_id: groupId,
    team_id: teamId
  }));
  const teams = [
    { id: 'a1', name: 'Alpha FC' },
    { id: 'a2', name: 'Apex FC' },
    { id: 'laguru', name: 'Laguru' },
    { id: 'amibo', name: 'Amibo FC' },
    { id: 'amuzu', name: 'Amuzu FC' },
    { id: 'ezunerim', name: 'Ezunerim' }
  ];
  const zeroCards = Object.fromEntries([
    'home_fair_play_yellow_only',
    'home_fair_play_second_yellow_red',
    'home_fair_play_direct_red',
    'home_fair_play_yellow_direct_red',
    'away_fair_play_yellow_only',
    'away_fair_play_second_yellow_red',
    'away_fair_play_direct_red',
    'away_fair_play_yellow_direct_red'
  ].map(field => [field, 0]));
  const groupResults = [
    ['a1', 'a2', 2, 1],
    ['laguru', 'amibo', 1, 0],
    ['laguru', 'amuzu', 2, 0],
    ['laguru', 'ezunerim', 1, 0],
    ['ezunerim', 'amibo', 3, 0],
    ['ezunerim', 'amuzu', 2, 0],
    ['amibo', 'amuzu', 1, 0]
  ].map(([home, away, homeScore, awayScore], index) => ({
    id: `group-result-${index}`,
    season_id: 'season-1',
    stage: 'GROUP',
    status: 'FINISHED',
    home_team_id: home,
    away_team_id: away,
    home_score: homeScore,
    away_score: awayScore,
    ...zeroCards
  }));
  const target = makeMatch({
    id: 'quarterfinal',
    season_id: 'season-1',
    match_number: 22,
    stage: 'QF',
    home_team_name: '1st A',
    away_team_name: '2nd B'
  });
  const records = [...groupResults, target];
  return {
    records,
    groupResults,
    target,
    context: createAppsScriptContext(
      records,
      groups,
      assignments,
      teams,
      events
    )
  };
}

describe('Apps Script knockout progression safety', () => {
  test('reports distinct helper outcomes for update, none, protected name-only skip and conflict', () => {
    const unchanged = makeMatch({
      home_team_id: 'team-home',
      away_team_id: 'team-away',
      home_team_name: 'Home FC',
      away_team_name: 'Away FC'
    });
    const postponed = makeMatch({
      status: 'POSTPONED',
      home_team_id: 'team-home',
      away_team_id: 'team-away',
      home_team_name: 'WINNER 1',
      away_team_name: 'LOSER 1'
    });
    const editable = makeMatch({
      home_team_id: 'team-home',
      away_team_id: 'team-away',
      home_team_name: 'WINNER 1',
      away_team_name: 'LOSER 1'
    });
    const finalized = makeMatch({
      status: 'FINISHED',
      home_team_id: 'old-home',
      away_team_id: 'old-away',
      home_score: 1,
      away_score: 0
    });
    const context = createAppsScriptContext([
      unchanged,
      postponed,
      editable,
      finalized
    ]);

    expect(context.applyProgressionParticipantUpdates_(
      unchanged,
      {
        home_team_id: 'team-home',
        away_team_id: 'team-away',
        home_team_name: 'Home FC',
        away_team_name: 'Away FC'
      },
      { email: 'admin@example.com' },
      'match.knockout.progression.updated',
      'test',
      { type: 'test' }
    ).outcome).toBe('none');

    expect(context.applyProgressionParticipantUpdates_(
      postponed,
      {
        home_team_id: 'team-home',
        away_team_id: 'team-away',
        home_team_name: 'Home FC',
        away_team_name: 'Away FC'
      },
      { email: 'admin@example.com' },
      'match.knockout.progression.updated',
      'test',
      { type: 'test', home: 'Home FC', away: 'Away FC' }
    ).outcome).toBe('protected_name_only_skipped');

    expect(context.applyProgressionParticipantUpdates_(
      editable,
      {
        home_team_id: 'team-home',
        away_team_id: 'team-away',
        home_team_name: 'Home FC',
        away_team_name: 'Away FC'
      },
      { email: 'admin@example.com' },
      'match.knockout.progression.updated',
      'test',
      { type: 'test', home: 'Home FC', away: 'Away FC' }
    ).outcome).toBe('updated');

    const conflictResult = context.applyProgressionParticipantUpdates_(
      finalized,
      {
        home_team_id: 'team-home',
        away_team_id: 'team-away',
        home_team_name: 'Home FC',
        away_team_name: 'Away FC'
      },
      { email: 'admin@example.com' },
      'match.knockout.progression.updated',
      'test',
      { type: 'test', home: 'Home FC', away: 'Away FC' }
    );
    expect(conflictResult.outcome).toBe('conflict');
    expect(conflictResult.conflict.target_match_id).toBe('target');
  });

  test('does not write when proposed participant IDs are unchanged', () => {
    const source = makeKnockoutSource();
    const target = makeMatch({
      home_team_id: 'team-home',
      away_team_id: 'team-away',
      home_team_name: 'Home FC',
      away_team_name: 'Away FC'
    });
    const context = createAppsScriptContext([source, target]);

    expect(recalculateKnockout(context)).toEqual([]);
    expect(context.updateRecordFieldsAndAudit_).not.toHaveBeenCalled();
  });

  test('synchronizes team names when participant IDs are already correct', () => {
    const source = makeKnockoutSource();
    const target = makeMatch({
      home_team_id: 'team-home',
      away_team_id: 'team-away',
      home_team_name: 'WINNER 1',
      away_team_name: 'LOSER 1'
    });
    const context = createAppsScriptContext([source, target]);

    expect(recalculateKnockout(context)).toEqual([]);
    expect(target.home_team_name).toBe('Home FC');
    expect(target.away_team_name).toBe('Away FC');
    expect(context.updateRecordFieldsAndAudit_).toHaveBeenCalledWith(
      'Matches',
      'target',
      {
        home_team_name: 'Home FC',
        away_team_name: 'Away FC'
      },
      expect.anything(),
      'match.knockout.progression.updated',
      'Automatically synchronized from the completed knockout result'
    );
  });

  test('knockout recalculation updatedCount reflects actual successful writes', () => {
    const editableSource = makeKnockoutSource();
    const editableTarget = makeMatch({
      home_team_id: 'team-home',
      away_team_id: 'team-away',
      home_team_name: 'WINNER 1',
      away_team_name: 'LOSER 1'
    });
    const editableContext = createAppsScriptContext([
      editableSource,
      editableTarget
    ]);
    expect(editableContext.recalculateKnockoutProgression_(
      'season-1',
      { email: 'admin@example.com' },
      []
    )).toBe(1);

    const postponedSource = makeKnockoutSource();
    const postponedTarget = makeMatch({
      status: 'POSTPONED',
      home_team_id: 'team-home',
      away_team_id: 'team-away',
      home_team_name: 'WINNER 1',
      away_team_name: 'LOSER 1'
    });
    const postponedContext = createAppsScriptContext([
      postponedSource,
      postponedTarget
    ]);
    expect(postponedContext.recalculateKnockoutProgression_(
      'season-1',
      { email: 'admin@example.com' },
      []
    )).toBe(0);

    const finalizedSource = makeKnockoutSource();
    const finalizedTarget = makeMatch({
      status: 'FINISHED',
      home_team_id: 'old-home',
      away_team_id: 'old-away',
      home_score: 1,
      away_score: 0
    });
    const finalizedConflicts = [];
    const finalizedContext = createAppsScriptContext([
      finalizedSource,
      finalizedTarget
    ]);
    expect(finalizedContext.recalculateKnockoutProgression_(
      'season-1',
      { email: 'admin@example.com' },
      finalizedConflicts
    )).toBe(0);
    expect(finalizedConflicts).toHaveLength(1);
  });

  test('does not synchronize team names on a postponed fixture', () => {
    const source = makeKnockoutSource();
    const target = makeMatch({
      status: 'POSTPONED',
      home_team_id: 'team-home',
      away_team_id: 'team-away',
      home_team_name: 'WINNER 1',
      away_team_name: 'LOSER 1'
    });
    const context = createAppsScriptContext([source, target]);

    expect(recalculateKnockout(context)).toEqual([]);
    expect(target.home_team_name).toBe('WINNER 1');
    expect(target.away_team_name).toBe('LOSER 1');
    expect(context.updateRecordFieldsAndAudit_).not.toHaveBeenCalled();
  });

  test.each(['PENDING', 'SCHEDULED'])(
    'updates an unplayed %s knockout match',
    status => {
      const source = makeKnockoutSource();
      const target = makeMatch({ status });
      const context = createAppsScriptContext([source, target]);

      expect(recalculateKnockout(context)).toEqual([]);
      expect(target.home_team_id).toBe('team-home');
      expect(target.away_team_id).toBe('team-away');
      expect(context.updateRecordFieldsAndAudit_).toHaveBeenCalledTimes(1);
    }
  );

  test.each([
    ['LIVE', {}],
    ['FINISHED', { home_score: 0, away_score: 0 }],
    ['AWARDED', { home_score: 3, away_score: 0, result_type: 'WALKOVER' }],
    ['CANCELLED', {}],
    ['ABANDONED', {}],
    ['VOID', {}],
    ['CUSTOM STATUS', {}],
    ['POSTPONED', {}],
    ['PENDING', { home_score: 0, away_score: 0 }],
    ['SCHEDULED', { home_penalties: 4, away_penalties: 3 }],
    ['POSTPONED', { current_period: 'HALFTIME' }]
  ])('blocks participant changes for protected state %s', (status, fields) => {
    const source = makeKnockoutSource();
    const target = makeMatch({
      status,
      home_team_id: 'old-home',
      away_team_id: 'old-away',
      ...fields
    });
    const context = createAppsScriptContext([source, target]);

    const conflicts = recalculateKnockout(context);

    expect(target.home_team_id).toBe('old-home');
    expect(target.away_team_id).toBe('old-away');
    expect(context.updateRecordFieldsAndAudit_).not.toHaveBeenCalled();
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({
      target_match_id: 'target',
      target_match_number: 2,
      existing_home_team_id: 'old-home',
      existing_away_team_id: 'old-away',
      proposed_home_team_id: 'team-home',
      proposed_away_team_id: 'team-away',
      source: {
        type: 'knockout_result',
        references: [{
          side: 'home',
          reference: 'WINNER 1',
          source_match_id: 'source',
          source_match_number: 1,
          proposed_team_id: 'team-home',
          proposed_team_name: 'Home FC'
        }, {
          side: 'away',
          reference: 'LOSER 1',
          source_match_id: 'source',
          source_match_number: 1,
          proposed_team_id: 'team-away',
          proposed_team_name: 'Away FC'
        }]
      }
    });
    expect(conflicts[0].reason).toMatch(/not safely editable/);
  });

  test('resolves loser progression into an unplayed fixture', () => {
    const source = makeKnockoutSource();
    const target = makeMatch({
      home_team_name: 'LOSER 1',
      away_team_name: 'WINNER 1'
    });
    const context = createAppsScriptContext([source, target]);

    expect(recalculateKnockout(context)).toEqual([]);
    expect(target.home_team_id).toBe('team-away');
    expect(target.away_team_id).toBe('team-home');
  });

  test('reports multiple blocked targets without changing unrelated fixtures', () => {
    const source = makeKnockoutSource();
    const protectedWinnerTarget = makeMatch({
      id: 'protected-winner',
      match_number: 2,
      status: 'FINISHED',
      home_team_id: 'old-winner',
      away_team_id: 'team-away',
      home_score: 1,
      away_score: 0,
      home_team_name: 'WINNER 1'
    });
    const protectedLoserTarget = makeMatch({
      id: 'protected-loser',
      match_number: 3,
      status: 'AWARDED',
      home_team_id: 'old-loser',
      away_team_id: 'team-home',
      home_score: 0,
      away_score: 3,
      home_team_name: 'LOSER 1',
      result_type: 'WALKOVER'
    });
    const unrelated = makeMatch({
      id: 'unrelated',
      match_number: 4,
      home_team_name: 'Fixed Home',
      away_team_name: 'Fixed Away'
    });
    const records = [source, protectedWinnerTarget, protectedLoserTarget, unrelated];
    const context = createAppsScriptContext(records);

    const conflicts = recalculateKnockout(context);

    expect(conflicts.map(conflict => conflict.target_match_id))
      .toEqual(['protected-winner', 'protected-loser']);
    expect(protectedWinnerTarget.home_team_id).toBe('old-winner');
    expect(protectedLoserTarget.home_team_id).toBe('old-loser');
    expect(unrelated.home_team_id).toBe('');
    expect(context.updateRecordFieldsAndAudit_).not.toHaveBeenCalled();
  });

  test('allows progression through several rounds and avoids repeated writes', () => {
    const quarterfinalOne = makeKnockoutSource();
    const quarterfinalTwo = makeKnockoutSource({
      id: 'source-2',
      match_number: 2,
      home_team_id: 'team-c',
      away_team_id: 'team-d',
      home_team_name: 'Cedar FC',
      away_team_name: 'Delta FC',
      home_score: 0,
      away_score: 1
    });
    const semifinal = makeMatch({
      id: 'semifinal',
      match_number: 3,
      stage: 'SF',
      status: 'FINISHED',
      home_team_name: 'WINNER 1',
      away_team_name: 'WINNER 2',
      home_team_id: 'team-home',
      away_team_id: 'team-d',
      home_score: 1,
      away_score: 0
    });
    const final = makeMatch({
      id: 'final',
      match_number: 4,
      stage: 'FINAL',
      status: 'PENDING',
      home_team_name: 'WINNER 3',
      away_team_name: 'LOSER 3'
    });
    const context = createAppsScriptContext([
      quarterfinalOne,
      quarterfinalTwo,
      semifinal,
      final
    ]);

    expect(recalculateKnockout(context)).toEqual([]);
    expect(final.home_team_id).toBe('team-home');
    expect(final.away_team_id).toBe('team-d');
    const writesAfterFirstRun = context.updateRecordFieldsAndAudit_.mock.calls.length;
    expect(recalculateKnockout(context)).toEqual([]);
    expect(context.updateRecordFieldsAndAudit_.mock.calls.length)
      .toBeGreaterThanOrEqual(writesAfterFirstRun);
    const writesAfterNameSync = context.updateRecordFieldsAndAudit_.mock.calls.length;
    expect(recalculateKnockout(context)).toEqual([]);
    expect(context.updateRecordFieldsAndAudit_).toHaveBeenCalledTimes(writesAfterNameSync);
  });

  test('protects finalized quarter-final participants assigned from group qualification', () => {
    const { context, target } = createQualificationFixture({
      status: 'FINISHED',
      home_team_id: 'old-home',
      away_team_id: 'old-away',
      home_score: 1,
      away_score: 0
    });
    const conflicts = [];

    const updatedCount = context.recalculateGroupQualifications_(
      'season-1',
      { email: 'admin@example.com' },
      conflicts
    );

    expect(updatedCount).toBe(0);
    expect(target.home_team_id).toBe('old-home');
    expect(target.away_team_id).toBe('old-away');
    expect(context.updateRecordFieldsAndAudit_).not.toHaveBeenCalled();
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({
      target_match_id: 'quarterfinal',
      target_match_number: 22,
      proposed_home_team_id: 'a1',
      proposed_away_team_id: 'b2',
      source: {
        type: 'qualification',
        home: 'first A',
        away: 'second B'
      }
    });
  });

  describe('category-scoped team disqualification progression', () => {
    const event = (overrides = {}) => ({
      event_id: 'event-1',
      decision_id: 'decision-1',
      action: 'DISQUALIFY',
      team_id: 'amibo',
      season_id: 'season-1',
      category: 'girls',
      official_reason: 'Official decision',
      effective_date: '2026-04-04',
      decision_reference: 'Verdict 1',
      administrator_email: 'admin@example.com',
      timestamp: '2026-04-04T10:00:00.000Z',
      supersedes_event_id: '',
      notes: '',
      ...overrides
    });

    test('no team is automatically disqualified by its name or ID', () => {
      const context = createAppsScriptContext(
        [],
        [],
        [],
        [
          { id: 'TEAM-AMIBO', name: 'Amibo FC' },
          { id: 'TEAM-AMUZU', name: 'Amuzu FC' }
        ]
      );

      expect(context.getActiveTeamDisqualifications_('season-1', 'girls')).toEqual([]);
    });

    test('active decisions are scoped to their exact category and season', () => {
      const context = createAppsScriptContext([], [], [], [], [event()]);

      expect(context.getActiveTeamDisqualifications_('season-1', 'girls'))
        .toMatchObject([{ team_id: 'amibo', season_id: 'season-1', category: 'girls' }]);
      expect(context.getActiveTeamDisqualifications_('season-1', 'junior_boys'))
        .toEqual([]);
      expect(context.getActiveTeamDisqualifications_('archived-season', 'girls'))
        .toEqual([]);
    });

    test('excludes disqualified teams from qualification while preserving match history and opponents’ earned results', () => {
      const disqualificationEvents = [
        event(),
        event({
          event_id: 'event-2',
          decision_id: 'decision-2',
          team_id: 'amuzu',
          decision_reference: 'Verdict 2',
          timestamp: '2026-04-04T10:01:00.000Z'
        })
      ];
      const {
        context,
        records,
        groupResults,
        target
      } = createCategoryDisqualificationFixture(disqualificationEvents);
      const originalGroupResults = JSON.parse(JSON.stringify(groupResults));

      const conflicts = [];
      context.recalculateGroupQualifications_(
        'season-1',
        { email: 'admin@example.com' },
        conflicts
      );

      expect(conflicts).toEqual([]);
      expect(target.home_team_id).toBe('a1');
      expect(target.away_team_id).toBe('ezunerim');
      expect(records.slice(0, groupResults.length)).toEqual(originalGroupResults);

      const writesAfterFirstCalculation = context.updateRecordFieldsAndAudit_.mock.calls.length;
      context.recalculateGroupQualifications_(
        'season-1',
        { email: 'admin@example.com' },
        []
      );
      expect(context.updateRecordFieldsAndAudit_).toHaveBeenCalledTimes(
        writesAfterFirstCalculation
      );
      expect(records.slice(0, groupResults.length)).toEqual(originalGroupResults);
    });

    test('amendment and reversal are appended as linked audited actions, not destructive edits', () => {
      const context = createAppsScriptContext();
      const first = event();
      const amended = event({
        event_id: 'event-2',
        action: 'AMEND',
        official_reason: 'Amended official reason',
        decision_reference: 'Verdict 1-A',
        supersedes_event_id: 'event-1',
        timestamp: '2026-04-04T10:01:00.000Z'
      });
      const reversed = event({
        event_id: 'event-3',
        action: 'REVERSE',
        official_reason: 'Reversal reason',
        decision_reference: 'Verdict 1-R',
        supersedes_event_id: 'event-2',
        timestamp: '2026-04-04T10:02:00.000Z'
      });

      const activeHistory = context.getTeamDisqualificationDecisionStates_([
        first,
        amended
      ]);
      const reversedHistory = context.getTeamDisqualificationDecisionStates_([
        first,
        amended,
        reversed
      ]);

      expect(activeHistory[0]).toMatchObject({
        active: true,
        current_event: { event_id: 'event-2', official_reason: 'Amended official reason' }
      });
      expect(reversedHistory[0]).toMatchObject({
        active: false,
        original_event: { event_id: 'event-1' },
        current_event: { event_id: 'event-3', action: 'REVERSE' }
      });
    });

    test('category-specific recalculation does not overwrite protected knockout participants', () => {
      const { context, target } = createCategoryDisqualificationFixture([
        event({
          team_id: 'amibo',
          event_id: 'event-1'
        })
      ]);
      target.status = 'FINISHED';
      target.home_team_id = 'protected-home';
      target.away_team_id = 'protected-away';
      target.home_score = 1;
      target.away_score = 0;
      const conflicts = [];

      context.recalculateGroupQualifications_(
        'season-1',
        { email: 'admin@example.com' },
        conflicts
      );

      expect(target.home_team_id).toBe('protected-home');
      expect(target.away_team_id).toBe('protected-away');
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].target_match_id).toBe('quarterfinal');
    });

    test('unfinished fixtures involving a disqualified team do not block eligible group completion', () => {
      const { context, records, target } = createCategoryDisqualificationFixture([
        event({ event_id: 'event-1', team_id: 'amibo' }),
        event({
          event_id: 'event-2',
          decision_id: 'decision-2',
          team_id: 'amuzu',
          decision_reference: 'Verdict 2'
        })
      ]);
      records.forEach(match => {
        if (
          ['amibo', 'amuzu'].includes(match.home_team_id) ||
          ['amibo', 'amuzu'].includes(match.away_team_id)
        ) {
          match.status = 'SCHEDULED';
          match.home_score = '';
          match.away_score = '';
        }
      });

      const conflicts = [];
      context.recalculateGroupQualifications_(
        'season-1',
        { email: 'admin@example.com' },
        conflicts
      );

      expect(conflicts).toEqual([]);
      expect(target.home_team_id).toBe('a1');
      expect(target.away_team_id).toBe('ezunerim');
    });
  });

  test('updates an unplayed qualification-based quarter-final', () => {
    const { context, target } = createQualificationFixture();
    const conflicts = [];

    const updatedCount = context.recalculateGroupQualifications_(
      'season-1',
      { email: 'admin@example.com' },
      conflicts
    );

    expect(updatedCount).toBe(1);
    expect(conflicts).toEqual([]);
    expect(target.home_team_id).toBe('a1');
    expect(target.away_team_id).toBe('b2');
    expect(context.updateRecordFieldsAndAudit_).toHaveBeenCalledTimes(1);
  });

  test('CANCELLED and VOID fixtures do not enter the scheduled denominator', () => {
    const { context, records, target } = createQualificationFixture();
    records[0].status = 'CANCELLED';
    records[0].home_score = 9;
    records[0].away_score = 0;
    records.push({
      id: 'replacement-group-match-a',
      season_id: 'season-1',
      stage: 'GROUP',
      status: 'FINISHED',
      home_team_id: 'a1',
      away_team_id: 'a2',
      home_score: 2,
      away_score: 0,
      home_fair_play_yellow_only: 0,
      home_fair_play_second_yellow_red: 0,
      home_fair_play_direct_red: 0,
      home_fair_play_yellow_direct_red: 0,
      away_fair_play_yellow_only: 0,
      away_fair_play_second_yellow_red: 0,
      away_fair_play_direct_red: 0,
      away_fair_play_yellow_direct_red: 0
    });
    records[1].status = 'VOID';
    records[1].home_score = 8;
    records[1].away_score = 0;
    records.push({
      id: 'replacement-group-match-b',
      season_id: 'season-1',
      stage: 'GROUP',
      status: 'FINISHED',
      home_team_id: 'b1',
      away_team_id: 'b2',
      home_score: 1,
      away_score: 0,
      home_fair_play_yellow_only: 0,
      home_fair_play_second_yellow_red: 0,
      home_fair_play_direct_red: 0,
      home_fair_play_yellow_direct_red: 0,
      away_fair_play_yellow_only: 0,
      away_fair_play_second_yellow_red: 0,
      away_fair_play_direct_red: 0,
      away_fair_play_yellow_direct_red: 0
    });

    const conflicts = [];
    const updatedCount = context.recalculateGroupQualifications_(
      'season-1',
      { email: 'admin@example.com' },
      conflicts
    );

    expect(updatedCount).toBe(1);
    expect(conflicts).toEqual([]);
    expect(target.home_team_id).toBe('a1');
    expect(target.away_team_id).toBe('b2');
  });

  test('AWARDED qualification points follow the official winner when score conflicts', () => {
    const { context, records, target } = createQualificationFixture();
    records[0].status = 'AWARDED';
    records[0].home_score = 2;
    records[0].away_score = 0;
    records[0].awarded_winner_team_id = 'a2';

    const conflicts = [];
    context.recalculateGroupQualifications_(
      'season-1',
      { email: 'admin@example.com' },
      conflicts
    );

    expect(conflicts).toEqual([]);
    expect(target.home_team_id).toBe('a2');
    expect(target.away_team_id).toBe('b2');
  });

  test('missing, blank and invalid scores do not complete a group', () => {
    for (const invalidScore of ['', null, 'invalid', -1, 1.5]) {
      const { context, records, target } = createQualificationFixture();
      records[0].status = 'FINISHED';
      records[0].home_score = invalidScore;
      records[0].away_score = 0;

      const conflicts = [];
      const updatedCount = context.recalculateGroupQualifications_(
        'season-1',
        { email: 'admin@example.com' },
        conflicts
      );

      expect(updatedCount).toBe(1);
      expect(target.home_team_id).toBe('');
    }
  });

  test('AWARDED match with no official winner does not complete qualification', () => {
    const { context, records, target } = createQualificationFixture();
    records[0].status = 'AWARDED';
    records[0].home_score = 3;
    records[0].away_score = 0;
    records[0].awarded_winner_team_id = '';

    const conflicts = [];
    const updatedCount = context.recalculateGroupQualifications_(
      'season-1',
      { email: 'admin@example.com' },
      conflicts
    );

    expect(updatedCount).toBe(1);
    expect(conflicts).toEqual([]);
    expect(target.home_team_id).toBe('');
  });

  test('synchronizes qualification team names when IDs are unchanged', () => {
    const { context, target } = createQualificationFixture({
      home_team_id: 'a1',
      away_team_id: 'b2',
      home_team_name: 'Old Alpha',
      away_team_name: 'Old Borough'
    });
    const conflicts = [];

    const updatedCount = context.recalculateGroupQualifications_(
      'season-1',
      { email: 'admin@example.com' },
      conflicts
    );

    expect(updatedCount).toBe(1);
    expect(conflicts).toEqual([]);
    expect(target.home_team_name).toBe('Alpha FC');
    expect(target.away_team_name).toBe('Borough FC');
    expect(context.updateRecordFieldsAndAudit_).toHaveBeenCalledTimes(1);
  });

  test('returns progression conflicts alongside the successful match update', () => {
    const updated = { id: 'group-match', season_id: 'season-1' };
    const context = createAppsScriptContext([updated]);
    context.updateRecordFieldsAndAudit_.mockReturnValue(updated);
    context.recalculateGroupQualifications_ = jest.fn((seasonId, user, conflicts) => {
      conflicts.push({ target_match_id: 'protected-qf', reason: 'protected' });
    });
    context.recalculateKnockoutProgression_ = jest.fn();

    const result = context.updateMatchFieldsAndRecalculateQualifications_(
      'Matches',
      'group-match',
      { home_score: 1 },
      { email: 'admin@example.com' },
      'match.result.updated',
      ''
    );

    expect(result.progression_conflicts).toEqual([
      { target_match_id: 'protected-qf', reason: 'protected' }
    ]);
  });

  test('admin match-list reads remain read-only after Task 1', () => {
    const match = { id: 'match-1', season_id: 'season-1' };
    const context = createAppsScriptContext([match]);
    context.requireAdminPermission_ = jest.fn();
    context.readReferences_ = jest.fn(() => ({}));
    context.normalizeMatch_ = jest.fn(record => ({ ...record, normalized: true }));
    context.synchronizeActiveSeasonProgression_ = jest.fn();

    const first = context.handleAdminPost_(
      { action: 'admin.matches.list' },
      { role: 'admin' }
    );
    const second = context.handleAdminPost_(
      { action: 'admin.matches.list' },
      { role: 'admin' }
    );

    expect(first).toEqual([{ id: 'match-1', season_id: 'season-1', normalized: true }]);
    expect(second).toEqual(first);
    expect(context.synchronizeActiveSeasonProgression_).not.toHaveBeenCalled();
    expect(context.updateRecordFieldsAndAudit_).not.toHaveBeenCalled();
  });

  test('match edits still trigger both qualification and knockout recalculation', () => {
    const match = { id: 'match-1', season_id: 'season-1' };
    const context = createAppsScriptContext([match]);
    context.updateRecordFieldsAndAudit_.mockReturnValue(match);
    context.recalculateGroupQualifications_ = jest.fn();
    context.recalculateKnockoutProgression_ = jest.fn();

    context.updateMatchFieldsAndRecalculateQualifications_(
      'Matches',
      'match-1',
      { home_score: 1 },
      { email: 'admin@example.com' },
      'match.result.updated',
      ''
    );

    expect(context.recalculateGroupQualifications_).toHaveBeenCalledTimes(1);
    expect(context.recalculateKnockoutProgression_).toHaveBeenCalledTimes(1);
  });

  test('schedule edits update only existing schedule fields and do not recalculate progression', () => {
    const match = makeMatch({
      id: 'existing-match',
      status: 'SCHEDULED',
      home_team_id: 'team-home',
      away_team_id: 'team-away',
      home_score: 2,
      away_score: 1,
      home_red_cards: 1,
      away_yellow_cards: 2,
      match_date: '2026-10-01',
      kickoff_time: '10:00',
      venue: 'Old Ground'
    });
    const context = createAppsScriptContext([match]);
    context.recalculateGroupQualifications_ = jest.fn();
    context.recalculateKnockoutProgression_ = jest.fn();

    const result = context.handleAdminPost_(
      {
        action: 'admin.matches.updateSchedule',
        match_id: match.id,
        match_date: '2026-10-12',
        kickoff_time: '8:30',
        venue: 'New Ground'
      },
      { email: 'editor@example.com', role: 'ResultsEditor' }
    );

    expect(result).toMatchObject({
      id: 'existing-match',
      match_date: '2026-10-12',
      kickoff_time: '08:30',
      venue: 'New Ground'
    });
    expect(match).toMatchObject({
      status: 'SCHEDULED',
      home_team_id: 'team-home',
      away_team_id: 'team-away',
      home_score: 2,
      away_score: 1,
      home_red_cards: 1,
      away_yellow_cards: 2
    });
    expect(context.updateRecordFieldsAndAudit_).toHaveBeenCalledWith(
      'Matches',
      'existing-match',
      {
        match_date: '2026-10-12',
        kickoff_time: '08:30',
        venue: 'New Ground',
        status: 'SCHEDULED'
      },
      { email: 'editor@example.com', role: 'ResultsEditor' },
      'match.schedule.updated',
      expect.any(String)
    );
    expect(context.recalculateGroupQualifications_).not.toHaveBeenCalled();
    expect(context.recalculateKnockoutProgression_).not.toHaveBeenCalled();
  });

    test('Schedule Pending is append-safe and confirmed saves restore SCHEDULED', () => {
      const match = makeMatch({
        id: 'existing-match',
        status: 'SCHEDULED',
        match_date: '2026-10-12',
        kickoff_time: '18:30',
        venue: 'Old Ground',
        home_team_id: 'team-home',
        away_team_id: 'team-away',
        home_score: '',
        away_score: ''
      });
      const context = createAppsScriptContext([match]);
      const user = { email: 'admin@example.com', role: 'admin' };

      context.setMatchSchedulePending_(
        { match_id: 'existing-match' },
        user
      );
      expect(match.status).toBe('SCHEDULE_PENDING');
      expect(match).toMatchObject({
        id: 'existing-match',
        match_date: '2026-10-12',
        kickoff_time: '18:30',
        home_team_id: 'team-home',
        away_team_id: 'team-away',
        home_score: '',
        away_score: ''
      });

      context.updateMatchSchedule_(
        {
          match_id: 'existing-match',
          match_date: '2026-10-20',
          kickoff_time: '19:45',
          venue: 'New Ground'
        },
        user
      );
      expect(match).toMatchObject({
        status: 'SCHEDULED',
        match_date: '2026-10-20',
        kickoff_time: '19:45',
        venue: 'New Ground',
        home_team_id: 'team-home',
        away_team_id: 'team-away',
        home_score: '',
        away_score: ''
      });
    });

    test('finished matches reject normal schedule edits', () => {
      const match = makeMatch({
        id: 'finished-match',
        status: 'FINISHED',
        home_score: 2,
        away_score: 1
      });
      const context = createAppsScriptContext([match]);

      expect(() => context.updateMatchSchedule_({
        match_id: 'finished-match',
        match_date: '2026-10-20',
        kickoff_time: '19:45'
      }, { email: 'admin@example.com', role: 'admin' })).toThrow(
        /only available for unplayed matches/i
      );
    });

  test('schedule edits reject invalid dates, times, unknown matches, and unauthorized users', () => {
    const match = makeMatch({ id: 'existing-match' });
    const context = createAppsScriptContext([match]);
    const user = { email: 'admin@example.com', role: 'admin' };
    const basePayload = {
      action: 'admin.matches.updateSchedule',
      match_id: 'existing-match',
      match_date: '2026-10-12',
      kickoff_time: '18:30'
    };

    expect(() => context.updateMatchSchedule_(
      { ...basePayload, match_date: '2026-02-31' },
      user
    )).toThrow(/valid date/i);
    expect(() => context.updateMatchSchedule_(
      { ...basePayload, kickoff_time: '25:30' },
      user
    )).toThrow(/24-hour HH:mm/i);
    expect(() => context.updateMatchSchedule_(
      { ...basePayload, match_id: 'missing-match' },
      user
    )).toThrow(/Match not found/i);
    expect(() => context.handleAdminPost_(
      basePayload,
      { email: 'news@example.com', role: 'newsuser' }
    )).toThrow(/do not have permission/i);
  });
});
