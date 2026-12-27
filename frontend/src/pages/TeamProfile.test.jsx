import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { api } from '../api/api';
import TeamProfile from './TeamProfile';
import { getLagosDateKey, shiftDateKey } from '../utils/competition';

const originalFetch = global.fetch;

jest.mock('../api/api', () => ({
  api: {
    getTeams: jest.fn(),
    getMatches: jest.fn(),
    getSeasons: jest.fn(),
    getGroupsWithTeams: jest.fn()
  }
}));

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ season: 2025, categories: [] })
  });
  api.getTeams.mockResolvedValue([{
    id: 'team-1',
    name: 'Avodim United',
    short_name: 'Avodim',
    logo: null,
    profile_description: 'A team from the community.',
    profile_history: 'Founded by local football supporters.',
    home_community: 'Ubakala'
  }]);
  api.getSeasons.mockResolvedValue([{
    id: 'season-1',
    name: 'Senior Boys 2026',
    category: 'senior_boys',
    year: 2026,
    archived: false
  }]);
  api.getGroupsWithTeams.mockResolvedValue([{
    group: { id: 'group-a', season_id: 'season-1', name: 'Group A' },
    teams: [{ id: 'team-1', name: 'Avodim United' }]
  }]);
});

afterAll(() => {
  global.fetch = originalFetch;
});

test('shows editable team information, category membership, upcoming fixtures and recent results', async () => {
  const today = getLagosDateKey();
  api.getMatches.mockResolvedValue([
    {
      id: 'recent-match',
      season_id: 'season-1',
      match_date: shiftDateKey(today, -2),
      status: 'FINISHED',
      stage: 'QF',
      home_team_id: 'team-1',
      home_team: { id: 'team-1', name: 'Avodim United' },
      away_team_id: 'team-2',
      away_team: { id: 'team-2', name: 'Other FC' },
      home_score: 2,
      away_score: 1
    },
    {
      id: 'upcoming-match',
      season_id: 'season-1',
      match_date: shiftDateKey(today, 3),
      status: 'SCHEDULED',
      stage: 'GROUP',
      home_team_id: 'team-2',
      home_team: { id: 'team-2', name: 'Other FC' },
      away_team_id: 'team-1',
      away_team: { id: 'team-1', name: 'Avodim United' },
      home_score: null,
      away_score: null
    }
  ]);

  render(
    <MemoryRouter initialEntries={['/teams/team-1']}>
      <Routes>
        <Route path="/teams/:id" element={<TeamProfile />} />
      </Routes>
    </MemoryRouter>
  );

  expect(await screen.findByRole('heading', { name: 'Avodim United' }))
    .toBeInTheDocument();
  expect(screen.getByText('A team from the community.')).toBeInTheDocument();
  expect(screen.getByText('Founded by local football supporters.')).toBeInTheDocument();
  expect(screen.getByText('Ubakala')).toBeInTheDocument();
  expect(screen.getByText('Senior Boys · Senior Boys 2026 · Group A')).toBeInTheDocument();
  expect(screen.getByText('Other FC vs Avodim United')).toBeInTheDocument();
  expect(screen.getByText('Avodim United vs Other FC')).toBeInTheDocument();
  expect(screen.getByText('2–1')).toBeInTheDocument();
  const upcomingFixtures = screen.getByRole('region', { name: 'Upcoming fixtures' });
  const recentResults = screen.getByRole('region', { name: 'Recent results' });
  expect(upcomingFixtures).toHaveTextContent('Senior Boys');
  expect(upcomingFixtures.querySelector('.team-profile-match-stage'))
    .toHaveTextContent('Group Stage');
  expect(upcomingFixtures.querySelector('a'))
    .toHaveAttribute('href', '/results?matchId=upcoming-match');
  expect(recentResults).toHaveTextContent('Senior Boys');
  expect(recentResults.querySelector('.team-profile-match-stage'))
    .toHaveTextContent('Quarterfinals');
  expect(recentResults.querySelector('a'))
    .toHaveAttribute('href', '/results?matchId=recent-match');
});

test('does not show a fabricated stage when match data has no stage', async () => {
  const today = getLagosDateKey();
  api.getMatches.mockResolvedValue([
    {
      id: 'unstaged-result',
      season_id: 'season-1',
      match_date: shiftDateKey(today, -1),
      status: 'FINISHED',
      home_team_id: 'team-1',
      home_team: { id: 'team-1', name: 'Avodim United' },
      away_team_id: 'team-2',
      away_team: { id: 'team-2', name: 'Other FC' },
      home_score: 1,
      away_score: 0
    },
    {
      id: 'unstaged-fixture',
      season_id: 'season-1',
      match_date: shiftDateKey(today, 2),
      status: 'SCHEDULED',
      home_team_id: 'team-1',
      home_team: { id: 'team-1', name: 'Avodim United' },
      away_team_id: 'team-3',
      away_team: { id: 'team-3', name: 'Another FC' },
      home_score: null,
      away_score: null
    }
  ]);

  render(
    <MemoryRouter initialEntries={['/teams/team-1']}>
      <Routes>
        <Route path="/teams/:id" element={<TeamProfile />} />
      </Routes>
    </MemoryRouter>
  );

  const upcomingFixtures = await screen.findByRole('region', {
    name: 'Upcoming fixtures'
  });
  const recentResults = screen.getByRole('region', { name: 'Recent results' });
  expect(upcomingFixtures.querySelector('a[href="/results?matchId=unstaged-fixture"]'))
    .not.toHaveTextContent('Group Stage');
  expect(recentResults.querySelector('a[href="/results?matchId=unstaged-result"]'))
    .not.toHaveTextContent('Group Stage');
  expect(document.querySelectorAll('.team-profile-match-stage')).toHaveLength(0);
});

test('shows penalty shootout scores for completed tied matches only', async () => {
  const today = getLagosDateKey();
  api.getMatches.mockResolvedValue([
    {
      id: 'penalty-result',
      season_id: 'season-1',
      match_date: shiftDateKey(today, -1),
      status: 'FINISHED',
      home_team_id: 'team-1',
      home_team: { id: 'team-1', name: 'Avodim United' },
      away_team_id: 'team-2',
      away_team: { id: 'team-2', name: 'Other FC' },
      home_score: 1,
      away_score: 1,
      penalty_home: 5,
      penalty_away: 4
    },
    {
      id: 'upcoming-with-penalties',
      season_id: 'season-1',
      match_date: shiftDateKey(today, 2),
      status: 'SCHEDULED',
      home_team_id: 'team-1',
      home_team: { id: 'team-1', name: 'Avodim United' },
      away_team_id: 'team-3',
      away_team: { id: 'team-3', name: 'Another FC' },
      home_score: null,
      away_score: null,
      home_penalties: 5,
      away_penalties: 4
    }
  ]);

  render(
    <MemoryRouter initialEntries={['/teams/team-1']}>
      <Routes>
        <Route path="/teams/:id" element={<TeamProfile />} />
      </Routes>
    </MemoryRouter>
  );

  const recentResults = await screen.findByRole('region', {
    name: 'Recent results'
  });
  const upcomingFixtures = screen.getByRole('region', {
    name: 'Upcoming fixtures'
  });
  expect(recentResults).toHaveTextContent('1–1');
  expect(recentResults).toHaveTextContent('Penalties 5–4');
  expect(upcomingFixtures).toHaveTextContent('Upcoming');
  expect(upcomingFixtures).not.toHaveTextContent('Penalties');
});

test('shows the existing team image in the public profile banner', async () => {
  api.getTeams.mockResolvedValue([{
    id: 'team-1',
    name: 'Avodim United',
    logo: 'https://example.com/avodim.jpg'
  }]);
  api.getMatches.mockResolvedValue([]);

  render(
    <MemoryRouter initialEntries={['/teams/team-1']}>
      <Routes>
        <Route path="/teams/:id" element={<TeamProfile />} />
      </Routes>
    </MemoryRouter>
  );

  expect(await screen.findByRole('heading', { name: 'Avodim United' }))
    .toBeInTheDocument();
  expect(document.querySelector('.team-profile-emblem img'))
    .toHaveAttribute('src', 'https://example.com/avodim.jpg');
});

test('shows confirmed championships from completed finals and excludes unresolved finals', async () => {
  api.getMatches.mockResolvedValue([
    {
      id: 'final-won',
      season_id: 'season-1',
      stage: 'FINAL',
      status: 'FINISHED',
      match_date: '2026-03-15',
      home_team_id: 'team-1',
      home_team: { id: 'team-1', name: 'Avodim United' },
      away_team_id: 'team-2',
      away_team: { id: 'team-2', name: 'Other FC' },
      home_score: 1,
      away_score: 1,
      home_penalties: 5,
      away_penalties: 4
    },
    {
      id: 'final-unresolved',
      season_id: 'season-1',
      stage: 'FINAL',
      status: 'LIVE',
      home_team_id: 'team-1',
      home_team: { id: 'team-1', name: 'Avodim United' },
      away_team_id: 'team-2',
      away_team: { id: 'team-2', name: 'Other FC' },
      home_score: 0,
      away_score: 0
    }
  ]);

  render(
    <MemoryRouter initialEntries={['/teams/team-1']}>
      <Routes>
        <Route path="/teams/:id" element={<TeamProfile />} />
      </Routes>
    </MemoryRouter>
  );

  const achievements = await screen.findByRole('region', {
    name: 'Recorded championship results'
  });
  expect(achievements).toHaveTextContent('View recorded final');
  expect(achievements).toHaveTextContent('Final score: 1–1; penalties 5–4');
  expect(screen.getByRole('region', { name: 'Recent results' })
    .querySelector('.team-profile-match-stage'))
    .toHaveTextContent('Final');
  expect(achievements).toHaveTextContent('Senior Boys · Senior Boys 2026');
  expect(screen.getByRole('link', { name: /View recorded final/ }))
    .toHaveAttribute('href', '/results?matchId=final-won');
  expect(achievements.querySelectorAll('li')).toHaveLength(1);
});

test('shows archived 2025 season records from the static archive without extra Apps Script requests', async () => {
  api.getSeasons.mockResolvedValue([
    {
      id: 'season-2026',
      name: 'Senior Boys 2026',
      category: 'senior_boys',
      year: 2026,
      archived: false
    },
    {
      id: 'season-2025',
      name: 'Senior Boys 2025',
      category: 'senior_boys',
      year: 2025,
      archived: true
    }
  ]);
  api.getMatches.mockResolvedValue([]);
  global.fetch.mockResolvedValue({
    ok: true,
    json: async () => ({
      season: 2025,
      categories: [{
        id: 'senior-boys',
        name: 'Senior Boys',
        season_name: '2025 Senior Boys Cup',
        matches: [
          {
            stage: 'Group Stage',
            home_team: 'Avodim',
            away_team: 'Other FC',
            home_score: 2,
            away_score: 1,
            date: '2025-11-01T14:00:00Z',
            void: false,
            awarded: false
          },
          {
            stage: 'Group Stage',
            home_team: 'Other FC',
            away_team: 'Avodim',
            home_score: 0,
            away_score: 0,
            date: '2025-11-02T14:00:00Z',
            void: false,
            awarded: false
          }
        ]
      }, {
        id: 'junior-boys',
        name: 'Junior Boys',
        season_name: '2025 Junior Boys Cup',
        matches: [{
          stage: 'Final',
          home_team: 'Avodim',
          away_team: 'Other FC',
          home_score: 1,
          away_score: 0,
          date: '2025-11-03T14:00:00Z',
          void: false,
          awarded: false
        }]
      }]
    })
  });

  render(
    <MemoryRouter initialEntries={['/teams/team-1']}>
      <Routes>
        <Route path="/teams/:id" element={<TeamProfile />} />
      </Routes>
    </MemoryRouter>
  );

  const seasonSelector = await screen.findByRole('combobox', {
    name: 'Season record season'
  });
  expect(seasonSelector.options[0]).toHaveTextContent('All seasons 2026');
  expect(seasonSelector.options[1]).toHaveTextContent('All seasons 2025');
  fireEvent.change(seasonSelector, {
    target: { value: '2025' }
  });

  expect(screen.getByRole('option', {
    name: 'All seasons 2025'
  })).toBeInTheDocument();
  const categorySelector = screen.getByRole('combobox', {
    name: 'Season record category'
  });
  expect([...categorySelector.options].map(option => option.textContent))
    .toEqual(['All categories', 'Junior Boys', 'Senior Boys']);
  expect(screen.getByText('Played').parentElement).toHaveTextContent('3');
  expect(screen.getByText('Wins').parentElement).toHaveTextContent('2');
  expect(screen.getByText('Draws').parentElement).toHaveTextContent('1');
  expect(screen.getByText('Losses').parentElement).toHaveTextContent('0');
  expect(screen.getByText('Goals for').parentElement).toHaveTextContent('3');
  expect(screen.getByText('Goals against').parentElement).toHaveTextContent('1');
  expect(screen.getByText('Goal difference').parentElement).toHaveTextContent('+2');
  fireEvent.change(categorySelector, { target: { value: 'senior_boys' } });
  expect(screen.getByText('Played').parentElement).toHaveTextContent('2');
  expect(screen.getByText('Goal difference').parentElement).toHaveTextContent('+1');
  const archivedChampionship = screen.getByRole('region', {
    name: 'Recorded championship results'
  });
  expect(archivedChampionship).toHaveTextContent('2025 Junior Boys Cup');
  expect(archivedChampionship).toHaveTextContent('Final score: 1–0');
  expect(screen.getByRole('link', { name: 'View archived final' }))
    .toHaveAttribute(
      'href',
      '/history/2025?category=junior-boys#archive-final-junior-boys'
    );
  expect(api.getTeams).toHaveBeenCalledTimes(1);
  expect(api.getMatches).toHaveBeenCalledTimes(1);
  expect(api.getSeasons).toHaveBeenCalledTimes(1);
  expect(api.getGroupsWithTeams).toHaveBeenCalledTimes(1);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch).toHaveBeenCalledWith('/archive/2025.json');
});
