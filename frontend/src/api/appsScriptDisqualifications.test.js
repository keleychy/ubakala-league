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

function createAppsScriptContext(options = {}) {
  const teams = options.teams || [{
    id: 'team-one',
    name: 'Team One',
    archived: false
  }];
  const seasons = options.seasons || [{
    id: 'season-girls',
    name: 'Girls 2026',
    category: 'girls',
    active: true,
    archived: false
  }];
  const assignments = options.assignments || [{
    id: 'assignment-one',
    season_id: 'season-girls',
    group_id: 'group-one',
    team_id: 'team-one'
  }];
  const events = options.events || [];
  let uuid = 0;
  const context = {
    console: { warn: jest.fn(), error: jest.fn(), log: jest.fn() }
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(appsScriptPath, 'utf8'), context);
  context.Utilities = {
    formatDate: jest.fn(() => '2026-04-04'),
    getUuid: jest.fn(() => `generated-${++uuid}`)
  };
  context.withAdminWriteLock_ = callback => callback();
  context.getTeamDisqualificationEvents_ = jest.fn(() => events);
  context.getSheetRecords = jest.fn(sheetName => ({
    Teams: teams,
    Seasons: seasons,
    TeamGroups: assignments,
    TeamDisqualificationEvents: events
  })[sheetName] || []);
  if (options.mockStorage !== false) {
    context.appendAuditLog_ = jest.fn();
    context.appendTeamDisqualificationEventUnderLock_ = jest.fn(record => {
      events.push(record);
      return record;
    });
  }
  context.recalculateAfterTeamDisqualification_ = jest.fn(event => ({
    event,
    progression_conflicts: [],
    recalculation_error: null
  }));
  return { context, teams, seasons, assignments, events };
}

function decisionPayload(overrides = {}) {
  return {
    action: 'admin.teamDisqualifications.create',
    team_id: 'team-one',
    season_id: 'season-girls',
    category: 'girls',
    official_reason: 'Official committee verdict',
    effective_date: '2026-04-04',
    decision_reference: 'Resolution 42',
    ...overrides
  };
}

function makeSheet(headers, options = {}) {
  const rows = [headers.slice()];
  return {
    rows,
    getName: () => options.name || 'Sheet',
    getLastColumn: () => headers.length,
    getLastRow: () => rows.length,
    getRange(row, column, rowCount = 1, columnCount = headers.length) {
      return {
        getDisplayValues() {
          return rows.slice(row - 1, row - 1 + rowCount).map(values =>
            values.slice(column - 1, column - 1 + columnCount)
              .map(value => value === undefined ? '' : String(value))
          );
        },
        setValues(values) {
          if (options.failWrites) throw new Error('Sheet write failed');
          values.forEach((value, index) => {
            rows[row - 1 + index] = value.slice();
          });
        }
      };
    },
    deleteRow(row) {
      rows.splice(row - 1, 1);
    }
  };
}

describe('Apps Script team disqualification decisions', () => {
  test('validates category membership, season activity, date, and duplicate active decisions', () => {
    const { context, events } = createAppsScriptContext();
    const user = { email: 'admin@example.com', role: 'admin' };
    const first = context.createTeamDisqualification_(decisionPayload(), user);

    expect(first.event.action).toBe('DISQUALIFY');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      category: 'girls',
      season_id: 'season-girls',
      administrator_email: user.email,
      supersedes_event_id: ''
    });
    expect(() => context.createTeamDisqualification_(
      decisionPayload(),
      user
    )).toThrow(/already has an active disqualification/i);
    expect(() => context.createTeamDisqualification_(
      decisionPayload({ category: 'junior_boys' }),
      user
    )).toThrow(/does not match the selected category/i);
    const unassignedContext = createAppsScriptContext({
      teams: [
        { id: 'team-one', name: 'Team One', archived: false },
        { id: 'team-two', name: 'Team Two', archived: false }
      ]
    }).context;
    expect(() => unassignedContext.createTeamDisqualification_(
      decisionPayload({ team_id: 'team-two' }),
      user
    )).toThrow(/not assigned to the selected season/i);
    expect(() => context.createTeamDisqualification_(
      decisionPayload({ effective_date: '2026-04-05' }),
      user
    )).toThrow(/cannot be in the future/i);
  });

  test('amendment and reversal append new events and keep original decision records', () => {
    const { context, events } = createAppsScriptContext();
    const user = { email: 'admin@example.com', role: 'admin' };
    const original = context.createTeamDisqualification_(decisionPayload(), user).event;
    context.appendTeamDisqualificationEventUnderLock_.mockImplementation(record => {
      events.push(record);
      context.appendAuditLog_(user, `team.disqualification.${record.action.toLowerCase()}`);
      return record;
    });

    const amendment = context.amendTeamDisqualification_(
      decisionPayload({
        action: undefined,
        decision_id: original.decision_id,
        supersedes_event_id: original.event_id,
        official_reason: 'Corrected official reason',
        decision_reference: 'Resolution 42-A'
      }),
      user
    ).event;
    const reversal = context.reverseTeamDisqualification_(
      decisionPayload({
        decision_id: original.decision_id,
        supersedes_event_id: amendment.event_id,
        official_reason: 'Reversal approved',
        decision_reference: 'Resolution 42-R'
      }),
      user
    ).event;

    expect(events).toHaveLength(3);
    expect(events[0]).toEqual(original);
    expect(amendment).toMatchObject({
      action: 'AMEND',
      decision_id: original.decision_id,
      supersedes_event_id: original.event_id,
      official_reason: 'Corrected official reason'
    });
    expect(reversal).toMatchObject({
      action: 'REVERSE',
      decision_id: original.decision_id,
      supersedes_event_id: amendment.event_id
    });
    expect(context.getTeamDisqualificationDecisionStates_(events)[0].active).toBe(false);
    expect(context.appendAuditLog_).toHaveBeenCalledTimes(2);
  });

  test('does not apply an active event to an archived season', () => {
    const archivedEvent = {
      event_id: 'event-archived',
      decision_id: 'decision-archived',
      action: 'DISQUALIFY',
      team_id: 'team-one',
      season_id: 'season-archived',
      category: 'girls',
      official_reason: 'Historical decision',
      effective_date: '2025-01-01',
      decision_reference: 'Historical resolution',
      administrator_email: 'admin@example.com',
      timestamp: '2025-01-01T10:00:00.000Z',
      supersedes_event_id: '',
      notes: ''
    };
    const { context } = createAppsScriptContext({
      events: [archivedEvent],
      seasons: [{
        id: 'season-archived',
        name: 'Girls 2025',
        category: 'girls',
        active: false,
        archived: true
      }]
    });

    expect(context.getActiveTeamDisqualifications_(
      'season-archived',
      'girls'
    )).toEqual([]);
  });

  test('rejects unauthorized users and invalid amendment scope', () => {
    const { context } = createAppsScriptContext({ mockStorage: false });
    context.createTeamDisqualification_ = jest.fn();
    expect(() => context.handleAdminPost_(
      decisionPayload(),
      { email: 'editor@example.com', role: 'ResultsEditor' }
    )).toThrow(/do not have permission/i);
    expect(context.createTeamDisqualification_).not.toHaveBeenCalled();

    const activeEvent = {
      event_id: 'event-1',
      decision_id: 'decision-1',
      action: 'DISQUALIFY',
      team_id: 'team-one',
      season_id: 'season-girls',
      category: 'girls',
      official_reason: 'Original reason',
      effective_date: '2026-04-04',
      decision_reference: 'Resolution 1',
      administrator_email: 'admin@example.com',
      timestamp: '2026-04-04T10:00:00.000Z',
      supersedes_event_id: '',
      notes: ''
    };
    const fixture = createAppsScriptContext({ events: [activeEvent] });
    expect(() => fixture.context.amendTeamDisqualification_(
      decisionPayload({
        decision_id: 'decision-1',
        supersedes_event_id: 'event-1',
        team_id: 'another-team'
      }),
      { email: 'admin@example.com', role: 'admin' }
    )).toThrow(/does not exist|not assigned/i);
  });

  test('appends decision and audit records atomically without creating missing sheets', () => {
    const { context } = createAppsScriptContext({ mockStorage: false });
    const eventHeaders = [
      'event_id', 'decision_id', 'action', 'team_id', 'season_id',
      'category', 'official_reason', 'effective_date', 'decision_reference',
      'administrator_email', 'timestamp', 'supersedes_event_id', 'notes'
    ];
    const auditHeaders = [
      'id', 'timestamp', 'user_email', 'action', 'entity_type',
      'entity_id', 'old_value', 'new_value', 'reason'
    ];
    const eventsSheet = makeSheet(eventHeaders, { name: 'TeamDisqualificationEvents' });
    const auditSheet = makeSheet(auditHeaders, { name: 'AuditLog' });
    const sheets = {
      TeamDisqualificationEvents: eventsSheet,
      AuditLog: auditSheet
    };
    context.SpreadsheetApp = {
      openById: () => ({
        getSheetByName: name => sheets[name] || null,
        insertSheet: jest.fn()
      })
    };
    context.invalidateSheetRecordsCache_ = jest.fn();
    context.PropertiesService = {
      getScriptProperties: () => ({
        getProperty: () => '0',
        setProperty: jest.fn()
      })
    };
    context.CacheService = {
      getScriptCache: () => ({ remove: jest.fn() })
    };
    const record = {
      event_id: 'event-1',
      decision_id: 'decision-1',
      action: 'DISQUALIFY',
      team_id: 'team-one',
      season_id: 'season-girls',
      category: 'girls',
      official_reason: 'Official verdict',
      effective_date: '2026-04-04',
      decision_reference: 'Resolution 42',
      administrator_email: 'admin@example.com',
      timestamp: '2026-04-04T10:00:00.000Z',
      supersedes_event_id: '',
      notes: ''
    };

    context.appendTeamDisqualificationEventUnderLock_(
      record,
      { email: 'admin@example.com' },
      'team.disqualification.created'
    );

    expect(eventsSheet.rows).toHaveLength(2);
    expect(auditSheet.rows).toHaveLength(2);
    expect(auditSheet.rows[1][3]).toBe('team.disqualification.created');
    expect(auditSheet.rows[1][4]).toBe('TeamDisqualificationEvents');

    const failedEventsSheet = makeSheet(eventHeaders, {
      name: 'TeamDisqualificationEvents'
    });
    const failedAuditSheet = makeSheet(auditHeaders, {
      name: 'AuditLog',
      failWrites: true
    });
    sheets.TeamDisqualificationEvents = failedEventsSheet;
    sheets.AuditLog = failedAuditSheet;
    expect(() => context.appendTeamDisqualificationEventUnderLock_(
      record,
      { email: 'admin@example.com' },
      'team.disqualification.created'
    )).toThrow(/Sheet write failed/);
    expect(failedEventsSheet.rows).toHaveLength(1);
    expect(failedAuditSheet.rows).toHaveLength(1);

    const missingContext = createAppsScriptContext({ mockStorage: false });
    const insertSheet = jest.fn();
    missingContext.context.SpreadsheetApp = {
      openById: () => ({
        getSheetByName: name => name === 'AuditLog' ? auditSheet : null,
        insertSheet
      })
    };
    expect(() => missingContext.context.appendTeamDisqualificationEventUnderLock_(
      record,
      { email: 'admin@example.com' },
      'team.disqualification.created'
    )).toThrow(/no sheet was created/i);
    expect(insertSheet).not.toHaveBeenCalled();
  });
});
