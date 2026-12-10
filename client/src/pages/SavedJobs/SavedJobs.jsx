import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Table, Button, Badge } from 'react-bootstrap';
import api, { errMsg } from '../../services/api';
import { fmtDay } from '../../utils/format';

const HOME_COUNTRY = 'IN';

function jobScope(job) {
  const cc = job.locationNormalized?.countryCode?.toUpperCase();
  if (job.workplaceType === 'remote' && job.locationNormalized?.worldwideRemote) return 'international';
  if (!cc) return null;
  return cc === HOME_COUNTRY ? 'national' : 'international';
}

function locationLabel(job) {
  if (job.location) return job.location;
  const n = job.locationNormalized;
  if (!n) return '—';
  return [n.city, n.state, n.country].filter(Boolean).join(', ') || '—';
}

export default function SavedJobs() {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');
  const load = () => api.get('/applications', { params: { status: 'saved' } }).then((r) => setItems(r.data.items));
  useEffect(() => { load(); }, []);
  const remove = (id) => api.delete(`/jobs/${id}/save`).then(load).catch((e) => alert(errMsg(e)));
  const rows = items.filter((a) => a.job && `${a.job.title} ${a.job.company?.name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <h4>Saved jobs</h4>
      <input className="form-control mb-3" placeholder="Filter by title or company" value={q} onChange={(e) => setQ(e.target.value)} />
      <Table hover responsive><thead><tr><th>Job</th><th>Company</th><th>Location</th><th>Scope</th><th>Posted</th><th /></tr></thead><tbody>
        {rows.map((a) => {
          const scope = jobScope(a.job);
          return (
            <tr key={a._id}>
              <td><Link to={`/jobs/${a.job._id}`}>{a.job.title}</Link></td>
              <td>{a.job.company?.name}</td>
              <td>{locationLabel(a.job)}</td>
              <td>{scope && <Badge bg={scope === 'national' ? 'success' : 'primary'}>{scope}</Badge>}</td>
              <td>{fmtDay(a.job.publishedAt || a.job.firstSeenAt)}</td>
              <td className="text-end">
                <Button size="sm" as="a" href={a.job.applyUrl} target="_blank" rel="noopener noreferrer">Apply</Button>{' '}
                <Button size="sm" variant="outline-danger" onClick={() => remove(a.job._id)}>Remove</Button>
              </td>
            </tr>
          );
        })}
      </tbody></Table>
      {!rows.length && <p className="text-muted">Nothing saved.</p>}
    </>
  );
}