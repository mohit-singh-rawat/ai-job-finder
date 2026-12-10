import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { Form, Button, Alert, Spinner, Dropdown } from 'react-bootstrap';
import { allCountries } from 'country-region-data';
import { fetchJobs } from '../../redux/slices/jobsSlice';
import JobCard from '../../components/jobs/JobCard';
import BdJobCard from '../../components/jobs/BdJobCard';
import api, { errMsg } from '../../services/api';

const countries = [...allCountries].sort((a, b) => a[0].localeCompare(b[0]));
const blank = {
  q: '', company: '', countries: [], states: [],
  workModes: [], minScore: '', minSalary: '', minExperience: '', maxExperience: '', page: 1,
};

function MultiSelectDropdown({ id, options, values, onChange, placeholder, searchable = false, disabled = false }) {
  const [query, setQuery] = useState('');
  const selectedLabels = values.map((value) => options.find((option) => option.value === value)?.label).filter(Boolean);
  const visibleOptions = options.filter((option) => option.label.toLowerCase().includes(query.trim().toLowerCase()));
  const buttonLabel = selectedLabels.length
    ? `${selectedLabels.slice(0, 2).join(', ')}${selectedLabels.length > 2 ? ` +${selectedLabels.length - 2} more` : ''}`
    : placeholder;

  const toggleValue = (value) => {
    onChange(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  };

  return (
    <Dropdown autoClose="outside" className="multi-select-dropdown">
      <Dropdown.Toggle id={id} disabled={disabled} className="multi-select-toggle">
        <span className="multi-select-value">{buttonLabel}</span>
        {values.length > 0 && <span className="multi-select-count">{values.length}</span>}
      </Dropdown.Toggle>
      <Dropdown.Menu className="multi-select-menu">
        {searchable && (
          <div className="multi-select-search">
            <Form.Control
              type="search"
              aria-label={`Search ${placeholder.toLowerCase()}`}
              placeholder="Search options"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        )}
        {visibleOptions.length ? visibleOptions.map((option, index) => {
          const optionId = `${id}-option-${index}`;
          return (
            <Form.Check
              key={option.value}
              id={optionId}
              type="checkbox"
              className="multi-select-option"
              label={option.label}
              checked={values.includes(option.value)}
              onChange={() => toggleValue(option.value)}
            />
          );
        }) : <div className="multi-select-empty">No options found.</div>}
        {values.length > 0 && (
          <button type="button" className="multi-select-clear" onClick={() => onChange([])}>
            Clear selection
          </button>
        )}
      </Dropdown.Menu>
    </Dropdown>
  );
}

export default function Jobs() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const searchQuery = new URLSearchParams(location.search).get('q') || '';
  const { items, total, pages, loading, error } = useSelector((s) => s.jobs);
  const [filters, setFilters] = useState({ ...blank, q: searchQuery });
  const [searchError, setSearchError] = useState('');
  const [bdResults, setBdResults] = useState(() => {
    try { return JSON.parse(localStorage.getItem('bd_national_results') || 'null'); } catch { return null; }
  });
  const [bdLoading, setBdLoading] = useState(false);
  const [bdError, setBdError] = useState('');

  const [searched, setSearched] = useState(false);

  const load = (params = filters) => { dispatch(fetchJobs({ tab: 'all', params })); setSearched(true); };

  const stateOptions = countries
    .filter(([, countryCode]) => filters.countries.includes(countryCode))
    .flatMap(([countryName, countryCode, regions]) => regions.map(([name]) => ({
      countryName, countryCode, name, value: `${countryCode}|${name}`,
    })))
    .sort((a, b) => a.name.localeCompare(b.name));

  const set = (key) => (event) => setFilters({ ...filters, [key]: event.target.value });
  const setMulti = (key) => (values) => setFilters({ ...filters, [key]: values, page: 1 });
  const setCountries = (values) => setFilters({ ...filters, countries: values, states: [], page: 1 });

  // 🌐 International Jobs → navigate to /jobs/international
  const runInternationalJobs = () => navigate('/jobs/international');

  // Search jobs button → BrightData
  const runBrightData = async () => {
    if (!filters.q.trim()) { setBdError('Job title is required.'); return; }
    setBdLoading(true);
    setBdError('');
    setBdResults(null);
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
      setBdResults(data);
      localStorage.setItem('bd_national_results', JSON.stringify(data));
    } catch (e) {
      setBdError(errMsg(e));
    } finally {
      setBdLoading(false);
    }
  };

  const search = (event) => { event.preventDefault(); runBrightData(); };

  const reset = () => {
    setFilters({ ...blank });
    setSearchError('');
    setBdResults(null);
    setBdError('');
    setSearched(false);
  };

  // On mount, pre-fill job title + experience from profile and auto-search
  useEffect(() => {
    api.get('/portfolio').then(({ data }) => {
      const profile = data?.profile;
      if (!profile) return;
      const designation = profile.currentDesignation || profile.preferences?.jobTitles?.[0] || '';
      const exp = profile.totalExperience || 0;
      const minExp = exp > 1 ? String(Math.max(0, exp - 1)) : '';
      const maxExp = exp > 0 ? String(exp + 1) : '';
      setFilters((prev) => ({ ...prev, q: prev.q || designation, minExperience: minExp, maxExperience: maxExp }));
      // Auto-trigger BrightData on first load only if no cached results
      if (designation && !localStorage.getItem('bd_national_results')) {
        const body = { q: designation };
        if (minExp !== '') body.minExperience = Number(minExp);
        if (maxExp !== '') body.maxExperience = Number(maxExp);
        setBdLoading(true);
        api.post('/search/brightdata-test', body, { timeout: 200000 })
          .then(({ data: bd }) => { setBdResults(bd); localStorage.setItem('bd_national_results', JSON.stringify(bd)); })
          .catch((e) => setBdError(errMsg(e)))
          .finally(() => setBdLoading(false));
      }
    }).catch(() => {});
  }, []); // eslint-disable-line

  return (
    <>
      <div className="page-heading-row">
        <div><p className="page-eyebrow">DISCOVER YOUR NEXT ROLE</p><h1>Job matches</h1><p>Search enabled providers and explore opportunities matched to your skills and filters.</p></div>
        <Button variant="outline-info" onClick={runInternationalJobs}>
          🌐 International Jobs
        </Button>
      </div>

      <Form onSubmit={search} className="filter-panel jobs-filter-panel mb-4">
        <div className="jobs-filter-grid">
          <div className="job-filter-field span-4">
            <Form.Label htmlFor="job-title-filter">Job title</Form.Label>
            <Form.Control id="job-title-filter" value={filters.q} onChange={set('q')} placeholder="e.g. Frontend Engineer" />
          </div>
          <div className="job-filter-field span-3">
            <Form.Label htmlFor="company-filter">Company</Form.Label>
            <Form.Control id="company-filter" value={filters.company} onChange={set('company')} placeholder="Any company" />
          </div>
          <div className="job-filter-field span-2">
            <Form.Label htmlFor="min-score-filter">Min match %</Form.Label>
            <Form.Control id="min-score-filter" type="number" min="0" max="100" value={filters.minScore} onChange={set('minScore')} placeholder="Any" />
          </div>

          <div className="job-filter-field job-filter-country span-4">
            <Form.Label htmlFor="countries-filter">Countries</Form.Label>
            <MultiSelectDropdown
              id="countries-filter"
              options={countries.map(([name, code]) => ({ value: code, label: name }))}
              values={filters.countries}
              onChange={setCountries}
              placeholder="Select countries"
              searchable
            />
            <span className="job-filter-help">Select one or more countries.</span>
          </div>
          <div className="job-filter-field job-filter-state span-4">
            <Form.Label htmlFor="states-filter">States / regions</Form.Label>
            <MultiSelectDropdown
              id="states-filter"
              options={stateOptions.map((s) => ({ value: s.value, label: `${s.name} (${s.countryName})` }))}
              values={filters.states}
              onChange={setMulti('states')}
              placeholder="Select states / regions"
              searchable
              disabled={!filters.countries.length}
            />
            {!filters.countries.length && <span className="job-filter-help">Choose a country first.</span>}
          </div>

          <div className="job-filter-field span-2">
            <Form.Label htmlFor="work-modes-filter">Work modes</Form.Label>
            <MultiSelectDropdown
              id="work-modes-filter"
              options={[{ value: 'remote', label: 'Remote' }, { value: 'hybrid', label: 'Hybrid' }, { value: 'onsite', label: 'On-site' }]}
              values={filters.workModes}
              onChange={setMulti('workModes')}
              placeholder="Any"
            />
          </div>
          <div className="job-filter-field span-2">
            <Form.Label htmlFor="min-experience-filter">Min experience</Form.Label>
            <Form.Control id="min-experience-filter" type="number" min="0" value={filters.minExperience} onChange={set('minExperience')} placeholder="Any" />
          </div>
          <div className="job-filter-field span-2">
            <Form.Label htmlFor="experience-filter">Max experience</Form.Label>
            <Form.Control id="experience-filter" type="number" min="0" value={filters.maxExperience} onChange={set('maxExperience')} placeholder="Any" />
          </div>
          <div className="job-filter-field span-2">
            <Form.Label htmlFor="salary-filter">Min annual salary</Form.Label>
            <Form.Control id="salary-filter" type="number" min="0" value={filters.minSalary} onChange={set('minSalary')} placeholder="Any" />
          </div>

          <div className="job-filter-footer">
            <div className="job-filter-actions">
              <Button type="button" variant="outline-secondary" onClick={reset}>Reset filters</Button>
              <Button type="submit">Search jobs</Button>
            </div>
          </div>
        </div>
      </Form>

      {searchError && <Alert variant="danger">{searchError}</Alert>}

      {/* BrightData Results */}
      {(bdError || bdResults) && (
        <section className="mb-4">
          <div className="d-flex justify-content-end mb-2">
            <Button size="sm" variant="outline-secondary" onClick={() => { setBdResults(null); setBdError(''); }}>Clear results</Button>
          </div>
          {bdError && <Alert variant="danger">{bdError}</Alert>}
          {bdResults && (
            (bdResults.jobs || []).filter((job) => job.title || job.link).length
              ? (bdResults.jobs).filter((job) => job.title || job.link).map((job, i) => <BdJobCard key={i} job={job} />)
              : <p className="text-muted small">No jobs matched the selected filters.</p>
          )}
        </section>
      )}

      {/* Provider job listing — only shown after Search is clicked */}
      {searched && (loading ? <div className="text-center py-5"><Spinner /></div> : (
        <>
          {total > 0 && <div className="results-caption">{total} {total === 1 ? 'job' : 'jobs'} found</div>}
          {error && <Alert variant="danger">{error}</Alert>}
          {items.map((match) => <JobCard key={match._id} m={match} onChange={() => load()} />)}
          {pages > 1 && <div className="mt-3">{Array.from({ length: Math.min(pages, 10) }, (_, i) =>
            <Button key={i} size="sm" variant={filters.page === i + 1 ? 'primary' : 'outline-secondary'} className="me-1"
              onClick={() => setFilters({ ...filters, page: i + 1 })}>{i + 1}</Button>)}</div>}
        </>
      ))}
    </>
  );
}
