import { useState } from 'react';
import { Button } from 'react-bootstrap';
import api, { errMsg } from '../../services/api';

export default function BdJobCard({ job }) {
  const applyUrl = job.apply_link || job.apply_url || job.postings?.[0]?.link || job.url || job.link;
  const company = job.company_name || (typeof job.company === 'string' ? job.company : job.company?.name) || job.source || 'Company';
  const employmentType = job.tags?.find((t) => t.name === 'Employment type')?.value || job.detected_extensions?.schedule_type || job.employment_type;
  const isRemote = job.detected_extensions?.work_from_home;
  const postedAt = job.detected_extensions?.posted_at || job.tags?.find((t) => t.name === 'Posted')?.value;
  const isStructured = Boolean(job.company || job.company_name);
  const sourceLabel = job.source?.replace(/^via\s+/i, '').trim() || 'View source listing';
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!job.title && !job.link) return null;

  const saveJob = async () => {
    setSaving(true);
    try {
      const { data } = await api.post('/search/brightdata-upsert', {
        title: job.title || 'Untitled',
        company,
        location: job.location || '',
        applyUrl: applyUrl || '',
        description: job.description || '',
        employmentType,
        source: job.source || 'brightdata',
        publishedAt: postedAt || '',
      });
      await api.post(`/jobs/${data.jobId}/save`);
      setSaved(true);
    } catch (e) {
      alert(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="job-list-card card mb-2">
      <div className="card-body">
        <div className="job-card-main">
          <div className="company-avatar" aria-hidden="true">
            {job.icon ? <img src={job.icon} alt="" style={{ width: 24, height: 24, borderRadius: 4 }} /> : company.slice(0, 1).toUpperCase()}
          </div>
          <div className="job-card-copy">
            <a href={applyUrl} target="_blank" rel="noopener noreferrer" className="job-card-title">{job.title || 'Untitled'}</a>
            <div className="job-card-company">{company}</div>
            <div className="job-card-metadata">
              {job.location && <span>{job.location}</span>}
              {isRemote && <span>remote</span>}
              {employmentType && <span>{employmentType}</span>}
              {!isStructured && job.display_link && applyUrl && (
                <a
                  className="job-card-source-link"
                  href={applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={job.display_link}
                  aria-label={`Open ${sourceLabel} job listing in a new tab`}
                >
                  <span className="job-card-source-name">{sourceLabel}</span>
                  <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>
            {job.description && <div className="small text-muted mt-1" style={{ maxHeight: 48, overflow: 'hidden' }}>{job.description}</div>}
            <div className="job-card-posted">{postedAt ? `Posted ${postedAt} · ` : ''}{job.source || 'BrightData'}</div>
          </div>
        </div>
        <div className="job-card-side">
          <div className="job-card-actions">
            <Button size="sm" variant={saved ? 'success' : 'outline-primary'} onClick={saveJob} disabled={saving || saved}>
              {saved ? '✓ Saved' : saving ? '…' : 'Save'}
            </Button>
            {applyUrl && <Button size="sm" as="a" href={applyUrl} target="_blank" rel="noopener noreferrer">Apply</Button>}
          </div>
        </div>
      </div>
    </div>
  );
}
