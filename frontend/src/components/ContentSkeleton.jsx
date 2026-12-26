import React from 'react';

const VARIANT_COUNTS = {
  cards: 3,
  dashboard: 6,
  form: 1,
  matches: 3,
  'match-editor': 4,
  table: 1,
  bracket: 1,
  'article-list': 5,
  'news-cards': 6,
  'team-cards': 8,
  groups: 4,
  statistics: 4,
  profile: 1,
  text: 1,
  article: 1
};

function SkeletonLines({ count = 3 }) {
  return Array.from({ length: count }, (_, index) => (
    <span className="ui-skeleton-line" key={index} />
  ));
}

function SkeletonForm({ fieldTypes }) {
  const fields = fieldTypes || ['input', 'select', 'input', 'textarea', 'input'];
  return (
    <div className="ui-skeleton-form" aria-hidden="true">
      {fields.map((fieldType, index) => (
        <div className="ui-skeleton-field" key={`${fieldType}-${index}`}>
          <span className="ui-skeleton-line ui-skeleton-field-label" />
          <span className={`ui-skeleton-line ui-skeleton-field-control ui-skeleton-field-${fieldType}`} />
        </div>
      ))}
      <span className="ui-skeleton-line ui-skeleton-action" />
    </div>
  );
}

export default function ContentSkeleton({
  variant = 'text',
  count = VARIANT_COUNTS[variant] || 3,
  label = 'Loading content',
  className = '',
  columns = 6,
  fieldTypes
}) {
  const isArticle = variant === 'article';
  const isArticleList = variant === 'article-list';
  const isInline = variant === 'inline';
  const isForm = variant === 'form';
  const isMatchEditor = variant === 'match-editor';
  const isTable = variant === 'table';
  const isBracket = variant === 'bracket';
  const isDashboard = variant === 'dashboard';
  const isStatistics = variant === 'statistics';
  const isNewsCards = variant === 'news-cards';
  const isTeamCards = variant === 'team-cards';
  const isGroups = variant === 'groups';
  const isProfile = variant === 'profile';
  const isText = variant === 'text';
  const containerClass = [
    'ui-skeleton-layout',
    isForm ? 'ui-skeleton-form-layout' : '',
    isMatchEditor ? 'ui-skeleton-match-editor-layout' : '',
    isTable ? 'ui-skeleton-table-layout' : '',
    isBracket ? 'ui-skeleton-bracket-layout' : '',
    isArticle ? 'ui-skeleton-article-layout' : '',
    isArticleList ? 'ui-skeleton-article-list-layout' : '',
    isInline ? 'ui-skeleton-inline-layout' : '',
    isDashboard ? 'ui-skeleton-dashboard-layout' : '',
    isStatistics ? 'ui-skeleton-statistics-layout' : '',
    isNewsCards ? 'ui-skeleton-news-cards-layout' : '',
    isTeamCards ? 'ui-skeleton-team-cards-layout' : '',
    isGroups ? 'ui-skeleton-groups-layout' : '',
    isProfile ? 'ui-skeleton-profile-layout' : '',
    isText ? 'ui-skeleton-text-layout' : '',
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
      ) : variant === 'text' ? (
        <div className="ui-skeleton-text" aria-hidden="true">
          <SkeletonLines count={1} />
          <div className="ui-skeleton-text-block"><SkeletonLines count={3} /></div>
          <div className="ui-skeleton-text-block"><SkeletonLines count={4} /></div>
        </div>
      ) : isArticle ? (
        <div className="ui-skeleton-article" aria-hidden="true">
          <SkeletonLines count={1} />
          <SkeletonLines count={2} />
          <span className="ui-skeleton-article-image" />
          <SkeletonLines count={7} />
        </div>
      ) : isTable ? (
        <div
          className="ui-skeleton-table"
          style={{ '--ui-skeleton-columns': columns }}
          aria-hidden="true"
        >
          <div className="ui-skeleton-table-row ui-skeleton-table-head">
            <SkeletonLines count={columns} />
          </div>
          {Array.from({ length: count }, (_, index) => (
            <div className="ui-skeleton-table-row" key={index}>
              <SkeletonLines count={columns} />
            </div>
          ))}
        </div>
      ) : isForm ? (
        <SkeletonForm fieldTypes={fieldTypes} />
      ) : isMatchEditor ? (
        <div className="ui-skeleton-match-editor-list" aria-hidden="true">
          {Array.from({ length: count }, (_, index) => (
            <article className="results-match-card ui-skeleton-match-editor" key={index}>
              <div className="results-match-top">
                <div className="results-match-identity">
                  <span className="ui-skeleton-line ui-skeleton-match-category" />
                  <div className="results-match-teams">
                    <span className="ui-skeleton-line ui-skeleton-editor-team" />
                    <span className="ui-skeleton-line ui-skeleton-editor-vs" />
                    <span className="ui-skeleton-line ui-skeleton-editor-team" />
                  </div>
                  <div className="results-match-meta">
                    <span className="ui-skeleton-line ui-skeleton-editor-meta" />
                    <span className="ui-skeleton-line ui-skeleton-editor-meta" />
                  </div>
                </div>
                <div className="results-match-controls">
                  {Array.from({ length: 4 }, (_, controlIndex) => (
                    <div className="results-control-group" key={controlIndex}>
                      <span className="ui-skeleton-line ui-skeleton-editor-label" />
                      <span className="ui-skeleton-line ui-skeleton-editor-control" />
                    </div>
                  ))}
                </div>
              </div>
              <div className="results-score-section">
                <div className="results-score-heading">
                  <span className="ui-skeleton-line ui-skeleton-editor-heading" />
                  <span className="ui-skeleton-line ui-skeleton-editor-meta" />
                </div>
                <div className="results-score-inputs">
                  <div className="results-score-team">
                    <span className="ui-skeleton-line ui-skeleton-editor-label" />
                    <span className="ui-skeleton-line ui-skeleton-editor-score" />
                  </div>
                  <span className="ui-skeleton-line ui-skeleton-editor-separator" />
                  <div className="results-score-team">
                    <span className="ui-skeleton-line ui-skeleton-editor-label" />
                    <span className="ui-skeleton-line ui-skeleton-editor-score" />
                  </div>
                </div>
              </div>
            </article>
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
      ) : isNewsCards ? (
        <div className="news-card-grid ui-skeleton-news-card-grid" aria-hidden="true">
          {Array.from({ length: count }, (_, index) => (
            <article className="league-page-card league-news-card news-story-card ui-skeleton-news-card" key={index}>
              <div className="news-story-image ui-skeleton-news-image" />
              <div className="news-story-copy">
                <div className="news-story-meta">
                  <span className="ui-skeleton-line ui-skeleton-news-meta" />
                  <span className="ui-skeleton-line ui-skeleton-news-date" />
                </div>
                <span className="ui-skeleton-line ui-skeleton-news-title" />
                <span className="ui-skeleton-line ui-skeleton-news-subtitle" />
                <div className="ui-skeleton-news-excerpt"><SkeletonLines count={2} /></div>
                <div className="news-story-footer">
                  <span className="ui-skeleton-line ui-skeleton-news-views" />
                  <span className="ui-skeleton-line ui-skeleton-news-link" />
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : isTeamCards ? (
        <div className="home-teams-grid ui-skeleton-team-grid" aria-hidden="true">
          {Array.from({ length: count }, (_, index) => (
            <div className="home-team-card ui-skeleton-team-card" key={index}>
              <span className="ui-skeleton-team-emblem" />
              <span className="ui-skeleton-line ui-skeleton-team-name" />
            </div>
          ))}
        </div>
      ) : isGroups ? (
        <div className="ui-skeleton-group-grid" aria-hidden="true">
          {Array.from({ length: count }, (_, index) => (
            <section className="ui-skeleton-group" key={index}>
              <span className="ui-skeleton-line ui-skeleton-group-heading" />
              <div className="ui-skeleton-group-teams">
                {Array.from({ length: 4 }, (_, teamIndex) => (
                  <span className="ui-skeleton-line" key={teamIndex} />
                ))}
              </div>
              <span className="ui-skeleton-line ui-skeleton-group-action" />
            </section>
          ))}
        </div>
      ) : isStatistics ? (
        <div className="ui-skeleton-statistics" aria-hidden="true">
          {Array.from({ length: count }, (_, index) => (
            <div className="ui-skeleton-statistic" key={index}>
              <span className="ui-skeleton-line ui-skeleton-statistic-label" />
              <span className="ui-skeleton-line ui-skeleton-statistic-value" />
            </div>
          ))}
        </div>
      ) : isProfile ? (
        <div className="ui-skeleton-profile" aria-hidden="true">
          <div className="ui-skeleton-profile-header">
            <span className="ui-skeleton-profile-emblem" />
            <div>
              <SkeletonLines count={2} />
            </div>
          </div>
          <section className="ui-skeleton-profile-section">
            <SkeletonLines count={1} />
            <SkeletonLines count={4} />
          </section>
          <section className="ui-skeleton-profile-section">
            <SkeletonLines count={1} />
            <div className="ui-skeleton-statistics">
              {Array.from({ length: 4 }, (_, index) => (
                <div className="ui-skeleton-statistic" key={index}>
                  <span className="ui-skeleton-line ui-skeleton-statistic-label" />
                  <span className="ui-skeleton-line ui-skeleton-statistic-value" />
                </div>
              ))}
            </div>
          </section>
          <div className="ui-skeleton-profile-matches">
            <SkeletonLines count={1} />
            <SkeletonLines count={2} />
          </div>
        </div>
      ) : (
        <div className="ui-skeleton-grid">
          {Array.from({ length: count }, (_, index) => (
            variant === 'matches' ? (
              <div className="ui-skeleton-card ui-skeleton-match" aria-hidden="true" key={index}>
                <SkeletonLines count={1} />
                <div className="ui-skeleton-match-teams">
                  <SkeletonLines count={2} />
                  <span className="ui-skeleton-match-score" />
                  <SkeletonLines count={2} />
                </div>
                <SkeletonLines count={1} />
              </div>
            ) : variant === 'dashboard' ? (
              <div className="ui-skeleton-card ui-skeleton-dashboard" aria-hidden="true" key={index}>
                <SkeletonLines count={2} />
                <span className="ui-skeleton-line ui-skeleton-dashboard-action" />
              </div>
            ) : variant === 'form' ? (
              <SkeletonForm key={index} fieldTypes={fieldTypes} />
            ) : (
              <div className={`ui-skeleton-card ui-skeleton-${variant}`} aria-hidden="true" key={index}>
                <SkeletonLines count={4} />
              </div>
            )
          ))}
        </div>
      )}
    </Container>
  );
}
