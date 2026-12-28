export const PUBLIC_CATEGORIES = [
  { value: 'senior_boys', label: 'Senior Boys' },
  { value: 'girls', label: 'Girls' },
  { value: 'junior_boys', label: 'Junior Boys' },
  { value: 'intermediate', label: 'Intermediate' }
];

const CATEGORY_LABELS = new Map(
  PUBLIC_CATEGORIES.map(({ value, label }) => [value, label])
);

export function getMatchCategory(match) {
  const category =
    match?.category ??
    match?.competition_category ??
    match?.season?.category ??
    match?.season_category;
  return category === null || category === undefined
    ? ''
    : String(category).trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function getCompetitionCategoryLabel(category) {
  const normalized = String(category || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!normalized) return 'Category unavailable';
  return CATEGORY_LABELS.get(normalized) ||
    normalized.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

const STAGE_ALIASES = {
  GROUP: 'GROUP',
  'GROUP STAGE': 'GROUP',
  'GROUP_STAGE': 'GROUP',
  QF: 'QF',
  QUARTERFINAL: 'QF',
  QUARTERFINALS: 'QF',
  SF: 'SF',
  SEMIFINAL: 'SF',
  SEMIFINALS: 'SF',
  THIRD_PLACE: 'THIRD_PLACE',
  'THIRD PLACE': 'THIRD_PLACE',
  FINAL: 'FINAL',
  SPECIAL: 'SPECIAL'
};

const STAGE_LABELS = {
  GROUP: 'Group Stage',
  QF: 'Quarterfinals',
  SF: 'Semifinals',
  THIRD_PLACE: 'Third Place',
  FINAL: 'Final',
  SPECIAL: 'Special'
};

const MATCH_STATUS_LABELS = {
  PENDING: 'Pending',
  SCHEDULED: 'Scheduled',
  SCHEDULE_PENDING: 'Schedule Pending',
  LIVE: 'Live',
  FINISHED: 'Full Time',
  AWARDED: 'Awarded',
  POSTPONED: 'Postponed',
  CANCELLED: 'Cancelled',
  ABANDONED: 'Abandoned',
  VOID: 'Void'
};

const MATCH_PERIOD_LABELS = {
  NOT_STARTED: 'Not Started',
  FIRST_HALF: 'First Half',
  '1ST_HALF': 'First Half',
  HALFTIME: 'Half Time',
  HALF_TIME: 'Half Time',
  SECOND_HALF: 'Second Half',
  '2ND_HALF': 'Second Half',
  EXTRA_TIME: 'Extra Time',
  EXTRA_TIME_FIRST_HALF: 'Extra Time - First Half',
  EXTRA_TIME_SECOND_HALF: 'Extra Time - Second Half',
  PENALTIES: 'Penalties',
  SHOOTOUT: 'Penalties',
  ENDED: 'Ended'
};

export function getMatchStatusCode(match) {
  const status = match?.status;
  if (status === null || status === undefined) return null;
  const normalized = String(status).trim().toUpperCase();
  return normalized || null;
}

export function getMatchStatusLabel(match) {
  const status = getMatchStatusCode(match);
  if (!status) return 'Status unavailable';
  return MATCH_STATUS_LABELS[status] || String(match.status).trim();
}

export function getMatchPeriodLabel(match) {
  const period = match?.current_period;
  if (period === null || period === undefined) return null;
  const normalized = String(period).trim();
  if (!normalized) return null;

  const key = normalized.toUpperCase().replace(/[\s-]+/g, '_');
  return MATCH_PERIOD_LABELS[key] || normalized;
}

export function getMatchStage(match) {
  const rawStage = match?.stage ?? match?.match_stage;
  const stage = rawStage === null || rawStage === undefined
    ? ''
    : String(rawStage).trim().toUpperCase();
  return STAGE_ALIASES[stage] || stage || null;
}

export function getMatchStageLabel(match) {
  const stage = getMatchStage(match);
  return STAGE_LABELS[stage] || (stage ? stage : 'Group Stage');
}

export function getMatchesForStage(matches, stage) {
  return (matches || [])
    .filter(match => getMatchStage(match) === stage)
    .sort((left, right) => {
      const leftNumber = Number(left.match_number ?? left.matchday);
      const rightNumber = Number(right.match_number ?? right.matchday);
      return leftNumber - rightNumber;
    });
}

export function isFinalMatch(match) {
  return getMatchStage(match) === 'FINAL';
}

function getValidScore(value) {
  if (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && !value.trim())
  ) {
    return null;
  }
  const score = Number(value);
  return Number.isSafeInteger(score) && score >= 0 ? score : null;
}

export function getConfirmedFinalWinner(match) {
  if (!match) return null;
  const status = getMatchStatusCode(match);
  if (!isFinalMatch(match) || !['FINISHED', 'AWARDED'].includes(status)) {
    return null;
  }

  const teamId = side => {
    const team = match[`${side}_team`];
    return String(match[`${side}_team_id`] ?? team?.id ?? team ?? '');
  };

  if (status === 'AWARDED') {
    const awardedWinner = match.awarded_winner_team_id ??
      match.awarded_to_id ??
      match.awarded_to;
    const winnerId = String(
      typeof awardedWinner === 'object'
        ? awardedWinner?.id ?? ''
        : awardedWinner ?? ''
    );
    if (winnerId && winnerId === teamId('home')) return 'home';
    if (winnerId && winnerId === teamId('away')) return 'away';
    return null;
  }

  const homeScore = getValidScore(match.home_score);
  const awayScore = getValidScore(match.away_score);
  if (homeScore === null || awayScore === null) return null;
  if (homeScore > awayScore) return 'home';
  if (awayScore > homeScore) return 'away';

  const homePenalties = getValidScore(match.home_penalties ?? match.penalty_home);
  const awayPenalties = getValidScore(match.away_penalties ?? match.penalty_away);
  if (
    homePenalties !== null &&
    awayPenalties !== null &&
    homePenalties !== awayPenalties
  ) {
    return homePenalties > awayPenalties ? 'home' : 'away';
  }

  return null;
}

export function isUnresolvedTeamName(name) {
  const normalized = String(name || '').trim();
  if (!normalized) return true;
  return (
    /^winner\s*\d*$/i.test(normalized) ||
    /^loser\s*\d*$/i.test(normalized) ||
    /^to\s+be\s+(?:decided|confirmed)$/i.test(normalized) ||
    /^tbd$/i.test(normalized) ||
    /^unknown$/i.test(normalized)
  );
}

export function getConfirmedFinalists(match) {
  if (!isFinalMatch(match)) return null;

  const getSide = side => {
    const team = match[`${side}_team`];
    const id = String(
      match[`${side}_team_id`] ??
      (typeof team === 'object' ? team?.id : team) ??
      ''
    ).trim();
    const name = String(
      match[`${side}_team_name`] ??
      (typeof team === 'object' ? team?.name : team) ??
      ''
    ).trim();

    if (!id || !name || isUnresolvedTeamName(name)) return null;
    return { id, name };
  };

  const home = getSide('home');
  const away = getSide('away');
  return home && away ? { home, away } : null;
}

export function getConfirmedFinalFixtures(matches) {
  return (matches || [])
    .filter(match =>
      isFinalMatch(match) &&
      getMatchStatusCode(match) === 'SCHEDULED' &&
      Boolean(getConfirmedFinalists(match))
    )
    .sort((first, second) => {
      const firstDate = getMatchDateKey(first) || '';
      const secondDate = getMatchDateKey(second) || '';
      if (!firstDate && !secondDate) return 0;
      if (!firstDate) return 1;
      if (!secondDate) return -1;
      const dateOrder = firstDate.localeCompare(secondDate);
      if (dateOrder !== 0) return dateOrder;
      return String(first.kickoff_time || '').localeCompare(
        String(second.kickoff_time || '')
      );
    });
}

export const HOMEPAGE_CATEGORY_ORDER = [
  'junior_boys',
  'girls',
  'intermediate',
  'senior_boys'
];

export function getHomepageCompetitionProgress(matches, activeSeasonIds) {
  return HOMEPAGE_CATEGORY_ORDER.map(category => {
    const categoryInfo = PUBLIC_CATEGORIES.find(item => item.value === category);
    const seasonId = activeSeasonIds?.[category];
    const roadToFinals = {
      category,
      label: categoryInfo.label,
      state: 'ROAD_TO_FINALS',
      match: null
    };
    if (!seasonId) return roadToFinals;

    const finalMatches = (matches || []).filter(match => {
      const matchSeasonId = match.season_id ||
        (typeof match.season === 'object' ? match.season?.id : match.season);
      return String(matchSeasonId) === String(seasonId) && isFinalMatch(match);
    });
    if (finalMatches.length !== 1) return roadToFinals;

    const match = finalMatches[0];
    const finalists = getConfirmedFinalists(match);
    if (!finalists) return roadToFinals;

    const winnerSide = getConfirmedFinalWinner(match);
    if (!winnerSide) {
      return {
        ...roadToFinals,
        state: 'GRAND_FINAL',
        match,
        finalists,
        resultPending: ['FINISHED', 'AWARDED'].includes(getMatchStatusCode(match))
      };
    }

    const runnerUpSide = winnerSide === 'home' ? 'away' : 'home';
    return {
      ...roadToFinals,
      state: 'CHAMPIONS',
      match,
      finalists,
      champion: finalists[winnerSide],
      runnerUp: finalists[runnerUpSide]
    };
  });
}

export function isGroupStageMatch(match) {
  const stage = getMatchStage(match);
  return stage === 'GROUP';
}

export function getLagosDateKey(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(value);
  const fields = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

export function shiftDateKey(dateKey, days) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const date = new Date(Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]) + days
  ));
  return date.toISOString().slice(0, 10);
}

export function getMatchDateKey(match) {
  const date = match?.match_date;
  if (!date) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  const parsed = new Date(match.kickoff_at || date);
  return Number.isNaN(parsed.getTime()) ? null : getLagosDateKey(parsed);
}

function parseLagosDateTime(value) {
  const text = value === null || value === undefined ? '' : String(value).trim();
  if (!text) return null;

  const localDateTime = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)$/;
  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(text);
  const date = new Date(
    localDateTime.test(text) && !hasTimezone ? `${text}+01:00` : text
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

function getDateOnlyValue(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) return null;
  const date = new Date(Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    12
  ));
  if (
    date.getUTCFullYear() !== Number(match[1]) ||
    date.getUTCMonth() !== Number(match[2]) - 1 ||
    date.getUTCDate() !== Number(match[3])
  ) {
    return null;
  }
  return date;
}

export function getMatchKickoffDate(match) {
  const kickoffAt = match?.kickoff_at === null || match?.kickoff_at === undefined
    ? ''
    : String(match.kickoff_at).trim();
  if (kickoffAt && /T\d{2}:\d{2}/.test(kickoffAt)) {
    return parseLagosDateTime(kickoffAt);
  }

  const matchDate = match?.match_date === null || match?.match_date === undefined
    ? ''
    : String(match.match_date).trim();
  const dateOnly = getDateOnlyValue(matchDate || kickoffAt);
  const kickoffTime = match?.kickoff_time === null || match?.kickoff_time === undefined
    ? ''
    : String(match.kickoff_time).trim();
  const timeParts = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(kickoffTime);

  if (dateOnly && timeParts) {
    const hours = Number(timeParts[1]);
    const minutes = Number(timeParts[2]);
    const seconds = Number(timeParts[3] || 0);
    if (hours > 23 || minutes > 59 || seconds > 59) return null;
    const dateText = `${matchDate || kickoffAt}T${String(hours).padStart(2, '0')}:${timeParts[2]}:${String(seconds).padStart(2, '0')}+01:00`;
    return parseLagosDateTime(dateText);
  }

  if (dateOnly) return null;
  return parseLagosDateTime(kickoffAt || matchDate);
}

export function formatMatchSchedule(match) {
  const date = getMatchKickoffDate(match);
  if (date) {
    return date.toLocaleString(undefined, {
      timeZone: 'Africa/Lagos',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  const matchDate = match?.match_date === null || match?.match_date === undefined
    ? ''
    : String(match.match_date).trim();
  const dateOnly = getDateOnlyValue(matchDate);
  if (dateOnly) {
    return dateOnly.toLocaleDateString(undefined, {
      timeZone: 'Africa/Lagos',
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  const value = match?.kickoff_at || match?.match_date;
  if (!value) return 'Date to be confirmed';
  return String(value);
}
