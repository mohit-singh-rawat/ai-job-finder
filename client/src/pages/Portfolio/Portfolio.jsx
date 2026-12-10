import { useEffect, useRef, useState } from 'react';
import { Alert, Badge, Button, Card, Form, Spinner } from 'react-bootstrap';
import api, { errMsg } from '../../services/api';
import { fmt } from '../../utils/format';

const emptyUrls = { portfolioUrl: '', githubUrl: '', linkedinUrl: '' };
const linkFields = [
  ['portfolioUrl', 'Portfolio website', 'https://your-site.com'],
  ['githubUrl', 'GitHub profile', 'https://github.com/username'],
  ['linkedinUrl', 'LinkedIn profile', 'https://linkedin.com/in/username'],
];

export default function Portfolio() {
  const [data, setData] = useState(null);
  const [urls, setUrls] = useState(emptyUrls);
  const [provider, setProvider] = useState('gemini');
  const [msg, setMsg] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState(null);
  const [pdfPreview, setPdfPreview] = useState({ resumeId: null, url: '', error: '' });
  const fileInput = useRef(null);
  const resume = data?.resume;
  const pdfResumeId = resume?.mimeType === 'application/pdf' ? String(resume._id) : null;
  const currentPdfPreview = pdfPreview.resumeId === pdfResumeId ? pdfPreview : null;
  const pdfPreviewLoading = Boolean(pdfResumeId) && !currentPdfPreview;

  const load = async () => {
    setLoading(true);
    try {
      const response = await api.get('/portfolio');
      setData(response.data);
      const personalInfo = response.data.profile?.personalInfo || {};
      setUrls({
        portfolioUrl: personalInfo.portfolioUrl || '',
        githubUrl: personalInfo.githubUrl || '',
        linkedinUrl: personalInfo.linkedinUrl || '',
      });
      setLoadError('');
    } catch (error) {
      setLoadError(errMsg(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []); // eslint-disable-line

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    if (!pdfResumeId) return () => { active = false; };
    api.get('/portfolio/resume/file', { responseType: 'blob' })
      .then(({ data: file }) => {
        if (!active) return;
        if (!file.size) throw new Error('The saved PDF is empty.');
        objectUrl = URL.createObjectURL(file);
        setPdfPreview({ resumeId: pdfResumeId, url: objectUrl, error: '' });
      })
      .catch((error) => {
        if (active) setPdfPreview({ resumeId: pdfResumeId, url: '', error: errMsg(error) });
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [pdfResumeId]);

  const wrap = async (action, successMessage) => {
    setBusy(true);
    setMsg(null);
    try {
      const result = await action();
      setMsg({ variant: 'success', text: successMessage });
      await load();
      return result;
    } catch (error) {
      setMsg({ variant: 'danger', text: errMsg(error) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const upload = async (event) => {
    event.preventDefault();
    if (!selectedFile) return;
    const body = new FormData();
    body.append('resume', selectedFile);
    if (provider) body.append('provider', provider);
    const response = await wrap(
      () => api.post('/portfolio/upload', body),
      'Resume analyzed. Your profile details have been updated.',
    );
    if (response) {
      const jobSearch = response.data.jobSearch;
      if (jobSearch?.status === 'running') {
        setMsg({ variant: 'info', text: jobSearch.message });
      } else if (jobSearch?.status === 'skipped') {
        setMsg({ variant: 'warning', text: jobSearch.message });
      } else if (jobSearch?.status === 'failed') {
        setMsg({ variant: 'warning', text: jobSearch.message });
      }
      setSelectedFile(null);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const status = resume?.analysisStatus;
  const statusVariant = status === 'analyzed' ? 'success' : status === 'failed' ? 'danger' : 'secondary';
  const statusLabel = resume ? (status || 'uploaded').replace(/^\w/, (letter) => letter.toUpperCase()) : 'No resume yet';

  if (loading && !data && !loadError) {
    return <div className="portfolio-loading"><Spinner animation="border" role="status"><span className="visually-hidden">Loading portfolio</span></Spinner></div>;
  }

  return (
    <div className="portfolio-page">
      <div className="page-heading-row">
        <div>
          <p className="page-eyebrow">YOUR CAREER MATERIALS</p>
          <h1>Resume &amp; portfolio</h1>
          <p>Keep your resume current and share the work that supports your next move.</p>
        </div>
        {resume && <Badge bg={statusVariant} className="portfolio-status">{statusLabel}</Badge>}
      </div>

      {loadError && (
        <Alert variant="danger" className="portfolio-alert">
          <span>{loadError}</span>
          <Button size="sm" variant="outline-danger" onClick={load} disabled={loading}>Try again</Button>
        </Alert>
      )}
      {msg && <Alert variant={msg.variant} dismissible onClose={() => setMsg(null)}>{msg.text}</Alert>}

      <div className="portfolio-grid">
        <Card className="portfolio-card">
          <Card.Body>
            <div className="portfolio-card-heading">
              <div>
                <p className="portfolio-card-kicker">01 · RESUME</p>
                <h2>Resume analysis</h2>
                <p>Upload a PDF or DOCX so AI can extract your experience and skills.</p>
              </div>
              <Badge bg={statusVariant}>{statusLabel}</Badge>
            </div>

            {resume && (
              <div className="portfolio-file-summary">
                <span className="portfolio-file-mark" aria-hidden="true">CV</span>
                <div className="portfolio-file-copy">
                  <strong title={resume.fileName}>{resume.fileName}</strong>
                  <span>Processed {fmt(resume.uploadedAt)}</span>
                </div>
              </div>
            )}

            <Form onSubmit={upload}>
              <Form.Group className="portfolio-upload">
                <Form.Label htmlFor="resume-upload">{resume ? 'Choose a replacement resume' : 'Choose a resume'}</Form.Label>
                <Form.Control
                  ref={fileInput}
                  id="resume-upload"
                  type="file"
                  accept=".pdf,.docx"
                  onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
                  disabled={busy}
                />
                <Form.Text>PDF or DOCX · 5 MB maximum</Form.Text>
              </Form.Group>

              <div className="portfolio-analysis">
                <Form.Select aria-label="AI provider" value={provider} onChange={(event) => setProvider(event.target.value)} disabled={busy}>
                  <option value="">Default AI provider</option>
                  <option value="claude">Claude</option>
                  <option value="gemini">Gemini</option>
                </Form.Select>
                <Button type="submit" disabled={!selectedFile || busy}>
                  {busy ? <><Spinner size="sm" className="me-2" />Analyzing resume...</> : resume ? 'Replace & analyze' : 'Upload & analyze'}
                </Button>
              </div>
            </Form>
            <p className="portfolio-helper">PDF files are stored privately for preview and removed when replaced. DOCX files are processed in memory and discarded; extracted text is not retained. Resume uploads never call Google Search. Free Remote OK and Jobicy remote-job APIs are checked alongside any company feeds you enable, and listings are scored against your profile. Use Jobs for an optional Google Search request; source links are preserved.</p>
          </Card.Body>
        </Card>

        <Card className="portfolio-card">
          <Card.Body>
            <div className="portfolio-card-heading">
              <div>
                <p className="portfolio-card-kicker">02 · LINKS</p>
                <h2>Professional links</h2>
                <p>Add a few places where employers can learn more about your work.</p>
              </div>
            </div>

            <Form onSubmit={(event) => {
              event.preventDefault();
              void wrap(() => api.put('/portfolio/profile', { personalInfo: urls }), 'Portfolio links saved.');
            }}>
              <div className="portfolio-link-fields">
                {linkFields.map(([key, label, placeholder]) => (
                  <Form.Group key={key}>
                    <Form.Label htmlFor={key}>{label}</Form.Label>
                    <Form.Control
                      id={key}
                      type="url"
                      placeholder={placeholder}
                      value={urls[key]}
                      onChange={(event) => setUrls({ ...urls, [key]: event.target.value })}
                      disabled={busy}
                    />
                  </Form.Group>
                ))}
              </div>
              <div className="portfolio-save-row">
                <span className="portfolio-helper">Links are shown on your candidate profile.</span>
                <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save links'}</Button>
              </div>
            </Form>
          </Card.Body>
        </Card>
      </div>

      {resume?.mimeType === 'application/pdf' && (
        <Card className="portfolio-card portfolio-pdf-preview" id="resume-pdf-preview">
          <Card.Body>
            <div className="portfolio-pdf-heading">
              <div>
                <p className="portfolio-card-kicker">03 · PDF PREVIEW</p>
                <h2>{resume.fileName}</h2>
              </div>
              {currentPdfPreview?.url && (
                <Button as="a" href={currentPdfPreview.url} target="_blank" rel="noopener noreferrer" variant="outline-primary">
                  Open in new tab
                </Button>
              )}
            </div>
            {pdfPreviewLoading && <div className="portfolio-pdf-loading"><Spinner animation="border" role="status" /></div>}
            {currentPdfPreview?.error && (
              <Alert variant="warning" className="mb-0">
                {currentPdfPreview.error} If this resume was uploaded before PDF preview was added, upload it again to store and preview it.
              </Alert>
            )}
            {currentPdfPreview?.url && <iframe className="portfolio-pdf-frame" src={currentPdfPreview.url} title={`PDF preview: ${resume.fileName}`} />}
          </Card.Body>
        </Card>
      )}
    </div>
  );
}
