import React from 'react';

const VARIANT_COUNTS = {
  cards: 3,
  dashboard: 6,
  form: 1,
  matches: 3,
  table: 1,
  bracket: 1,
  'article-list': 5,
  article: 1
};

function SkeletonLines({ count = 3 }) {
  return Array.from({ length: count }, (_, index) => (
    <span className="ui-skeleton-line" key={index} />
  ));
}

function SkeletonCard({ variant }) {
  if (variant === 'matches') {
    return (
      <div className="ui-skeleton-card ui-skeleton-match" aria-hidden="true">
        <SkeletonLines count={1} />
        <div className="ui-skeleton-match-teams">
          <SkeletonLines count={2} />
          <span className="ui-skeleton-match-score" />
          <SkeletonLines count={2} />
        </div>
        <SkeletonLines count={1} />
      </div>
    );
  }

  if (variant === 'form') {
    return (
      <div className="ui-skeleton-form" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <div className="ui-skeleton-field" key={index}>
            <span className="ui-skeleton-line ui-skeleton-field-label" />
            <span className="ui-skeleton-line ui-skeleton-field-input" />
          </div>
        ))}
        <span className="ui-skeleton-line ui-skeleton-action" />
      </div>
    );
  }

  return (
    <div className={`ui-skeleton-card ui-skeleton-${variant}`} aria-hidden="true">
      {variant === 'dashboard' && <span className="ui-skeleton-line ui-skeleton-stat-icon" />}
      <SkeletonLines count={variant === 'dashboard' ? 3 : 4} />
    </div>
  );
}

export default function ContentSkeleton({
  variant = 'cards',
  count = VARIANT_COUNTS[variant] || 3,
  label = 'Loading content',
  className = ''
}) {
  const isArticle = variant === 'article';
  const isArticleList = variant === 'article-list';
  const isInline = variant === 'inline';
  const isForm = variant === 'form';
  const isTable = variant === 'table';
  const isBracket = variant === 'bracket';
  const isDashboard = variant === 'dashboard';
  const containerClass = [
    'ui-skeleton-layout',
    isForm ? 'ui-skeleton-form-layout' : '',
    isTable ? 'ui-skeleton-table-layout' : '',
    isBracket ? 'ui-skeleton-bracket-layout' : '',
    isArticle ? 'ui-skeleton-article-layout' : '',
    isArticleList ? 'ui-skeleton-article-list-layout' : '',
    isInline ? 'ui-skeleton-inline-layout' : '',
    isDashboard ? 'ui-skeleton-dashboard-layout' : '',
    className
  ].filter(Boolean).join(' ');
  const Container = isInline ? 'span' : 'div';

  return (
    <Container
      className={containerClass}
      role="status"
      aria-label={label}
      aria-busy="true"
    >
      {isInline ? (
        <span className="ui-skeleton-line ui-skeleton-inline" aria-hidden="true" />
      ) : isArticle ? (
        <div className="ui-skeleton-article" aria-hidden="true">
          <SkeletonLines count={1} />
          <SkeletonLines count={2} />
          <span className="ui-skeleton-article-image" />
          <SkeletonLines count={7} />
        </div>
      ) : isTable ? (
        <div className="ui-skeleton-table" aria-hidden="true">
          <div className="ui-skeleton-table-row ui-skeleton-table-head">
            <SkeletonLines count={6} />
          </div>
          {Array.from({ length: count }, (_, index) => (
            <div className="ui-skeleton-table-row" key={index}>
              <SkeletonLines count={6} />
            </div>
          ))}
        </div>
      ) : isBracket ? (
        <div className="ui-skeleton-bracket" aria-hidden="true">
          {[
            ['Quarterfinals', 4],
            ['Semifinals', 2],
            ['Third place', 1],
            ['Final', 1]
          ].map(([stage, matchCount]) => (
            <section className="ui-skeleton-bracket-column" key={stage}>
              <span className="ui-skeleton-line ui-skeleton-bracket-heading" />
              {Array.from({ length: matchCount }, (_, index) => (
                <div className="ui-skeleton-bracket-match" key={`${stage}-${index}`}>
                  <SkeletonLines count={1} />
                  <SkeletonLines count={1} />
                  <SkeletonLines count={1} />
                </div>
              ))}
            </section>
          ))}
        </div>
      ) : isArticleList ? (
        <div className="ui-skeleton-article-list" aria-hidden="true">
          {Array.from({ length: count }, (_, index) => (
            <div className="ui-skeleton-article-row" key={index}>
              <span className="ui-skeleton-article-thumb" />
              <div className="ui-skeleton-article-copy">
                <SkeletonLines count={3} />
              </div>
              <div className="ui-skeleton-article-actions">
                <span />
                <span />
                <span />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="ui-skeleton-grid">
          {Array.from({ length: count }, (_, index) => (
            <SkeletonCard key={index} variant={variant} />
          ))}
        </div>
      )}
    </Container>
  );
}
