import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/api';
import './LeaguePolish.css';

const NEWS_PER_PAGE = 9;

function excerpt(text, length = 100) {
  if (!text) return '';
  const plainText = String(text).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return plainText.length > length
    ? `${plainText.slice(0, length).trim()}…`
    : plainText;
}

function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getPublishedTimestamp(item) {
  const date = new Date(item.published_at || item.created_at || '');
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

const News = () => {
  const [newsItems, setNewsItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const mountedRef = useRef(false);

  const loadNews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getNews();
      if (!mountedRef.current) return;
      setNewsItems(Array.isArray(data) ? data : []);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err.message || 'Failed to load news');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    loadNews();
    return () => { mountedRef.current = false; };
  }, [loadNews]);

  const pageCount = Math.ceil(newsItems.length / NEWS_PER_PAGE);
  const visibleNews = [...newsItems]
    .sort((first, second) =>
      getPublishedTimestamp(second) - getPublishedTimestamp(first)
    )
    .slice(
    (currentPage - 1) * NEWS_PER_PAGE,
    currentPage * NEWS_PER_PAGE
    );

  return (
    <div className="league-polish-page">
      <main className="league-polish-content news-listing">
        <header className="league-page-header">
          <div className="league-page-header__copy">
            <div className="league-page-eyebrow">From the league</div>
            <h1 className="league-page-title">Latest News</h1>
            <p className="league-page-subtitle">
              Announcements, match reports and updates from the competition.
            </p>
          </div>
        </header>

        {loading && (
          <div className="ui-skeleton-grid" role="status" aria-label="Loading news">
            {[0, 1, 2].map((item) => (
              <div className="ui-skeleton-card" key={item} aria-hidden="true">
                <div className="ui-skeleton" />
                <div className="ui-skeleton" />
                <div className="ui-skeleton" />
              </div>
            ))}
          </div>
        )}
        {error && (
          <div className="league-page-status league-page-status--error" role="alert">
            <p>Error: {error}</p>
            <button type="button" onClick={loadNews} disabled={loading}>
              {loading ? 'Retrying…' : 'Try again'}
            </button>
          </div>
        )}

        {!loading && !error && newsItems.length > 0 && (
          <>
            <div className="news-card-grid">
            {visibleNews.map((item, itemIndex) => {
              const date = formatDate(item.published_at || item.created_at);
              return (
                <Link
                  key={item.id}
                  to={`/news/${item.id}`}
                  className="league-page-card league-news-card news-story-card ui-card-reveal"
                  style={{ '--ui-reveal-delay': `${Math.min(itemIndex, 8) * 45}ms` }}
                  aria-label={`Read ${item.title || 'news article'}`}
                >
                  {item.image_url && (
                    <div className="news-story-image">
                      <img
                        src={item.image_url}
                        alt=""
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.onerror = null;
                          event.currentTarget.parentElement.hidden = true;
                        }}
                      />
                    </div>
                  )}
                  <div className="news-story-copy">
                    <div className="news-story-meta">
                      <span>{item.author || 'Ubakala Football League'}</span>
                      {date && <time dateTime={item.published_at || item.created_at}>{date}</time>}
                    </div>
                    <h2>{item.title || 'Untitled article'}</h2>
                    {item.subtitle && <p className="news-story-subtitle">{item.subtitle}</p>}
                    <p className="news-story-excerpt">
                      {excerpt(item.content || item.subtitle)}
                    </p>
                    <div className="news-story-footer">
                      <span className="news-story-views" aria-label={`${item.views || 0} views`}>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M2.5 12s3.4-6.2 9.5-6.2 9.5 6.2 9.5 6.2-3.4 6.2-9.5 6.2S2.5 12 2.5 12Z" />
                          <circle cx="12" cy="12" r="2.7" />
                        </svg>
                        {item.views || 0} views
                      </span>
                      <span className="news-story-link">Read story <span aria-hidden="true">→</span></span>
                    </div>
                  </div>
                </Link>
              );
            })}
            </div>
            {pageCount > 1 && (
              <nav className="news-pagination" aria-label="News pages">
                <button
                  type="button"
                  onClick={() => setCurrentPage(page => Math.max(1, page - 1))}
                  disabled={currentPage === 1}
                >
                  Previous
                </button>
                <span>Page {currentPage} of {pageCount}</span>
                <button
                  type="button"
                  onClick={() => setCurrentPage(page => Math.min(pageCount, page + 1))}
                  disabled={currentPage === pageCount}
                >
                  Next
                </button>
              </nav>
            )}
          </>
        )}

        {!loading && !error && newsItems.length === 0 && (
          <div className="league-page-empty news-list-empty">
            <h2>News and updates are on the way</h2>
            <p>Check back soon for the latest from Ubakala Football League.</p>
          </div>
        )}
      </main>
    </div>
  );
};

export default News;
