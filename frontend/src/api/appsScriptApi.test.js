import { createAppsScriptApi } from './appsScriptApi';

function response(data, success = true) {
  return {
    ok: true,
    json: async () => success
      ? { success: true, data }
      : { success: false, error: data }
  };
}

describe('Apps Script read API', () => {
  const endpoint = 'https://script.google.com/macros/s/test/exec';

  test('unwraps success envelopes and preserves IDs as strings', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response([
      {
        id: 123,
        name: 'Avodim',
        short_name: '',
        logo: '',
        archived: 'FALSE',
        profile_description: 'A community team',
        profile_history: '',
        home_community: 'Ubakala'
      }
    ]));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await expect(client.getTeams()).resolves.toEqual([
      {
        id: '123',
        name: 'Avodim',
        short_name: null,
        logo: null,
        archived: false,
        profile_description: 'A community team',
        profile_history: null,
        home_community: 'Ubakala'
      }
    ]);

    expect(new URL(fetchImpl.mock.calls[0][0]).searchParams.get('action')).toBe('teams');
  });

  test('deduplicates concurrent identical requests but does not cache completed responses', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response([
      { id: 'TEAM-1', name: 'Avodim', archived: false }
    ]));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    const [first, second] = await Promise.all([
      client.getTeams(),
      client.getTeams()
    ]);

    expect(first).toEqual(second);
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    await client.getTeams();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  test('passes category and season filters using the sheet API query names', async () => {
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(response([]))
      .mockResolvedValueOnce(response([]));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await client.getSeasons('INTERMEDIATE');
    await client.getMatches({ season: 'UFC26-INTERMEDIATE' });

    const seasonsUrl = new URL(fetchImpl.mock.calls[0][0]);
    const matchesUrl = new URL(fetchImpl.mock.calls[1][0]);
    expect(seasonsUrl.searchParams.get('action')).toBe('seasons');
    expect(seasonsUrl.searchParams.get('category')).toBe('intermediate');
    expect(matchesUrl.searchParams.get('action')).toBe('matches');
    expect(matchesUrl.searchParams.get('season_id')).toBe('UFC26-INTERMEDIATE');
  });

  test('loads scoped active disqualification decisions and rejects malformed rows', async () => {
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(response([{
        decision_id: 'decision-1',
        team_id: 'TEAM-1',
        season_id: 'season-girls',
        category: 'girls',
        effective_date: '2026-04-04'
      }]))
      .mockResolvedValueOnce(response([{ team_id: '' }]));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await expect(client.getActiveTeamDisqualifications({
      season_id: 'season-girls',
      category: 'girls'
    })).resolves.toMatchObject([{ team_id: 'TEAM-1', season_id: 'season-girls' }]);
    const requestUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(requestUrl.searchParams.get('action')).toBe('disqualifications.active');
    expect(requestUrl.searchParams.get('season_id')).toBe('season-girls');
    expect(requestUrl.searchParams.get('category')).toBe('girls');
    await expect(client.getActiveTeamDisqualifications())
      .rejects.toThrow(/invalid shape/i);
  });

  test('requests team profile schema with the existing teams read and normalizes its status', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response({
      teams: [{
        id: 'TEAM-1',
        name: 'Avodim',
        logo: '',
        archived: false
      }],
      profile_schema: {
        missing: ['profile_history'],
        duplicates: ['home_community']
      }
    }));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await expect(client.getTeams({ includeProfileSchema: true })).resolves.toMatchObject([
      {
        id: 'TEAM-1',
        team_profile_schema: {
          missing: ['profile_history'],
          duplicates: ['home_community']
        }
      }
    ]);
    expect(new URL(fetchImpl.mock.calls[0][0]).searchParams.get('profile_schema')).toBe('1');
  });

  test('filters categories locally when the API returns every season', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response([
      { id: 'season-1', name: 'Junior', category: 'junior_boys' },
      { id: 'season-2', name: 'Senior', category: 'senior_boys' }
    ]));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await expect(client.getSeasons('senior_boys')).resolves.toMatchObject([
      { id: 'season-2', category: 'senior_boys' }
    ]);
  });

  test('joins groups, team assignments and teams using supported API actions', async () => {
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(response([
        { id: 'group-a', season_id: 'season-1', name: 'A' },
        { id: 'group-b', season_id: 'season-2', name: 'B' }
      ]))
      .mockResolvedValueOnce(response([
        { id: 'assignment-1', season_id: 'season-1', group_id: 'group-a', team_id: 'TEAM-1' },
        { id: 'assignment-2', season_id: 'season-2', group_id: 'group-b', team_id: 'TEAM-1' }
      ]))
      .mockResolvedValueOnce(response([
        { id: 'TEAM-1', name: 'Avodim', short_name: 'Avodim', logo: '', archived: 'FALSE' }
      ]));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await expect(client.getGroupsWithTeams('season-1')).resolves.toEqual([{
      group: { id: 'group-a', season_id: 'season-1', name: 'A' },
      teams: [{
        id: 'TEAM-1',
        name: 'Avodim',
        short_name: 'Avodim',
        logo: null,
        archived: false,
        profile_description: null,
        profile_history: null,
        home_community: null
      }]
    }]);
    await client.getGroupsWithTeams('season-1');
    const actions = fetchImpl.mock.calls.map(([url]) => new URL(url).searchParams.get('action'));
    expect(actions).toEqual(['groups', 'teamgroups', 'teams']);
  });

  test('invalidates cached group membership and fetches updated teams on the next read', async () => {
    let updated = false;
    const fetchImpl = jest.fn(async requestUrl => {
      const action = new URL(requestUrl).searchParams.get('action');
      if (action === 'groups') {
        return response([
          { id: 'group-a', season_id: 'season-1', name: 'A' },
          { id: 'group-b', season_id: 'season-1', name: 'B' }
        ]);
      }
      if (action === 'teamgroups') {
        return response(updated
          ? [{ id: 'assignment-1', season_id: 'season-1', group_id: 'group-b', team_id: 'TEAM-1' }]
          : [{ id: 'assignment-1', season_id: 'season-1', group_id: 'group-a', team_id: 'TEAM-1' }]);
      }
      return response([
        { id: 'TEAM-1', name: 'Avodim', short_name: 'Avodim', logo: '', archived: false }
      ]);
    });
    const client = createAppsScriptApi(endpoint, fetchImpl);

    const firstRead = await client.getGroupsWithTeams('season-1');
    expect(firstRead[0].teams).toHaveLength(1);
    expect(firstRead[1].teams).toHaveLength(0);
    await client.getGroupsWithTeams('season-1');
    expect(fetchImpl).toHaveBeenCalledTimes(3);

    updated = true;
    client.invalidateGroupsWithTeamsCache();

    const refreshedRead = await client.getGroupsWithTeams('season-1');
    expect(refreshedRead[0].teams).toHaveLength(0);
    expect(refreshedRead[1].teams).toHaveLength(1);
    expect(fetchImpl).toHaveBeenCalledTimes(6);
  });

  test('an older failed read cannot remove a newer request after invalidation', async () => {
    let rejectOldGroupsRequest;
    let groupsRequestCount = 0;
    const fetchImpl = jest.fn(requestUrl => {
      const action = new URL(requestUrl).searchParams.get('action');
      if (action === 'groups') {
        groupsRequestCount += 1;
        if (groupsRequestCount === 1) {
          return new Promise((resolve, reject) => {
            rejectOldGroupsRequest = reject;
          });
        }
        return Promise.resolve(response([
          { id: 'group-a', season_id: 'season-1', name: 'A' }
        ]));
      }
      if (action === 'teamgroups') {
        return Promise.resolve(response([
          { id: 'assignment-1', season_id: 'season-1', group_id: 'group-a', team_id: 'TEAM-1' }
        ]));
      }
      return Promise.resolve(response([
        { id: 'TEAM-1', name: 'Avodim', short_name: 'Avodim', logo: '', archived: false }
      ]));
    });
    const client = createAppsScriptApi(endpoint, fetchImpl);

    const oldRead = client.getGroupsWithTeams('season-1');
    client.invalidateGroupsWithTeamsCache();
    await expect(client.getGroupsWithTeams('season-1')).resolves.toMatchObject([
      { group: { id: 'group-a' }, teams: [{ id: 'TEAM-1' }] }
    ]);

    rejectOldGroupsRequest(new Error('old request failed'));
    await expect(oldRead).rejects.toThrow('old request failed');

    await expect(client.getGroupsWithTeams('season-1')).resolves.toMatchObject([
      { group: { id: 'group-a' }, teams: [{ id: 'TEAM-1' }] }
    ]);
    expect(groupsRequestCount).toBe(2);
    expect(fetchImpl).toHaveBeenCalledTimes(6);
  });

  test('a failed group read is removed so a later read can retry', async () => {
    let groupsRequestCount = 0;
    const fetchImpl = jest.fn(requestUrl => {
      const action = new URL(requestUrl).searchParams.get('action');
      if (action === 'groups') {
        groupsRequestCount += 1;
        if (groupsRequestCount === 1) {
          return Promise.reject(new Error('temporary group read failure'));
        }
        return Promise.resolve(response([
          { id: 'group-a', season_id: 'season-1', name: 'A' }
        ]));
      }
      return Promise.resolve(response([]));
    });
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await expect(client.getGroupsWithTeams('season-1'))
      .rejects.toThrow('temporary group read failure');
    await expect(client.getGroupsWithTeams('season-1')).resolves.toEqual([
      { group: { id: 'group-a', season_id: 'season-1', name: 'A' }, teams: [] }
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(6);
  });

  test('normalizes match types without inferring played status', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response([{
      id: 'UFC26-SENIOR-M030',
      season_id: 'UFC26-SENIOR',
      season: { id: 'UFC26-SENIOR', name: 'Senior Boys 2026', category: 'senior_boys' },
      group_id: '',
      group: null,
      match_number: '30',
      stage: 'FINAL',
      match_date: '2026-12-20',
      kickoff_time: '16:00',
      kickoff_at: '2026-12-20T16:00:00+01:00',
      home_team_id: 'TEAM-1',
      away_team_id: '',
      home_team_name: 'Avodim',
      away_team_name: 'Winner 27',
      home_team: { id: 'TEAM-1', name: 'Avodim' },
      away_team: { id: null, name: 'Winner 27' },
      home_score: '2',
      away_score: '',
      home_penalties: '5',
      away_penalties: '',
      status: 'pending',
      current_period: 'first_half',
      is_played: true
    }]));
    const client = createAppsScriptApi(endpoint, fetchImpl);
    const [match] = await client.getMatches({ season_id: 'UFC26-SENIOR' });

    expect(match.id).toBe('UFC26-SENIOR-M030');
    expect(match.match_number).toBe(30);
    expect(match.matchday).toBe(30);
    expect(match.season.category).toBe('senior_boys');
    expect(match.stage).toBe('FINAL');
    expect(match.match_date).toBe('2026-12-20');
    expect(match.kickoff_time).toBe('16:00');
    expect(match.home_score).toBe(2);
    expect(match.away_score).toBeNull();
    expect(match.penalty_home).toBe(5);
    expect(match.penalty_away).toBeNull();
    expect(match.home_team.id).toBe('TEAM-1');
    expect(match.away_team).toEqual({ id: null, name: 'Winner 27' });
    expect(match.status).toBe('PENDING');
    expect(match.current_period).toBe('FIRST_HALF');
    expect(match).not.toHaveProperty('is_played');
  });

  test('filters matches locally when the API returns all seasons', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response([
      { id: 'match-1', season_id: 'season-1', match_number: '1' },
      { id: 'match-2', season_id: 'season-2', match_number: '1' }
    ]));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await expect(client.getMatches({ season: 'season-2' })).resolves.toMatchObject([
      { id: 'match-2', season_id: 'season-2' }
    ]);
  });

  test('returns only published news items and keeps created timestamps distinct', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response([
      {
        id: 12,
        title: 'Published',
        content: '<p>Update</p>',
        image_url: '',
        inline_images: '[{"url":"https://example.com/photo.jpg","caption":"Match action","after_paragraph":1}]',
        published: 'TRUE',
        created_at: '2026-10-20 10:00',
        updated_at: ''
      },
      {
        id: 13,
        title: 'Draft',
        content: 'Not public',
        published: 'FALSE',
        created_at: '',
        updated_at: ''
      }
    ]));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await expect(client.getNews()).resolves.toEqual([
      {
        id: '12',
        title: 'Published',
        subtitle: null,
        content: '<p>Update</p>',
        author: null,
        image_url: null,
        inline_images: [{
          url: 'https://example.com/photo.jpg',
          caption: 'Match action',
          after_paragraph: 1
        }],
        published: true,
        views: 0,
        created_at: '2026-10-20 10:00',
        published_at: '2026-10-20 10:00',
        updated_at: null
      }
    ]);
    expect(new URL(fetchImpl.mock.calls[0][0]).searchParams.get('action')).toBe('news');
  });

  test('requests a single published news record by string ID', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response({
      id: 'news-01',
      title: 'Update',
      content: 'Published item',
      published: true,
      created_at: '2026-10-20'
    }));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await expect(client.getNewsById('news-01')).resolves.toMatchObject({
      id: 'news-01',
      published: true
    });
    const url = new URL(fetchImpl.mock.calls[0][0]);
    expect(url.searchParams.get('action')).toBe('news');
    expect(url.searchParams.get('id')).toBe('news-01');
  });

  test('records an article view through the public POST action', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response({ views: 7 }));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await expect(client.recordNewsView('news-01', 'viewer-key-123456789012'))
      .resolves.toEqual({ views: 7 });

    expect(fetchImpl).toHaveBeenCalledWith(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        news_id: 'news-01',
        visitor_id: 'viewer-key-123456789012',
        action: 'news.recordView'
      })
    });
  });

  test('records a homepage Support click through the public POST action', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response({ click_count: 8 }));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await expect(client.recordHomepageSupportClick())
      .resolves.toEqual({ click_count: 8 });

    expect(fetchImpl).toHaveBeenCalledWith(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'support.recordHomepageClick' })
    });
  });

  test('surfaces failed API envelopes', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response('Unknown action', false));
    const client = createAppsScriptApi(endpoint, fetchImpl);

    await expect(client.getTeams()).rejects.toThrow('Unknown action');
  });
});
