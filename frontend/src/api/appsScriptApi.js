function normalizeText(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text === '' ? null : text;
}

function requiredId(value, fieldName) {
  const id = normalizeText(value);
  if (id === null) throw new Error(`${fieldName} is required`);
  return id;
}

function normalizeNumber(value, fieldName) {
  const text = normalizeText(value);
  if (text === null) return null;
  const number = Number(text);
  if (!Number.isFinite(number)) {
    throw new Error(`${fieldName} must be numeric`);
  }
  return number;
}

function normalizeBoolean(value, fieldName) {
  if (value === true || value === false) return value;
  const text = normalizeText(value);
  if (text === null) return null;
  if (text.toLowerCase() === 'true' || text === '1') return true;
  if (text.toLowerCase() === 'false' || text === '0') return false;
  throw new Error(`${fieldName} must be boolean`);
}

function normalizeTeam(team) {
  const normalized = {
    id: requiredId(team.id, 'Teams.id'),
    name: normalizeText(team.name) || '',
    short_name: normalizeText(team.short_name),
    logo: normalizeText(team.logo),
    archived: normalizeBoolean(team.archived, 'Teams.archived'),
    profile_description: normalizeText(team.profile_description),
    profile_history: normalizeText(team.profile_history),
    home_community: normalizeText(team.home_community)
  };
  if (team.team_profile_schema && typeof team.team_profile_schema === 'object') {
    normalized.team_profile_schema = {
      missing: Array.isArray(team.team_profile_schema.missing)
        ? team.team_profile_schema.missing.map(String)
        : [],
      duplicates: Array.isArray(team.team_profile_schema.duplicates)
        ? team.team_profile_schema.duplicates.map(String)
        : []
    };
  }
  return normalized;
}

function normalizeSeason(season) {
  return {
    id: requiredId(season.id, 'Seasons.id'),
    name: normalizeText(season.name) || '',
    category: normalizeText(season.category)?.toLowerCase() || null,
    year: normalizeNumber(season.year, 'Seasons.year'),
    active: normalizeBoolean(season.active, 'Seasons.active'),
    archived: normalizeBoolean(season.archived, 'Seasons.archived')
  };
}

function normalizeGroup(group) {
  return {
    id: requiredId(group.id, 'Groups.id'),
    season_id: requiredId(group.season_id, 'Groups.season_id'),
    name: normalizeText(group.name) || ''
  };
}

function normalizeTeamGroup(item) {
  return {
    id: requiredId(item.id, 'TeamGroups.id'),
    season_id: requiredId(item.season_id, 'TeamGroups.season_id'),
    group_id: requiredId(item.group_id, 'TeamGroups.group_id'),
    team_id: requiredId(item.team_id, 'TeamGroups.team_id')
  };
}

function normalizeReference(reference) {
  if (!reference) return null;
  return {
    ...reference,
    id: normalizeText(reference.id),
    name: normalizeText(reference.name)
  };
}

function normalizeSeasonReference(season) {
  const reference = normalizeReference(season);
  return reference
    ? {
        ...reference,
        category: normalizeText(season.category)?.toLowerCase() || null
      }
    : null;
}

function normalizeMatch(match) {
  const stage = normalizeText(match.stage ?? match.match_stage);
  const homeTeam = normalizeReference(match.home_team);
  const awayTeam = normalizeReference(match.away_team);
  const homeTeamId = normalizeText(match.home_team_id ?? homeTeam?.id);
  const awayTeamId = normalizeText(match.away_team_id ?? awayTeam?.id);
  const homeTeamName =
    normalizeText(match.home_team_name ?? homeTeam?.name) || '';
  const awayTeamName =
    normalizeText(match.away_team_name ?? awayTeam?.name) || '';

  const normalized = {
    ...match,
    id: requiredId(match.id, 'Matches.id'),
    season_id: requiredId(match.season_id ?? match.season?.id ?? match.season, 'Matches.season_id'),
    season: normalizeSeasonReference(match.season),
    group_id: normalizeText(match.group_id ?? match.group?.id),
    group: normalizeReference(match.group),
    match_number: normalizeNumber(match.match_number, 'Matches.match_number'),
    matchday: normalizeNumber(match.matchday ?? match.match_number, 'Matches.match_number'),
    stage,
    match_stage: stage,
    match_date: normalizeText(match.match_date),
    kickoff_time: normalizeText(match.kickoff_time),
    kickoff_at: normalizeText(match.kickoff_at),
    home_team_id: homeTeamId,
    away_team_id: awayTeamId,
    home_team_name: homeTeamName,
    away_team_name: awayTeamName,
    home_team: { id: homeTeamId, name: homeTeamName },
    away_team: { id: awayTeamId, name: awayTeamName },
    home_score: normalizeNumber(match.home_score, 'Matches.home_score'),
    away_score: normalizeNumber(match.away_score, 'Matches.away_score'),
    home_penalties: normalizeNumber(match.home_penalties ?? match.penalty_home, 'Matches.home_penalties'),
    away_penalties: normalizeNumber(match.away_penalties ?? match.penalty_away, 'Matches.away_penalties'),
    penalty_home: normalizeNumber(match.penalty_home ?? match.home_penalties, 'Matches.home_penalties'),
    penalty_away: normalizeNumber(match.penalty_away ?? match.away_penalties, 'Matches.away_penalties'),
    status: normalizeText(match.status)?.toUpperCase() || null,
    current_period: normalizeText(match.current_period)?.toUpperCase() || null
  };
  delete normalized.is_played;
  return normalized;
}

function normalizeNews(item) {
  let inlineImages = item.inline_images ?? [];
  if (typeof inlineImages === 'string') {
    try {
      inlineImages = inlineImages ? JSON.parse(inlineImages) : [];
    } catch {
      throw new Error('News.inline_images must contain valid JSON');
    }
  }
  if (!Array.isArray(inlineImages)) {
    throw new Error('News.inline_images must be an array');
  }

  return {
    id: requiredId(item.id, 'News.id'),
    title: normalizeText(item.title) || '',
    subtitle: normalizeText(item.subtitle),
    content: normalizeText(item.content) || '',
    author: normalizeText(item.author),
    image_url: normalizeText(item.image_url),
    inline_images: inlineImages.map((image, index) => {
      if (!image || typeof image !== 'object' || Array.isArray(image)) {
        throw new Error(`News.inline_images[${index}] must be an object`);
      }
      return {
        url: requiredId(image.url, `News.inline_images[${index}].url`),
        caption: normalizeText(image.caption),
        after_paragraph: normalizeNumber(
          image.after_paragraph,
          `News.inline_images[${index}].after_paragraph`
        )
      };
    }),
    published: normalizeBoolean(item.published, 'News.published'),
    views: normalizeNumber(item.views, 'News.views') ?? 0,
    created_at: normalizeText(item.created_at),
    published_at: normalizeText(item.published_at) || normalizeText(item.created_at),
    updated_at: normalizeText(item.updated_at)
  };
}

function requireArray(data, resource) {
  if (!Array.isArray(data)) {
    throw new Error(`Apps Script ${resource} response must contain an array`);
  }
  return data;
}

export function createAppsScriptApi(baseUrl, fetchImpl = fetch) {
  const endpoint = normalizeText(baseUrl);
  if (!endpoint) {
    throw new Error('An Apps Script API proxy URL is required');
  }
  const endpointUrl = new URL(
    endpoint,
    typeof window === 'undefined' ? 'http://localhost' : window.location.origin
  );
  const groupsWithTeamsCache = new Map();
  const inFlightRequests = new Map();

  async function getAction(action, parameters = {}) {
    const url = new URL(endpointUrl);
    url.searchParams.set('action', action);
    Object.entries(parameters).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });

    const requestUrl = url.toString();
    if (inFlightRequests.has(requestUrl)) {
      return inFlightRequests.get(requestUrl);
    }

    const request = (async () => {
      const response = await fetchImpl(requestUrl);
      if (!response.ok) {
        const body = await response.text();
        throw new Error(body || `Apps Script request failed (${response.status})`);
      }

      const payload = await response.json();
      if (!payload || payload.success !== true) {
        throw new Error(payload?.error || 'Apps Script request failed');
      }
      return payload.data;
    })();
    inFlightRequests.set(requestUrl, request);

    try {
      return await request;
    } finally {
      if (inFlightRequests.get(requestUrl) === request) {
        inFlightRequests.delete(requestUrl);
      }
    }
  }

  async function postAction(action, payload) {
    const response = await fetchImpl(endpointUrl.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, action })
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(body || `Apps Script request failed (${response.status})`);
    }

    const result = await response.json();
    if (!result || result.success !== true) {
      throw new Error(result?.error || 'Apps Script request failed');
    }
    return result.data;
  }

  function invalidateGroupsWithTeamsCache() {
    groupsWithTeamsCache.clear();
    for (const requestUrl of inFlightRequests.keys()) {
      const action = new URL(requestUrl).searchParams.get('action');
      if (action === 'groups' || action === 'teamgroups' || action === 'teams') {
        inFlightRequests.delete(requestUrl);
      }
    }
  }

  return {
    invalidateGroupsWithTeamsCache,
    async getTeams(options = {}) {
      const includeProfileSchema = options.includeProfileSchema === true;
      const response = await getAction('teams', includeProfileSchema
        ? { profile_schema: '1' }
        : {});
      const teams = Array.isArray(response)
        ? requireArray(response, 'teams')
        : requireArray(response?.teams, 'teams');
      const profileSchema = !Array.isArray(response)
        ? response?.profile_schema
        : null;
      return teams.map((team, index) => normalizeTeam(
        includeProfileSchema && index === 0 && profileSchema
          ? { ...team, team_profile_schema: profileSchema }
          : team
      ));
    },
    async getSeasons(category) {
      const seasons = requireArray(
        await getAction('seasons', { category: category?.toLowerCase() }),
        'seasons'
      ).map(normalizeSeason);
      const normalizedCategory = normalizeText(category)?.toLowerCase();
      return normalizedCategory
        ? seasons.filter(season => season.category === normalizedCategory)
        : seasons;
    },
    async getGroups(seasonId) {
      const groups = requireArray(
        await getAction('groups', { season_id: seasonId }),
        'groups'
      ).map(normalizeGroup);
      const selectedSeason = normalizeText(seasonId);
      return selectedSeason
        ? groups.filter(group => group.season_id === selectedSeason)
        : groups;
    },
    async getTeamGroups(seasonId) {
      const assignments = requireArray(
        await getAction('teamgroups', { season_id: seasonId }),
        'teamgroups'
      ).map(normalizeTeamGroup);
      const selectedSeason = normalizeText(seasonId);
      return selectedSeason
        ? assignments.filter(item => item.season_id === selectedSeason)
        : assignments;
    },
    async getGroupsWithTeams(seasonId) {
      const selectedSeason = normalizeText(seasonId);
      const cacheKey = selectedSeason || '';
      if (groupsWithTeamsCache.has(cacheKey)) {
        return groupsWithTeamsCache.get(cacheKey);
      }

      const request = (async () => {
        const [allGroups, allTeamGroups, teams] = await Promise.all([
          getAction('groups', { season_id: seasonId }).then(data =>
            requireArray(data, 'groups').map(normalizeGroup)
          ),
          getAction('teamgroups', { season_id: seasonId }).then(data =>
            requireArray(data, 'teamgroups').map(normalizeTeamGroup)
          ),
          getAction('teams').then(data =>
            requireArray(data, 'teams').map(normalizeTeam)
          )
        ]);
        const groups = selectedSeason
          ? allGroups.filter(group => group.season_id === selectedSeason)
          : allGroups;
        const teamGroups = selectedSeason
          ? allTeamGroups.filter(item => item.season_id === selectedSeason)
          : allTeamGroups;
        const teamsById = new Map(teams.map(team => [team.id, team]));
        const teamsByGroup = new Map(groups.map(group => [group.id, []]));

        teamGroups.forEach(assignment => {
          const groupTeams = teamsByGroup.get(assignment.group_id);
          const team = teamsById.get(assignment.team_id);
          if (!groupTeams) {
            throw new Error(`Team assignment references unknown group ${assignment.group_id}`);
          }
          if (!team) {
            throw new Error(`Team assignment references unknown team ${assignment.team_id}`);
          }
          groupTeams.push(team);
        });

        return groups.map(group => ({
          group: {
            id: group.id,
            season_id: group.season_id,
            name: group.name
          },
          teams: teamsByGroup.get(group.id)
        }));
      })();
      groupsWithTeamsCache.set(cacheKey, request);
      try {
        return await request;
      } catch (error) {
        if (groupsWithTeamsCache.get(cacheKey) === request) {
          groupsWithTeamsCache.delete(cacheKey);
        }
        throw error;
      }
    },
    async getMatches(parameters = {}) {
      const matches = requireArray(
        await getAction('matches', {
          season_id: parameters.season_id ?? parameters.season
        }),
        'matches'
      ).map(normalizeMatch);
      const selectedSeason = normalizeText(parameters.season_id ?? parameters.season);
      return selectedSeason
        ? matches.filter(match => match.season_id === selectedSeason)
        : matches;
    },
    async getActiveTeamDisqualifications(parameters = {}) {
      const decisions = requireArray(
        await getAction('disqualifications.active', {
          season_id: parameters.season_id,
          category: parameters.category
        }),
        'active team disqualifications'
      );
      return decisions.map((decision, index) => {
        if (
          !decision ||
          typeof decision.team_id !== 'string' ||
          typeof decision.season_id !== 'string' ||
          typeof decision.category !== 'string'
        ) {
          throw new Error(
            `Active team disqualification ${index + 1} has an invalid shape`
          );
        }
        return decision;
      });
    },
    async getNews() {
      return requireArray(await getAction('news'), 'news')
        .map(normalizeNews)
        .filter(item => item.published === true);
    },
    async getNewsById(id) {
      const item = await getAction('news', { id });
      if (item === null) return null;
      const news = normalizeNews(item);
      return news.published === true ? news : null;
    },
    async recordNewsView(id, visitorId) {
      const result = await postAction('news.recordView', {
        news_id: String(id),
        visitor_id: visitorId
      });
      return {
        views: normalizeNumber(result?.views, 'News.views') ?? 0
      };
    },
    async recordHomepageSupportClick() {
      return postAction('support.recordHomepageClick', {});
    }
  };
}
