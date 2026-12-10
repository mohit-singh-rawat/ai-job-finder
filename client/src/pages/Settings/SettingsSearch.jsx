import { useEffect, useState } from 'react';
import { Card, Form, Button, Table, Alert, Badge, Row, Col } from 'react-bootstrap';
import api, { errMsg } from '../../services/api';
import { fmt, csv } from '../../utils/format';

const blank = { name: '', type: 'greenhouse', boardId: '', keywords: '', locations: '' };

export default function SettingsSearch() {
  const [st, setSt] = useState(null);
  const [sources, setSources] = useState([]);
  const [history, setHistory] = useState([]);
  const [providers, setProviders] = useState([]);
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState(null);
  const load = () => {
    api.get('/search/status').then((r) => setSt(r.data));
    api.get('/sources').then((r) => setSources(r.data.items));
    api.get('/search/providers').then((r) => setProviders(r.data.providers.filter((p) => !p.id)));
    api.get('/search/history').then((r) => setHistory(r.data.items));
  };
  useEffect(() => { load(); }, []);
  const say = (v, t) => setMsg({ v, t });
  const add = (e) => {
    e.preventDefault();
    api.post('/sources', { name: f.name, type: f.type, boardId: f.boardId.trim(), searchConfig: { keywords: csv(f.keywords), locations: csv(f.locations) } })
      .then(() => { setF(blank); load(); say('success', 'Source added — click Test to verify the board token'); }).catch((x) => say('danger', errMsg(x)));
  };
  const test = (id) => api.post(`/sources/${id}/test`).then((r) => say(r.data.ok ? 'success' : 'danger', r.data.ok ? `OK — ${r.data.count} jobs (e.g. ${r.data.sample.join(' | ')})` : r.data.error));
  const testProvider = (type) => api.post(`/search/providers/${type}/test`)
    .then((r) => say('success', `Connected — ${r.data.count} jobs returned`))
    .catch((e) => say('danger', errMsg(e)));
  const toggleProvider = (provider) => api.put(`/search/providers/${provider.type}`, { enabled: !provider.enabled })
    .then(load).catch((e) => say('danger', errMsg(e)));
  return (
    <>
      <h4>Job search settings</h4>
      {msg && <Alert variant={msg.v}>{msg.t}</Alert>}
      {st && <Card body className="mb-4">
        <Form.Check type="switch" label="Daily automation enabled" checked={st.enabled}
          onChange={(e) => api.put('/search/settings', { enabled: e.target.checked }).then(load)} />
        <div className="small text-muted mt-2">Schedule: <code>{st.schedule.cron}</code> ({st.schedule.timezone}) — change via <code>DAILY_SEARCH_CRON</code> in server .env.
          {!st.schedule.enabledInEnv && <> <Badge bg="warning" text="dark">DAILY_SEARCH_ENABLED=false in .env</Badge></>}</div>
        <div className="small">Last successful sync: {fmt(st.lastSuccessful)} IST {st.running && <Badge bg="info">running</Badge>}</div>
        <Button className="mt-2" size="sm" onClick={() => api.post('/search/run').then((r) => { say('info', r.data.message); setTimeout(load, 4000); }).catch((x) => say('danger', errMsg(x)))}>Run search now</Button>
      </Card>}
      <h6>Search providers</h6>
      <p className="small text-muted">API credentials are read only from the server environment and are never sent to the browser. Configure OPENAI_API_KEY, JOOBLE_API_KEY, SERPAPI_API_KEY, ADZUNA_APP_ID / ADZUNA_APP_KEY, and BRIGHTDATA_API_KEY / BRIGHTDATA_SERP_ZONE in server .env. OpenAI uses web search for cited job postings; Bright Data's zone must match the zone in your account (for example, serp_api1). Remote OK and Jobicy need no credentials, but provide remote-only listings.</p>
      <Table size="sm" responsive className="mb-4"><thead><tr><th>Provider</th><th>Configuration</th><th>Enabled</th><th>Last success</th><th>Requests today</th><th>Last error</th><th /></tr></thead><tbody>
        {providers.map((provider) => <tr key={provider.type}>
          <td>{provider.name}</td>
          <td>{provider.configured ? 'Configured' : `Missing ${provider.keyName}`}</td>
          <td><Form.Check type="switch" aria-label={`Enable ${provider.name}`} checked={provider.enabled} disabled={!provider.configured}
            onChange={() => toggleProvider(provider)} /></td>
          <td>{fmt(provider.lastSuccessfulAt)}</td><td>{provider.dailyRequests || 0}</td>
          <td className="small text-danger">{provider.lastError || '—'}</td>
          <td><Button size="sm" variant="outline-secondary" disabled={!provider.configured} onClick={() => testProvider(provider.type)}>Test</Button></td>
        </tr>)}</tbody></Table>
      <h6>Company job boards</h6>
      <p className="small text-muted">Resume uploads use the free Remote OK and Jobicy public remote-job APIs, plus any company feeds enabled here; they never call Google Search. These public feeds provide remote-only listings. For location-based on-site or hybrid jobs, configure OpenAI Web Search, Bright Data, Jooble, SerpApi, Adzuna, or company boards. Greenhouse, Lever, Ashby, and custom feeds are specific to each employer.</p>
      <Form onSubmit={add} className="mb-3"><Row className="g-2">
        <Col md={2}><Form.Control required placeholder="Company" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Col>
        <Col md={2}><Form.Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option>greenhouse</option><option>lever</option><option>ashby</option><option>custom</option></Form.Select></Col>
        <Col md={2}><Form.Control required placeholder="Board token / feed URL" value={f.boardId} onChange={(e) => setF({ ...f, boardId: e.target.value })} /></Col>
        <Col md={2}><Form.Control placeholder="Title keywords (csv)" value={f.keywords} onChange={(e) => setF({ ...f, keywords: e.target.value })} /></Col>
        <Col md={2}><Form.Control placeholder="Locations (csv)" value={f.locations} onChange={(e) => setF({ ...f, locations: e.target.value })} /></Col>
        <Col md="auto"><Button type="submit">Add</Button></Col></Row></Form>
      <Table size="sm" responsive><thead><tr><th>Company</th><th>Type</th><th>Board</th><th>Last sync</th><th>Error</th><th /></tr></thead><tbody>
        {sources.map((s) => <tr key={s._id}>
          <td>{s.name}</td><td>{s.type}</td><td className="text-truncate" style={{ maxWidth: 160 }}>{s.boardId}</td><td>{fmt(s.lastSuccessfulSync)}</td>
          <td className="text-danger small">{s.lastError}</td>
          <td className="text-end text-nowrap">
            <Button size="sm" variant="outline-secondary" onClick={() => test(s._id)}>Test</Button>{' '}
            <Button size="sm" variant={s.isEnabled ? 'outline-warning' : 'outline-success'} onClick={() => api.put(`/sources/${s._id}`, { isEnabled: !s.isEnabled }).then(load)}>{s.isEnabled ? 'Disable' : 'Enable'}</Button>{' '}
            <Button size="sm" variant="outline-danger" onClick={() => confirm('Remove source?') && api.delete(`/sources/${s._id}`).then(load)}>×</Button></td></tr>)}</tbody></Table>
      <h6 className="mt-4">Search history</h6>
      <Table size="sm" responsive><thead><tr><th>Started (IST)</th><th>Status</th><th>Trigger</th><th>Sources</th><th>New</th><th>Dupes</th><th>Matched</th><th>Errors</th></tr></thead><tbody>
        {history.map((h) => <tr key={h._id}><td>{fmt(h.startedAt)}</td><td>{h.status}</td><td>{h.trigger}</td><td>{h.sourcesChecked}</td><td>{h.jobsDiscovered}</td><td>{h.duplicatesSkipped}</td><td>{h.jobsMatched}</td><td className="small text-danger">{h.errors?.map((e) => e.source || e.message).join(', ')}</td></tr>)}</tbody></Table>
    </>
  );
}