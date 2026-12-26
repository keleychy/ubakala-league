import React, { useCallback, useEffect, useMemo, useState } from 'react';
import './Predictions.css';
import { predictionsApi } from '../api/predictionsApi';
import Pagination from '../components/Pagination';
import ContentSkeleton from '../components/ContentSkeleton';
import {
  createPredictorPasswordSalt,
  derivePredictorPasswordVerifier
} from '../utils/predictorCredentials';

const OUTCOMES = [
  { value: '1', label: 'Home win' },
  { value: 'X', label: 'Draw' },
  { value: '2', label: 'Away win' }
];

const HISTORY_FILTERS = [
  ['all', 'All'],
  ['upcoming', 'Upcoming'],
  ['pending', 'Pending settlement'],
  ['correct', 'Correct'],
  ['incorrect', 'Incorrect'],
  ['void', 'Void']
];
const PREDICTOR_SESSION_STORAGE_KEY = 'ubakala-predictor-session-v1';

function formatKickoff(date, time) {
  if (!date) return 'Date to be confirmed';
  const parsed = new Date(`${date}T${time || '00:00'}:00+01:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: time ? 'short' : undefined,
    timeZone: 'Africa/Lagos'
  }).format(parsed);
}

function outcomeLabel(value) {
  return OUTCOMES.find(outcome => outcome.value === value)?.label || value || '—';
}

function formatCategory(value) {
  return String(value || '').replace(/_/g, ' ')
    .replace(/\b[a-z]/g, character => character.toUpperCase());
}

function predictionHistoryStatus(prediction) {
  if (prediction.settlement_status === 'VOID') return 'void';
  if (prediction.settlement_status === 'SETTLED') {
    return prediction.selected_outcome === prediction.official_result ? 'correct' : 'incorrect';
  }
  const kickoff = new Date(`${prediction.match_date}T${prediction.kickoff_time || '00:00'}:00+01:00`);
  if (!Number.isNaN(kickoff.getTime()) && kickoff.getTime() > Date.now()) return 'upcoming';
  return 'pending';
}

function ResultsNotice({ error, success }) {
  return (
    <>
      {error && <div className="predictions-notice predictions-notice--error" role="alert">{error}</div>}
      {success && <div className="predictions-notice predictions-notice--success" role="status">{success}</div>}
    </>
  );
}

export default function Predictions() {
  const [configuration, setConfiguration] = useState(null);
  const [fixtures, setFixtures] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [selectedSeason, setSelectedSeason] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedOutcomes, setSelectedOutcomes] = useState({});
  const [dirtyFixtureIds, setDirtyFixtureIds] = useState({});
  const [batchConfirmation, setBatchConfirmation] = useState(false);
  const [fixtureDateFrom, setFixtureDateFrom] = useState('');
  const [fixtureDateTo, setFixtureDateTo] = useState('');
  const [historyCategory, setHistoryCategory] = useState('');
  const [historyDateFrom, setHistoryDateFrom] = useState('');
  const [historyDateTo, setHistoryDateTo] = useState('');
  const [fixturePage, setFixturePage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [leaderboardPage, setLeaderboardPage] = useState(1);
  const [activeSection, setActiveSection] = useState('make');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [passwordUpdateRequired, setPasswordUpdateRequired] = useState(false);
  const [passwordChangeOpen, setPasswordChangeOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [registration, setRegistration] = useState({
    first_name: '',
    surname: '',
    third_name: '',
    phone: '',
    password: ''
  });
  const [recovery, setRecovery] = useState({ name: '', phone: '' });
  const [newCredentials, setNewCredentials] = useState(null);
  const [credentials, setCredentials] = useState({ predictor_id: '', access_code: '' });
  const [predictor, setPredictor] = useState(null);
  const [rememberPredictorSession, setRememberPredictorSession] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyFilter, setHistoryFilter] = useState('all');

  const availableCategories = useMemo(() => {
    if (!configuration) return [];
    return [...new Set(configuration.seasons.map(season => season.category).filter(Boolean))];
  }, [configuration]);

  const loadPublicData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const config = await predictionsApi.getConfiguration();
      setConfiguration(config);
      if (!config.enabled) {
        setFixtures([]);
        setLeaderboard([]);
        setStatistics(null);
        return;
      }
      const [nextFixtures, nextLeaderboard, nextStatistics] = await Promise.all([
        predictionsApi.getFixtures(),
        config.leaderboard_enabled
          ? predictionsApi.getLeaderboard({
              season_id: selectedSeason,
              category: selectedCategory
            })
          : Promise.resolve([]),
        config.statistics_enabled
          ? predictionsApi.getStatistics({
              season_id: selectedSeason,
              category: selectedCategory
            })
          : Promise.resolve(null)
      ]);
      setFixtures(nextFixtures || []);
      setLeaderboard(nextLeaderboard || []);
      setStatistics(nextStatistics);
    } catch (loadError) {
      setError(loadError.message || 'Unable to load Predictions Centre data.');
    } finally {
      setLoading(false);
    }
  }, [selectedSeason, selectedCategory]);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  const refreshHistory = useCallback(async (nextCredentials, credentialUpgrade) => {
    const data = await predictionsApi.getHistory({
      ...nextCredentials,
      ...(credentialUpgrade ? { credential_upgrade: credentialUpgrade } : {})
    });
    setPredictor(data.predictor);
    setHistory(data.predictions || []);
    const existing = {};
    (data.predictions || []).forEach(item => {
      existing[item.fixture_id] = item.selected_outcome;
    });
    setSelectedOutcomes(previous => ({ ...existing, ...previous }));
    return data;
  }, []);

  useEffect(() => {
    let active = true;
    let storedSession;
    try {
      const saved = window.sessionStorage.getItem(PREDICTOR_SESSION_STORAGE_KEY);
      if (!saved) return undefined;
      storedSession = JSON.parse(saved);
      if (
        !storedSession ||
        typeof storedSession.predictor_id !== 'string' ||
        typeof storedSession.access_code !== 'string' ||
        !storedSession.predictor_id ||
        !storedSession.access_code
      ) {
        window.sessionStorage.removeItem(PREDICTOR_SESSION_STORAGE_KEY);
        setError('Your saved predictor session was invalid. Please sign in again.');
        return undefined;
      }
    } catch {
      setError('Saved predictor sign-in could not be read. Please sign in again.');
      return undefined;
    }

    setCredentials(storedSession);
    setRememberPredictorSession(true);
    refreshHistory(storedSession)
      .then(data => {
        if (!active) return;
        setPasswordUpdateRequired(data.predictor?.needs_password_update === true);
      })
      .catch(() => {
        if (!active) return;
        setCredentials({ predictor_id: '', access_code: '' });
        setPredictor(null);
        setHistory([]);
        setError('Your saved predictor session could not be restored. Check your connection, then sign in again.');
      });

    return () => {
      active = false;
    };
  }, [refreshHistory]);

  const handleAccess = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const credentialInfo = await predictionsApi.getCredentialInfo(
        credentials.predictor_id
      );
      let accessCode = credentials.access_code;
      let credentialUpgrade;
      if (credentialInfo.method === 'pbkdf2_web') {
        accessCode = await derivePredictorPasswordVerifier(
          credentials.access_code,
          credentialInfo.salt,
          credentialInfo.iterations
        );
      } else if (credentialInfo.method === 'legacy') {
        const salt = createPredictorPasswordSalt();
        const verifier = await derivePredictorPasswordVerifier(
          credentials.access_code,
          salt
        );
        credentialUpgrade = { salt, verifier };
      }
      const authenticatedCredentials = {
        ...credentials,
        access_code: accessCode
      };
      const data = await refreshHistory(
        authenticatedCredentials,
        credentialUpgrade
      );
      const establishedCredentials = {
        ...authenticatedCredentials,
        ...(credentialUpgrade ? { access_code: credentialUpgrade.verifier } : {})
      };
      setCredentials(establishedCredentials);
      setSuccess('Your predictions have been loaded.');
      setPasswordUpdateRequired(data.predictor?.needs_password_update === true);
      setRegistrationOpen(false);
      try {
        if (rememberPredictorSession && !data.predictor?.needs_password_update) {
          window.sessionStorage.setItem(
            PREDICTOR_SESSION_STORAGE_KEY,
            JSON.stringify(establishedCredentials)
          );
        } else {
          window.sessionStorage.removeItem(PREDICTOR_SESSION_STORAGE_KEY);
        }
      } catch {
        setError(rememberPredictorSession
          ? 'You are signed in, but this tab could not save the session. Refreshing will sign you out.'
          : 'You are signed in, but this tab could not clear a saved sign-in. Close this tab to clear it.');
      }
    } catch (accessError) {
      setError(accessError.message || 'Could not access those predictions.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const salt = createPredictorPasswordSalt();
      const verifier = await derivePredictorPasswordVerifier(
        registration.password,
        salt
      );
      const { password, ...registrationDetails } = registration;
      const result = await predictionsApi.register({
        ...registrationDetails,
        password_salt: salt,
        password_verifier: verifier
      });
      const issuedCredentials = {
        predictor_id: result.predictor_id,
        access_code: verifier
      };
      setNewCredentials(result);
      setCredentials(issuedCredentials);
      setPredictor({
        predictor_id: result.predictor_id,
        display_name: result.display_name,
        needs_password_update: false
      });
      setHistory([]);
      setPasswordUpdateRequired(false);
      setSuccess('Registration completed. Keep your Predictor ID and password safe.');
      setRegistrationOpen(false);
    } catch (registrationError) {
      setError(registrationError.message || 'Registration could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecoveryRequest = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const result = await predictionsApi.requestRecovery(recovery);
      setSuccess(result.message);
      setRecoveryOpen(false);
      setRecovery({ name: '', phone: '' });
    } catch (recoveryError) {
      setError(recoveryError.message || 'We could not submit your recovery request.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordUpdate = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const salt = createPredictorPasswordSalt();
      const verifier = await derivePredictorPasswordVerifier(newPassword, salt);
      await predictionsApi.setPassword({
        ...credentials,
        new_password_salt: salt,
        new_password_verifier: verifier
      });
      const nextCredentials = { ...credentials, access_code: verifier };
      setCredentials(nextCredentials);
      try {
        if (rememberPredictorSession) {
          window.sessionStorage.setItem(
            PREDICTOR_SESSION_STORAGE_KEY,
            JSON.stringify(nextCredentials)
          );
        }
      } catch {
        setError('Your password changed, but this tab could not save the session. Refreshing will sign you out.');
      }
      setNewPassword('');
      setPasswordUpdateRequired(false);
      setPasswordChangeOpen(false);
      await refreshHistory(nextCredentials);
      setSuccess('Your password has been updated.');
    } catch (passwordError) {
      setError(passwordError.message || 'We could not update your password.');
    } finally {
      setBusy(false);
    }
  };

  const handlePredictorLogout = () => {
    try {
      window.sessionStorage.removeItem(PREDICTOR_SESSION_STORAGE_KEY);
    } catch {
      setError('We could not clear this tab’s saved sign-in. You are still signed in; close this tab to end the session.');
      return;
    }
    setCredentials({ predictor_id: '', access_code: '' });
    setPredictor(null);
    setHistory([]);
    setSelectedOutcomes({});
    setDirtyFixtureIds({});
    setNewCredentials(null);
    setPasswordUpdateRequired(false);
    setPasswordChangeOpen(false);
    setRecoveryOpen(false);
    setRegistrationOpen(false);
    setBatchConfirmation(false);
    setRememberPredictorSession(false);
    setActiveSection('my');
    setSuccess('You have signed out of your predictor account.');
    setError('');
  };

  const handleSubmitBatch = async () => {
    const submissions = Object.entries(dirtyFixtureIds)
      .filter(([, dirty]) => dirty)
      .map(([fixtureId]) => ({
        fixture_id: fixtureId,
        selected_outcome: selectedOutcomes[fixtureId]
      }))
      .filter(item => item.selected_outcome);
    if (!submissions.length) {
      setError('Choose an outcome for at least one match before submitting.');
      return;
    }
    if (!predictor) {
      setError('Access your Predictor ID before submitting a prediction.');
      setActiveSection('my');
      return;
    }
    if (passwordUpdateRequired) {
      setError('Set a new password before submitting predictions.');
      return;
    }
    if (!batchConfirmation) {
      setBatchConfirmation(true);
      setError('');
      setSuccess('');
      return;
    }
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const result = await predictionsApi.submitBatch({
        ...credentials,
        predictions: submissions
      });
      const succeeded = result.results.filter(item => item.success);
      const failed = result.results.filter(item => !item.success);
      setDirtyFixtureIds(current => {
        const remaining = { ...current };
        succeeded.forEach(item => { delete remaining[item.fixture_id]; });
        return remaining;
      });
      setBatchConfirmation(false);
      setSuccess(`${succeeded.length} prediction(s) saved${failed.length ? `; ${failed.length} need attention` : ''}.`);
      if (failed.length) {
        setError(failed.map(item => {
          const match = fixtures.find(fixture => fixture.id === item.fixture_id);
          return `${match ? `${match.home_team_name} vs ${match.away_team_name}` : item.fixture_id}: ${item.error}`;
        }).join(' '));
      }
      await refreshHistory(credentials);
    } catch (submitError) {
      setError(submitError.message || 'We could not save the selected predictions. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const filteredHistory = useMemo(() => history.filter(item =>
    (historyFilter === 'all' || predictionHistoryStatus(item) === historyFilter) &&
    (!historyCategory || item.competition_category === historyCategory) &&
    (!historyDateFrom || item.match_date >= historyDateFrom) &&
    (!historyDateTo || item.match_date <= historyDateTo)
  ), [history, historyFilter, historyCategory, historyDateFrom, historyDateTo]);

  const filteredFixtures = useMemo(() => fixtures
    .filter(fixture =>
      (!selectedCategory || fixture.competition_category === selectedCategory) &&
      (!fixtureDateFrom || fixture.match_date >= fixtureDateFrom) &&
      (!fixtureDateTo || fixture.match_date <= fixtureDateTo)
    )
    .sort((left, right) =>
      String(left.match_date).localeCompare(String(right.match_date)) ||
      String(left.kickoff_time).localeCompare(String(right.kickoff_time))
    ), [fixtures, selectedCategory, fixtureDateFrom, fixtureDateTo]);
  const visibleFixtures = filteredFixtures.slice((fixturePage - 1) * 12, fixturePage * 12);
  const visibleHistory = filteredHistory.slice((historyPage - 1) * 10, historyPage * 10);
  const visibleLeaderboard = leaderboard.slice((leaderboardPage - 1) * 20, leaderboardPage * 20);

  const setFilter = (setter, field, value) => {
    setter(value);
    if (field === 'season') setSelectedCategory('');
    setFixturePage(1);
    setHistoryPage(1);
    setLeaderboardPage(1);
  };

  if (loading && !configuration) {
    return (
      <main className="predictions-page">
        <div className="predictions-content">
          <header className="predictions-hero">
            <div className="predictions-eyebrow">Community football predictions</div>
            <h1>Ubakala Unity Cup Predictions Centre</h1>
          </header>
          <ContentSkeleton variant="cards" label="Loading Predictions Centre" />
        </div>
      </main>
    );
  }

  return (
    <main className="predictions-page">
      <div className="predictions-content">
        <header className="predictions-hero">
          <div className="predictions-eyebrow">Community football predictions</div>
          <h1>Ubakala Unity Cup Predictions Centre</h1>
          <p>Free, non-monetary 1X2 predictions. Follow the competition, make your calls, and see how you rank.</p>
        </header>

        <ResultsNotice error={error} success={success} />

        {configuration && !configuration.enabled ? (
          <div className="predictions-panel"><h2>Predictions are temporarily unavailable</h2></div>
        ) : (
          <>
            <section className="predictions-panel predictions-access" aria-label="Predictor access">
              <div>
                <h2>{predictor ? `Welcome, ${predictor.display_name}` : 'Your Predictor ID'}</h2>
                <p>Use your Predictor ID and password to view your history and update predictions before kickoff.</p>
              </div>
              {predictor && (
                <div className="predictions-id-badge">
                  <span>Predictor ID</span>
                  <strong>{predictor.predictor_id}</strong>
                </div>
              )}
              {newCredentials && (
                <div className="predictions-code-notice" role="alert">
                  <strong>Your Predictor ID is {newCredentials.predictor_id}. Your password is the one you chose during registration.</strong>
                  <span>We never display or send your password.</span>
                </div>
              )}
              <div className="predictions-access-actions">
                <button type="button" className="predictions-button predictions-button--secondary" onClick={() => setActiveSection('my')}>
                  Access my predictions
                </button>
                {predictor && (
                  <button
                    type="button"
                    className="predictions-button predictions-button--secondary"
                    onClick={handlePredictorLogout}
                  >
                    Sign out
                  </button>
                )}
                {configuration?.registration_enabled && (
                  <button type="button" className="predictions-button predictions-button--secondary" onClick={() => setRegistrationOpen(value => !value)}>
                    {registrationOpen ? 'Close registration' : 'Register'}
                  </button>
                )}
                {predictor && !passwordUpdateRequired && (
                  <button type="button" className="predictions-button predictions-button--secondary" onClick={() => setPasswordChangeOpen(value => !value)}>
                    {passwordChangeOpen ? 'Cancel password change' : 'Change password'}
                  </button>
                )}
              </div>
              {activeSection === 'my' && !predictor && !registrationOpen && (
                <form className="predictions-inline-form" onSubmit={handleAccess}>
                  <label>
                    Predictor ID
                    <input
                      autoComplete="username"
                      value={credentials.predictor_id}
                      onChange={event => setCredentials(value => ({ ...value, predictor_id: event.target.value.toUpperCase() }))}
                      required
                    />
                  </label>
                  <label>
                    Password or temporary recovery code
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={credentials.access_code}
                      onChange={event => setCredentials(value => ({ ...value, access_code: event.target.value }))}
                      required
                    />
                  </label>
                  <label className="predictions-session-option">
                    <input
                      type="checkbox"
                      checked={rememberPredictorSession}
                      onChange={event => setRememberPredictorSession(event.target.checked)}
                    />
                    <span>
                      <strong>Stay signed in on this tab</strong>
                      <small>
                        Saves your sign-in for this tab only. It is cleared when you close the tab or sign out.
                      </small>
                    </span>
                  </label>
                  <button className="predictions-button" disabled={busy}>
                    {busy ? 'Signing in securely...' : 'Load my predictions'}
                  </button>
                  <button type="button" className="predictions-text-button" onClick={() => setRecoveryOpen(value => !value)}>
                    {recoveryOpen ? 'Close account recovery' : 'Forgot Predictor ID or password?'}
                  </button>
                </form>
              )}
              {recoveryOpen && activeSection === 'my' && !predictor && (
                <form className="predictions-inline-form" onSubmit={handleRecoveryRequest}>
                  <label>Full name used when registering<input autoComplete="name" value={recovery.name} onChange={event => setRecovery(value => ({ ...value, name: event.target.value }))} required maxLength={80} /></label>
                  <label>WhatsApp number used when registering<input type="tel" autoComplete="tel" value={recovery.phone} onChange={event => setRecovery(value => ({ ...value, phone: event.target.value }))} required /></label>
                  <p className="predictions-privacy-note">An administrator will check your details and contact you on the registered WhatsApp number. Recovery requests do not reveal whether an account exists.</p>
                  <button className="predictions-button" disabled={busy}>Request account recovery</button>
                </form>
              )}
              {(passwordUpdateRequired || passwordChangeOpen) && predictor && (
                <form className="predictions-inline-form" onSubmit={handlePasswordUpdate}>
                  {passwordUpdateRequired && <p className="predictions-privacy-note">For your security, this temporary recovery code can only be used to set a new password.</p>}
                  <label>Create a new password<input type="password" autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} minLength={12} maxLength={128} required /></label>
                  <button className="predictions-button" disabled={busy}>
                    {busy ? 'Updating password...' : passwordUpdateRequired ? 'Save new password' : 'Update password'}
                  </button>
                </form>
              )}
              {registrationOpen && (
                <form className="predictions-inline-form" onSubmit={handleRegister}>
                  <label>First name<input value={registration.first_name} onChange={event => setRegistration(value => ({ ...value, first_name: event.target.value }))} required maxLength={80} /></label>
                  <label>Surname<input value={registration.surname} onChange={event => setRegistration(value => ({ ...value, surname: event.target.value }))} required maxLength={80} /></label>
                  <label>Third name (optional)<input value={registration.third_name} onChange={event => setRegistration(value => ({ ...value, third_name: event.target.value }))} maxLength={80} /></label>
                  <label>Mobile phone number<input type="tel" autoComplete="tel" value={registration.phone} onChange={event => setRegistration(value => ({ ...value, phone: event.target.value }))} required /></label>
                  <label>Create a password<input type="password" autoComplete="new-password" value={registration.password} onChange={event => setRegistration(value => ({ ...value, password: event.target.value }))} minLength={12} maxLength={128} required /></label>
                  <p className="predictions-privacy-note">Use a memorable passphrase of at least 12 characters. Recovery is reviewed by an administrator and sent to your registered WhatsApp number.</p>
                  <button className="predictions-button" disabled={busy}>
                    {busy ? 'Securing password and creating ID...' : 'Create Predictor ID'}
                  </button>
                </form>
              )}
            </section>

            <nav className="predictions-tabs" aria-label="Predictions sections">
              {[
                ['make', 'Make Predictions'],
                ['my', 'My Predictions'],
                ['leaderboard', 'Leaderboard'],
                ['statistics', 'Statistics']
              ].map(([id, label]) => (
                <button type="button" key={id} className={activeSection === id ? 'is-active' : ''} aria-pressed={activeSection === id} onClick={() => setActiveSection(id)}>
                  {label}
                </button>
              ))}
            </nav>

            {activeSection === 'make' && (
              <section className="predictions-section" aria-label="Make Predictions">
                <div className="predictions-section-heading">
                  <div><span className="predictions-eyebrow">Upcoming fixtures</span><h2>Make Predictions</h2></div>
                  <button type="button" className="predictions-button predictions-button--secondary" onClick={loadPublicData} disabled={loading}>Refresh fixtures</button>
                </div>
                <div className="predictions-fixture-filters" aria-label="Filter fixtures">
                  <label>
                    Category
                    <select value={selectedCategory} onChange={event => {
                      setSelectedCategory(event.target.value);
                      setFixturePage(1);
                    }}>
                      <option value="">All categories</option>
                      {availableCategories.map(category => <option key={category} value={category}>{formatCategory(category)}</option>)}
                    </select>
                  </label>
                  <label>From date<input type="date" value={fixtureDateFrom} onChange={event => { setFixtureDateFrom(event.target.value); setFixturePage(1); }} /></label>
                  <label>To date<input type="date" value={fixtureDateTo} min={fixtureDateFrom || undefined} onChange={event => { setFixtureDateTo(event.target.value); setFixturePage(1); }} /></label>
                  {(selectedCategory || fixtureDateFrom || fixtureDateTo) && (
                    <button type="button" className="predictions-text-button" onClick={() => {
                      setSelectedCategory('');
                      setFixtureDateFrom('');
                      setFixtureDateTo('');
                      setFixturePage(1);
                    }}>Clear filters</button>
                  )}
                </div>
                {predictor && !passwordUpdateRequired && (
                  <div className="predictions-batch-bar" aria-busy={busy}>
                    <span role="status" aria-live="polite">
                      {busy
                        ? 'Saving your selected predictions…'
                        : `${Object.values(dirtyFixtureIds).filter(Boolean).length} unsaved pick(s)`}
                    </span>
                    {!batchConfirmation && (
                      <button type="button" className="predictions-button" disabled={busy || !Object.values(dirtyFixtureIds).some(Boolean)} onClick={handleSubmitBatch}>
                        Review and submit all
                      </button>
                    )}
                    {batchConfirmation && (
                      <div className="predictions-confirmation predictions-batch-confirmation" role="region" aria-label="Batch prediction confirmation">
                        <p>Submit {Object.values(dirtyFixtureIds).filter(Boolean).length} selected prediction(s) for {predictor.display_name} ({predictor.predictor_id})? Each match will be checked against its own kickoff deadline.</p>
                        <button type="button" className="predictions-button" disabled={busy} onClick={handleSubmitBatch}>
                          {busy ? 'Saving predictions...' : 'Confirm and submit all'}
                        </button>
                        <button type="button" className="predictions-text-button" onClick={() => setBatchConfirmation(false)}>Cancel</button>
                      </div>
                    )}
                  </div>
                )}
                {!filteredFixtures.length ? (
                  <div className="predictions-empty">There are no eligible upcoming fixtures right now.</div>
                ) : (
                  <>
                    <p className="predictions-list-summary">{filteredFixtures.length} upcoming fixture(s) match your filters.</p>
                    <div className="predictions-fixture-grid">
                    {visibleFixtures.map(fixture => (
                      <article className="predictions-fixture-card" key={fixture.id}>
                        <div className="predictions-fixture-meta">
                          <span>{fixture.season_name} · {fixture.stage || 'Fixture'}</span>
                          <span>{formatKickoff(fixture.match_date, fixture.kickoff_time)} WAT</span>
                        </div>
                        <div className="predictions-teams">
                          <strong>{fixture.home_team_name}</strong>
                          <span>vs</span>
                          <strong>{fixture.away_team_name}</strong>
                        </div>
                        {fixture.venue && <p className="predictions-venue">{fixture.venue}</p>}
                        <div className="predictions-outcomes" role="group" aria-label={`Predict ${fixture.home_team_name} versus ${fixture.away_team_name}`}>
                          {OUTCOMES.map(option => (
                            <button
                              type="button"
                              key={option.value}
                              aria-pressed={selectedOutcomes[fixture.id] === option.value}
                              className={selectedOutcomes[fixture.id] === option.value ? 'is-selected' : ''}
                              onClick={() => {
                                setSelectedOutcomes(current => ({ ...current, [fixture.id]: option.value }));
                                setDirtyFixtureIds(current => ({ ...current, [fixture.id]: true }));
                                setBatchConfirmation(false);
                              }}
                            >
                              <b>{option.value}</b><span>{option.label}</span>
                            </button>
                          ))}
                        </div>
                        {history.some(item => item.fixture_id === fixture.id) &&
                          <p className="predictions-saved-pick">Saved pick: {outcomeLabel(history.find(item => item.fixture_id === fixture.id).selected_outcome)}</p>}
                        {dirtyFixtureIds[fixture.id] &&
                          <p className="predictions-unsaved-pick">Changed — included in the batch save</p>}
                      </article>
                    ))}
                    </div>
                    <Pagination page={fixturePage} pageSize={12} total={filteredFixtures.length} onPageChange={setFixturePage} label="Upcoming fixtures" />
                  </>
                )}
              </section>
            )}

            {activeSection === 'my' && (
              <section className="predictions-section">
                <div className="predictions-section-heading"><div><span className="predictions-eyebrow">Private history</span><h2>My Predictions</h2></div></div>
                {!predictor ? (
                  <div className="predictions-empty">Enter your Predictor ID and access code above to view your own predictions.</div>
                ) : (
                  <>
                    <div className="predictions-filter-row" role="group" aria-label="Filter my predictions">
                      {HISTORY_FILTERS.map(([value, label]) => (
                        <button type="button" key={value} className={historyFilter === value ? 'is-active' : ''} aria-pressed={historyFilter === value} onClick={() => { setHistoryFilter(value); setHistoryPage(1); }}>{label}</button>
                      ))}
                    </div>
                    <div className="predictions-fixture-filters predictions-history-filters" aria-label="Filter history by category and date">
                      <label>Category
                        <select value={historyCategory} onChange={event => { setHistoryCategory(event.target.value); setHistoryPage(1); }}>
                          <option value="">All categories</option>
                          {availableCategories.map(category => <option key={category} value={category}>{formatCategory(category)}</option>)}
                        </select>
                      </label>
                      <label>From date<input type="date" value={historyDateFrom} onChange={event => { setHistoryDateFrom(event.target.value); setHistoryPage(1); }} /></label>
                      <label>To date<input type="date" value={historyDateTo} min={historyDateFrom || undefined} onChange={event => { setHistoryDateTo(event.target.value); setHistoryPage(1); }} /></label>
                      {(historyCategory || historyDateFrom || historyDateTo) && (
                        <button type="button" className="predictions-text-button" onClick={() => {
                          setHistoryCategory('');
                          setHistoryDateFrom('');
                          setHistoryDateTo('');
                          setHistoryPage(1);
                        }}>Clear filters</button>
                      )}
                    </div>
                    {!filteredHistory.length ? (
                      <div className="predictions-empty">No predictions match this filter.</div>
                    ) : (
                      <>
                      <div className="predictions-history-list">
                        {visibleHistory.map(item => (
                          <article className="predictions-history-card" key={item.prediction_id}>
                            <div><strong>{item.home_team_name} vs {item.away_team_name}</strong><span>{formatKickoff(item.match_date, item.kickoff_time)} WAT · {item.stage}</span></div>
                            <div><span>Your pick</span><strong>{item.selected_outcome} - {outcomeLabel(item.selected_outcome)}</strong></div>
                            <div><span>Official result</span><strong>{item.official_result ? `${item.official_result} - ${outcomeLabel(item.official_result)}` : item.settlement_status === 'VOID' ? 'Void' : 'Pending'}</strong></div>
                            <div><span>Points</span><strong>{item.points_awarded ?? '—'}</strong></div>
                          </article>
                        ))}
                      </div>
                      <Pagination page={historyPage} pageSize={10} total={filteredHistory.length} onPageChange={setHistoryPage} label="Prediction history" />
                      </>
                    )}
                  </>
                )}
              </section>
            )}

            {(activeSection === 'leaderboard' || activeSection === 'statistics') && (
              <div className="predictions-filter-bar">
                <label>
                  Season
                  <select value={selectedSeason} onChange={event => setFilter(setSelectedSeason, 'season', event.target.value)}>
                    <option value="">All current seasons</option>
                    {(configuration?.seasons || []).map(season => <option key={season.id} value={season.id}>{season.name}</option>)}
                  </select>
                </label>
                <label>
                  Category
                  <select value={selectedCategory} onChange={event => setSelectedCategory(event.target.value)}>
                    <option value="">All categories</option>
                    {availableCategories.map(category => <option key={category} value={category}>{formatCategory(category)}</option>)}
                  </select>
                </label>
              </div>
            )}

            {activeSection === 'leaderboard' && (
              <section className="predictions-section">
                <div className="predictions-section-heading"><div><span className="predictions-eyebrow">Community rankings</span><h2>Leaderboard</h2></div></div>
                {!configuration?.leaderboard_enabled ? <div className="predictions-empty">The leaderboard is currently unavailable.</div> : !leaderboard.length ? <div className="predictions-empty">No settled predictions are on the leaderboard yet.</div> : (
                  <div className="predictions-table-wrap">
                    <table className="predictions-table">
                      <thead><tr><th>Rank</th><th>Predictor</th><th>Points</th><th>Predictions</th><th>Correct</th><th>Accuracy</th></tr></thead>
                      <tbody>{visibleLeaderboard.map((item, index) => (
                        <tr
                          className={Number(item.rank) <= 3 ? `predictions-table-row--rank-${item.rank}` : ''}
                          key={`${item.rank}-${index}`}
                        >
                          <td><span className="predictions-rank-badge">{item.rank}</span></td>
                          <td>{item.display_name}</td><td>{item.total_points}</td>
                          <td>{item.total_predictions}</td><td>{item.correct_predictions}</td><td>{item.accuracy_percentage}%</td>
                        </tr>
                      ))}</tbody>
                    </table>
                    <Pagination page={leaderboardPage} pageSize={20} total={leaderboard.length} onPageChange={setLeaderboardPage} label="Leaderboard" />
                  </div>
                )}
              </section>
            )}

            {activeSection === 'statistics' && (
              <section className="predictions-section">
                <div className="predictions-section-heading"><div><span className="predictions-eyebrow">Live totals</span><h2>Statistics</h2></div></div>
                {!configuration?.statistics_enabled || !statistics ? <div className="predictions-empty">Prediction statistics are currently unavailable.</div> : (
                  <div className="predictions-stat-grid">
                    {[
                      { label: 'Registered predictors', value: statistics.registered_predictors },
                      { label: 'Predictions', value: statistics.total_predictions },
                      { label: 'Correct', value: statistics.correct_predictions, variant: 'positive' },
                      { label: 'Incorrect', value: statistics.incorrect_predictions, variant: 'negative' },
                      { label: 'Pending', value: statistics.pending_predictions },
                      { label: 'Void', value: statistics.void_predictions },
                      { label: 'Accuracy', value: `${statistics.accuracy_percentage}%`, variant: 'accuracy' },
                      {
                        label: 'Most-picked outcome',
                        value: outcomeLabel(statistics.most_selected_outcome),
                        detail: statistics.most_selected_outcome
                          ? `1 = Home win · X = Draw · 2 = Away win`
                          : 'No picks yet',
                        variant: 'featured'
                      }
                    ].map(card => (
                      <div
                        className={`predictions-stat-card${card.variant ? ` predictions-stat-card--${card.variant}` : ''}`}
                        key={card.label}
                      >
                        <span>{card.label}</span>
                        <strong>{card.value ?? '—'}</strong>
                        {card.detail && <small>{card.detail}</small>}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
        <p className="predictions-footer-note">This is a free community prediction feature. No money, stakes, or prizes are wagered through this service.</p>
      </div>
    </main>
  );
}
