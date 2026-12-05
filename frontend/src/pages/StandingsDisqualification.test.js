import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Standings from './Standings';
import { api } from '../api/api';

jest.mock('../api/api', () => ({
  api: {
    getSeasons: jest.fn(),
    getGroupedStandings: jest.fn(),
    getGroupsWithTeams: jest.fn(),
    getMatches: jest.fn(),
    getActiveTeamDisqualifications: jest.fn()
  },
  isAppsScriptReadApiEnabled: jest.fn(() => false)
}));

const teams = [
  { id: 'TEAM-LAGURU', name: 'Laguru' },
  { id: 'TEAM-AMIBO', name: 'Amibo FC' },
  { id: 'TEAM-AMUZU', name: 'Amuzu FC' },
  { id: 'TEAM-EZU-N-ERIM', name: 'Ezunerim' }
];

const matches = [
  ['TEAM-LAGURU', 'TEAM-AMIBO', 1, 0],
  ['TEAM-LAGURU', 'TEAM-AMUZU', 1, 0],
  ['TEAM-LAGURU', 'TEAM-EZU-N-ERIM', 2, 1],
  ['TEAM-EZU-N-ERIM', 'TEAM-AMIBO', 2, 0],
  ['TEAM-EZU-N-ERIM', 'TEAM-AMUZU', 2, 0],
  ['TEAM-AMIBO', 'TEAM-AMUZU', 1, 0]
].map(([home, away, homeScore, awayScore], index) => ({
  id: `match-${index}`,
  season_id: 'season-girls',
  stage: 'GROUP',
  status: 'FINISHED',
  home_team: home,
  away_team: away,
  home_team_id: home,
  away_team_id: away,
  home_score: homeScore,
  away_score: awayScore
}));

describe('Standings category- and season-scoped disqualification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.getSeasons.mockImplementation(category => Promise.resolve([{
      id: category === 'girls' ? 'season-girls' : `season-${category}`,
      name: category === 'girls' ? 'Girls 2026' : 'Other Category 2026',
      category,
      active: true,
      archived: false
    }]));
    api.getGroupedStandings.mockResolvedValue([]);
    api.getGroupsWithTeams.mockResolvedValue([{
      group: { id: 'girls-group-b', name: 'B' },
      teams
    }]);
    api.getMatches.mockImplementation(({ season }) =>
      matches.map(match => ({ ...match, season_id: season }))
    );
    api.getActiveTeamDisqualifications.mockImplementation(({ season_id, category }) =>
      season_id === 'season-girls' && category === 'girls'
        ? [
          { team_id: 'TEAM-AMIBO', season_id, category },
          { team_id: 'TEAM-AMUZU', season_id, category }
        ]
        : []
    );
  });

  test('hides only the disqualified teams while retaining eligible teams’ match points and goals', async () => {
    render(<Standings />);
    fireEvent.change(screen.getByLabelText('Competition category'), {
      target: { value: 'girls' }
    });

    await waitFor(() => {
      expect(api.getActiveTeamDisqualifications).toHaveBeenCalledWith({
        season_id: 'season-girls',
        category: 'girls'
      });
      expect(screen.queryByText('Amibo FC')).not.toBeInTheDocument();
      expect(screen.queryByText('Amuzu FC')).not.toBeInTheDocument();
    });
    const laguruRow = await screen.findByRole('row', { name: /Laguru/ });
    const ezunerimRow = screen.getByRole('row', { name: /Ezunerim/ });

    const laguruCells = within(laguruRow).getAllByRole('cell');
    const ezunerimCells = within(ezunerimRow).getAllByRole('cell');
    expect(laguruCells[0]).toHaveTextContent('1');
    expect(ezunerimCells[0]).toHaveTextContent('2');
    expect(laguruCells[6]).toHaveTextContent('4');
    expect(laguruCells[9]).toHaveTextContent('9');
    expect(ezunerimCells[6]).toHaveTextContent('5');
    expect(ezunerimCells[9]).toHaveTextContent('6');
  });

  test('does not apply the Girls decision to the same team in another category', async () => {
    render(<Standings />);

    expect(await screen.findByText('Amibo FC')).toBeInTheDocument();
    expect(api.getActiveTeamDisqualifications).toHaveBeenCalledWith({
      season_id: 'season-senior_boys',
      category: 'senior_boys'
    });
  });

  test('unfinished fixtures involving disqualified teams do not keep eligible group standings provisional', async () => {
    api.getMatches.mockImplementation(({ season }) =>
      matches.map(match => {
        const involvesDisqualifiedTeam = [
          'TEAM-AMIBO',
          'TEAM-AMUZU'
        ].includes(match.home_team_id) || [
          'TEAM-AMIBO',
          'TEAM-AMUZU'
        ].includes(match.away_team_id);
        return {
          ...match,
          season_id: season,
          status: involvesDisqualifiedTeam ? 'SCHEDULED' : 'FINISHED',
          home_score: involvesDisqualifiedTeam ? '' : match.home_score,
          away_score: involvesDisqualifiedTeam ? '' : match.away_score
        };
      })
    );
    render(<Standings />);
    fireEvent.change(screen.getByLabelText('Competition category'), {
      target: { value: 'girls' }
    });

    await screen.findByRole('row', { name: /Laguru/ });
    expect(screen.queryByText(/Provisional standings/)).not.toBeInTheDocument();
  });
});
