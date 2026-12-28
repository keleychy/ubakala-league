import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CompetitionProgressCarousel from './CompetitionProgressCarousel';
import { HOMEPAGE_CATEGORY_ORDER, PUBLIC_CATEGORIES } from '../utils/competition';

const progress = HOMEPAGE_CATEGORY_ORDER.map(category => ({
    category,
    label: PUBLIC_CATEGORIES.find(item => item.value === category).label,
    state: 'ROAD_TO_FINALS',
    match: null
}));

function renderCarousel(slides = progress) {
    return render(
        <MemoryRouter>
            <CompetitionProgressCarousel progress={slides} />
        </MemoryRouter>
    );
}

afterEach(() => {
    jest.useRealTimers();
});

test('automatically rotates in the required category order', () => {
    jest.useFakeTimers();
    const { unmount } = renderCarousel();

    expect(screen.getByRole('group', { name: '1 of 4: Junior Boys' })).toBeInTheDocument();
    act(() => jest.advanceTimersByTime(7000));
    expect(screen.getByRole('group', { name: '2 of 4: Girls' })).toBeInTheDocument();
    act(() => jest.advanceTimersByTime(21000));
    expect(screen.getByRole('group', { name: '1 of 4: Junior Boys' })).toBeInTheDocument();

    unmount();
    expect(jest.getTimerCount()).toBe(0);
});

test('supports previous, next, direct selection, and keyboard navigation', () => {
    renderCarousel();
    const carousel = screen.getByRole('region', { name: 'Competition progress' });

    fireEvent.click(screen.getByRole('button', { name: 'Next category' }));
    expect(screen.getByRole('group', { name: '2 of 4: Girls' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show Senior Boys' }));
    expect(screen.getByRole('group', { name: '4 of 4: Senior Boys' })).toBeInTheDocument();
    fireEvent.keyDown(carousel, { key: 'ArrowLeft' });
    expect(screen.getByRole('group', { name: '3 of 4: Intermediate' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous category' }));
    expect(screen.getByRole('group', { name: '2 of 4: Girls' })).toBeInTheDocument();
});

test('pauses after manual navigation and resumes after inactivity', () => {
    jest.useFakeTimers();
    const { unmount } = renderCarousel();

    const nextButton = screen.getByRole('button', { name: 'Next category' });
    fireEvent.click(nextButton);
    fireEvent.blur(nextButton, { relatedTarget: null });
    act(() => jest.advanceTimersByTime(7000));
    expect(screen.getByRole('group', { name: '2 of 4: Girls' })).toBeInTheDocument();
    act(() => jest.advanceTimersByTime(8000));
    expect(screen.getByRole('group', { name: '2 of 4: Girls' })).toBeInTheDocument();
    act(() => jest.advanceTimersByTime(7000));
    expect(screen.getByRole('group', { name: '3 of 4: Intermediate' })).toBeInTheDocument();

    unmount();
});

test('does not auto-rotate when reduced motion is requested', () => {
    jest.useFakeTimers();
    const originalMatchMedia = window.matchMedia;
    const removeEventListener = jest.fn();
    window.matchMedia = jest.fn(() => ({
        matches: true,
        addEventListener: jest.fn(),
        removeEventListener
    }));
    const { unmount } = renderCarousel();

    act(() => jest.advanceTimersByTime(28000));
    expect(screen.getByRole('group', { name: '1 of 4: Junior Boys' })).toBeInTheDocument();
    unmount();
    expect(removeEventListener).toHaveBeenCalled();

    if (originalMatchMedia) {
        window.matchMedia = originalMatchMedia;
    } else {
        delete window.matchMedia;
    }
});

test('displays independent champion and grand-final slide content', () => {
    const mixedProgress = [
        progress[0],
        {
            ...progress[1],
            state: 'CHAMPIONS',
            match: {
                id: 'girls-final',
                status: 'FINISHED',
                home_score: 0,
                away_score: 0,
                home_penalties: 7,
                away_penalties: 6,
                season: { year: 2026 }
            },
            champion: { id: 'girls-winner', name: 'Girls Champion' },
            runnerUp: { id: 'girls-runner', name: 'Girls Runner-up' }
        },
        {
            ...progress[2],
            state: 'GRAND_FINAL',
            match: {
                id: 'intermediate-final',
                status: 'SCHEDULED',
                match_date: '2027-01-03',
                venue: 'Unity Field'
            },
            finalists: {
                home: { id: 'intermediate-home', name: 'Intermediate Home' },
                away: { id: 'intermediate-away', name: 'Intermediate Away' }
            }
        },
        progress[3]
    ];
    renderCarousel(mixedProgress);
    fireEvent.click(screen.getByRole('button', { name: 'Show Girls' }));

    expect(screen.getByText('Girls Champion')).toBeInTheDocument();
    expect(screen.getByText('Girls Runner-up')).toBeInTheDocument();
    expect(screen.getByText('0 - 0')).toBeInTheDocument();
    expect(screen.getByText('Penalties 7 - 6')).toBeInTheDocument();
    expect(screen.getByText('CHAMPIONS OF UBAKALA UNITY CUP 2026')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show Intermediate' }));
    expect(screen.getByText('Intermediate Home')).toBeInTheDocument();
    expect(screen.getByText('Intermediate Away')).toBeInTheDocument();
    expect(screen.getByText('Unity Field')).toBeInTheDocument();
});