import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { Form, Button, Alert, InputGroup } from 'react-bootstrap';
import { login, register as registerThunk } from '../../redux/slices/authSlice';
import careerPilotLogo from '../../assets/careerpilot-neon-rocket-logo-cropped.png';
import careerPilotLoginArt from '../../assets/careerpilot-login-journey.webp';

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1, 'Required') });
const regSchema = loginSchema.extend({ name: z.string().min(1, 'Required'), password: z.string().min(8, 'Min 8 characters') });

export default function Auth({ mode }) {
  const isLogin = mode === 'login';
  const [showPassword, setShowPassword] = useState(false);
  const d = useDispatch(), nav = useNavigate();
  const error = useSelector((s) => s.auth.error);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(isLogin ? loginSchema : regSchema) });
  const onSubmit = async (v) => {
    const r = await d((isLogin ? login : registerThunk)(v));
    if (r.meta.requestStatus === 'fulfilled') nav('/dashboard');
  };
  return (
    <main className="auth-page auth-split-page">
      <section className="auth-hero" aria-label="CareerPilot AI job search">
        <img className="auth-hero-art" src={careerPilotLoginArt} alt="" />
        <Link className="auth-hero-brand" to="/login" aria-label="CareerPilot home">
          <img src={careerPilotLogo} alt="CareerPilot — Your AI Job Finder" />
        </Link>
      </section>
      <section className="auth-form-panel">
        <div className="auth-form-wrap">
          <div className="auth-form-card">
            <div className="auth-form-logo">
              <img src={careerPilotLogo} alt="CareerPilot — Your AI Job Finder" />
            </div>
            <h1 className="auth-title">{isLogin ? 'Welcome Back!' : 'Create Your Account'}</h1>
            <p className="auth-subtitle">{isLogin
              ? 'Sign in to continue to CareerPilot'
              : 'Start finding opportunities tailored to you'}</p>
            {error && <Alert variant="danger" className="auth-error">{error}</Alert>}
            <Form onSubmit={handleSubmit(onSubmit)} noValidate className="auth-form">
              {!isLogin && (
                <Form.Group className="auth-field">
                  <Form.Label htmlFor="auth-name">Full name</Form.Label>
                  <InputGroup hasValidation>
                    <InputGroup.Text aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
                    </InputGroup.Text>
                    <Form.Control id="auth-name" autoComplete="name" placeholder="Your name" {...register('name')} isInvalid={!!errors.name} />
                    <Form.Control.Feedback type="invalid">{errors.name?.message}</Form.Control.Feedback>
                  </InputGroup>
                </Form.Group>
              )}
              <Form.Group className="auth-field">
                <Form.Label htmlFor="auth-email">Email address</Form.Label>
                <InputGroup hasValidation>
                  <InputGroup.Text aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>
                  </InputGroup.Text>
                  <Form.Control id="auth-email" type="email" autoComplete="email" placeholder="Email Address" {...register('email')} isInvalid={!!errors.email} />
                  <Form.Control.Feedback type="invalid">{errors.email?.message}</Form.Control.Feedback>
                </InputGroup>
              </Form.Group>
              <Form.Group className="auth-field">
                <Form.Label htmlFor="auth-password">Password</Form.Label>
                <InputGroup hasValidation>
                  <InputGroup.Text aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /><path d="M12 14v3" /></svg>
                  </InputGroup.Text>
                  <Form.Control
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                    placeholder="Password"
                    {...register('password')}
                    isInvalid={!!errors.password}
                  />
                  <Button
                    type="button"
                    className="password-toggle"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setShowPassword((visible) => !visible)}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {showPassword ? (
                        <><path d="m3 3 18 18" /><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 9.5 7 9.5 7a15.6 15.6 0 0 1-3.1 3.9" /><path d="M6.2 6.2C3.8 7.8 2.5 12 2.5 12s3.1 7 9.5 7a10.7 10.7 0 0 0 3-.4" /></>
                      ) : (
                        <><path d="M2.5 12s3.1-7 9.5-7 9.5 7 9.5 7-3.1 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="2.5" /></>
                      )}
                    </svg>
                  </Button>
                  <Form.Control.Feedback type="invalid">{errors.password?.message}</Form.Control.Feedback>
                </InputGroup>
              </Form.Group>
              {isLogin && (
                <div className="auth-utility-row">
                  <span className="auth-secure-note"><span aria-hidden="true">✓</span> Secure sign in</span>
                  <Link to="/forgot-password">Forgot Password?</Link>
                </div>
              )}
              <Button type="submit" className="auth-submit" disabled={isSubmitting}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {isLogin ? <><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><path d="m10 17 5-5-5-5" /><path d="M15 12H3" /></> : <><path d="M12 5v14" /><path d="M5 12h14" /></>}
                </svg>
                {isSubmitting ? 'Please wait…' : isLogin ? 'Sign In' : 'Sign Up'}
              </Button>
            </Form>
            <p className="auth-switch">
              {isLogin ? 'Don’t have an account?' : 'Already have an account?'}
              {' '}
              <Link to={isLogin ? '/register' : '/login'}>{isLogin ? 'Sign Up' : 'Sign In'}</Link>
            </p>
          </div>
          <p className="auth-panel-footer">Your career, powered by AI.</p>
        </div>
      </section>
    </main>
  );
}