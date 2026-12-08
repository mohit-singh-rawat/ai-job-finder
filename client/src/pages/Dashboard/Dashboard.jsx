import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Spinner } from 'react-bootstrap';
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import api, { errMsg } from '../../services/api';
import { fmt } from '../../utils/format';

function ScoreChart({ data = [] }) {
  if (!data.length) return <div className="small text-muted py-4">Match score data will appear as jobs are found.</div>;
  return (
    <div className="score-chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 3, bottom: 0, left: -24 }}>
          <CartesianGrid stroke="#2b3749" strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#8e9db1', fontSize: 10 }} />
          <YAxis hide allowDecimals={false} />
          <Tooltip
            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
            contentStyle={{ border: '1px solid #354258', borderRadius: 9, background: '#182334', color: '#edf2fa', fontSize: 12 }}
            labelStyle={{ color: '#aab6c7' }}
          />
          <Bar dataKey="count" fill="#766cf2" radius={[4, 4, 0, 0]} maxBarSize={24} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ActivityChart({ data = [] }) {
  if (!data.length) return <div className="small text-muted py-5 text-center">Your job activity will appear here.</div>;
  return (
    <div className="activity-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 10, bottom: 0, left: -20 }}>
          <CartesianGrid stroke="#2b3749" strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#8e9db1', fontSize: 10 }} tickFormatter={(value) => value.slice(5)} />
          <YAxis hide allowDecimals={false} />
          <Tooltip
            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
            contentStyle={{ border: '1px solid #354258', borderRadius: 9, background: '#182334', color: '#edf2fa', fontSize: 12 }}
          />
          <Bar dataKey="count" name="Jobs found" fill="#766cf2" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function MatchRow({ match }) {
  const job = match.job;
  if (!job) return null;
  const company = job.company?.name || 'Company';
  return (
    <Link to={`/jobs/${job._id}`} className="match-row">
      <span className="company-avatar" aria-hidden="true">{company.slice(0, 1).toUpperCase()}</span>
      <span className="match-copy">
        <span className="match-title">{job.title}</span>
        <span className="match-company">{company}{job.location ? ` · ${job.location}` : ''}</span>
      </span>
      <span className="match-score">
        <strong>{match.matchScore}%</strong>
        <span>{match.label || 'match'}</span>
        <span className="match-score-bar"><i style={{ width: `${Math.min(100, Math.max(0, match.matchScore || 0))}%` }} /></span>
      </span>
    </Link>
  );
}

function ChecklistItem({ done, title, detail }) {
  return (
    <li className="checklist-item">
      <span className={`checklist-mark${done ? ' is-done' : ''}`} aria-hidden="true">{done ? '✓' : '·'}</span>
      <span className="checklist-copy"><strong>{title}</strong><span>{detail}</span></span>
    </li>
  );
}

function StatCard({ icon, value, label, tone }) {
  return (
    <div className="stat-card">
      <span className={`stat-icon${tone ? ` is-${tone}` : ''}`} aria-hidden="true">{icon}</span>
      <span className="stat-copy"><span className="stat-value">{value}</span><span className="stat-label">{label}</span></span>
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [portfolio, setPortfolio] = useState(null);
  const [error, setError] = useState(null);
  const [portfolioError, setPortfolioError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const response = await api.get('/dashboard');
      setData(response.data);
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    }
  };

  useEffect(() => {
    let active = true;
    api.get('/dashboard')
      .then((response) => {
        if (active) setData(response.data);
      })
      .catch((e) => {
        if (active) setError(errMsg(e));
      });
    api.get('/portfolio')
      .then((response) => {
        if (active) setPortfolio(response.data);
      })
      .catch((e) => {
        if (active) setPortfolioError(errMsg(e));
      });
    return () => { active = false; };
  }, []);

  const runSearch = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await api.post('/search/run');
      window.setTimeout(load, 1500);
    } catch (e) {
      setActionError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (!data && !error) {
    return <div className="loading-state"><Spinner animation="border" role="status"><span className="visually-hidden">Loading dashboard</span></Spinner></div>;
  }
  if (error) {
    return <Alert variant="danger" className="d-flex align-items-center justify-content-between gap-3">
      <span>{error}</span><Button variant="outline-danger" size="sm" onClick={load}>Try again</Button>
    </Alert>;
  }

  const stats = data.stats || {};
  const recent = (data.recent || []).filter((match) => match.job);
  const profile = portfolio?.profile;
  const resume = portfolio?.resume;
  const hasProfile = Boolean(profile?.personalInfo?.fullName || profile?.professionalSummary);
  const resumeAnalyzed = resume?.analysisStatus === 'analyzed';
  const checklist = [Boolean(resume), resumeAnalyzed, hasProfile];
  const readiness = Math.round(checklist.filter(Boolean).length / checklist.length * 100);
  const applicationStatuses = data.charts?.byStatus || [];
  const maxStatusCount = Math.max(1, ...applicationStatuses.map((status) => status.count || 0));

  return (
    <>
      <div className="page-heading-row">
        <div>
          <p className="page-eyebrow">YOUR CAREER DASHBOARD</p>
          <h1>Find your next move</h1>
          <p>Relevant opportunities, matched to your experience and goals.</p>
        </div>
        <Button type="button" onClick={runSearch} disabled={busy}>
          {busy ? 'Starting search…' : 'Run job search'}
        </Button>
      </div>

      {actionError && <Alert variant="danger" dismissible onClose={() => setActionError(null)}>{actionError}</Alert>}

      <div className="dashboard-grid">
        <section className="dashboard-panel" aria-labelledby="resume-heading">
          <div className="dashboard-panel-inner">
            <div className="panel-heading">
              <div><p className="panel-eyebrow">YOUR PROFILE</p><h2 id="resume-heading">Resume</h2></div>
              <Link to="/portfolio" className="text-link">Manage</Link>
            </div>

            {resume ? (
              <div className="resume-preview">
                <span className="resume-file-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h5" />
                  </svg>
                </span>
                <div>
                  <div className="resume-file-name" title={resume.fileName}>{resume.fileName}</div>
                  <div className="resume-file-meta">{resume.analysisStatus === 'analyzed' ? 'Resume analyzed' : `Status: ${resume.analysisStatus || 'uploaded'}`}</div>
                </div>
                {profile?.currentDesignation && <div className="resume-file-meta">{profile.currentDesignation}</div>}
              </div>
            ) : (
              <div className="resume-placeholder">
                <span className="resume-file-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 16V4 M7 9l5-5 5 5 M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
                  </svg>
                </span>
                <strong>{portfolioError ? 'Resume status unavailable' : 'Add your resume'}</strong>
                <span>{portfolioError || 'Upload a resume to get more relevant job matches.'}</span>
              </div>
            )}

            <div className="resume-panel-actions">
              <Button as={Link} to="/portfolio" variant={resume ? 'outline-primary' : 'primary'} size="sm">
                {resume ? 'View portfolio' : 'Upload resume'}
              </Button>
            </div>
            <div className="run-status">
              <span className={`status-dot${data.lastRun ? '' : ' is-idle'}`} />
              <span>{data.lastRun ? `Last search ${fmt(data.lastRun.startedAt)}` : 'No searches run yet'}</span>
            </div>
          </div>
        </section>

        <section className="dashboard-panel matches-panel" aria-labelledby="matches-heading">
          <div className="dashboard-panel-inner">
            <div className="panel-heading">
              <div><p className="panel-eyebrow">PERSONALIZED FOR YOU</p><h2 id="matches-heading">Job matches</h2></div>
              <span className="matches-count">{stats.total || 0} found</span>
            </div>
            {recent.length ? (
              <div className="match-list">{recent.slice(0, 4).map((match) => <MatchRow key={match._id} match={match} />)}</div>
            ) : (
              <div className="empty-matches">
                <strong>Your matches will show up here</strong>
                <span>Upload your resume and add job boards to start discovering relevant roles.</span>
              </div>
            )}
            <div className="panel-heading mt-3 mb-0">
              <div><h2>Match score distribution</h2><p>How well recent roles fit your profile</p></div>
              <Link to="/jobs" className="text-link">All jobs</Link>
            </div>
            <ScoreChart data={data.charts?.scoreDist || []} />
          </div>
        </section>

        <aside className="dashboard-panel dashboard-aside" aria-labelledby="readiness-heading">
          <div className="dashboard-panel-inner">
            <div className="panel-heading">
              <div><p className="panel-eyebrow">GET MORE RELEVANT MATCHES</p><h2 id="readiness-heading">Profile readiness</h2></div>
            </div>
            <ul className="checklist">
              <ChecklistItem done={Boolean(resume)} title="Resume uploaded" detail={resume ? resume.fileName : 'Upload a PDF or DOCX'} />
              <ChecklistItem done={resumeAnalyzed} title="Resume analyzed" detail={resumeAnalyzed ? 'Skills are ready for matching' : 'Analyze your resume with AI'} />
              <ChecklistItem done={hasProfile} title="Profile details added" detail={hasProfile ? (profile.currentDesignation || 'Profile is ready') : 'Add skills and job preferences'} />
            </ul>
            <div className="profile-progress" role="progressbar" aria-valuenow={readiness} aria-valuemin="0" aria-valuemax="100">
              <i style={{ width: `${readiness}%` }} />
            </div>
            <div className="profile-progress-label"><span>Profile checklist</span><strong>{readiness}%</strong></div>
            <div className="ai-provider-list">
              <Link to="/settings/ai" className={`provider-pill${data.ai?.configured?.claude ? ' is-ready' : ''}`}><i />Claude</Link>
              <Link to="/settings/ai" className={`provider-pill${data.ai?.configured?.gemini ? ' is-ready' : ''}`}><i />Gemini</Link>
              <Link to="/settings/ai" className="text-link ms-auto">AI settings</Link>
            </div>
          </div>
        </aside>
      </div>

      <section className="stats-grid" aria-label="Job search summary">
        <StatCard icon="✦" value={stats.total ?? 0} label="Total matches" />
        <StatCard icon="↗" value={stats.newToday ?? 0} label="New in the last 24h" tone="green" />
        <StatCard icon="◎" value={`${stats.avgScore ?? 0}%`} label="Average match score" tone="yellow" />
        <StatCard icon="✓" value={stats.applied ?? 0} label="Applications tracked" tone="green" />
      </section>

      <div className="dashboard-lower-grid">
        <section className="dashboard-panel">
          <div className="dashboard-panel-inner">
            <div className="panel-heading">
              <div><p className="panel-eyebrow">LAST 30 DAYS</p><h2>Discovery activity</h2></div>
              <Link to="/jobs" className="text-link">Browse jobs</Link>
            </div>
            <ActivityChart data={data.charts?.perDay || []} />
          </div>
        </section>
        <section className="dashboard-panel">
          <div className="dashboard-panel-inner">
            <div className="panel-heading">
              <div><p className="panel-eyebrow">YOUR PROGRESS</p><h2>Application status</h2></div>
              <Link to="/applications" className="text-link">View tracker</Link>
            </div>
            {applicationStatuses.length ? (
              <div className="application-status-list">
                {applicationStatuses.map((status) => (
                  <div className="application-status-row" key={status.name}>
                    <span>{status.name}</span>
                    <span className="application-status-track"><i style={{ width: `${Math.max(4, (status.count / maxStatusCount) * 100)}%` }} /></span>
                    <strong>{status.count}</strong>
                  </div>
                ))}
              </div>
            ) : <div className="small text-muted py-4">Track a job application to see your progress here.</div>}
          </div>
        </section>
      </div>
    </>
  );
}
