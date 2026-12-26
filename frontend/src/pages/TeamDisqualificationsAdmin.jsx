import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/api';
import { callAdminApi } from '../api/adminApi';
import ContentSkeleton from '../components/ContentSkeleton';
import './LeaguePolish.css';

function getCompetitionDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getDecisionGroups(events) {
  const groups = new Map();
  events.forEach(event => {
    if (!groups.has(event.decision_id)) groups.set(event.decision_id, []);
    groups.get(event.decision_id).push(event);
  });
  return [...groups.entries()].map(([decisionId, history]) => ({
    decisionId,
    history,
    current: history.find(event => event.is_latest_event) || history[history.length - 1],
    active: history.some(event => event.decision_active)
  }));
}

export default function TeamDisqualificationsAdmin() {
  const [seasons, setSeasons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [teams, setTeams] = useState([]);
  const [loadingTeams, setLoadingTeams] = useState(false);
  const [allTeams, setAllTeams] = useState([]);
  const [events, setEvents] = useState([]);
  const [category, setCategory] = useState('');
  const [seasonId, setSeasonId] = useState('');
  const [teamId, setTeamId] = useState('');
  const [officialReason, setOfficialReason] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(getCompetitionDate);
  const [decisionReference, setDecisionReference] = useState('');
  const [notes, setNotes] = useState('');
  const [mode, setMode] = useState('create');
  const [selectedDecision, setSelectedDecision] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [progressionConflicts, setProgressionConflicts] = useState([]);
  const [recalculationError, setRecalculationError] = useState('');
  const pendingTeamSelection = useRef('');

  const activeSeasons = useMemo(
    () => seasons.filter(season => season.active && !season.archived),
    [seasons]
  );
  const categories = useMemo(
    () => [...new Set(activeSeasons.map(season => season.category))].sort(),
    [activeSeasons]
  );
  const categorySeasons = activeSeasons.filter(
    season => season.category === category
  );
  const selectedSeason = categorySeasons.find(season => season.id === seasonId);
  const selectedSeasonId = selectedSeason?.id;
  const selectedTeam = teams.find(team => team.id === teamId);
  const decisionGroups = useMemo(() => getDecisionGroups(events), [events]);

  const loadHistory = async () => {
    const data = await callAdminApi('admin.teamDisqualifications.list');
    setEvents(Array.isArray(data?.events) ? data.events : []);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      callAdminApi('admin.seasons.list'),
      callAdminApi('admin.teamDisqualifications.list'),
      api.getTeams()
    ])
      .then(([seasonData, historyData, teamData]) => {
        if (!active) return;
        const availableSeasons = (seasonData || []).filter(
          season => season.active && !season.archived
        );
        setSeasons(seasonData || []);
        setAllTeams(teamData || []);
        setEvents(Array.isArray(historyData?.events) ? historyData.events : []);
        if (availableSeasons.length) {
          setCategory(availableSeasons[0].category);
          setSeasonId(availableSeasons[0].id);
        }
      })
      .catch(loadError => {
        if (active) setError(loadError.message || 'Unable to load disqualification records.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setTeams([]);
    setTeamId('');
    if (!selectedSeasonId) {
      setLoadingTeams(false);
      return undefined;
    }
    setLoadingTeams(true);
    api.getGroupsWithTeams(selectedSeasonId)
      .then(groups => {
        if (!active) return;
        const assignedTeams = new Map();
        groups.forEach(group => {
          (group.teams || []).forEach(team => assignedTeams.set(team.id, team));
        });
        const nextTeams = [...assignedTeams.values()].sort((a, b) =>
          a.name.localeCompare(b.name)
        );
        setTeams(nextTeams);
        const preferredTeamId = pendingTeamSelection.current;
        pendingTeamSelection.current = '';
        setTeamId(current =>
          nextTeams.some(team => team.id === preferredTeamId)
            ? preferredTeamId
            : nextTeams.some(team => team.id === current)
            ? current
            : nextTeams[0]?.id || ''
        );
      })
      .catch(loadError => {
        if (active) setError(loadError.message || 'Unable to load teams for this season.');
      })
      .finally(() => {
        if (active) setLoadingTeams(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSeasonId]);

  const resetForm = () => {
    setMode('create');
    setSelectedDecision(null);
    setOfficialReason('');
    setEffectiveDate(getCompetitionDate());
    setDecisionReference('');
    setNotes('');
    setMessage('');
    setProgressionConflicts([]);
    setRecalculationError('');
  };

  const beginDecisionChange = (decisionGroup, nextMode) => {
    const current = decisionGroup.current;
    setMode(nextMode);
    setSelectedDecision(decisionGroup);
    pendingTeamSelection.current = current.team_id;
    setCategory(current.category);
    setSeasonId(current.season_id);
    setTeamId(current.team_id);
    setOfficialReason(nextMode === 'amend' ? current.official_reason : '');
    setEffectiveDate(getCompetitionDate());
    setDecisionReference(nextMode === 'amend' ? current.decision_reference : '');
    setNotes('');
    setMessage('');
    setError('');
    setProgressionConflicts([]);
    setRecalculationError('');
  };

  const handleSubmit = async event => {
    event.preventDefault();
    if (!selectedSeason || !selectedTeam) {
      setError('Select a team assigned to an active season and category.');
      return;
    }

    const operation = mode === 'create'
      ? 'Disqualify'
      : mode === 'amend'
        ? 'Amend'
        : 'Reverse';
    const confirmation = [
      `${operation} ${selectedTeam.name}?`,
      `Category: ${selectedSeason.category}`,
      `Season: ${selectedSeason.name}`,
      `Effective date: ${effectiveDate}`,
      `Official reason: ${officialReason}`,
      `Decision reference: ${decisionReference}`
    ].join('\n');
    if (!window.confirm(`${confirmation}\n\nThis action will be permanently recorded in the audit history.`)) {
      return;
    }

    const action = mode === 'create'
      ? 'admin.teamDisqualifications.create'
      : mode === 'amend'
        ? 'admin.teamDisqualifications.amend'
        : 'admin.teamDisqualifications.reverse';
    const payload = {
      team_id: selectedTeam.id,
      season_id: selectedSeason.id,
      category: selectedSeason.category,
      official_reason: officialReason,
      effective_date: effectiveDate,
      decision_reference: decisionReference,
      notes
    };
    if (selectedDecision) {
      payload.decision_id = selectedDecision.decisionId;
      payload.supersedes_event_id = selectedDecision.current.event_id;
    }

    setSaving(true);
    setError('');
    setMessage('');
    setRecalculationError('');
    setProgressionConflicts([]);
    try {
      const result = await callAdminApi(action, payload);
      resetForm();
      setMessage(
        result?.event?.action === 'REVERSE'
          ? 'Disqualification reversed and recorded.'
          : result?.event?.action === 'AMEND'
            ? 'Disqualification amended and recorded.'
            : 'Team disqualification recorded.'
      );
      setProgressionConflicts(result?.progression_conflicts || []);
      setRecalculationError(result?.recalculation_error || '');
      window.dispatchEvent(new CustomEvent('team-disqualification-updated', {
        detail: { season_id: selectedSeason.id, category: selectedSeason.category }
      }));
      try {
        await loadHistory();
      } catch (historyError) {
        setError(
          `The decision was recorded, but its history could not be refreshed: ${
            historyError.message || 'try reloading this page.'
          }`
        );
      }
    } catch (saveError) {
      setError(saveError.message || 'Unable to record the disqualification decision.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="league-polish-page">
      <main className="league-polish-content">
        <header className="league-page-header">
          <div className="league-page-header__copy">
            <div className="league-page-eyebrow">Competition administration</div>
            <h1 className="league-page-title">Team Disqualifications</h1>
            <p className="league-page-subtitle">
              Record category- and season-specific decisions. Every action is retained in the audit history.
            </p>
          </div>
          <Link className="league-button-secondary" to="/admin-dashboard">Admin dashboard</Link>
        </header>

        {error && <div className="league-page-status league-page-status--error" role="alert">{error}</div>}
        {message && <div className="league-page-status" role="status">{message}</div>}
        {recalculationError && (
          <div className="league-page-status league-page-status--error" role="alert">
            {recalculationError}
          </div>
        )}
        {progressionConflicts.length > 0 && (
          <section className="league-page-status league-page-status--error" role="alert">
            <strong>Administrator review required for protected knockout fixtures.</strong>
            <ul>
              {progressionConflicts.map((conflict, index) => (
                <li key={`${conflict.match_id || conflict.match_number || 'conflict'}-${index}`}>
                  {conflict.message || conflict.reason || JSON.stringify(conflict)}
                </li>
              ))}
            </ul>
          </section>
        )}

        {loading ? (
          <div className="team-disqualification-loading">
            <ContentSkeleton
              variant="form"
              fieldTypes={['select', 'select', 'select', 'textarea', 'input', 'input', 'textarea']}
              label="Loading disqualification form"
            />
            <ContentSkeleton variant="table" count={4} columns={6} label="Loading disqualification records" />
          </div>
        ) : (
          <>
            <form className="league-page-panel league-page-form" onSubmit={handleSubmit}>
              <h2>{mode === 'create' ? 'Disqualify Team' : `${mode === 'amend' ? 'Amend' : 'Reverse'} Decision`}</h2>
              <p>
                Disqualification applies only to the selected competition category and active season.
                Match history is preserved, and other teams retain recorded match points and goals.
              </p>
              <label className="league-page-field">
                Competition category
                <select
                  required
                  value={category}
                  disabled={mode !== 'create'}
                  onChange={event => {
                    const nextCategory = event.target.value;
                    const nextSeason = activeSeasons.find(
                      season => season.category === nextCategory
                    );
                    setCategory(nextCategory);
                    setSeasonId(nextSeason?.id || '');
                  }}
                >
                  {categories.map(item => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label className="league-page-field">
                Season
                <select
                  required
                  value={seasonId}
                  disabled={mode !== 'create'}
                  onChange={event => setSeasonId(event.target.value)}
                >
                  {categorySeasons.map(season => (
                    <option key={season.id} value={season.id}>{season.name}</option>
                  ))}
                </select>
              </label>
              <label className="league-page-field">
                Team
                <select
                  required
                  value={teamId}
                  disabled={mode !== 'create' || loadingTeams}
                  onChange={event => setTeamId(event.target.value)}
                >
                  {teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
                </select>
              </label>
              {loadingTeams && <ContentSkeleton variant="inline" label="Loading teams for selected season" />}
              <label className="league-page-field">
                Official reason
                <textarea
                  required
                  maxLength={1000}
                  rows={4}
                  value={officialReason}
                  onChange={event => setOfficialReason(event.target.value)}
                />
              </label>
              <label className="league-page-field">
                Effective date (competition local time)
                <input
                  type="date"
                  required
                  max={getCompetitionDate()}
                  value={effectiveDate}
                  onChange={event => setEffectiveDate(event.target.value)}
                />
              </label>
              <label className="league-page-field">
                Decision / verdict reference
                <input
                  required
                  maxLength={200}
                  value={decisionReference}
                  onChange={event => setDecisionReference(event.target.value)}
                />
              </label>
              <label className="league-page-field">
                Additional notes (optional)
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={notes}
                  onChange={event => setNotes(event.target.value)}
                />
              </label>
              <div className="team-profile-admin-actions">
                <button type="submit" disabled={saving || !selectedTeam || !selectedSeason}>
                  {saving ? 'Recording…' : mode === 'create'
                    ? 'Confirm and Disqualify Team'
                    : mode === 'amend'
                      ? 'Confirm Amendment'
                      : 'Confirm Reversal'}
                </button>
                {mode !== 'create' && (
                  <button type="button" onClick={resetForm} disabled={saving}>
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <section className="league-page-panel" aria-labelledby="disqualification-history-heading">
              <h2 id="disqualification-history-heading">Decision history</h2>
              {decisionGroups.length === 0 ? (
                <p>No team disqualification decisions have been recorded.</p>
              ) : (
                <div className="league-dashboard-grid">
                  {decisionGroups.map(group => {
                    const current = group.current;
                    const team = allTeams.find(item => item.id === current.team_id);
                    const season = seasons.find(item => item.id === current.season_id);
                    const seasonEditable = season?.active && !season?.archived;
                    const disqualificationEffective = group.active && seasonEditable;
                    return (
                      <article className="league-dashboard-card" key={group.decisionId}>
                        <div className="league-dashboard-card__title">
                          {team?.name || current.team_id} — {group.active
                            ? seasonEditable
                              ? 'DISQUALIFIED'
                              : 'ACTIVE DECISION — SEASON INACTIVE'
                            : 'REVERSED'}
                        </div>
                        <div className="league-dashboard-card__description">
                          {current.category} · {season?.name || current.season_id}
                          <br />Effective {current.effective_date}
                          <br />Reason: {current.official_reason}
                          <br />Reference: {current.decision_reference}
                          <br />Recorded by {current.administrator_email} at {current.timestamp}
                          {disqualificationEffective && (
                            <>
                              <br />Effect: omitted from this competition&apos;s standings and qualification.
                              Other eligible teams retain recorded match points and goals.
                            </>
                          )}
                        </div>
                        <details>
                          <summary>View {group.history.length} audited action(s)</summary>
                          <ol>
                            {group.history.map(event => (
                              <li key={event.event_id}>
                                {event.action} — {event.timestamp} — {event.administrator_email}
                                <br />{event.official_reason} · {event.decision_reference}
                              </li>
                            ))}
                          </ol>
                        </details>
                        {group.active && seasonEditable && (
                          <div className="team-profile-admin-actions">
                            <button type="button" onClick={() => beginDecisionChange(group, 'amend')}>
                              Amend
                            </button>
                            <button type="button" onClick={() => beginDecisionChange(group, 'reverse')}>
                              Reverse
                            </button>
                          </div>
                        )}
                        {group.active && !seasonEditable && (
                          <p role="status">
                            This decision is retained as history; archived or inactive seasons are not recalculated.
                          </p>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
