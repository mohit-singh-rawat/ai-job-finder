import { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Container, Card, Form, Button, Alert } from 'react-bootstrap';
import api, { errMsg } from '../../services/api';

export default function Recover({ mode }) {
  const [sp] = useSearchParams();
  const [value, setValue] = useState('');
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);
  const forgot = mode === 'forgot';
  const submit = async (e) => {
    e.preventDefault(); setErr(null); setMsg(null);
    try {
      const { data } = forgot
        ? await api.post('/auth/forgot-password', { email: value })
        : await api.post('/auth/reset-password', { token: sp.get('token'), password: value });
      setMsg(data.message);
    } catch (x) { setErr(errMsg(x)); }
  };
  return (
    <div className="auth-page">
      <Container className="auth-container">
        <div className="auth-brand"><span className="brand-mark">AI</span><span className="brand-name">CareerPilot</span></div>
        <Card className="auth-card"><Card.Body>
        <h1 className="auth-title">{forgot ? 'Reset your password' : 'Choose a new password'}</h1>
        <p className="auth-subtitle">{forgot ? 'We’ll email you a secure link to get back into your account.' : 'Use at least 8 characters for your new password.'}</p>
        {msg && <Alert variant="success">{msg}</Alert>}{err && <Alert variant="danger">{err}</Alert>}
        <Form onSubmit={submit}>
          <Form.Control className="mb-3" required type={forgot ? 'email' : 'password'} minLength={forgot ? undefined : 8}
            placeholder={forgot ? 'Email' : 'New password (min 8)'} value={value} onChange={(e) => setValue(e.target.value)} />
          <Button type="submit" className="w-100">{forgot ? 'Send reset link' : 'Update password'}</Button>
        </Form>
        <Link to="/login" className="d-block mt-3 small">Back to login</Link>
        </Card.Body></Card>
      </Container>
    </div>
  );
}