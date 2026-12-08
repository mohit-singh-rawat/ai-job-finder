import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ListGroup, Button, Badge } from 'react-bootstrap';
import api from '../../services/api';
import { fmt } from '../../utils/format';

export default function Notifications() {
  const [items, setItems] = useState([]);
  const load = () => api.get('/notifications').then((r) => setItems(r.data.items));
  useEffect(() => { load(); }, []);
  return (
    <>
      <div className="d-flex justify-content-between mb-3"><h4>Notifications</h4>
        <Button variant="outline-secondary" size="sm" onClick={() => api.post('/notifications/read-all').then(load)}>Mark all read</Button></div>
      <ListGroup>{items.map((n) => (
        <ListGroup.Item key={n._id} className={n.isRead ? 'text-muted' : 'fw-semibold'} action onClick={() => !n.isRead && api.patch(`/notifications/${n._id}/read`).then(load)}>
          <div className="d-flex justify-content-between"><span><Badge bg="secondary" className="me-2">{n.type}</Badge>
            {n.relatedJobId ? <Link to={`/jobs/${n.relatedJobId}`}>{n.title}</Link> : n.title}</span><small>{fmt(n.createdAt)}</small></div>
          <div className="small">{n.message}</div></ListGroup.Item>))}
      </ListGroup>
      {!items.length && <p className="text-muted">No notifications yet.</p>}
    </>
  );
}