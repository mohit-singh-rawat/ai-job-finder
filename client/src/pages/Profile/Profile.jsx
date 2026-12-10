import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, Button, Row, Col, Alert, Card } from 'react-bootstrap';
import api, { errMsg } from '../../services/api';
import { csv } from '../../utils/format';
import { ACCENT_THEMES, useTheme } from '../../context/ThemeContext';

const schema = z.object({
  fullName: z.string().max(200), email: z.string().max(200), phone: z.string().max(40), location: z.string().max(200),
  currentDesignation: z.string().max(200), professionalSummary: z.string().max(3000),
  totalExperience: z.coerce.number().min(0).max(60),
  frontend: z.string(), backend: z.string(), database: z.string(), tools: z.string(), softSkills: z.string(),
  jobTitles: z.string(), locations: z.string(), excludedLocations: z.string(), employmentTypes: z.string(),
  remotePreference: z.enum(['any', 'remote', 'hybrid', 'onsite']),
  locationScope: z.enum(['any', 'india', 'outside_india']),
  expectedSalary: z.coerce.number().min(0).optional().or(z.literal('')),
  salaryCurrency: z.string().max(5), minimumMatchScore: z.coerce.number().min(0).max(100),
});

const toForm = (p = {}) => ({
  fullName: p.personalInfo?.fullName || '', email: p.personalInfo?.email || '', phone: p.personalInfo?.phone || '', location: p.personalInfo?.location || '',
  currentDesignation: p.currentDesignation || '', professionalSummary: p.professionalSummary || '', totalExperience: p.totalExperience ?? 0,
  frontend: (p.skills?.frontend || []).join(', '), backend: (p.skills?.backend || []).join(', '), database: (p.skills?.database || []).join(', '),
  tools: (p.skills?.tools || []).join(', '), softSkills: (p.skills?.softSkills || []).join(', '),
  jobTitles: (p.preferences?.jobTitles || []).join(', '), locations: (p.preferences?.locations || []).join(', '),
  excludedLocations: (p.preferences?.excludedLocations || []).join(', '), employmentTypes: (p.preferences?.employmentTypes || []).join(', '),
  remotePreference: p.preferences?.remotePreference || 'any', locationScope: p.preferences?.locationScope || 'any',
  expectedSalary: p.preferences?.expectedSalary ?? '',
  salaryCurrency: p.preferences?.salaryCurrency || 'INR', minimumMatchScore: p.preferences?.minimumMatchScore ?? 70,
});

export default function Profile() {
  const { register, handleSubmit, reset } = useForm({ resolver: zodResolver(schema), defaultValues: toForm() });
  const { accent, mode, setAccent } = useTheme();
  const [profile, setProfile] = useState(null);
  const [msg, setMsg] = useState(null);
  useEffect(() => { api.get('/portfolio').then((r) => { setProfile(r.data.profile); reset(toForm(r.data.profile || {})); }); }, [reset]);

  const save = async (v) => {
    const body = {
      personalInfo: { fullName: v.fullName, email: v.email, phone: v.phone, location: v.location },
      currentDesignation: v.currentDesignation, professionalSummary: v.professionalSummary, totalExperience: v.totalExperience,
      skills: { frontend: csv(v.frontend), backend: csv(v.backend), database: csv(v.database), tools: csv(v.tools), softSkills: csv(v.softSkills) },
      preferences: { jobTitles: csv(v.jobTitles), locations: csv(v.locations), excludedLocations: csv(v.excludedLocations),
        employmentTypes: csv(v.employmentTypes), remotePreference: v.remotePreference, locationScope: v.locationScope,
        expectedSalary: v.expectedSalary === '' ? null : v.expectedSalary, salaryCurrency: v.salaryCurrency, minimumMatchScore: v.minimumMatchScore },
    };
    try { const r = await api.put('/portfolio/profile', body); setProfile(r.data.profile); setMsg({ v: 'success', t: 'Saved. Use "Recalculate matches" to apply changes to existing jobs.' }); }
    catch (e) { setMsg({ v: 'danger', t: errMsg(e) }); }
  };
  const recalc = () => api.post('/matching/recalculate', {}).then((r) => setMsg({ v: 'info', t: r.data.message })).catch((e) => setMsg({ v: 'danger', t: errMsg(e) }));

  const F = ({ name, label, as, rows, md = 6, type }) => (
    <Col md={md} className="mb-3"><Form.Label>{label}</Form.Label><Form.Control as={as} rows={rows} type={type} {...register(name)} /></Col>);
  return (
    <>
      <h4>Candidate profile</h4>
      <Card className="appearance-card mb-4">
        <Card.Body className="appearance-card-content">
          <div className="appearance-copy">
            <p className="appearance-eyebrow">PERSONALIZATION</p>
            <h5>Appearance</h5>
            <p>Choose an accent color for your workspace. Your current mode is {mode}.</p>
          </div>
          <div className="appearance-options" role="group" aria-label="Theme accent color">
            {ACCENT_THEMES.map((theme) => (
              <button
                key={theme.id}
                type="button"
                className={`appearance-option${accent === theme.id ? ' is-selected' : ''}`}
                style={{ '--swatch-color': theme.color }}
                aria-label={`${theme.label} theme color`}
                aria-pressed={accent === theme.id}
                onClick={() => setAccent(theme.id)}
              >
                <span className="appearance-swatch" aria-hidden="true" />
                <span>{theme.label}</span>
              </button>
            ))}
          </div>
        </Card.Body>
      </Card>
      {msg && <Alert variant={msg.v}>{msg.t}</Alert>}
      {!profile && <Alert variant="info">No profile yet — upload and analyze a resume on the Portfolio page, or fill this in manually.</Alert>}
      <Form onSubmit={handleSubmit(save)}>
        <Row>
          <F name="fullName" label="Full name" /><F name="email" label="Email" />
          <Col md={6} className="mb-3"><Form.Label>Phone number</Form.Label><Form.Control type="tel" {...register('phone')} /></Col>
          <F name="location" label="Location" />
          <F name="currentDesignation" label="Current designation" /><F name="totalExperience" label="Years of experience" type="number" />
          <F name="professionalSummary" label="Professional summary" as="textarea" rows={3} md={12} />
          <h6>Skills (comma separated)</h6>
          <F name="frontend" label="Frontend" /><F name="backend" label="Backend" /><F name="database" label="Database" />
          <F name="tools" label="Tools" /><F name="softSkills" label="Soft skills" />
          <h6>Preferences</h6>
          <F name="jobTitles" label="Preferred job titles" /><F name="locations" label="Preferred cities, states, or countries (e.g. Chandigarh, Punjab, India)" />
          <F name="excludedLocations" label="Excluded locations" /><F name="employmentTypes" label="Employment types (e.g. Full-time)" />
          <Col md={6} className="mb-3"><Form.Label>Work arrangement</Form.Label>
            <Form.Select {...register('remotePreference')}>
              <option value="any">Any arrangement</option><option value="remote">Remote only</option>
              <option value="hybrid">Hybrid only</option><option value="onsite">On-site only</option>
            </Form.Select>
            <Form.Text>Listings without work-arrangement details remain eligible, but may score lower.</Form.Text>
          </Col>
          <Col md={6} className="mb-3"><Form.Label>Job location scope</Form.Label>
            <Form.Select {...register('locationScope')}>
              <option value="any">India and outside India</option>
              <option value="india">India only</option>
              <option value="outside_india">Outside India only</option>
            </Form.Select>
            <Form.Text>Worldwide or unspecified remote listings remain eligible because their country is not stated.</Form.Text>
          </Col>
          <F name="minimumMatchScore" label="Minimum match score for alerts" type="number" />
          <F name="expectedSalary" label="Expected annual salary" type="number" /><F name="salaryCurrency" label="Salary currency (e.g. INR, USD)" />
        </Row>
        <Button type="submit">Save profile</Button> <Button variant="outline-secondary" onClick={recalc}>Recalculate matches</Button>
      </Form>
      {profile?.projects?.length > 0 && <Card body className="mt-4"><h6>Projects (from resume)</h6>
        {profile.projects.map((p, i) => <div key={i} className="small mb-2"><b>{p.name}</b> — {(p.technologies || []).join(', ')}<br />{p.description}</div>)}</Card>}
    </>
  );
}