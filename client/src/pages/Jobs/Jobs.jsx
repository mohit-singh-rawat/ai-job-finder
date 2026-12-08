import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation } from 'react-router-dom';
import { Nav, Form, Button, Pagination, Alert, Spinner, Badge, Table, Dropdown } from 'react-bootstrap';
import { allCountries } from 'country-region-data';
import { fetchJobs } from '../../redux/slices/jobsSlice';
import JobCard from '../../components/jobs/JobCard';
import api, { errMsg } from '../../services/api';

const countries = [...allCountries].sort((a, b) => a[0].localeCompare(b[0]));
const blank = {
  q: '', company: '', location: '', countries: [], states: [], cities: [],
  workModes: [], sources: [], minScore: '', minSalary: '', minExperience: '', maxExperience: '', sort: 'score', page: 1,
};

function CityTagInput({ values, onChange }) {
  const [draft, setDraft] = useState('');
  const add = (value) => {
    const next = [...values];
    for (const city of value.split(',').map((item) => item.trim()).filter(Boolean)) {
      if (!next.some((existing) => existing.toLowerCase() === city.toLowerCase())) next.push(city);
    }
    onChange(next);
    setDraft('');
  };
  return (
    <div>
      <div className="d-flex flex-wrap gap-1 mb-1">
        {values.map((city) => <Badge bg="secondary" key={city}>
          {city} <button type="button" className="btn-close btn-close-white ms-1" aria-label={`Remove ${city}`} onClick={() => onChange(values.filter((value) => value !== city))} />
        </Badge>)}
      </div>
      <Form.Control
        aria-label="Cities"
        placeholder="Type a city and press Enter"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ',') {
            event.preventDefault();
            if (draft.trim()) add(draft);
          }
        }}
        onBlur={() => { if (draft.trim()) add(draft); }}
      />
    </div>
  );
}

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
  const location = useLocation();
  const searchQuery = new URLSearchParams(location.search).get('q') || '';
  const { items, total, pages, loading, error } = useSelector((state) => state.jobs);
  const [tab, setTab] = useState('all');
  const [filters, setFilters] = useState({ ...blank, q: searchQuery });
  const [providerCatalog, setProviderCatalog] = useState([]);
  const [searchSummary, setSearchSummary] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [catalogError, setCatalogError] = useState('');
  const states = countries
    .filter(([, countryCode]) => filters.countries.includes(countryCode))
    .flatMap(([countryName, countryCode, regions]) => regions.map(([name, code]) => ({
      countryName, countryCode, name, code, value: `${countryCode}|${name}`,
    })))
    .sort((a, b) => a.name.localeCompare(b.name) || a.countryName.localeCompare(b.countryName));
  const sourceOptions = [
    ...providerCatalog.filter((provider) => !provider.id && provider.configured && provider.enabled)
      .map((provider) => ({ value: provider.type, label: provider.name })),
    ...[...new Set(providerCatalog.filter((provider) => provider.id && provider.enabled).map((provider) => provider.type))]
      .map((type) => ({ value: type, label: `${type[0].toUpperCase()}${type.slice(1)} company boards` })),
  ];
  const load = (params = filters) => dispatch(fetchJobs({ tab, params }));

  useEffect(() => { load(); }, [tab, filters.page, filters.sort]); // eslint-disable-line
  useEffect(() => {
    api.get('/search/providers').then((response) => setProviderCatalog(response.data.providers || []))
      .catch((requestError) => setCatalogError(errMsg(requestError)));
  }, []);

  const set = (key) => (event) => setFilters({ ...filters, [key]: event.target.value });
  const setMulti = (key) => (values) => setFilters({
    ...filters,
    [key]: values,
    page: 1,
  });
  const setCountries = (values) => setFilters({
    ...filters,
    countries: values,
    states: [],
    page: 1,
  });

  const search = async (event) => {
    event.preventDefault();
    setSearchLoading(true);
    setSearchError('');
    try {
      const requestFilters = {
        ...filters,
        minScore: filters.minScore ? Number(filters.minScore) : undefined,
        minSalary: filters.minSalary ? Number(filters.minSalary) : undefined,
        minExperience: filters.minExperience !== '' ? Number(filters.minExperience) : undefined,
        maxExperience: filters.maxExperience !== '' ? Number(filters.maxExperience) : undefined,
      };
      const response = await api.post('/search/jobs', { filters: requestFilters });
      setSearchSummary(response.data);
      if (filters.page === 1) load(requestFilters);
      else setFilters({ ...filters, page: 1 });
    } catch (requestError) {
      setSearchError(errMsg(requestError));
    } finally {
      setSearchLoading(false);
    }
  };

  const reset = () => {
    setFilters({ ...blank });
    setSearchSummary(null);
    setSearchError('');
    load(blank);
  };

  return (
    <>
      <div className="page-heading-row">
        <div><p className="page-eyebrow">DISCOVER YOUR NEXT ROLE</p><h1>Job matches</h1><p>Search enabled providers and explore opportunities matched to your skills and filters.</p></div>
      </div>
      <Nav variant="tabs" activeKey={tab} onSelect={(key) => { setTab(key); setFilters({ ...filters, page: 1 }); }} className="mb-3">
        <Nav.Item><Nav.Link eventKey="all">All matches</Nav.Link></Nav.Item>
        <Nav.Item><Nav.Link eventKey="new">New (24h)</Nav.Link></Nav.Item>
        <Nav.Item><Nav.Link eventKey="top">High match (80%+)</Nav.Link></Nav.Item>
      </Nav>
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
          <div className="job-filter-field span-3">
            <Form.Label htmlFor="location-filter">Location / remote</Form.Label>
            <Form.Control id="location-filter" value={filters.location} onChange={set('location')} placeholder="City, region, or remote" />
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
              options={states.map((state) => ({ value: state.value, label: `${state.name} (${state.countryName})` }))}
              values={filters.states}
              onChange={setMulti('states')}
              placeholder="Select states / regions"
              searchable
              disabled={!filters.countries.length}
            />
            {!filters.countries.length && <span className="job-filter-help">Choose a country first.</span>}
          </div>
          <div className="job-filter-field job-filter-cities span-4">
            <Form.Label>Cities</Form.Label>
            <CityTagInput values={filters.cities} onChange={(cities) => setFilters({ ...filters, cities, page: 1 })} />
            <span className="job-filter-help">Add multiple cities; press Enter after each.</span>
          </div>

          <div className="job-filter-field span-2">
            <Form.Label htmlFor="work-modes-filter">Work modes</Form.Label>
            <MultiSelectDropdown
              id="work-modes-filter"
              options={[{ value: 'remote', label: 'Remote' }, { value: 'hybrid', label: 'Hybrid' }, { value: 'onsite', label: 'On-site' }]}
              values={filters.workModes}
              onChange={setMulti('workModes')}
              placeholder="Any work mode"
            />
          </div>
          <div className="job-filter-field job-filter-providers span-4">
            <Form.Label htmlFor="providers-filter">Providers</Form.Label>
            <MultiSelectDropdown
              id="providers-filter"
              options={sourceOptions}
              values={filters.sources}
              onChange={setMulti('sources')}
              placeholder="All enabled providers"
              searchable
            />
            <span className="job-filter-help">Leave empty to search all enabled providers.</span>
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

          <div className="job-filter-field span-3">
            <Form.Label htmlFor="sort-filter">Sort results</Form.Label>
            <Form.Select id="sort-filter" value={filters.sort} onChange={set('sort')}>
              <option value="score">Best match</option><option value="newest">Newest</option>
            </Form.Select>
          </div>
          <div className="job-filter-actions span-9">
            <Button type="button" variant="outline-secondary" onClick={reset}>Reset filters</Button>
            <Button type="submit" disabled={searchLoading}>
              {searchLoading ? 'Searching providers…' : 'Search jobs'}
            </Button>
          </div>
        </div>
      </Form>
      {catalogError && <Alert variant="warning">Unable to load provider configuration: {catalogError}</Alert>}
      {searchError && <Alert variant="danger">{searchError}</Alert>}
      {searchSummary && (
        <section className="job-search-summary mb-4" aria-live="polite">
          <div className="job-search-summary-heading">
            <div>
              <span className="job-summary-eyebrow">Search complete</span>
              <h2>{searchSummary.totalAfterFiltering} matching {searchSummary.totalAfterFiltering === 1 ? 'job' : 'jobs'}</h2>
            </div>
            <span className="job-summary-time">
              Last successful search: {searchSummary.lastSuccessfulSearchAt ? new Date(searchSummary.lastSuccessfulSearchAt).toLocaleString() : 'None yet'}
            </span>
          </div>
          <div className="job-search-metrics">
            <div><span>Fetched</span><strong>{searchSummary.totalFetched}</strong></div>
            <div><span>After deduplication</span><strong>{searchSummary.totalAfterDeduplication}</strong></div>
            <div><span>Matched filters</span><strong>{searchSummary.totalAfterFiltering}</strong></div>
          </div>
          {!searchSummary.totalAfterFiltering && searchSummary.totalFetched > 0 && (
            <Alert variant="warning" className="job-search-empty-alert">
              Jobs were retrieved, but none matched these filters. Try broadening the selected location or work mode.
            </Alert>
          )}
          {((searchSummary.warnings || []).length > 0 || (searchSummary.providers || []).length > 0) && (
            <details className="job-search-diagnostics">
              <summary>Provider diagnostics ({searchSummary.providers?.length || 0})</summary>
              {searchSummary.warnings?.length > 0 && (
                <ul className="job-search-warnings">
                  {searchSummary.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              )}
              <Table size="sm" responsive>
                <thead><tr><th>Provider</th><th>Status</th><th>Fetched</th><th>Error / warning</th></tr></thead>
                <tbody>{searchSummary.providers.map((provider, index) => (
                  <tr key={`${provider.name}-${index}`}>
                    <td>{provider.name}</td>
                    <td><Badge bg={!provider.configured ? 'secondary' : !provider.enabled ? 'secondary' : provider.searched ? provider.error ? 'danger' : 'success' : 'light'} text={provider.searched && provider.enabled && !provider.error ? undefined : 'dark'}>
                      {!provider.configured ? 'not configured' : !provider.enabled ? 'disabled' : provider.searched ? provider.error ? 'failed' : 'searched' : 'not selected'}
                    </Badge></td>
                    <td>{provider.fetched}</td>
                    <td className="text-danger">{provider.error || provider.warnings?.join('; ') || '—'}</td>
                  </tr>
                ))}</tbody>
              </Table>
            </details>
          )}
        </section>
      )}
      {error && <Alert variant="danger">{error}</Alert>}
      {loading ? <div className="text-center py-5"><Spinner /></div> : (
        <>
          <div className="results-caption">{total} {total === 1 ? 'job' : 'jobs'} found</div>
          {items.length ? items.map((match) => <JobCard key={match._id} m={match} onChange={() => load()} />) : <p className="text-muted">
            {searchSummary ? 'No jobs matched this search. Check provider diagnostics above or adjust the filters.' : 'No saved jobs match yet. Search enabled providers or adjust the filters.'}
          </p>}
          {pages > 1 && <Pagination>{Array.from({ length: Math.min(pages, 10) }, (_, index) =>
            <Pagination.Item key={index} active={filters.page === index + 1} onClick={() => setFilters({ ...filters, page: index + 1 })}>{index + 1}</Pagination.Item>)}</Pagination>}
        </>
      )}
    </>
  );
}
