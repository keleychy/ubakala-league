import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { api, isAppsScriptReadApiEnabled } from '../api/api';
import Home from './Home';
import { getLagosDateKey, shiftDateKey } from '../utils/competition';

jest.mock('../api/api', () => ({
  api: {
    getTeams: jest.fn(),
    getMatches: jest.fn(),
    getSeasons: jest.fn(),
    recordHomepageSupportClick: jest.fn()
  },
  isAppsScriptReadApiEnabled: jest.fn()
}));

beforeEach(() => {
  jest.clearAllMocks();
  api.getTeams.mockResolvedValue([]);
  api.getSeasons.mockResolvedValue([]);
  api.recordHomepageSupportClick.mockResolvedValue({ click_count: 1 });
  isAppsScriptReadApiEnabled.mockReturnValue(true);
});

function renderHomeWithStatus(status) {
  api.getMatches.mockResolvedValue([{
    id: 'match-1',
    season_id: 'season-1',
    season: { id: 'season-1', name: 'Intermediate 2026', category: 'intermediate' },
    stage: 'GROUP',
    status,
    home_team: { id: 'uturu', name: 'Uturu' },
    away_team: { id: 'amuzu', name: 'Amuzu' },
    home_score: 3,
    away_score: 0,
    match_date: getLagosDateKey()
  }]);

  return render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  );
}

test('homepage marks an awarded match as completed while preserving its status', async () => {
  renderHomeWithStatus('AWARDED');

  const card = await screen.findByRole('button', {
    name: /Uturu versus Amuzu/
  });
  expect(card).toHaveTextContent('Awarded');
  expect(card).toHaveTextContent('Match Complete');
  expect(card).not.toHaveTextContent('Full Time');
});

test('homepage keeps the full-time label for normally finished matches', async () => {
  renderHomeWithStatus('FINISHED');

  const card = await screen.findByRole('button', {
    name: /Uturu versus Amuzu/
  });
  expect(card).toHaveTextContent('Full Time');
  expect(card).not.toHaveTextContent('Match Complete');
});

test('homepage shows the next three future fixtures in date and kickoff order when today and tomorrow are empty', async () => {
  const today = getLagosDateKey();
  const matches = [
    {
      id: 'later-match',
      match_date: shiftDateKey(today, 5),
      kickoff_time: '10:00',
      status: 'SCHEDULED',
      home_team: { id: 'later-home', name: 'Later Home' },
      away_team: { id: 'later-away', name: 'Later Away' }
    },
    {
      id: 'second-match',
      match_date: shiftDateKey(today, 3),
      kickoff_time: '12:00',
      status: 'SCHEDULED',
      home_team: { id: 'second-home', name: 'Second Home' },
      away_team: { id: 'second-away', name: 'Second Away' }
    },
    {
      id: 'first-late-match',
      match_date: shiftDateKey(today, 3),
      kickoff_time: '11:00',
      status: 'SCHEDULED',
      home_team: { id: 'first-late-home', name: 'First Late Home' },
      away_team: { id: 'first-late-away', name: 'First Late Away' }
    },
    {
      id: 'first-match',
      match_date: shiftDateKey(today, 3),
      kickoff_time: '09:00',
      status: 'SCHEDULED',
      home_team: { id: 'first-home', name: 'First Home' },
      away_team: { id: 'first-away', name: 'First Away' }
    }
  ];
  api.getMatches.mockResolvedValue(matches);

  const { container } = render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  );

  expect(await screen.findByRole('heading', { name: 'Upcoming Matches' }))
    .toBeInTheDocument();
  const matchCards = Array.from(container.querySelectorAll('.home-match-card'));
  expect(matchCards).toHaveLength(3);
  expect(matchCards.map(card => card.getAttribute('aria-label'))).toEqual([
    expect.stringContaining('First Home versus First Away'),
    expect.stringContaining('First Late Home versus First Late Away'),
    expect.stringContaining('Second Home versus Second Away')
  ]);
});

test('homepage provides direct links to Predictions and Rules & Regulations', async () => {
  renderHomeWithStatus('FINISHED');

  expect(screen.getByRole('heading', { name: 'OUR SPONSORS' }))
    .toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Meet all our sponsors' }))
    .toHaveAttribute('href', '/sponsors');
  expect(await screen.findByRole('link', { name: 'Predictions' }))
    .toHaveAttribute('href', '/predictions');
  const supportNavLink = screen.getByRole('link', { name: 'Support' });
  expect(supportNavLink).toHaveAttribute('href', '/support');
  expect(screen.getByRole('link', { name: 'Rules & Regulations' }))
    .toHaveAttribute('href', '/rules-regulations');
});

test('homepage provides direct links to Match Results and Upcoming Fixtures', async () => {
  renderHomeWithStatus('FINISHED');

  const homeNavigation = screen.getByRole('navigation', { name: 'Main navigation' });
  expect(screen.getByRole('link', { name: 'Match Results' }))
    .toHaveAttribute('href', '/results');
  expect(within(homeNavigation).getByRole('link', { name: 'Upcoming Fixtures' }))
    .toHaveAttribute('href', '/fixtures');
  expect(screen.getByRole('link', { name: 'All fixtures' }))
    .toHaveAttribute('href', '/fixtures');
});

test('homepage tells visitors that participating team cards open profiles', () => {
  renderHomeWithStatus('FINISHED');

  expect(screen.getByText(
    'Select a team to view its profile, fixtures and results.'
  )).toBeInTheDocument();
});

test('homepage shows a discreet link to the Support page', async () => {
  renderHomeWithStatus('FINISHED');

  expect(await screen.findByRole('heading', {
    name: 'Help preserve the Ubakala Unity Cup archive'
  })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Support this website' }))
    .toHaveAttribute('href', '/support');
});

test('homepage team cards link to public team profiles', async () => {
  api.getTeams.mockResolvedValue([{
    id: 'team-1',
    name: 'Avodim United',
    logo: 'https://example.com/avodim.png'
  }]);

  renderHomeWithStatus('FINISHED');

  const teamProfileLink = await screen.findByRole('link', {
    name: 'View Avodim United team profile'
  });
  expect(teamProfileLink).toHaveAttribute('href', '/teams/team-1');
  expect(teamProfileLink.querySelector('img')).toHaveAttribute(
    'src',
    'https://example.com/avodim.png'
  );
});

test('homepage Support link records a click without blocking navigation', async () => {
  renderHomeWithStatus('FINISHED');
  const supportLink = await screen.findByRole('link', { name: 'Support this website' });

  fireEvent.click(supportLink);

  expect(api.recordHomepageSupportClick).toHaveBeenCalledTimes(1);
});

test('homepage highlights Predictions as new during its one-week announcement', () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-12T13:18:19.960+01:00'));
  const { unmount } = renderHomeWithStatus('FINISHED');

  const predictionsLink = screen.getByRole('link', { name: 'Predictions' });
  expect(predictionsLink.querySelector('.new-feature-badge')).toHaveTextContent('NEW');

  unmount();
  jest.useRealTimers();
});

test('homepage highlights Support as new during its two-week announcement', () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-23T08:55:25.000+01:00'));
  const { unmount } = renderHomeWithStatus('FINISHED');

  const supportLink = screen.getByRole('link', { name: 'Support' });
  expect(supportLink.querySelector('.new-feature-badge')).toHaveTextContent('NEW');

  unmount();
  jest.useRealTimers();
});

test('homepage gives confirmed scheduled cup finals restrained emphasis', async () => {
  const today = getLagosDateKey();
  api.getSeasons.mockImplementation(category => Promise.resolve([{
    id: `season-${category}`,
    name: `${category} 2026`,
    active: true
  }]));
  api.getMatches.mockResolvedValue([{
    id: 'final-1',
    season_id: 'season-senior_boys',
    category: 'senior_boys',
    stage: 'FINAL',
    status: 'SCHEDULED',
    home_team: { id: 'home', name: 'Home United' },
    away_team: { id: 'away', name: 'Away United' },
    match_date: shiftDateKey(today, 3),
    kickoff_time: '15:00'
  }]);

  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  );

  const finalsNotice = await screen.findByRole('region', {
    name: 'Competition progress'
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Show Senior Boys' }));
  expect(finalsNotice).toHaveTextContent('Senior Boys');
  expect(within(finalsNotice).getByRole('link', { name: 'Home United' }))
    .toHaveAttribute('href', '/teams/home');
  expect(within(finalsNotice).getByRole('link', { name: 'Away United' }))
    .toHaveAttribute('href', '/teams/away');
  expect(within(finalsNotice).getByRole('link', { name: /Match details/ }))
    .toHaveAttribute('href', '/results?matchId=final-1');
  expect(await screen.findByRole('button', {
    name: /Home United versus Away United.*Confirmed cup final/
  })).toHaveClass('home-match-card--final');
  expect(api.getMatches).toHaveBeenCalledTimes(5);
});

test('homepage shows the official champion when a final is completed', async () => {
  const completedFinal = {
    id: 'final-senior',
    season_id: 'season-senior_boys',
    stage: 'FINAL',
    status: 'FINISHED',
    home_team_id: 'team-champion',
    home_team: { id: 'team-champion', name: 'Avodim United' },
    away_team_id: 'team-runner-up',
    away_team: { id: 'team-runner-up', name: 'Amuzi United' },
    home_score: 2,
    away_score: 1
  };
  api.getSeasons.mockImplementation(category => Promise.resolve([{
    id: `season-${category}`,
    name: `${category} 2026`,
    active: true
  }]));
  api.getMatches.mockImplementation(parameters => Promise.resolve(
    !parameters?.season || parameters.season === completedFinal.season_id
      ? [completedFinal]
      : []
  ));

  const { unmount } = render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  );

  const finalsNotice = await screen.findByRole('region', {
    name: 'Competition progress'
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Show Senior Boys' }));
  await within(finalsNotice).findByText('CHAMPIONS');
  expect(finalsNotice).toHaveTextContent('Avodim United');
  expect(finalsNotice).toHaveTextContent('Amuzi United');
  expect(finalsNotice).toHaveTextContent('2 - 1');

  unmount();
  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  );
  const reloadedCarousel = await screen.findByRole('region', {
    name: 'Competition progress'
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Show Senior Boys' }));
  expect(await within(reloadedCarousel).findByText('CHAMPIONS')).toBeInTheDocument();
  expect(reloadedCarousel).toHaveTextContent('Avodim United');
});

test('homepage shows the exact default race message for unresolved finalists', async () => {
  api.getMatches.mockResolvedValue([{
    id: 'final-placeholder',
    season_id: 'season-senior_boys',
    category: 'senior_boys',
    stage: 'FINAL',
    status: 'SCHEDULED',
    match_date: '2027-01-01',
    home_team: { id: null, name: 'Winner 26' },
    away_team: { id: null, name: 'Winner 27' }
  }]);
  api.getSeasons.mockImplementation(category => Promise.resolve([{
    id: `season-${category}`,
    name: `${category} 2026`,
    active: true
  }]));

  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  );

  const finalsNotice = await screen.findByRole('region', {
    name: 'Competition progress'
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Show Senior Boys' }));
  expect(finalsNotice).toHaveTextContent('ROAD TO THE FINALS');
  expect(within(finalsNotice).getByRole('heading', {
    name: 'Senior Boys'
  })).toBeInTheDocument();
  expect(finalsNotice).toHaveTextContent('The race for the title continues.');
  expect(finalsNotice).toHaveTextContent('Finalists to be confirmed.');
  expect(finalsNotice).not.toHaveTextContent('Winner 26');
  expect(finalsNotice).not.toHaveTextContent('Winner 27');
  expect(finalsNotice).not.toHaveTextContent('Jan');
});

test('homepage updates only the relevant category when official finalist data changes', async () => {
  const unresolvedFinal = {
    id: 'final-senior',
    season_id: 'season-senior_boys',
    category: 'senior_boys',
    stage: 'FINAL',
    status: 'SCHEDULED',
    home_team_id: 'team-home',
    home_team: { id: 'team-home', name: 'Home United' },
    away_team_id: null,
    away_team: { id: null, name: 'Winner 27' }
  };
  api.getSeasons.mockImplementation(category => Promise.resolve([{
    id: `season-${category}`,
    name: `${category} 2026`,
    active: true
  }]));
  api.getMatches.mockResolvedValue([unresolvedFinal]);

  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  );

  const carousel = await screen.findByRole('region', {
    name: 'Competition progress'
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Show Senior Boys' }));
  expect(carousel).toHaveTextContent('Finalists to be confirmed.');

  const confirmedFinal = {
    ...unresolvedFinal,
    away_team_id: 'team-away',
    away_team: { id: 'team-away', name: 'Away United' }
  };
  act(() => {
    window.dispatchEvent(new CustomEvent('match-updated', { detail: confirmedFinal }));
  });

  expect(await within(carousel).findByText('THE GRAND FINAL')).toBeInTheDocument();
  expect(carousel).toHaveTextContent('Home United');
  expect(carousel).toHaveTextContent('Away United');
  expect(api.getMatches).toHaveBeenCalledTimes(5);
});

test('homepage displays the professional Christmas banner during the Christmas window', () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-27T12:00:00+01:00'));

  const { container, unmount } = render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  );

  const banner = container.querySelector('.home-seasonal-message');
  expect(banner).toHaveClass('home-seasonal-message--christmas');
  expect(banner).toHaveTextContent('Merry Christmas, Ubakala');
  expect(banner.querySelectorAll('.home-festive-lights i')).toHaveLength(5);

  unmount();
  jest.useRealTimers();
});

test('homepage shows each category as a separate carousel slide after all finals', async () => {
  const finalMatches = ['senior_boys', 'girls', 'junior_boys', 'intermediate'].map(category => ({
    id: `final-${category}`,
    season_id: `season-${category}`,
    stage: 'FINAL',
    status: 'FINISHED',
    home_team_id: `winner-${category}`,
    home_team: { id: `winner-${category}`, name: `Champion ${category}` },
    away_team_id: `runner-${category}`,
    away_team: { id: `runner-${category}`, name: `Runner ${category}` },
    home_score: 2,
    away_score: 1
  }));
  api.getSeasons.mockImplementation(category => Promise.resolve([{
    id: `season-${category}`,
    name: `${category} 2026`,
    active: true
  }]));
  api.getMatches.mockImplementation(parameters => {
    return Promise.resolve(parameters?.season
      ? finalMatches.filter(match => match.season_id === parameters.season)
      : finalMatches);
  });

  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  );

  const championsNotice = await screen.findByRole('region', {
    name: 'Competition progress'
  });
  await within(championsNotice).findByText('CHAMPIONS');
  expect(championsNotice).toHaveTextContent('CHAMPIONS');
  expect(championsNotice).toHaveTextContent('Champion junior_boys');
  expect(within(championsNotice).getAllByRole('button', {
    name: /^Show /
  })).toHaveLength(4);
  expect(screen.getAllByRole('region', { name: 'Competition progress' })).toHaveLength(1);
  expect(api.getSeasons).toHaveBeenCalledTimes(4);
  expect(api.getMatches).toHaveBeenCalledTimes(5);
});
