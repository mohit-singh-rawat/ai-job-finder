import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Form, Button, Alert, Spinner, Dropdown } from 'react-bootstrap';
import { allCountries } from 'country-region-data';
import api, { errMsg } from '../../services/api';
import BdJobCard from '../../components/jobs/BdJobCard';

const countries = [...allCountries].sort((a, b) => a[0].localeCompare(b[0]));
const blank = {
  q: '', company: '', countries: [], states: [],
  workModes: [], minExperience: '', maxExperience: '', page: 1,
};

function MultiSelectDropdown({ id, options, values, onChange, placeholder, searchable = false, disabled = false }) {
  const [query, setQuery] = useState('');
  const selectedLabels = values.map((v) => options.find((o) => o.value === v)?.label).filter(Boolean);
  const visible = options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()));
  const label = selectedLabels.length
    ? `${selectedLabels.slice(0, 2).join(', ')}${selectedLabels.length > 2 ? ` +${selectedLabels.length - 2} more` : ''}`
    : placeholder;
  return (
    <Dropdown autoClose="outside" className="multi-select-dropdown">
      <Dropdown.Toggle id={id} disabled={disabled} className="multi-select-toggle">
        <span className="multi-select-value">{label}</span>
        {values.length > 0 && <span className="multi-select-count">{values.length}</span>}
      </Dropdown.Toggle>
      <Dropdown.Menu className="multi-select-menu">
        {searchable && (
          <div className="multi-select-search">
            <Form.Control type="search" placeholder="Search options" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        )}
        {visible.length ? visible.map((o, i) => (
          <Form.Check key={o.value} id={`${id}-${i}`} type="checkbox" className="multi-select-option" label={o.label}
            checked={values.includes(o.value)} onChange={() => onChange(values.includes(o.value) ? values.filter((v) => v !== o.value) : [...values, o.value])} />
        )) : <div className="multi-select-empty">No options found.</div>}
        {values.length > 0 && <button type="button" className="multi-select-clear" onClick={() => onChange([])}>Clear selection</button>}
      </Dropdown.Menu>
    </Dropdown>
  );
}

export default function InternationalJobs() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState({ ...blank });
  const [results, setResults] = useState(() => {
    try { return JSON.parse(localStorage.getItem('bd_intl_results') || 'null'); } catch { return null; }
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const stateOptions = countries
    .filter(([, code]) => filters.countries.includes(code))
    .flatMap(([cName, cCode, regions]) => regions.map(([name]) => ({ cName, value: `${cCode}|${name}`, label: `${name} (${cName})` })))
    .sort((a, b) => a.label.localeCompare(b.label));

  const set = (key) => (e) => setFilters({ ...filters, [key]: e.target.value });
  const setMulti = (key) => (vals) => setFilters({ ...filters, [key]: vals, page: 1 });

  // Pre-fill from profile on mount and auto-search if no cached results
  useEffect(() => {
    api.get('/portfolio').then(({ data }) => {
      const profile = data?.profile;
      if (!profile) return;
      const designation = profile.currentDesignation || profile.preferences?.jobTitles?.[0] || '';
      const exp = profile.totalExperience || 0;
      const minExp = exp > 1 ? String(Math.max(0, exp - 1)) : '';
      const maxExp = exp > 0 ? String(exp + 1) : '';
      setFilters((prev) => ({ ...prev, q: prev.q || designation, minExperience: minExp, maxExperience: maxExp }));
      if (designation && !localStorage.getItem('bd_intl_results')) {
        setLoading(true);
        const body = { q: designation };
        if (minExp !== '') body.minExperience = Number(minExp);
        if (maxExp !== '') body.maxExperience = Number(maxExp);
        api.post('/search/brightdata-test', body, { timeout: 200000 })
          .then(({ data: bd }) => { setResults(bd); localStorage.setItem('bd_intl_results', JSON.stringify(bd)); })
          .catch((e) => setError(errMsg(e)))
          .finally(() => setLoading(false));
      }
    }).catch(() => {});
  }, []); // eslint-disable-line

  const search = async (e) => {
    e.preventDefault();
    if (!filters.q.trim()) { setError('Job title is required.'); return; }
    setLoading(true);
    setError('');
    setResults(null);
    try {
      const body = { page: filters.page };
      if (filters.q) body.q = filters.q;
      if (filters.company) body.company = filters.company;
      if (filters.workModes?.length) body.workModes = filters.workModes;
      if (filters.countries?.length) body.countries = filters.countries;
      if (filters.states?.length) body.states = filters.states;
      if (filters.minExperience !== '') body.minExperience = Number(filters.minExperience);
      if (filters.maxExperience !== '') body.maxExperience = Number(filters.maxExperience);
      const { data } = await api.post('/search/brightdata-test', body, { timeout: 200000 });
      setResults(data);
      localStorage.setItem('bd_intl_results', JSON.stringify(data));
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  const reset = () => { setFilters({ ...blank }); setResults(null); setError(''); };

  return (
    <>
      <div className="page-heading-row">
        <div>
          <p className="page-eyebrow">GLOBAL OPPORTUNITIES</p>
          <h1>International Jobs</h1>
          <p>Search jobs worldwide powered by BrightData.</p>
        </div>
        <Button variant="outline-secondary" onClick={() => navigate('/jobs')}>
          ← National Jobs
        </Button>
      </div>

      <Form onSubmit={search} className="filter-panel jobs-filter-panel mb-4">
        <div className="jobs-filter-grid">
          <div className="job-filter-field span-4">
            <Form.Label htmlFor="ij-title">Job title</Form.Label>
            <Form.Control id="ij-title" value={filters.q} onChange={set('q')} placeholder="e.g. Frontend Engineer" />
          </div>
          <div className="job-filter-field span-3">
            <Form.Label htmlFor="ij-company">Company</Form.Label>
            <Form.Control id="ij-company" value={filters.company} onChange={set('company')} placeholder="Any company" />
          </div>
          <div className="job-filter-field job-filter-country span-4">
            <Form.Label>Countries</Form.Label>
            <MultiSelectDropdown id="ij-countries"
              options={countries.map(([name, code]) => ({ value: code, label: name }))}
              values={filters.countries}
              onChange={(vals) => setFilters({ ...filters, countries: vals, states: [], page: 1 })}
              placeholder="Select countries" searchable />
          </div>
          <div className="job-filter-field job-filter-state span-4">
            <Form.Label>States / regions</Form.Label>
            <MultiSelectDropdown id="ij-states"
              options={stateOptions}
              values={filters.states}
              onChange={setMulti('states')}
              placeholder="Select states / regions"
              searchable disabled={!filters.countries.length} />
            {!filters.countries.length && <span className="job-filter-help">Choose a country first.</span>}
          </div>
          <div className="job-filter-field span-2">
            <Form.Label>Work modes</Form.Label>
            <MultiSelectDropdown id="ij-modes"
              options={[{ value: 'remote', label: 'Remote' }, { value: 'hybrid', label: 'Hybrid' }, { value: 'onsite', label: 'On-site' }]}
              values={filters.workModes} onChange={setMulti('workModes')} placeholder="Any" />
          </div>
          <div className="job-filter-field span-2">
            <Form.Label htmlFor="ij-minexp">Min experience</Form.Label>
            <Form.Control id="ij-minexp" type="number" min="0" value={filters.minExperience} onChange={set('minExperience')} placeholder="Any" />
          </div>
          <div className="job-filter-field span-2">
            <Form.Label htmlFor="ij-maxexp">Max experience</Form.Label>
            <Form.Control id="ij-maxexp" type="number" min="0" value={filters.maxExperience} onChange={set('maxExperience')} placeholder="Any" />
          </div>
          <div className="job-filter-footer">
            <div className="job-filter-actions">
              <Button type="button" variant="outline-secondary" onClick={reset}>Reset</Button>
              <Button type="submit" disabled={loading}>
                {loading ? <><Spinner size="sm" className="me-2" />Searching…</> : 'Search jobs'}
              </Button>
            </div>
          </div>
        </div>
      </Form>

      {error && <Alert variant="danger">{error}</Alert>}

      {results && (
        <>
          <div className="results-caption">{results._filtered ?? 0} jobs found</div>
          {(results.jobs || []).filter((job) => job.title || job.link).length
            ? results.jobs.filter((job) => job.title || job.link).map((job, i) => <BdJobCard key={i} job={job} />)
            : <p className="text-muted">No jobs matched the selected filters.</p>}
        </>
      )}
    </>
  );
}
