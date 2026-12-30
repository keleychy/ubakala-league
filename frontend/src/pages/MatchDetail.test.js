import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { api } from '../api/api';
import MatchDetail from './MatchDetail';

jest.mock('../api/api', () => ({
    api: {
        getMatches: jest.fn(),
        getTeams: jest.fn()
    }
}));

beforeEach(() => {
    jest.clearAllMocks();
    api.getTeams.mockResolvedValue([]);
});

function renderMatch(id = 'junior-final') {
    return render(
        <MemoryRouter initialEntries={[`/matches/${id}`]}>
            <Routes>
                <Route path="/matches/:matchId" element={<MatchDetail />} />
            </Routes>
        </MemoryRouter>
    );
}

test('renders the exact scheduled match by direct match ID', async () => {
    api.getMatches.mockResolvedValue([{
        id: 'junior-final',
        season: { category: 'junior_boys', name: 'Junior Boys 2027' },
        season_id: 'junior-season',
        stage: 'FINAL',
        status: 'SCHEDULED',
        home_team_id: 'umuosu',
        home_team: { id: 'umuosu', name: 'Umuosu' },
        away_team_id: 'eziama',
        away_team: { id: 'eziama', name: 'Eziama' },
        match_date: '2027-01-01',
        kickoff_time: '10:00',
        venue: 'Ubakala Mini Stadium'
    }, {
        id: 'other-match',
        stage: 'FINAL',
        status: 'SCHEDULED',
        home_team: { id: 'other-a', name: 'Other A' },
        away_team: { id: 'other-b', name: 'Other B' }
    }]);

    renderMatch();

    expect(await screen.findByRole('heading', { name: 'Final' })).toBeInTheDocument();
    expect(screen.getByText('Umuosu')).toBeInTheDocument();
    expect(screen.getByText('Eziama')).toBeInTheDocument();
    expect(screen.queryByText('Other A')).not.toBeInTheDocument();
    expect(screen.getByText('Ubakala Mini Stadium')).toBeInTheDocument();
    expect(screen.getByText('Junior Boys')).toBeInTheDocument();
    expect(screen.getByText('Junior Boys 2027')).toBeInTheDocument();
    expect(screen.getAllByText('Scheduled').length).toBeGreaterThan(0);
    expect(screen.getByText('junior-final')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Umuosu' })).toHaveAttribute('href', '/teams/umuosu');
    expect(screen.getByRole('link', { name: 'Eziama' })).toHaveAttribute('href', '/teams/eziama');
});

test('renders the exact completed result and penalty score', async () => {
    api.getMatches.mockResolvedValue([{
        id: 'girls-final',
        stage: 'FINAL',
        status: 'FINISHED',
        home_team_id: 'girls-home',
        home_team: { id: 'girls-home', name: 'Girls Home' },
        away_team_id: 'girls-away',
        away_team: { id: 'girls-away', name: 'Girls Away' },
        home_score: 0,
        away_score: 0,
        home_penalties: 7,
        away_penalties: 6,
        home_yellow_cards: 2,
        away_yellow_cards: 1,
        home_red_cards: 1,
        away_red_cards: 0,
        venue: 'Unity Field'
    }]);

    renderMatch('girls-final');

    expect(await screen.findByText('Girls Home')).toBeInTheDocument();
    expect(screen.getByText('Girls Away')).toBeInTheDocument();
    expect(screen.getByText('Penalties 7 - 6')).toBeInTheDocument();
    expect(screen.getAllByText('Full Time').length).toBeGreaterThan(0);
    expect(screen.getByText('Unity Field')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Yellow cards: Girls Home 2, Girls Away 1/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Red cards: Girls Home 1, Girls Away 0/ })).toBeInTheDocument();
});

test('shows a graceful invalid-match state', async () => {
    api.getMatches.mockResolvedValue([]);
    renderMatch('missing-match');

    expect(await screen.findByRole('heading', { name: 'Match unavailable' })).toBeInTheDocument();
    expect(screen.getByText('This match identifier could not be found.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all results' })).toHaveAttribute('href', '/results');
});
