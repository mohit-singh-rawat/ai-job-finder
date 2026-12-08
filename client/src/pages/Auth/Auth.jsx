import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { Container, Card, Form, Button, Alert } from 'react-bootstrap';
import { login, register as registerThunk } from '../../redux/slices/authSlice';

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1, 'Required') });
const regSchema = loginSchema.extend({ name: z.string().min(1, 'Required'), password: z.string().min(8, 'Min 8 characters') });

export default function Auth({ mode }) {
  const isLogin = mode === 'login';
  const d = useDispatch(), nav = useNavigate();
  const error = useSelector((s) => s.auth.error);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(isLogin ? loginSchema : regSchema) });
  const onSubmit = async (v) => {
    const r = await d((isLogin ? login : registerThunk)(v));
    if (r.meta.requestStatus === 'fulfilled') nav('/dashboard');
  };
  return (
    <div className="auth-page">
      <Container className="auth-container">
        <div className="auth-brand"><span className="brand-mark">AI</span><span className="brand-name">CareerPilot</span></div>
        <Card className="auth-card"><Card.Body>
        <h1 className="auth-title">{isLogin ? 'Welcome back' : 'Create your account'}</h1>
        <p className="auth-subtitle">{isLogin ? 'Sign in to pick up your job search where you left off.' : 'Build your profile and find roles that fit your goals.'}</p>
        {error && <Alert variant="danger">{error}</Alert>}
        <Form onSubmit={handleSubmit(onSubmit)} noValidate>
          {!isLogin && <Form.Group className="mb-3"><Form.Label>Name</Form.Label>
            <Form.Control {...register('name')} isInvalid={!!errors.name} /><Form.Control.Feedback type="invalid">{errors.name?.message}</Form.Control.Feedback></Form.Group>}
          <Form.Group className="mb-3"><Form.Label>Email</Form.Label>
            <Form.Control type="email" {...register('email')} isInvalid={!!errors.email} /><Form.Control.Feedback type="invalid">{errors.email?.message}</Form.Control.Feedback></Form.Group>
          <Form.Group className="mb-3"><Form.Label>Password</Form.Label>
            <Form.Control type="password" {...register('password')} isInvalid={!!errors.password} /><Form.Control.Feedback type="invalid">{errors.password?.message}</Form.Control.Feedback></Form.Group>
          <Button type="submit" className="w-100" disabled={isSubmitting}>{isLogin ? 'Login' : 'Register'}</Button>
        </Form>
        <div className="auth-links mt-3 small">
          {isLogin ? <><Link to="/register">Create account</Link><Link to="/forgot-password">Forgot password?</Link></> : <Link to="/login">Have an account? Login</Link>}
        </div>
        </Card.Body></Card>
      </Container>
    </div>
  );
}