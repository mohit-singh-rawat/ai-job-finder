import { useEffect, useState } from 'react';
import { Card, Form, Button, Table, Alert, Badge } from 'react-bootstrap';
import api, { errMsg } from '../../services/api';
import { fmt } from '../../utils/format';

export default function SettingsAI() {
  const [s, setS] = useState({});
  const [cfg, setCfg] = useState({});
  const [usage, setUsage] = useState({ totals: [], recent: [] });
  const [msg, setMsg] = useState(null);
  const load = () => {
    api.get('/ai/settings').then((r) => { setS(r.data.settings || {}); setCfg(r.data.configured); });
    api.get('/ai/usage').then((r) => setUsage(r.data));
  };
  useEffect(() => { load(); }, []);
  const set = (k) => (e) => setS({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = () => api.put('/ai/settings', { aiProvider: s.aiProvider || undefined, fallbackProvider: s.fallbackProvider || undefined,
    comparison: !!s.comparison, claudeModel: s.claudeModel || '', geminiModel: s.geminiModel || '',
    geminiMatchModel: s.geminiMatchModel || '' })
    .then(() => setMsg({ v: 'success', t: 'Saved' })).catch((e) => setMsg({ v: 'danger', t: errMsg(e) }));
  const test = (provider) => api.post('/ai/test', { provider }).then((r) => setMsg({ v: 'success', t: `${provider} OK (${r.data.model})` })).catch((e) => setMsg({ v: 'danger', t: `${provider}: ${errMsg(e)}` }));
  return (
    <>
      <h4>AI settings</h4>
      {msg && <Alert variant={msg.v}>{msg.t}</Alert>}
      <Card body className="mb-4">
        <div className="mb-2">Keys on server: <Badge bg={cfg.claude ? 'success' : 'secondary'}>Claude</Badge> <Badge bg={cfg.gemini ? 'success' : 'secondary'}>Gemini</Badge></div>
        <Form.Label>Primary provider</Form.Label>
        <Form.Select className="mb-2" value={s.aiProvider || ''} onChange={set('aiProvider')}><option value="">Server default</option><option value="claude">Claude</option><option value="gemini">Gemini</option></Form.Select>
        <Form.Label>Fallback provider</Form.Label>
        <Form.Select className="mb-2" value={s.fallbackProvider || ''} onChange={set('fallbackProvider')}><option value="">Server default</option><option value="claude">Claude</option><option value="gemini">Gemini</option><option value="none">None</option></Form.Select>
        <Form.Control className="mb-2" placeholder="Claude model ID (blank = server default)" value={s.claudeModel || ''} onChange={set('claudeModel')} />
        <Form.Control className="mb-2" placeholder="Gemini extraction model (blank = server default)" value={s.geminiModel || ''} onChange={set('geminiModel')} />
        <Form.Control className="mb-2" placeholder="Gemini job-match model (blank = server default)" value={s.geminiMatchModel || ''} onChange={set('geminiMatchModel')} />
        <Form.Check className="mb-3" type="switch" label="Comparison mode (runs both providers, doubles AI cost)" checked={!!s.comparison} onChange={set('comparison')} />
        <Button onClick={save}>Save</Button> <Button variant="outline-secondary" onClick={() => test('claude')}>Test Claude</Button> <Button variant="outline-secondary" onClick={() => test('gemini')}>Test Gemini</Button>
      </Card>
      <h6>Usage totals</h6>
      <Table size="sm"><thead><tr><th>Provider</th><th>Status</th><th>Requests</th><th>Input tok</th><th>Output tok</th></tr></thead><tbody>
        {usage.totals.map((t, i) => <tr key={i}><td>{t._id.provider}</td><td>{t._id.status}</td><td>{t.requests}</td><td>{t.inputTokens || 0}</td><td>{t.outputTokens || 0}</td></tr>)}</tbody></Table>
      <h6>Recent requests</h6>
      <Table size="sm"><tbody>{usage.recent.map((u) => <tr key={u._id}><td>{fmt(u.createdAt)}</td><td>{u.provider}</td><td>{u.model}</td><td>{u.operation}</td><td>{u.status} {u.errorCode}</td></tr>)}</tbody></Table>
    </>
  );
}