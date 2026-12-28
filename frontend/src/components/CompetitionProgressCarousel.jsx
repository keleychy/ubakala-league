import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    formatMatchSchedule,
    getMatchDateKey,
    getMatchStatusLabel
} from '../utils/competition';

const ROTATION_INTERVAL = 7000;
const MANUAL_PAUSE = 8000;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function readReducedMotionPreference() {
    return typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getTeamRecord(teams, id) {
    return teams.find(team => String(team.id) === String(id));
}

function getInitials(name) {
    return String(name || '')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(word => word.charAt(0))
        .join('')
        .toUpperCase();
}

function TeamIdentity({ team, teams, className = '' }) {
    const record = getTeamRecord(teams, team.id);

    return (
        <Link
            className={`home-progress-team ${className}`.trim()}
            to={`/teams/${encodeURIComponent(team.id)}`}
        >
            <span className="home-progress-team-mark" aria-hidden="true">
                {record?.logo ? (
                    <img src={record.logo} alt="" loading="lazy" />
                ) : (
                    getInitials(team.name)
                )}
            </span>
            <span className="home-progress-team-name">{team.name}</span>
        </Link>
    );
}

function hasScore(value) {
    return value !== null && value !== undefined && value !== '' &&
        Number.isSafeInteger(Number(value)) && Number(value) >= 0;
}

function getSeasonTitle(match) {
    const year = match?.season?.year ||
        String(match?.season?.name || '').match(/\b\d{4}\b/)?.[0];
    return year ? `UBAKALA UNITY CUP ${year}` : 'UBAKALA UNITY CUP';
}

function FinalDetails({ match }) {
    const schedule = getMatchDateKey(match) ? formatMatchSchedule(match) : null;

    return (
        <div className="home-progress-final-details">
            <span className="home-progress-status">{getMatchStatusLabel(match)}</span>
            {schedule && <time>{schedule}</time>}
            {match.venue && <span>{match.venue}</span>}
        </div>
    );
}

function CompetitionSlide({ progress, teams }) {
    if (progress.state === 'CHAMPIONS') {
        const { match, champion, runnerUp } = progress;
        const hasRegularScore = hasScore(match.home_score) && hasScore(match.away_score);
        const homePenalties = match.home_penalties ?? match.penalty_home;
        const awayPenalties = match.away_penalties ?? match.penalty_away;
        const hasPenaltyScore = hasScore(homePenalties) && hasScore(awayPenalties);
        const title = getSeasonTitle(match);

        return (
            <div className="home-progress-slide home-progress-slide--champions" key={progress.category}>
                <div className="home-progress-copy">
                    <p className="home-eyebrow">{title}</p>
                    <h3>{progress.label}</h3>
                    <div className="home-progress-champions-heading">
                        <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
                            <path d="M20 8h24v7h10v8c0 10-7 18-17 20v7h9v6H18v-6h9v-7c-10-2-17-10-17-20v-8h10V8zm-2 21h5c1 7 4 12 9 15-8-1-12-7-14-15zm28 0h-5c-1 7-4 12-9 15 8-1 12-7 14-15z" />
                        </svg>
                        <p className="home-progress-state-label">CHAMPIONS</p>
                    </div>
                </div>
                <div className="home-progress-championship">
                    <div className="home-progress-champion">
                        <span className="home-progress-role">Official champions</span>
                        <TeamIdentity team={champion} teams={teams} className="home-progress-team--champion" />
                        <span className="home-progress-recognition">CHAMPIONS OF {title}</span>
                    </div>
                    <div className="home-progress-runner-up">
                        <span className="home-progress-role">Runners-up</span>
                        <TeamIdentity team={runnerUp} teams={teams} />
                    </div>
                    <div className="home-progress-score" aria-label="Official final score">
                        {hasRegularScore
                            ? `${match.home_score} - ${match.away_score}`
                            : getMatchStatusLabel(match)}
                        {hasPenaltyScore && (
                            <span>Penalties {homePenalties} - {awayPenalties}</span>
                        )}
                    </div>
                    {match.id && (
                        <Link
                            className="home-progress-match-link"
                            to={`/results?matchId=${encodeURIComponent(match.id)}`}
                        >
                            Final details <span aria-hidden="true">→</span>
                        </Link>
                    )}
                </div>
            </div>
        );
    }

    if (progress.state === 'GRAND_FINAL') {
        const { match, finalists } = progress;

        return (
            <div className="home-progress-slide home-progress-slide--final" key={progress.category}>
                <div className="home-progress-copy">
                    <p className="home-eyebrow">THE GRAND FINAL</p>
                    <h3>{progress.label}</h3>
                    {progress.resultPending && (
                        <p className="home-progress-result-pending">
                            Official result awaiting confirmation.
                        </p>
                    )}
                </div>
                <div className="home-progress-final-content">
                    <div className="home-progress-finalists">
                        <TeamIdentity team={finalists.home} teams={teams} />
                        <span className="home-progress-versus">VS</span>
                        <TeamIdentity team={finalists.away} teams={teams} />
                    </div>
                    <FinalDetails match={match} />
                    {match.id && (
                        <Link
                            className="home-progress-match-link"
                            to={`/results?matchId=${encodeURIComponent(match.id)}`}
                        >
                            Match details <span aria-hidden="true">→</span>
                        </Link>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="home-progress-slide home-progress-slide--awaiting" key={progress.category}>
            <div className="home-progress-copy">
                <p className="home-eyebrow">ROAD TO THE FINALS</p>
                <h3>{progress.label}</h3>
            </div>
            <div className="home-progress-awaiting-copy">
                <p>The race for the title continues.</p>
                <span>Finalists to be confirmed.</span>
            </div>
        </div>
    );
}

export default function CompetitionProgressCarousel({ progress, teams = [] }) {
    const slides = progress || [];
    const [activeIndex, setActiveIndex] = useState(0);
    const [isHovered, setIsHovered] = useState(false);
    const [isFocused, setIsFocused] = useState(false);
    const [manualPause, setManualPause] = useState(false);
    const [reducedMotion, setReducedMotion] = useState(readReducedMotionPreference);
    const pauseTimeoutRef = useRef(null);
    const carouselRef = useRef(null);

    useEffect(() => {
        if (activeIndex >= slides.length) setActiveIndex(0);
    }, [activeIndex, slides.length]);

    useEffect(() => {
        if (reducedMotion || isHovered || isFocused || manualPause || slides.length < 2) {
            return undefined;
        }

        const intervalId = window.setInterval(() => {
            setActiveIndex(index => (index + 1) % slides.length);
        }, ROTATION_INTERVAL);
        return () => window.clearInterval(intervalId);
    }, [isFocused, isHovered, manualPause, reducedMotion, slides.length]);

    useEffect(() => {
        if (typeof window.matchMedia !== 'function') return undefined;

        const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
        const updatePreference = event => setReducedMotion(event.matches);
        if (mediaQuery.addEventListener) {
            mediaQuery.addEventListener('change', updatePreference);
            return () => mediaQuery.removeEventListener('change', updatePreference);
        }
        mediaQuery.addListener?.(updatePreference);
        return () => mediaQuery.removeListener?.(updatePreference);
    }, []);

    useEffect(() => () => {
        if (pauseTimeoutRef.current) window.clearTimeout(pauseTimeoutRef.current);
    }, []);

    if (!slides.length) return null;

    const pauseAfterInteraction = () => {
        setManualPause(true);
        if (pauseTimeoutRef.current) window.clearTimeout(pauseTimeoutRef.current);
        pauseTimeoutRef.current = window.setTimeout(() => {
            setManualPause(false);
            pauseTimeoutRef.current = null;
        }, MANUAL_PAUSE);
    };

    const navigateTo = index => {
        setActiveIndex((index + slides.length) % slides.length);
        pauseAfterInteraction();
    };

    const navigateBy = offset => navigateTo(activeIndex + offset);
    const activeSlide = slides[activeIndex];

    return (
        <section
            ref={carouselRef}
            className="home-progress-carousel"
            role="region"
            aria-label="Competition progress"
            aria-roledescription="carousel"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => {
                setIsHovered(false);
                pauseAfterInteraction();
            }}
            onFocusCapture={() => setIsFocused(true)}
            onBlurCapture={event => {
                if (!carouselRef.current?.contains(event.relatedTarget)) {
                    setIsFocused(false);
                    pauseAfterInteraction();
                }
            }}
            onKeyDown={event => {
                if (event.key === 'ArrowLeft') {
                    event.preventDefault();
                    navigateBy(-1);
                } else if (event.key === 'ArrowRight') {
                    event.preventDefault();
                    navigateBy(1);
                }
            }}
        >
            <div
                className="home-progress-carousel-slide"
                role="group"
                aria-roledescription="slide"
                aria-label={`${activeIndex + 1} of ${slides.length}: ${activeSlide.label}`}
            >
                <CompetitionSlide progress={activeSlide} teams={teams} />
            </div>
            <nav className="home-progress-carousel-controls" aria-label="Competition categories">
                <div className="home-progress-carousel-arrows">
                    <button
                        type="button"
                        aria-label="Previous category"
                        onClick={() => navigateBy(-1)}
                    >
                        <span aria-hidden="true">‹</span>
                    </button>
                    <button
                        type="button"
                        aria-label="Next category"
                        onClick={() => navigateBy(1)}
                    >
                        <span aria-hidden="true">›</span>
                    </button>
                </div>
                <div className="home-progress-carousel-indicators">
                    {slides.map((slide, index) => (
                        <button
                            key={slide.category}
                            type="button"
                            aria-label={`Show ${slide.label}`}
                            aria-current={index === activeIndex ? 'true' : undefined}
                            onClick={() => navigateTo(index)}
                        >
                            <span aria-hidden="true" />
                        </button>
                    ))}
                </div>
            </nav>
        </section>
    );
}