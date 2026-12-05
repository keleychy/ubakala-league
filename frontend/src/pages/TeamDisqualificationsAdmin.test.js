import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TeamDisqualificationsAdmin from './TeamDisqualificationsAdmin';
import { api } from '../api/api';
import { callAdminApi } from '../api/adminApi';

jest.mock('../api/api', () => ({
  api: {
    getTeams: jest.fn(),
    getGroupsWithTeams: jest.fn()
  }
}));

jest.mock('../api/adminApi', () => ({
  callAdminApi: jest.fn()
}));

const activeSeason = {
  id: 'season-girls',
  name: 'Girls 2026',
  category: 'girls',
  active: true,
  archived: false
};
const team = { id: 'team-one', name: 'Laguru' };

describe('TeamDisqualificationsAdmin', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    api.getTeams.mockResolvedValue([team]);
    api.getGroupsWithTeams.mockResolvedValue([{
      group: { id: 'group-b', season_id: activeSeason.id, name: 'B' },
      teams: [team]
    }]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('requires confirmation and sends the selected scoped decision details', async () => {
    let historyRequestCount = 0;
    const recordedEvent = {
      event_id: 'event-1',
      decision_id: 'decision-1',
      action: 'DISQUALIFY',
      team_id: team.id,
      season_id: activeSeason.id,
      category: 'girls',
      official_reason: 'Official verdict',
      effective_date: '2026-04-04',
      decision_reference: 'Committee resolution 7',
      administrator_email: 'admin@example.com',
      timestamp: '2026-04-04T10:00:00.000Z',
      supersedes_event_id: '',
      is_latest_event: true,
      decision_active: true
    };
    callAdminApi.mockImplementation(action => {
      if (action === 'admin.seasons.list') return Promise.resolve([activeSeason]);
      if (action === 'admin.teamDisqualifications.list') {
        historyRequestCount += 1;
        return Promise.resolve({
          events: historyRequestCount > 1 ? [recordedEvent] : []
        });
      }
      if (action === 'admin.teamDisqualifications.create') {
        return Promise.resolve({
          event: recordedEvent,
          progression_conflicts: [],
          recalculation_error: null
        });
      }
      return Promise.reject(new Error(`Unexpected action ${action}`));
    });

    render(
      <MemoryRouter>
        <TeamDisqualificationsAdmin />
      </MemoryRouter>
    );
    await screen.findByRole('heading', { name: 'Disqualify Team' });
    await screen.findByRole('option', { name: 'Laguru' });
    fireEvent.change(screen.getByLabelText('Official reason'), {
      target: { value: 'Official verdict' }
    });
    fireEvent.change(screen.getByLabelText('Decision / verdict reference'), {
      target: { value: 'Committee resolution 7' }
    });

    fireEvent.click(screen.getByRole('button', { name: 'Confirm and Disqualify Team' }));

    await waitFor(() => expect(callAdminApi).toHaveBeenCalledWith(
      'admin.teamDisqualifications.create',
      expect.objectContaining({
        team_id: team.id,
        season_id: activeSeason.id,
        category: 'girls',
        official_reason: 'Official verdict',
        effective_date: expect.any(String),
        decision_reference: 'Committee resolution 7'
      })
    ));
    expect(window.confirm).toHaveBeenCalled();
    expect(await screen.findByText('Team disqualification recorded.')).toBeInTheDocument();
    expect(await screen.findByText(/DISQUALIFIED/)).toBeInTheDocument();
  });

  test('displays progression conflicts for administrator review after recording', async () => {
    callAdminApi.mockImplementation(action => {
      if (action === 'admin.seasons.list') return Promise.resolve([activeSeason]);
      if (action === 'admin.teamDisqualifications.list') {
        return Promise.resolve({ events: [] });
      }
      if (action === 'admin.teamDisqualifications.create') {
        return Promise.resolve({
          event: { action: 'DISQUALIFY' },
          progression_conflicts: [{
            target_match_id: 'qf-22',
            message: 'Protected knockout participants require review.'
          }],
          recalculation_error: null
        });
      }
      return Promise.reject(new Error(`Unexpected action ${action}`));
    });

    render(
      <MemoryRouter>
        <TeamDisqualificationsAdmin />
      </MemoryRouter>
    );
    await screen.findByRole('heading', { name: 'Disqualify Team' });
    await screen.findByRole('option', { name: 'Laguru' });
    fireEvent.change(screen.getByLabelText('Official reason'), {
      target: { value: 'Official verdict' }
    });
    fireEvent.change(screen.getByLabelText('Decision / verdict reference'), {
      target: { value: 'Committee resolution 7' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and Disqualify Team' }));

    expect(await screen.findByText('Protected knockout participants require review.'))
      .toBeInTheDocument();
  });
});
