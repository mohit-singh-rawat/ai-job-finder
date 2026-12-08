import { Link } from 'react-router-dom';
import { Card, Button } from 'react-bootstrap';
import api, { errMsg } from '../../services/api';
import { fmtDay, salaryText } from '../../utils/format';

export default function JobCard({ m, onChange }) {
  const j = m.job;
  const sourceName = { remoteok: 'Remote OK', jobicy: 'Jobicy' }[j.source?.name] || j.source?.name;
  const act = async (fn) => { try { await fn(); onChange?.(); } catch (e) { alert(errMsg(e)); } };
  return (
    <Card className="job-list-card">
      <Card.Body>
        <div className="job-card-main">
          <div className="company-avatar" aria-hidden="true">{(j.company?.name || 'C').slice(0, 1).toUpperCase()}</div>
          <div className="job-card-copy">
            <Link to={`/jobs/${j._id}`} className="job-card-title">{j.title}</Link>
            <div className="job-card-company">{j.company?.name || 'Company'}</div>
            <div className="job-card-metadata">
              <span>{j.location || 'Location n/a'}</span>
              {j.workplaceType && <span>{j.workplaceType}</span>}
              {j.employmentType && <span>{j.employmentType}</span>}
              <span>{salaryText(j.salary)}</span>
            </div>
            <div className="job-card-posted">Posted {fmtDay(j.publishedAt || j.firstSeenAt)}{sourceName ? ` · ${sourceName}` : ''}</div>
          </div>
        </div>
        <div className="job-card-side">
          <div className="job-score"><strong>{m.matchScore}%</strong><span>match</span></div>
          <div className="job-card-label">{m.label}</div>
          <div className="job-card-actions">
            <Button size="sm" variant="outline-primary" onClick={() => act(() => api.post(`/jobs/${j._id}/save`))}>Save</Button>
            <Button size="sm" variant="outline-secondary" onClick={() => act(() => api.post(`/jobs/${j._id}/ignore`))}>Ignore</Button>
            <Button size="sm" as="a" href={j.applyUrl} target="_blank" rel="noopener noreferrer">Apply</Button>
          </div>
        </div>
      </Card.Body>
    </Card>
  );
}