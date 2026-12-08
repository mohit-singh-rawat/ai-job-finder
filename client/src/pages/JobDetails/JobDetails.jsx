import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Card, Badge, Button, Row, Col, ProgressBar, Alert } from 'react-bootstrap';
import api, { errMsg } from '../../services/api';
import { fmtDay, scoreVariant, salaryText } from '../../utils/format';

export default function JobDetails() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = () => api.get(`/jobs/${id}`).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e)));
  useEffect(() => { load(); }, [id]); // eslint-disable-line
  const track = (status) => api.post('/applications', { jobId: id, status }).then(load).catch((e) => alert(errMsg(e)));
  const analyze = async () => { setBusy(true); try { await api.post(`/matching/analyze/${id}`); await load(); } catch (e) { alert(errMsg(e)); } setBusy(false); };

  if (err) return <Alert variant="danger">{err}</Alert>;
  if (!d) return null;
  const { job: j, match: m, application: a, similar } = d;
  return (
    <>
      <Row>
        <Col md={8}>
          <h4>{j.title}</h4>
          <div className="text-muted mb-2">{j.company?.name} · {j.location || 'Location n/a'} · {j.workplaceType} · {j.employmentType || 'type n/a'}</div>
          <div className="mb-3 small">{salaryText(j.salary)} · Experience: {j.experience?.minimum != null ? `${j.experience.minimum}+ yrs` : 'n/a'} · Posted {fmtDay(j.publishedAt)} · via {j.source?.name}</div>
          <div className="mb-3 d-flex gap-2 flex-wrap">
            <Button as="a" href={j.applyUrl} target="_blank" rel="noopener noreferrer">Open application</Button>
            <Button variant="outline-primary" onClick={() => track('saved')}>Save</Button>
            <Button variant="outline-success" onClick={() => track('applied')}>Mark applied</Button>
            {a && <Badge bg="info" className="align-self-center">Tracked: {a.status}</Badge>}
          </div>
          <Card body className="mb-3"><h6>Skills</h6>
            <div>Required: {j.skills?.required?.map((s) => <Badge key={s} bg="dark" className="me-1">{s}</Badge>) || '—'}</div>
            <div className="mt-1">Preferred: {j.skills?.preferred?.map((s) => <Badge key={s} bg="secondary" className="me-1">{s}</Badge>)}</div></Card>
          <Card body><h6>Description</h6><div dangerouslySetInnerHTML={{ __html: j.description || j.descriptionText }} /></Card>
        </Col>
        <Col md={4}>
          <Card body className="mb-3">
            <div className="d-flex justify-content-between align-items-center"><h6 className="mb-0">Match</h6>
              {m && <Badge bg={scoreVariant(m.matchScore)} className="fs-5">{m.matchScore}%</Badge>}</div>
            {m ? (<>
              <div className="small text-muted mb-2">{m.label} {m.aiUsed ? `· AI: ${m.aiProvider}` : '· rule-based only'}</div>
              {Object.entries(m.scores || {}).map(([k, v]) => <div key={k} className="small mb-1">{k} <span className="float-end">{v ?? 'n/a'}</span>
                {typeof v === 'number' && <ProgressBar now={v} variant={scoreVariant(v)} style={{ height: 5 }} />}</div>)}
              <p className="mt-3 small">{m.explanation}</p>
              {m.matchedSkills?.length > 0 && <div className="small">Matched: {m.matchedSkills.map((s) => <Badge key={s} bg="success" className="me-1">{s}</Badge>)}</div>}
              {m.missingSkills?.length > 0 && <div className="small mt-1">Not found in your profile: {m.missingSkills.map((s) => <Badge key={s} bg="warning" text="dark" className="me-1">{s}</Badge>)}</div>}
              {m.concerns?.length > 0 && <ul className="small mt-2">{m.concerns.map((c, i) => <li key={i}>{c}</li>)}</ul>}
              {m.comparison?.note && <Alert variant="light" className="small mt-2">{m.comparison.note}</Alert>}
            </>) : <p className="small text-muted">Not scored yet.</p>}
            <Button size="sm" variant="outline-primary" disabled={busy} onClick={analyze}>{busy ? 'Analyzing…' : 'Run AI analysis'}</Button>
          </Card>
          {similar?.length > 0 && <Card body><h6>Similar jobs</h6>{similar.map((s) =>
            <div key={s._id} className="small mb-1"><Link to={`/jobs/${s.job._id}`}>{s.job.title}</Link> · {s.job.company?.name} <Badge bg={scoreVariant(s.matchScore)}>{s.matchScore}%</Badge></div>)}</Card>}
        </Col>
      </Row>
    </>
  );
}