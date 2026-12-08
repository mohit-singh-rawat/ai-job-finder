import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Table, Button } from 'react-bootstrap';
import api, { errMsg } from '../../services/api';
import { fmtDay } from '../../utils/format';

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
      <Table hover responsive><thead><tr><th>Job</th><th>Company</th><th>Location</th><th>Posted</th><th /></tr></thead><tbody>
        {rows.map((a) => <tr key={a._id}>
          <td><Link to={`/jobs/${a.job._id}`}>{a.job.title}</Link></td><td>{a.job.company?.name}</td><td>{a.job.location}</td><td>{fmtDay(a.job.publishedAt)}</td>
          <td className="text-end"><Button size="sm" as="a" href={a.job.applyUrl} target="_blank" rel="noopener noreferrer">Apply</Button>{' '}
            <Button size="sm" variant="outline-danger" onClick={() => remove(a.job._id)}>Remove</Button></td></tr>)}
      </tbody></Table>
      {!rows.length && <p className="text-muted">Nothing saved.</p>}
    </>
  );
}