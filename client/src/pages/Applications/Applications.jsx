import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Table, Form, Button } from 'react-bootstrap';
import api, { errMsg } from '../../services/api';

const STATUSES = ['interested', 'saved', 'applied', 'interview', 'rejected', 'selected', 'withdrawn'];
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
const dt = (d) => (d ? new Date(d).toISOString().slice(0, 16) : '');

export default function Applications() {
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState('');
  const load = () => api.get('/applications', { params: filter ? { status: filter } : {} }).then((r) => setItems(r.data.items));
  useEffect(() => { load(); }, [filter]); // eslint-disable-line
  const update = (id, patch) => api.put(`/applications/${id}`, patch).then(load).catch((e) => alert(errMsg(e)));
  return (
    <>
      <div className="d-flex justify-content-between mb-3"><h4>Application tracker</h4>
        <Form.Select style={{ maxWidth: 200 }} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</Form.Select></div>
      <Table responsive><thead><tr><th>Job</th><th>Status</th><th>Applied</th><th>Interview</th><th>Notes</th><th /></tr></thead><tbody>
        {items.filter((a) => a.job).map((a) => <tr key={a._id}>
          <td><Link to={`/jobs/${a.job._id}`}>{a.job.title}</Link><div className="small text-muted">{a.job.company?.name}</div></td>
          <td><Form.Select size="sm" value={a.status} onChange={(e) => update(a._id, { status: e.target.value })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</Form.Select></td>
          <td><Form.Control size="sm" type="date" defaultValue={day(a.appliedAt)} onBlur={(e) => update(a._id, { appliedAt: e.target.value || null })} /></td>
          <td><Form.Control size="sm" type="datetime-local" defaultValue={dt(a.interviewDate)} onBlur={(e) => update(a._id, { interviewDate: e.target.value || null })} /></td>
          <td><Form.Control size="sm" as="textarea" rows={1} defaultValue={a.notes} onBlur={(e) => e.target.value !== (a.notes || '') && update(a._id, { notes: e.target.value })} /></td>
          <td><Button size="sm" variant="outline-danger" onClick={() => api.delete(`/applications/${a._id}`).then(load)}>×</Button></td></tr>)}
      </tbody></Table>
    </>
  );
}