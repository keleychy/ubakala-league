import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/api';
import {
    formatMatchSchedule,
    getCompetitionCategoryLabel,
    getMatchCategory,
    getMatchPeriodLabel,
    getMatchStageLabel,
    getMatchStatusCode,
    getMatchStatusLabel
} from '../utils/competition';
import './MatchDetail.css';

function getTeam(match, side) {
    const team = match?.[`${side}_team`];
    return {
        id: match?.[`${side}_team_id`] ?? (typeof team === 'object' ? team?.id : ''),
        name: match?.[`${side}_team_name`] ??
            (typeof team === 'object' ? team?.name : team) ?? 'Team'
    };
}

function isValidScore(value) {
    return value !== null && value !== undefined && value !== '' &&
        Number.isSafeInteger(Number(value)) && Number(value) >= 0;
}

export default function MatchDetail({ matchId: suppliedMatchId }) {
    const params = useParams();
    const navigate = useNavigate();
    const matchId = suppliedMatchId ?? params.matchId;
    const [matches, setMatches] = useState(null);
    const [teams, setTeams] = useState([]);
    const [error, setError] = useState('');

    useEffect(() => {
        let mounted = true;

        Promise.all([api.getMatches(), api.getTeams()])
            .then(([matchData, teamData]) => {
                if (!mounted) return;
                setMatches(Array.isArray(matchData) ? matchData : matchData?.results || []);
                setTeams(Array.isArray(teamData) ? teamData : teamData?.results || []);
            })
            .catch(fetchError => {
                if (!mounted) return;
                setError(fetchError?.message || 'Unable to load this match.');
            });

        return () => {
            mounted = false;
        };
    }, [matchId]);

    const match = useMemo(() => {
        if (!matches) return null;
        return matches.find(item => String(item.id) === String(matchId));
    }, [matches, matchId]);

    const logoById = useMemo(() => {
        return new Map((teams || []).map(team => [String(team.id), team.logo]).filter(([, logo]) => logo));
    }, [teams]);

    if (!matchId) {
        return (
            <main className="match-detail-page">
                <section className="match-detail-state" role="alert">
                    <h1>Match unavailable</h1>
                    <p>No match identifier was provided.</p>
                    <Link to="/results">View all results</Link>
                </section>
            </main>
        );
    }

    if (matches === null && !error) {
        return (
            <main className="match-detail-page">
                <section className="match-detail-state" aria-live="polite">Loading match details…</section>
            </main>
        );
    }

    if (error) {
        return (
            <main className="match-detail-page">
                <section className="match-detail-state" role="alert">
                    <h1>Match unavailable</h1>
                    <p>{error}</p>
                    <Link to="/results">View all results</Link>
                </section>
            </main>
        );
    }

    if (!match) {
        return (
            <main className="match-detail-page">
                <section className="match-detail-state" role="alert">
                    <h1>Match unavailable</h1>
                    <p>This match identifier could not be found.</p>
                    <Link to="/results">View all results</Link>
                </section>
            </main>
        );
    }

    const home = getTeam(match, 'home');
    const away = getTeam(match, 'away');
    const homeLogo = logoById.get(String(home.id)) || match.home_team?.logo;
    const awayLogo = logoById.get(String(away.id)) || match.away_team?.logo;
    const status = getMatchStatusCode(match);
    const period = status === 'LIVE' ? getMatchPeriodLabel(match) : null;
    const category = getMatchCategory(match);
    const homePenalty = match.home_penalties ?? match.penalty_home;
    const awayPenalty = match.away_penalties ?? match.penalty_away;
    const hasPenalties = isValidScore(homePenalty) && isValidScore(awayPenalty);
    const hasScores = isValidScore(match.home_score) && isValidScore(match.away_score);
    const seasonName = match.season?.name || match.season_name || '';
    const matchNumber = match.match_number ?? match.matchday;
    const awardedWinnerId = match.awarded_winner_team_id ?? match.awarded_to_id ??
        (typeof match.awarded_to === 'object' ? match.awarded_to?.id : match.awarded_to);
    const isAwarded = status === 'AWARDED';
    const isVoid = status === 'VOID' || match.void === true;
    const isCancelled = status === 'CANCELLED';
    const homeYellowCards = isValidScore(match.home_yellow_cards)
        ? Number(match.home_yellow_cards)
        : null;
    const awayYellowCards = isValidScore(match.away_yellow_cards)
        ? Number(match.away_yellow_cards)
        : null;
    const homeRedCards = isValidScore(match.home_red_cards)
        ? Number(match.home_red_cards)
        : null;
    const awayRedCards = isValidScore(match.away_red_cards)
        ? Number(match.away_red_cards)
        : null;
    const showYellowCards = homeYellowCards !== null && awayYellowCards !== null &&
        !isVoid && !isCancelled;
    const showRedCards = homeRedCards !== null && awayRedCards !== null &&
        !isVoid && !isCancelled;
    const originalHomeScore = match.official_home_score ?? match.original_home_score;
    const originalAwayScore = match.official_away_score ?? match.original_away_score;
    const showOriginalScore = isAwarded &&
        isValidScore(originalHomeScore) && isValidScore(originalAwayScore);

    return (
        <main className="match-detail-page">
            <section className="match-detail-card" aria-labelledby="match-detail-title">
                <button className="match-detail-back" type="button" onClick={() => navigate(-1)}>← Back to previous listing</button>
                <header className="match-detail-header">
                    <p>{category ? getCompetitionCategoryLabel(category) : 'Competition match'}</p>
                    <h1 id="match-detail-title">{getMatchStageLabel(match)}</h1>
                    <span className={`match-detail-status match-detail-status--${String(status || 'unknown').toLowerCase()}`}>
                        {getMatchStatusLabel(match)}{period ? ` · ${period}` : ''}
                    </span>
                    {(seasonName || matchNumber) && (
                        <div className="match-detail-meta">
                            {seasonName && <span>{seasonName}</span>}
                            {matchNumber && <span>{match.match_number ? `Match ${matchNumber}` : `Matchday ${matchNumber}`}</span>}
                        </div>
                    )}
                </header>

                <div className="match-detail-teams">
                    <div className="match-detail-team">
                        <div className="match-detail-logo" aria-hidden="true">
                            {homeLogo ? <img src={homeLogo} alt="" /> : home.name.slice(0, 2).toUpperCase()
                            }
                        </div>
                        {home.id ? (
                            <Link to={`/teams/${encodeURIComponent(home.id)}`}>{home.name}</Link>
                        ) : <strong>{home.name}</strong>}
                    </div>

                    <div className="match-detail-score" aria-label="Match score">
                        {hasScores ? (
                            <>
                                <span>{match.home_score}</span>
                                <em>VS</em>
                                <span>{match.away_score}</span>
                            </>
                        ) : (
                            <em>VS</em>
                        )}
                        {hasPenalties && <small>Penalties {homePenalty} - {awayPenalty}</small>}
                        {showOriginalScore && (
                            <small>Original score {originalHomeScore} - {originalAwayScore}</small>
                        )}
                    </div>

                    <div className="match-detail-team">
                        <div className="match-detail-logo" aria-hidden="true">
                            {awayLogo ? <img src={awayLogo} alt="" /> : away.name.slice(0, 2).toUpperCase()
                            }
                        </div>
                        {away.id ? (
                            <Link to={`/teams/${encodeURIComponent(away.id)}`}>{away.name}</Link>
                        ) : <strong>{away.name}</strong>}
                    </div>
                </div>

                {(showYellowCards || showRedCards) && (
                    <div className="match-detail-discipline" aria-label="Match discipline">
                        {showYellowCards && (
                            <div
                                className="match-detail-discipline-kind"
                                role="group"
                                aria-label={`Yellow cards: ${home.name} ${homeYellowCards}, ${away.name} ${awayYellowCards}`}
                            >
                                <span className="match-detail-discipline-label">Yellow cards</span>
                                <span>
                                    <span className="match-detail-discipline-team">Home</span>
                                    <span className="match-detail-yellow-card" role="img" aria-label="Yellow card" />
                                    {homeYellowCards}
                                </span>
                                <span>
                                    <span className="match-detail-discipline-team">Away</span>
                                    <span className="match-detail-yellow-card" role="img" aria-label="Yellow card" />
                                    {awayYellowCards}
                                </span>
                            </div>
                        )}
                        {showRedCards && (
                            <div
                                className="match-detail-discipline-kind"
                                role="group"
                                aria-label={`Red cards: ${home.name} ${homeRedCards}, ${away.name} ${awayRedCards}`}
                            >
                                <span className="match-detail-discipline-label">Red cards</span>
                                <span>
                                    <span className="match-detail-discipline-team">Home</span>
                                    <span className="match-detail-red-card" role="img" aria-label="Red card" />
                                    {homeRedCards}
                                </span>
                                <span>
                                    <span className="match-detail-discipline-team">Away</span>
                                    <span className="match-detail-red-card" role="img" aria-label="Red card" />
                                    {awayRedCards}
                                </span>
                            </div>
                        )}
                    </div>
                )}

                <dl className="match-detail-facts">
                    <div>
                        <dt>Date &amp; kick-off</dt>
                        <dd>{getMatchSchedule(match) === 'Date to be confirmed' ? 'Date and kick-off to be confirmed' : getMatchSchedule(match)}</dd>
                    </div>
                    <div>
                        <dt>Venue</dt>
                        <dd>{match.venue || match.location || 'Venue to be confirmed'}</dd>
                    </div>
                    <div>
                        <dt>Match status</dt>
                        <dd>{getMatchStatusLabel(match)}{period ? ` · ${period}` : ''}</dd>
                    </div>
                    <div>
                        <dt>Match ID</dt>
                        <dd>{match.id}</dd>
                    </div>
                </dl>
                {(isAwarded || isVoid || isCancelled) && (
                    <div className="match-detail-notice" role="status">
                        {isAwarded && (
                            <p>
                                <strong>Match awarded.</strong>
                                {match.award_reason || match.awarded_reason
                                    ? ` ${match.award_reason || match.awarded_reason}`
                                    : ''}
                                {awardedWinnerId && String(awardedWinnerId) === String(home.id)
                                    ? ` Awarded to: ${home.name}.`
                                    : awardedWinnerId && String(awardedWinnerId) === String(away.id)
                                        ? ` Awarded to: ${away.name}.`
                                        : ''}
                            </p>
                        )}
                        {isVoid && <p><strong>Fixture declared void.</strong></p>}
                        {isCancelled && <p><strong>Fixture cancelled.</strong></p>}
                    </div>
                )}
            </section>
        </main>
    );
}

function getMatchSchedule(match) {
    return formatMatchSchedule(match);
}
