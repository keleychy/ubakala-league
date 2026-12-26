
import React, { useState, useRef, useEffect } from 'react';
import { api, isAppsScriptReadApiEnabled } from '../api/api';
import { Link, useNavigate } from 'react-router-dom';
import './Results.css';
import './Home.css';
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
  getMatchStageLabel,
  getMatchStatusCode,
  getMatchStatusLabel,
  isFinalMatch,
  PUBLIC_CATEGORIES,
  shiftDateKey
} from '../utils/competition';

export default function Home() {
  const predictionsAnnouncementActive = usePredictionsAnnouncement();
  const supportAnnouncementActive = useSupportAnnouncement();
  const [teams, setTeams] = useState([]);
  const [matches, setMatches] = useState([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [teamsLoading, setTeamsLoading] = useState(true);
  const [showingTomorrow, setShowingTomorrow] = useState(false);
  const [showingUpcoming, setShowingUpcoming] = useState(false);
  const [teamsLoadedOnce, setTeamsLoadedOnce] = useState(false);
  const [matchesLoadedOnce, setMatchesLoadedOnce] = useState(false);
  const [championMap, setChampionMap] = useState({});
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

        await Promise.all(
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

              const seasonId = seasons[0].id;
              const seasonMatches = await api.getMatches({
                season: seasonId
              });

              if (!seasonMatches || seasonMatches.length === 0) return;

              const finalCandidates = seasonMatches.filter(isFinalMatch);

              const finalMatch =
                finalCandidates.find(
                  (m) =>
                    m.home_score !== null &&
                    m.away_score !== null &&
                    m.home_score !== m.away_score
                ) ||
                finalCandidates.find(
                  (m) =>
                    m.penalty_home !== null ||
                    m.penalty_away !== null
                ) ||
                finalCandidates[0];

              if (!finalMatch) return;

              let winnerId = null;

              if (
                finalMatch.home_score !== null &&
                finalMatch.away_score !== null &&
                finalMatch.home_score !== finalMatch.away_score
              ) {
                winnerId =
                  finalMatch.home_score > finalMatch.away_score
                    ? finalMatch.home_team?.id || finalMatch.home_team
                    : finalMatch.away_team?.id || finalMatch.away_team;
              } else if (
                finalMatch.penalty_home !== null &&
                finalMatch.penalty_away !== null &&
                finalMatch.penalty_home !== finalMatch.penalty_away
              ) {
                winnerId =
                  finalMatch.penalty_home > finalMatch.penalty_away
                    ? finalMatch.home_team?.id || finalMatch.home_team
                    : finalMatch.away_team?.id || finalMatch.away_team;
              }

              if (winnerId) {
                const id = String(winnerId);
                map[id] = map[id] || [];

                if (!map[id].includes(label)) {
                  map[id].push(label);
                }
              }
            } catch (err) {
              // Preserve existing behaviour: ignore category failures.
            }
          })
        );

        if (mounted) setChampionMap(map);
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

          {matchesLoading ? (
            <div className="ui-skeleton-grid home-loading-skeleton" role="status" aria-label="Loading matches">
              {[0, 1, 2].map((item) => (
                <div className="ui-skeleton-card" key={item} aria-hidden="true">
                  <div className="ui-skeleton" />
                  <div className="ui-skeleton" />
                  <div className="ui-skeleton" />
                </div>
              ))}
            </div>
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

                return (
                  <article
                    key={match.id}
                    className="home-match-card ui-card-reveal"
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
                    aria-label={`${homeTeam} versus ${awayTeam}.${categoryLabel ? ` ${categoryLabel} category.` : ''} View match details.`}
                  >
                    <div className="home-match-topline">
                      <span className="home-match-competition">
                        {categoryLabel || match.season?.name || ''}
                      </span>
                      <span className="home-match-stage">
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
            <div className="ui-skeleton-grid home-loading-skeleton" role="status" aria-label="Loading teams">
              {[0, 1, 2].map((item) => (
                <div className="ui-skeleton-card" key={item} aria-hidden="true">
                  <div className="ui-skeleton" />
                  <div className="ui-skeleton" />
                  <div className="ui-skeleton" />
                </div>
              ))}
            </div>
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
