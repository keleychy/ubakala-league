import React from 'react';
import { render, screen } from '@testing-library/react';
import ContentSkeleton from './ContentSkeleton';

describe('ContentSkeleton', () => {
  test('renders table headers and rows with the requested columns without row cards', () => {
    const { container } = render(
      <ContentSkeleton variant="table" count={3} columns={10} label="Loading standings" />
    );

    expect(screen.getByRole('status', { name: 'Loading standings' })).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelectorAll('.ui-skeleton-table-row')).toHaveLength(4);
    expect(container.querySelectorAll('.ui-skeleton-table-row .ui-skeleton-line')).toHaveLength(40);
    expect(container.querySelector('.ui-skeleton-card')).not.toBeInTheDocument();
  });

  test('renders form controls that match the specified field types', () => {
    const { container } = render(
      <ContentSkeleton
        variant="form"
        fieldTypes={['select', 'textarea', 'input']}
        label="Loading team profile form"
      />
    );

    expect(container.querySelectorAll('.ui-skeleton-field-select')).toHaveLength(1);
    expect(container.querySelectorAll('.ui-skeleton-field-textarea')).toHaveLength(1);
    expect(container.querySelectorAll('.ui-skeleton-field-input')).toHaveLength(1);
  });

  test('renders public news cards with image, byline, headline, excerpt and footer placeholders', () => {
    const { container } = render(<ContentSkeleton variant="news-cards" count={6} label="Loading news" />);

    expect(container.querySelectorAll('.ui-skeleton-news-card')).toHaveLength(6);
    expect(container.querySelectorAll('.ui-skeleton-news-image')).toHaveLength(6);
    expect(container.querySelectorAll('.ui-skeleton-news-title')).toHaveLength(6);
    expect(container.querySelectorAll('.ui-skeleton-news-excerpt')).toHaveLength(6);
  });

  test('renders team tiles with emblem and name placeholders', () => {
    const { container } = render(<ContentSkeleton variant="team-cards" count={8} label="Loading teams" />);

    expect(container.querySelectorAll('.ui-skeleton-team-card')).toHaveLength(8);
    expect(container.querySelectorAll('.ui-skeleton-team-emblem')).toHaveLength(8);
    expect(container.querySelectorAll('.ui-skeleton-team-name')).toHaveLength(8);
  });

  test('renders compact label and value placeholders for statistics', () => {
    const { container } = render(<ContentSkeleton variant="statistics" count={4} label="Loading summary" />);

    expect(container.querySelectorAll('.ui-skeleton-statistic')).toHaveLength(4);
    expect(container.querySelectorAll('.ui-skeleton-statistic-label')).toHaveLength(4);
    expect(container.querySelectorAll('.ui-skeleton-statistic-value')).toHaveLength(4);
  });

  test('renders match editor cards with match details, editable controls and score inputs', () => {
    const { container } = render(<ContentSkeleton variant="match-editor" count={4} label="Loading matches" />);

    expect(container.querySelectorAll('.ui-skeleton-match-editor')).toHaveLength(4);
    expect(container.querySelectorAll('.ui-skeleton-editor-control')).toHaveLength(16);
    expect(container.querySelectorAll('.ui-skeleton-editor-score')).toHaveLength(8);
  });

  test('renders profile content and plain text layouts without forcing generic cards', () => {
    const profile = render(<ContentSkeleton variant="profile" label="Loading profile" />);
    expect(profile.container.querySelector('.ui-skeleton-profile-header')).toBeInTheDocument();
    expect(profile.container.querySelector('.ui-skeleton-profile-section')).toBeInTheDocument();

    const text = render(<ContentSkeleton variant="text" label="Loading content" />);
    expect(text.container.querySelector('.ui-skeleton-text-block')).toBeInTheDocument();
    expect(text.container.querySelector('.ui-skeleton-card')).not.toBeInTheDocument();
  });
});
