import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { api } from '../api/api';
import Results from './Results';
import Fixtures from './Fixtures';

jest.mock('../api/api', () => ({
  api: {
    getSeasons: jest.fn(),
    getMatches: jest.fn()
  }
}));

beforeEach(() => {
  jest.clearAllMocks();
  api.getSeasons.mockResolvedValue([
    { id: 'senior-season', name: 'Senior Boys 2026', category: 'senior_boys' },
    { id: 'girls-season', name: 'Girls 2026', category: 'girls' }
  ]);
  api.getMatches.mockResolvedValue([
    {
      id: 'senior-match',
      season: { id: 'senior-season', category: 'senior_boys' },
      stage: 'GROUP',
      status: 'FINISHED',
      home_team: { name: 'Senior Eagles' },
      away_team: { name: 'Senior Rangers' },
      home_score: 1,
      away_score: 0,
      match_date: '2026-10-01'
    },
    {
      id: 'girls-match',
      season: { id: 'girls-season', category: 'girls' },
      stage: 'FINAL',
      status: 'FINISHED',
      home_team: { name: 'Girls United' },
      away_team: { name: 'Girls Stars' },
      home_score: 2,
      away_score: 1,
      match_date: '2026-10-02'
    }
  ]);
});

test('public results start in All Categories and filter by category', async () => {
  render(<Results />);

  expect(screen.getByLabelText('Competition category')).toHaveValue('all');
  expect(await screen.findByText('Senior Eagles', { selector: '.results-team.home' })).toBeInTheDocument();
  expect(screen.getByText('Girls United', { selector: '.results-team.home' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Senior Eagles versus Senior Rangers/ }))
    .toHaveAttribute('href', '/matches/senior-match');
  expect(screen.getByRole('link', { name: /Girls United versus Girls Stars/ }))
    .toHaveAttribute('href', '/matches/girls-match');

  fireEvent.change(screen.getByLabelText('Competition category'), {
    target: { value: 'girls' }
  });

  expect(await screen.findByText('Girls United', { selector: '.results-team.home' })).toBeInTheDocument();
  await waitFor(() => {
    expect(screen.queryByText('Senior Eagles')).not.toBeInTheDocument();
  });
  expect(screen.getAllByText('Girls').length).toBeGreaterThan(0);
});

test('match results show only live and completed outcomes', async () => {
  api.getMatches.mockResolvedValue([
    {
      id: 'finished',
      status: 'FINISHED',
      season: { id: 'senior-season', category: 'senior_boys' },
      home_team: { name: 'Finished Home' },
      away_team: { name: 'Finished Away' },
      home_score: 2,
      away_score: 1
    },
    {
      id: 'live',
      status: 'LIVE',
      season: { id: 'senior-season', category: 'senior_boys' },
      home_team: { name: 'Live Home' },
      away_team: { name: 'Live Away' }
    },
    {
      id: 'scheduled',
      status: 'SCHEDULED',
      season: { id: 'senior-season', category: 'senior_boys' },
      home_team: { name: 'Scheduled Home' },
      away_team: { name: 'Scheduled Away' }
    },
    {
      id: 'score-without-status',
      season: { id: 'senior-season', category: 'senior_boys' },
      home_team: { name: 'Score-only Home' },
      away_team: { name: 'Score-only Away' },
      home_score: 0,
      away_score: 0
    },
    {
      id: 'custom-status',
      status: 'MATCH POSTPONED PENDING THE OUTCOME OF PROTEST VERDICT',
      season: { id: 'senior-season', category: 'senior_boys' },
      stage: 'QF',
      home_team: { name: 'Umuosu' },
      away_team: { name: 'Amibo' },
      match_date: '2026-11-24',
      kickoff_time: '16:00',
      venue: 'Ubakala Mini Stadium',
      home_score: 0,
      away_score: 0
    }
  ]);

  render(<Results />);

  expect(await screen.findByText('Finished Home', { selector: '.results-team.home' }))
    .toBeInTheDocument();
  expect(screen.getByText('Live Home', { selector: '.results-team.home' }))
    .toBeInTheDocument();
  expect(screen.queryByText('Scheduled Home')).not.toBeInTheDocument();
  expect(screen.getByText('Score-only Home', { selector: '.results-team.home' }))
    .toBeInTheDocument();
  const customStatus = screen.getByText(
    'MATCH POSTPONED PENDING THE OUTCOME OF PROTEST VERDICT',
    { selector: '.results-status' }
  );
  expect(customStatus).toBeInTheDocument();
  expect(customStatus.closest('.results-match-card')).toHaveTextContent('Quarterfinals');
  expect(customStatus.closest('.results-match-card').querySelector('.results-score'))
    .not.toBeInTheDocument();
  expect(document.querySelectorAll('.results-match-card')).toHaveLength(4);
  expect(document.querySelector('.results-stage-heading')).not.toBeInTheDocument();
});

test('VOID and CANCELLED matches remain visible in results without showing scores or winners', async () => {
  api.getMatches.mockResolvedValue([
    {
      id: 'void-match',
      status: 'VOID',
      season: { id: 'senior-season', category: 'senior_boys' },
      stage: 'GROUP',
      home_team: { name: 'Void Eagles' },
      away_team: { name: 'Void Rangers' },
      home_score: 3,
      away_score: 0,
      notes: 'Decision recorded'
    },
    {
      id: 'cancelled-match',
      status: 'CANCELLED',
      season: { id: 'senior-season', category: 'senior_boys' },
      stage: 'QF',
      home_team: { name: 'Cancelled Eagles' },
      away_team: { name: 'Cancelled Rangers' },
      home_score: 2,
      away_score: 1,
      notes: 'Fixture cancelled'
    }
  ]);

  render(<Results />);

  const voidTeam = await screen.findByText('Void Eagles', {
    selector: '.results-team.home'
  });
  const voidCard = voidTeam.closest('.results-match-card');
  expect(within(voidCard).getByText('Void')).toBeInTheDocument();
  expect(within(voidCard).getByText(/declared void/i)).toBeInTheDocument();
  expect(voidCard.querySelector('.results-score')).not.toBeInTheDocument();
  expect(within(voidCard).queryByText('Winner')).not.toBeInTheDocument();

  const cancelledTeam = screen.getByText('Cancelled Eagles', {
    selector: '.results-team.home'
  });
  const cancelledCard = cancelledTeam.closest('.results-match-card');
  expect(within(cancelledCard).getByText('Cancelled')).toBeInTheDocument();
  expect(within(cancelledCard).getByText(/fixture has been cancelled/i)).toBeInTheDocument();
  expect(cancelledCard.querySelector('.results-score')).not.toBeInTheDocument();
  expect(within(cancelledCard).queryByText('Winner')).not.toBeInTheDocument();
});

test('fixtures show only unplayed matches as an ungrouped list with full schedule details', async () => {
  api.getMatches.mockResolvedValue([
    {
      id: 'scheduled',
      status: 'SCHEDULED',
      season: { id: 'senior-season', category: 'senior_boys' },
      stage: 'QUARTERFINALS',
      matchday: 3,
      match_number: 8,
      home_team: { name: 'Upcoming Eagles' },
      away_team: { name: 'Upcoming Rangers' },
      match_date: '2026-10-10',
      kickoff_time: '18:30',
      venue: 'Ubakala Main Field'
    },
    {
      id: 'pending',
      status: 'PENDING',
      season: { id: 'senior-season', category: 'senior_boys' },
      stage: 'FINAL',
      home_team: { name: 'Pending Home' },
      away_team: { name: 'Pending Away' }
    },
    {
      id: 'missing-status',
      season: { id: 'senior-season', category: 'senior_boys' },
      stage: 'GROUP',
      home_team: { name: 'Unmarked Home' },
      away_team: { name: 'Unmarked Away' }
    },
    {
      id: 'custom-postponed',
      status: 'MATCH POSTPONED PENDING THE OUTCOME OF PROTEST VERDICT',
      season: { id: 'senior-season', category: 'senior_boys' },
      stage: 'QF',
      home_team: { name: 'Umuosu' },
      away_team: { name: 'Amibo' },
      match_date: '2026-11-24',
      kickoff_time: '16:00',
      venue: 'Ubakala Mini Stadium',
      home_score: 0,
      away_score: 0
    },
    {
      id: 'finished',
      status: 'FINISHED',
      season: { id: 'senior-season', category: 'senior_boys' },
      home_team: { name: 'Finished Home' },
      away_team: { name: 'Finished Away' },
      home_score: 1,
      away_score: 0
    },
    {
      id: 'live',
      status: 'LIVE',
      season: { id: 'senior-season', category: 'senior_boys' },
      home_team: { name: 'Live Home' },
      away_team: { name: 'Live Away' }
    }
  ]);

  const { container } = render(<Fixtures />);
  const fixtureCard = await screen.findByText('Upcoming Eagles', {
    selector: '.results-team.home'
  });

  expect(within(fixtureCard.closest('.results-match-card')).getByText('Senior Boys'))
    .toBeInTheDocument();
  expect(within(fixtureCard.closest('.results-match-card')).getByText(
    'Quarterfinals',
    { selector: '.results-stage-badge' }
  ))
    .toBeInTheDocument();
  expect(screen.getByText('Matchday 3')).toBeInTheDocument();
  expect(screen.getByText('Match 8')).toBeInTheDocument();
  expect(screen.getByText('Ubakala Main Field')).toBeInTheDocument();
  expect(screen.getByText(/Oct 10, 2026.*6:30 PM/)).toBeInTheDocument();
  expect(screen.queryByText('Finished Home')).not.toBeInTheDocument();
  expect(screen.queryByText('Live Home')).not.toBeInTheDocument();
  expect(container.querySelectorAll('.results-match-card')).toHaveLength(4);
  const postponedStatus = screen.getByText(
    'MATCH POSTPONED PENDING THE OUTCOME OF PROTEST VERDICT',
    { selector: '.results-status' }
  );
  expect(postponedStatus).toBeInTheDocument();
  expect(postponedStatus.closest('.results-match-card').querySelector('.results-score'))
    .not.toBeInTheDocument();
  expect(container.querySelector('.results-stage-heading')).not.toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Fixtures filters' })).toBeInTheDocument();
});

test('public Fixtures show Schedule Pending without outdated date or venue', async () => {
  api.getMatches.mockResolvedValue([{
    id: 'pending-schedule',
    status: 'SCHEDULE_PENDING',
    season: { id: 'senior-season', category: 'senior_boys' },
    stage: 'GROUP',
    home_team: { name: 'Pending Eagles' },
    away_team: { name: 'Pending Rangers' },
    match_date: '2026-10-12',
    kickoff_time: '18:30',
    venue: 'Old Ground'
  }]);

  render(<Fixtures />);
  const homeTeam = await screen.findByText('Pending Eagles', {
    selector: '.results-team.home'
  });
  const fixtureCard = homeTeam.closest('.results-match-card');
  expect(within(fixtureCard).getByText('SCHEDULE PENDING')).toBeInTheDocument();
  expect(within(fixtureCard).queryByText(/Oct 12, 2026/)).not.toBeInTheDocument();
  expect(within(fixtureCard).queryByText('Old Ground')).not.toBeInTheDocument();
  expect(within(fixtureCard).getByText('Venue to be confirmed')).toBeInTheDocument();
});

test('public Fixtures show persisted schedule details returned by the API', async () => {
  api.getMatches.mockResolvedValue([{
    id: 'updated-schedule',
    status: 'SCHEDULED',
    season: { id: 'senior-season', category: 'senior_boys' },
    home_team: { name: 'Schedule Eagles' },
    away_team: { name: 'Schedule Rangers' },
    match_date: '2026-10-12',
    kickoff_time: '18:30',
    venue: 'New Ground'
  }]);

  render(<Fixtures />);
  const homeTeam = await screen.findByText('Schedule Eagles', {
    selector: '.results-team.home'
  });
  const fixtureCard = homeTeam.closest('.results-match-card');
  expect(within(fixtureCard).getByText(/Oct 12, 2026.*6:30 PM/)).toBeInTheDocument();
  expect(within(fixtureCard).getByText('New Ground')).toBeInTheDocument();
});

test('VOID and CANCELLED matches are excluded from fixtures', async () => {
  api.getMatches.mockResolvedValue([
    {
      id: 'void-match',
      status: 'VOID',
      season: { id: 'senior-season', category: 'senior_boys' },
      home_team: { name: 'Void Eagles' },
      away_team: { name: 'Void Rangers' },
      home_score: 3,
      away_score: 0
    },
    {
      id: 'cancelled-match',
      status: 'CANCELLED',
      season: { id: 'senior-season', category: 'senior_boys' },
      home_team: { name: 'Cancelled Eagles' },
      away_team: { name: 'Cancelled Rangers' },
      home_score: 2,
      away_score: 1
    }
  ]);

  const { container } = render(<Fixtures />);

  expect(await screen.findByText('No upcoming fixtures available')).toBeInTheDocument();
  expect(screen.queryByText('Void Eagles')).not.toBeInTheDocument();
  expect(screen.queryByText('Cancelled Eagles')).not.toBeInTheDocument();
  expect(container.querySelectorAll('.results-match-card')).toHaveLength(0);
});

test('public results display awarded score, reason, and selected winner', async () => {
  api.getSeasons.mockResolvedValue([
    { id: 'awarded-season', name: 'Senior Boys 2026', category: 'senior_boys' }
  ]);
  api.getMatches.mockResolvedValue([
    {
      id: 'walkover-match',
      season: { id: 'awarded-season', category: 'senior_boys' },
      status: 'AWARDED',
      home_team_id: 'team-home',
      away_team_id: 'team-away',
      home_team: { id: 'team-home', name: 'Senior Eagles' },
      away_team: { id: 'team-away', name: 'Senior Rangers' },
      home_score: 0,
      away_score: 3,
      awarded_winner_team_id: 'team-away',
      result_type: 'WALKOVER',
      award_reason: 'WALKOVER'
    }
  ]);

  render(<Results />);

  const awardedMessage = await screen.findByText('Match awarded.');
  const matchCard = awardedMessage.closest('.results-match-card');

  expect(within(matchCard).getByText('Awarded')).toBeInTheDocument();
  expect(matchCard.querySelector('.results-score')).toHaveTextContent('0:3');
  expect(within(matchCard).getByText(/WALKOVER Awarded to: Senior Rangers/)).toBeInTheDocument();
});

test('public knockout results show penalties and mark the penalty winner', async () => {
  api.getMatches.mockResolvedValue([
    {
      id: 'penalty-final',
      season: { id: 'senior-season', category: 'senior_boys' },
      stage: 'FINAL',
      status: 'FINISHED',
      home_team_id: 'team-home',
      away_team_id: 'team-away',
      home_team: { id: 'team-home', name: 'Senior Eagles' },
      away_team: { id: 'team-away', name: 'Senior Rangers' },
      home_score: 1,
      away_score: 1,
      home_penalties: 4,
      away_penalties: 3,
      home_yellow_cards: 2,
      away_yellow_cards: 1,
      match_date: '2026-10-02'
    }
  ]);

  render(<Results />);

  const resultCard = await screen.findByText('Senior Eagles', {
    selector: '.results-team.home'
  });
  expect(resultCard.closest('.results-match-card').querySelector('.results-penalties'))
    .toHaveTextContent('Penalties: 4 - 3');

  const matchCard = resultCard.closest('.results-match-card');
  expect(matchCard.querySelector('.results-team.home')).toHaveClass('winner');
  expect(matchCard.querySelector('.results-team.away')).not.toHaveClass('winner');
  expect(within(matchCard).getByLabelText('Yellow cards: Senior Eagles 2, Senior Rangers 1'))
    .toBeInTheDocument();
  expect(within(matchCard).getAllByLabelText('Yellow card')).toHaveLength(2);
  expect(within(matchCard).getByText('Final', { selector: '.results-stage-badge' }))
    .toBeInTheDocument();
});

test.each([
  {
    name: 'one yellow card',
    home_yellow_cards: 1,
    away_yellow_cards: 0,
    home_red_cards: 0,
    away_red_cards: 0,
    yellowCount: 2,
    redCount: 0
  },
  {
    name: 'one red card without a yellow card',
    home_yellow_cards: 0,
    away_yellow_cards: 0,
    home_red_cards: 1,
    away_red_cards: 0,
    yellowCount: 0,
    redCount: 2
  },
  {
    name: 'both card types for both teams',
    home_yellow_cards: 2,
    away_yellow_cards: 1,
    home_red_cards: 1,
    away_red_cards: 2,
    yellowCount: 2,
    redCount: 2
  },
  {
    name: 'multiple yellow and red card events',
    home_yellow_cards: 4,
    away_yellow_cards: 3,
    home_red_cards: 2,
    away_red_cards: 1,
    yellowCount: 2,
    redCount: 2
  }
])('displays separate team card counts for $name', async cardCounts => {
  api.getMatches.mockResolvedValue([{
    id: 'card-match',
    season: { id: 'senior-season', category: 'senior_boys' },
    stage: 'GROUP',
    status: 'FINISHED',
    home_team_id: 'team-home',
    away_team_id: 'team-away',
    home_team: { id: 'team-home', name: 'Senior Eagles' },
    away_team: { id: 'team-away', name: 'Senior Rangers' },
    home_score: 1,
    away_score: 0,
    ...cardCounts
  }]);

  render(<Results />);
  const matchCard = (await screen.findByText('Senior Eagles', {
    selector: '.results-team.home'
  })).closest('.results-match-card');

  expect(matchCard.querySelectorAll('.results-yellow-card-icon'))
    .toHaveLength(cardCounts.yellowCount);
  expect(matchCard.querySelectorAll('.results-red-card-icon'))
    .toHaveLength(cardCounts.redCount);
  if (cardCounts.yellowCount) {
    expect(within(matchCard).getByLabelText(
      `Yellow cards: Senior Eagles ${cardCounts.home_yellow_cards}, Senior Rangers ${cardCounts.away_yellow_cards}`
    )).toBeInTheDocument();
  }
  if (cardCounts.redCount) {
    expect(within(matchCard).getByLabelText(
      `Red cards: Senior Eagles ${cardCounts.home_red_cards}, Senior Rangers ${cardCounts.away_red_cards}`
    )).toBeInTheDocument();
  }
  expect(matchCard.textContent).not.toMatch(/player name/i);
});

test('does not render a card section or zero counts when no card events are recorded', async () => {
  api.getMatches.mockResolvedValue([{
    id: 'no-card-match',
    season: { id: 'senior-season', category: 'senior_boys' },
    stage: 'GROUP',
    status: 'FINISHED',
    home_team: { name: 'Senior Eagles' },
    away_team: { name: 'Senior Rangers' },
    home_score: 1,
    away_score: 0,
    home_yellow_cards: 0,
    away_yellow_cards: 0,
    home_red_cards: 0,
    away_red_cards: 0
  }]);

  render(<Results />);
  const homeTeam = await screen.findByText('Senior Eagles', {
    selector: '.results-team.home'
  });
  const matchCard = homeTeam.closest('.results-match-card');
  expect(matchCard.querySelector('.results-card-discipline')).not.toBeInTheDocument();
  expect(matchCard.querySelector('.results-yellow-card-icon')).not.toBeInTheDocument();
  expect(matchCard.querySelector('.results-red-card-icon')).not.toBeInTheDocument();
});

test('public results can be filtered by kickoff date without another API request', async () => {
  render(<Results />);
  await screen.findByText('Senior Eagles', { selector: '.results-team.home' });

  fireEvent.change(screen.getByLabelText('Competition category'), {
    target: { value: 'all' }
  });
  fireEvent.change(screen.getByLabelText('From date'), {
    target: { value: '2026-10-02' }
  });

  expect(await screen.findByText('Girls United', { selector: '.results-team.home' })).toBeInTheDocument();
  expect(screen.queryByText('Senior Eagles', { selector: '.results-team.home' })).not.toBeInTheDocument();
  expect(api.getMatches).toHaveBeenCalledTimes(1);
});

test('public results paginate the already-loaded match list on the client', async () => {
  api.getMatches.mockResolvedValue(Array.from({ length: 13 }, (_, index) => ({
    id: `match-${index + 1}`,
    season: { id: 'senior-season', category: 'senior_boys' },
    stage: 'GROUP',
    status: 'FINISHED',
    home_team: { name: `Home ${index + 1}` },
    away_team: { name: `Away ${index + 1}` },
    home_score: 1,
    away_score: 0,
    match_date: `2026-10-${String(index + 1).padStart(2, '0')}`
  })));

  render(<Results />);

  await screen.findByText('Home 13', { selector: '.results-team.home' });
  expect(document.querySelectorAll('.results-match-card')).toHaveLength(12);
  expect(screen.getByText(/Page 1 of 2/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Next' }));

  expect(await screen.findByText('Home 1', { selector: '.results-team.home' })).toBeInTheDocument();
  expect(document.querySelectorAll('.results-match-card')).toHaveLength(1);
  expect(api.getMatches).toHaveBeenCalledTimes(1);
});
