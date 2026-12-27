
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { api, isAppsScriptReadApiEnabled } from '../api/api';
import { Link, useNavigate } from 'react-router-dom';
import './Results.css';
import './Home.css';
import ContentSkeleton from '../components/ContentSkeleton';
import usePolling from '../utils/usePolling';
import {
  usePredictionsAnnouncement,
  useSupportAnnouncement
} from '../utils/featureAnnouncements';
import SponsorsShowcase from './SponsorsShowcase';
import {
  formatMatchSchedule,
  getMatchPeriodLabel,
  getLagosDateKey,
  getMatchDateKey,
  getConfirmedFinalWinner,
  getCompetitionCategoryLabel,
  getMatchCategory,
  getConfirmedFinalFixtures,
  getConfirmedFinalists,
  getMatchStageLabel,
  getMatchStatusCode,
  getMatchStatusLabel,
  isFinalMatch,
  PUBLIC_CATEGORIES,
  shiftDateKey
} from '../utils/competition';
import {
  getHomepageSeasonalMessage
} from '../utils/homepageSeasonal';

export default function Home() {
  const predictionsAnnouncementActive = usePredictionsAnnouncement();
  const supportAnnouncementActive = useSupportAnnouncement();
  const [teams, setTeams] = useState([]);
  const [matches, setMatches] = useState([]);
  const [competitionMatches, setCompetitionMatches] = useState([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [teamsLoading, setTeamsLoading] = useState(true);
  const [showingTomorrow, setShowingTomorrow] = useState(false);
  const [showingUpcoming, setShowingUpcoming] = useState(false);
  const [teamsLoadedOnce, setTeamsLoadedOnce] = useState(false);
  const [matchesLoadedOnce, setMatchesLoadedOnce] = useState(false);
  const [championMap, setChampionMap] = useState({});
  const [activeSeasonIds, setActiveSeasonIds] = useState({});
  const [seasonCategoryMap, setSeasonCategoryMap] = useState({});
  const navigate = useNavigate();
  const prevMatchesRef = useRef({});
  const [flashMap, setFlashMap] = useState({});

  const recordSupportClick = () => {
    if (!isAppsScriptReadApiEnabled()) return;
    api.recordHomepageSupportClick().catch(error => {
      console.error('Unable to record homepage Support click:', error);
    });
  };
  const timeoutRef = useRef(null);
  const FLASH_DURATION = 800;

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadChampions() {
      try {
        const map = {};

        const categoryResults = await Promise.all(
          PUBLIC_CATEGORIES.map(async ({ value: cat, label }) => {
            try {
              const seasons = await api.getSeasons(cat);
              if (!seasons || seasons.length === 0) return;

              if (mounted) {
                setSeasonCategoryMap((current) => {
                  const next = { ...current };
                  seasons.forEach((season) => {
                    next[String(season.id)] = label;
                  });
                  return next;
                });
              }

              const activeSeasons = seasons.filter(season => season.active);
              const season = activeSeasons.length === 1
                ? activeSeasons[0]
                : seasons[0];
              const seasonId = season.id;
              const seasonMatches = await api.getMatches({
                season: seasonId
              });

              const finalCandidates = (seasonMatches || []).filter(isFinalMatch);
              const finalMatch = finalCandidates.length === 1
                ? finalCandidates[0]
                : null;
              const winnerSide = finalMatch
                ? getConfirmedFinalWinner(finalMatch)
                : null;
              const winnerId = winnerSide && (
                finalMatch[`${winnerSide}_team_id`] ||
                finalMatch[`${winnerSide}_team`]?.id ||
                finalMatch[`${winnerSide}_team`]
              );

              if (winnerId) {
                const id = String(winnerId);
                map[id] = map[id] || [];

                if (!map[id].includes(label)) {
                  map[id].push(label);
                }
              }

              return {
                category: cat,
                active: activeSeasons.length === 1 &&
                  String(activeSeasons[0].id) === String(season.id)
                  ? String(season.id)
                  : null
              };
            } catch (err) {
              return null;
            }
          })
        );

        if (mounted) {
          setChampionMap(map);
          setActiveSeasonIds(categoryResults.reduce((seasonIds, result) => {
            if (result?.active) seasonIds[result.category] = result.active;
            return seasonIds;
          }, {}));
        }
      } catch (err) {
        // Preserve existing behaviour.
      }
    }

    loadChampions();

    return () => {
      mounted = false;
    };
  }, []);

  const fetchTeams = async () => {
    if (!teamsLoadedOnce) setTeamsLoading(true);

    try {
      const t = await api.getTeams();
      setTeams(t || []);
    } catch (e) {
      console.error(e);
    } finally {
      if (!teamsLoadedOnce) setTeamsLoading(false);
      setTeamsLoadedOnce(true);
    }
  };

  const fetchMatches = async () => {
    if (!matchesLoadedOnce) setMatchesLoading(true);

    try {
      const data = await api.getMatches();
      setCompetitionMatches(data || []);

      const today = getLagosDateKey();
      const tomorrow = shiftDateKey(today, 1);
      const dayAfter = shiftDateKey(today, 2);

      const todayMatches = (data || [])
        .filter(match => getMatchDateKey(match) === today)
        .slice(0, 3);

      const tomorrowMatches = (data || [])
        .filter(match => {
          const dateKey = getMatchDateKey(match);
          return dateKey && dateKey >= tomorrow && dateKey < dayAfter;
        })
        .slice(0, 3);

      const upcomingMatches = (data || [])
        .filter(match => {
          const dateKey = getMatchDateKey(match);
          const status = getMatchStatusCode(match);
          return dateKey > tomorrow &&
            !['FINISHED', 'AWARDED', 'VOID', 'CANCELLED', 'ABANDONED'].includes(status);
        })
        .sort((first, second) => {
          const dateOrder = getMatchDateKey(first).localeCompare(getMatchDateKey(second));
          if (dateOrder !== 0) return dateOrder;
          return String(first.kickoff_time || '').localeCompare(
            String(second.kickoff_time || '')
          );
        })
        .slice(0, 3);

      const showingUpcomingFlag =
        todayMatches.length === 0 && tomorrowMatches.length === 0;
      const displayMatches = todayMatches.length > 0
        ? todayMatches
        : tomorrowMatches.length > 0
          ? tomorrowMatches
          : upcomingMatches;

      const showingTomorrowFlag = todayMatches.length === 0;
      const prev = prevMatchesRef.current || {};
      const diffs = {};

      (displayMatches || []).forEach((m) => {
        const old = prev[m.id];
        if (!old) return;

        const changed = {};

        if (m.home_score !== old.home_score) changed.home = true;
        if (m.away_score !== old.away_score) changed.away = true;

        if (Object.keys(changed).length > 0) {
          diffs[m.id] = changed;
        }
      });

      if (Object.keys(diffs).length === 0) {
        setMatches(displayMatches);
        setShowingTomorrow(showingTomorrowFlag);
        setShowingUpcoming(showingUpcomingFlag);
      } else {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);

        setFlashMap(diffs);

        timeoutRef.current = setTimeout(() => {
          setMatches(displayMatches);
          setShowingTomorrow(showingTomorrowFlag);
          setShowingUpcoming(showingUpcomingFlag);
          setFlashMap({});
          timeoutRef.current = null;
        }, FLASH_DURATION);
      }

      prevMatchesRef.current = (data || []).reduce((acc, m) => {
        acc[m.id] = m;
        return acc;
      }, {});
    } catch (e) {
      console.error(e);
    } finally {
      if (!matchesLoadedOnce) setMatchesLoading(false);
      setMatchesLoadedOnce(true);
    }
  };

  usePolling(fetchTeams, {
    minInterval: 60000,
    maxInterval: 60000,
    immediate: true
  });

  usePolling(fetchMatches, {
    minInterval: 60000,
    maxInterval: 60000,
    immediate: true
  });

  useEffect(() => {
    function onMatchUpdated(e) {
      const updated = e && e.detail;
      if (!updated || !updated.id) return;

      prevMatchesRef.current = Object.assign(
        {},
        prevMatchesRef.current || {},
        { [updated.id]: updated }
      );

      setMatches((prev) =>
        (prev || []).map((m) => (m.id === updated.id ? updated : m))
      );
      setCompetitionMatches(current => {
        const matchExists = current.some(match => match.id === updated.id);
        return matchExists
          ? current.map(match => match.id === updated.id ? updated : match)
          : [...current, updated];
      });
    }

    window.addEventListener('match-updated', onMatchUpdated);
    window.addEventListener('match-scores-saved', onMatchUpdated);

    return () => {
      window.removeEventListener('match-updated', onMatchUpdated);
      window.removeEventListener('match-scores-saved', onMatchUpdated);
    };
  }, []);

  function formatTeamName(name) {
    if (!name) return '';

    return String(name)
      .replace(/\s*(?:\[[^\]]*\]|\([^)]*\))\s*/g, '')
      .trim();
  }

  const championColors = {
    'Senior Boys': '#bd913b',
    Girls: '#b44c79',
    'Junior Boys': '#287d91',
    Intermediate: '#5166b3'
  };
  const seasonChampions = useMemo(() => {
    if (!PUBLIC_CATEGORIES.every(({ value }) => activeSeasonIds[value])) {
      return [];
    }

    const champions = PUBLIC_CATEGORIES.map(({ value: category, label }) => {
      const currentSeasonMatches = competitionMatches.filter(match => {
        const seasonId = match.season_id ||
          (typeof match.season === 'object' ? match.season?.id : match.season);
        return String(seasonId) === activeSeasonIds[category];
      });
      const finalMatches = currentSeasonMatches.filter(isFinalMatch);
      if (finalMatches.length !== 1) return null;

      const finalMatch = finalMatches[0];
      const winnerSide = getConfirmedFinalWinner(finalMatch);
      if (!winnerSide) return null;

      const championId = finalMatch[`${winnerSide}_team_id`] ||
        finalMatch[`${winnerSide}_team`]?.id ||
        finalMatch[`${winnerSide}_team`];
      const championName = finalMatch[`${winnerSide}_team`]?.name ||
        finalMatch[`${winnerSide}_team_name`] ||
        '';
      return championId && championName
        ? { category, label, champion: { id: String(championId), name: championName } }
        : null;
    });

    return champions.every(Boolean) ? champions : [];
  }, [activeSeasonIds, competitionMatches]);
  const seasonalMessage = getHomepageSeasonalMessage();
  const confirmedFinals = getConfirmedFinalFixtures(competitionMatches);
  const scheduledFinalIds = new Set(
    confirmedFinals.map(match => String(match.id))
  );

  return (
    <main className="home-page">
      <section className="home-hero">
        <div className="home-hero-inner">
          <div className="home-competition-label">
            UBAKALA FOOTBALL COMPETITION
          </div>

          <h1>UBAKALA UNITY CUP</h1>

          <div className="home-hero-rule" />

          <p className="home-hero-description">
            Celebrating local talent. Bringing our communities together
            through football.
          </p>

          {seasonalMessage && (
            <div
              className={`home-seasonal-message home-seasonal-message--${seasonalMessage.type}`}
              aria-label={seasonalMessage.label}
            >
              <div className="home-festive-garland" aria-hidden="true">
                <span className="home-festive-sprig home-festive-sprig--left" />
                <span className="home-festive-ornament home-festive-ornament--gold" />
                <span className="home-festive-ornament home-festive-ornament--green" />
                <span className="home-festive-sprig home-festive-sprig--right" />
              </div>
              <div className="home-seasonal-message-copy">
                <span>{seasonalMessage.label}</span>
                <h2>{seasonalMessage.heading}</h2>
                <p>{seasonalMessage.message}</p>
              </div>
              <div className="home-festive-lights" aria-hidden="true">
                <i /><i /><i /><i /><i />
              </div>
            </div>
          )}

          <nav className="home-navigation" aria-label="Main navigation">
            <Link className="home-nav-link home-nav-primary" to="/results">
              Match Results
            </Link>
            <Link className="home-nav-link" to="/fixtures">
              Upcoming Fixtures
            </Link>
            <Link className="home-nav-link" to="/standings">
              League Standings
            </Link>
            <Link className="home-nav-link" to="/history">
              Competition History
            </Link>
            <Link
              className={`home-nav-link${supportAnnouncementActive ? ' home-nav-link--announced' : ''}`}
              to="/support"
              onClick={recordSupportClick}
            >
              Support
              {supportAnnouncementActive && <span className="new-feature-badge" aria-hidden="true">NEW</span>}
            </Link>
            <Link
              className={`home-nav-link${predictionsAnnouncementActive ? ' home-nav-link--announced' : ''}`}
              to="/predictions"
            >
              Predictions
              {predictionsAnnouncementActive && <span className="new-feature-badge" aria-hidden="true">NEW</span>}
            </Link>
            <Link className="home-nav-link" to="/rules-regulations">
              Rules &amp; Regulations
            </Link>
            <Link className="home-nav-link" to="/news">
              Latest News
            </Link>
            <Link className="home-nav-link home-nav-admin" to="/admin">
              Admin
            </Link>
          </nav>
        </div>
      </section>

      <div className="home-content">
        <aside className="home-support-card" aria-label="Support the website">
          <div className="home-support-copy">
            <p className="home-eyebrow">KEEP OUR HISTORY ONLINE</p>
            <h2>Help preserve the Ubakala Unity Cup archive</h2>
            <p>
              Learn how voluntary support helps maintain the website and its
              competition records.
            </p>

          </div>
          <Link className="home-support-link" to="/support" onClick={recordSupportClick}>
            Support this website <span aria-hidden="true">→</span>
          </Link>
        </aside>

        <section className="home-section home-matches-section">
          <div className="home-section-heading">
            <div>
              <p className="home-eyebrow">FIXTURES &amp; SCORES</p>
              <h2>
                {showingUpcoming
                  ? 'Upcoming Matches'
                  : showingTomorrow
                    ? "Tomorrow's Matches"
                    : "Today's Matches"}
              </h2>
            </div>

            <Link className="home-text-link" to="/results">
              All results <span aria-hidden="true">→</span>
            </Link>
            <Link className="home-text-link" to="/fixtures">
              All fixtures <span aria-hidden="true">→</span>
            </Link>
          </div>

          {seasonChampions.length === PUBLIC_CATEGORIES.length ? (
            <aside
              className="home-competition-progress home-competition-progress--complete"
              aria-label="Season champions"
            >
              <div className="home-competition-progress-copy">
                <p className="home-eyebrow">FINALS COMPLETE</p>
                <h3>Congratulations to this season's champions</h3>
                <p>Official winners recorded for every competition category.</p>
              </div>
              <ul className="home-competition-progress-list">
                {seasonChampions.map(({ category, label, champion }) => (
                  <li key={category}>
                    <span>{label}</span>
                    <Link to={`/teams/${encodeURIComponent(champion.id)}`}>
                      {champion.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </aside>
          ) : confirmedFinals.length > 0 ? (
            <aside
              className="home-competition-progress home-competition-progress--confirmed"
              aria-label="Road to the finals"
            >
              <div className="home-championship-emblem" aria-hidden="true">
                <svg viewBox="0 0 64 64">
                  <path d="M20 8h24v7h10v8c0 10-7 18-17 20v7h9v6H18v-6h9v-7c-10-2-17-10-17-20v-8h10V8zm-2 21h5c1 7 4 12 9 15-8-1-12-7-14-15zm28 0h-5c-1 7-4 12-9 15 8-1 12-7 14-15z" />
                </svg>
              </div>
              <div className="home-competition-progress-copy">
                <p className="home-eyebrow">ROAD TO THE FINALS</p>
                <h3>Championship match confirmed</h3>
                <p>Confirmed finalists and official fixture details.</p>
              </div>
              <ul className="home-confirmed-final-list">
                {confirmedFinals.map(match => {
                  const finalists = getConfirmedFinalists(match);
                  const rawCategory = getMatchCategory(match) ||
                    seasonCategoryMap[String(match.season_id)];
                  const categoryLabel = rawCategory
                    ? getCompetitionCategoryLabel(rawCategory)
                    : match.season?.name || 'Competition final';
                  const validSchedule = getMatchDateKey(match)
                    ? formatMatchSchedule(match)
                    : null;

                  return (
                    <li key={match.id}>
                      <span>{categoryLabel}</span>
                      <Link to={`/results?matchId=${encodeURIComponent(match.id)}`}>
                        <span>{finalists.home.name}</span>
                        <strong>VS</strong>
                        <span>{finalists.away.name}</span>
                      </Link>
                      {validSchedule && (
                        <time>{validSchedule}</time>
                      )}
                    </li>
                  );
                })}
              </ul>
            </aside>
          ) : (
            <aside
              className="home-competition-progress home-competition-progress--awaiting"
              aria-label="Road to the finals"
            >
              <div className="home-championship-emblem" aria-hidden="true">
                <svg viewBox="0 0 64 64">
                  <path d="M20 8h24v7h10v8c0 10-7 18-17 20v7h9v6H18v-6h9v-7c-10-2-17-10-17-20v-8h10V8zm-2 21h5c1 7 4 12 9 15-8-1-12-7-14-15zm28 0h-5c-1 7-4 12-9 15 8-1 12-7 14-15z" />
                </svg>
              </div>
              <div className="home-competition-progress-copy">
                <p className="home-eyebrow">ROAD TO THE FINALS</p>
                <h3>The race for the title continues.</h3>
                <p className="home-finalists-awaiting"><em>Finalists to be confirmed.</em></p>
              </div>
            </aside>
          )}

          {matchesLoading ? (
            <ContentSkeleton variant="matches" className="ui-skeleton-matches-layout" label="Loading homepage matches" />
          ) : matches.length > 0 ? (
            <div className="home-match-grid">
              {matches.map((match, matchIndex) => {
                const homeTeam =
                  typeof match.home_team === 'object'
                    ? match.home_team.name
                    : match.home_team;

                const awayTeam =
                  typeof match.away_team === 'object'
                    ? match.away_team.name
                    : match.away_team;

                const seasonId =
                  match.season_id ||
                  (typeof match.season === 'object'
                    ? match.season?.id
                    : match.season);
                const rawCategory =
                  match.season?.category ||
                  match.category ||
                  seasonCategoryMap[String(seasonId)];
                const categoryLabel = rawCategory
                  ? PUBLIC_CATEGORIES.find(
                    ({ value }) =>
                      value === String(rawCategory).trim().toLowerCase()
                  )?.label ||
                  String(rawCategory)
                    .trim()
                    .replace(/_/g, ' ')
                    .replace(/\b\w/g, (letter) => letter.toUpperCase())
                  : null;

                const homeScore =
                  match.home_score !== null && match.home_score !== undefined
                    ? match.home_score
                    : '-';

                const awayScore =
                  match.away_score !== null && match.away_score !== undefined
                    ? match.away_score
                    : '-';
                const homePenalty = match.home_penalties ?? match.penalty_home;
                const awayPenalty = match.away_penalties ?? match.penalty_away;
                const hasPenaltyScores =
                  (homePenalty !== null && homePenalty !== undefined) ||
                  (awayPenalty !== null && awayPenalty !== undefined);

                const statusCode = getMatchStatusCode(match);
                const statusLabel = getMatchStatusLabel(match);
                const isMatchComplete = ['FINISHED', 'AWARDED'].includes(statusCode);
                const periodLabel = statusCode === 'LIVE'
                  ? getMatchPeriodLabel(match)
                  : null;
                const isScheduledFinal = scheduledFinalIds.has(String(match.id));

                return (
                  <article
                    key={match.id}
                    className={`home-match-card${isScheduledFinal ? ' home-match-card--final' : ''} ui-card-reveal`}
                    style={{ '--ui-reveal-delay': `${Math.min(matchIndex, 5) * 55}ms` }}
                    onClick={() => navigate(`/results?matchId=${match.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/results?matchId=${match.id}`);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={`${homeTeam} versus ${awayTeam}.${categoryLabel ? ` ${categoryLabel} category.` : ''}${isScheduledFinal ? ' Confirmed cup final.' : ''} View match details.`}
                  >
                    <div className="home-match-topline">
                      <span className="home-match-competition">
                        {categoryLabel || match.season?.name || ''}
                      </span>
                      <span className={`home-match-stage${isScheduledFinal ? ' home-match-stage--final' : ''}`}>
                        {getMatchStageLabel(match)}
                      </span>
                    </div>

                    {statusCode === 'VOID' && (
                      <div className="home-match-void">Voided match</div>
                    )}

                    <div className="home-scoreboard">
                      <div className="home-score-team home-score-home">
                        <span className="home-team-side-label">HOME</span>
                        <span className="home-team-name">
                          {homeTeam || 'Home team'}
                        </span>
                      </div>

                      <div className="home-score-centre">
                        <div className="home-score-numbers">
                          <span
                            className={
                              flashMap[match.id]?.home ? 'score-flash' : ''
                            }
                          >
                            {homeScore}
                          </span>
                          <span className="home-score-separator">:</span>
                          <span
                            className={
                              flashMap[match.id]?.away ? 'score-flash' : ''
                            }
                          >
                            {awayScore}
                          </span>
                        </div>

                        {hasPenaltyScores && (
                          <div className="home-penalty-score">
                            Penalties{' '}
                            {homePenalty !== null && homePenalty !== undefined
                              ? homePenalty
                              : '-'}{' '}
                            -{' '}
                            {awayPenalty !== null && awayPenalty !== undefined
                              ? awayPenalty
                              : '-'}
                          </div>
                        )}
                      </div>

                      <div className="home-score-team home-score-away">
                        <span className="home-team-side-label">AWAY</span>
                        <span className="home-team-name">
                          {awayTeam || 'Away team'}
                        </span>
                      </div>
                    </div>

                    <div className="home-match-status-row">
                      <span
                        className={`home-status-badge home-status-${String(
                          statusCode || 'unknown'
                        ).replace(/[^a-zA-Z0-9_-]/g, '')}`}
                      >
                        {statusLabel}
                      </span>

                      {periodLabel && (
                        <span className="home-period-badge">
                          {periodLabel}
                        </span>
                      )}
                    </div>

                    <div className="home-match-details">
                      {categoryLabel && (
                        <div className="home-match-detail">
                          <span className="home-detail-label">CATEGORY</span>
                          <span>{categoryLabel}</span>
                        </div>
                      )}

                      <div className="home-match-detail">
                        <span className="home-detail-label">DATE &amp; TIME</span>
                        <span>{formatMatchSchedule(match)}</span>
                      </div>

                      {match.venue && (
                        <div className="home-match-detail">
                          <span className="home-detail-label">VENUE</span>
                          <span>{match.venue}</span>
                        </div>
                      )}
                    </div>

                    {isMatchComplete && (
                      <div className="home-completed-label">
                        <span aria-hidden="true">✓</span>{' '}
                        {statusCode === 'AWARDED' ? 'Match Complete' : 'Full Time'}
                      </div>
                    )}

                    <div className="home-match-card-footer">
                      View match details <span aria-hidden="true">→</span>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="home-empty-state">
              <div className="home-empty-mark" aria-hidden="true">
                —
              </div>
              <h3>No matches scheduled</h3>
              <p>
                There are no matches available for this date. Please check
                back for upcoming fixtures and results.
              </p>
              <Link className="home-empty-link" to="/results">
                View all results
              </Link>
            </div>
          )}
        </section>

        <SponsorsShowcase />

        <section className="home-section home-teams-section">
          <div className="home-section-heading">
            <div>
              <p className="home-eyebrow">THE COMPETITORS</p>
              <h2>Participating Teams</h2>
              <p className="home-team-profile-hint">
                Select a team to view its profile, fixtures and results.
              </p>
            </div>
            <span className="home-team-count">
              {teamsLoading
                ? 'Loading teams'
                : `${teams.length} ${teams.length === 1 ? 'team' : 'teams'}`}
            </span>
          </div>

          {teamsLoading ? (
            <ContentSkeleton variant="team-cards" label="Loading participating teams" />
          ) : teams.length > 0 ? (
            <div className="home-teams-grid">
              {teams.map((t, teamIndex) => (
                <Link
                  key={t.id}
                  to={`/teams/${encodeURIComponent(t.id)}`}
                  className="home-team-card home-team-card-link ui-card-reveal"
                  style={{ '--ui-reveal-delay': `${Math.min(teamIndex, 8) * 45}ms` }}
                  aria-label={`View ${formatTeamName(t.name)} team profile`}
                >
                  <div className="home-team-emblem" aria-hidden="true">
                    {t.logo ? (
                      <img src={t.logo} alt="" loading="lazy" />
                    ) : (
                      formatTeamName(t.name)
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((word) => word.charAt(0))
                        .join('')
                        .toUpperCase()
                    )}
                  </div>

                  <div className="home-team-card-name">
                    {formatTeamName(t.name)}
                  </div>

                  {championMap[String(t.id)]?.length > 0 && (
                    <div className="home-team-champions">
                      {championMap[String(t.id)].map((label, i) => (
                        <span
                          key={i}
                          className="home-champion-badge"
                          title={`${label} champion`}
                          aria-label={`${label} champion`}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            width="19"
                            height="19"
                            aria-hidden="true"
                            focusable="false"
                          >
                            <path
                              d="M12 2l2.09 6.26L20 9l-4.5 3.26L16.18 20 12 16.8 7.82 20l.68-7.74L4 9l5.91-.74L12 2z"
                              fill={championColors[label] || '#bd913b'}
                            />
                          </svg>
                          <span>{label}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          ) : (
            <div className="home-empty-teams">
              No participating teams are available at the moment.
            </div>
          )}
        </section>

        <footer className="home-footer">
          <div className="home-footer-mark">UUC</div>
          <div>
            <strong>UBAKALA UNITY CUP</strong>
            <p>Football. Community. Unity.</p>
          </div>
        </footer>
      </div>
    </main>
  );
}
