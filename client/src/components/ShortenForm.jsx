import { useState } from 'react';
import { Check, Copy, ExternalLink, Link2, Sparkles } from 'lucide-react';

export default function ShortenForm({ onShorten, latestLink }) {
  const [url, setUrl] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [title, setTitle] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!url.trim()) {
      setError('Paste a long URL to shorten.');
      return;
    }

    setSubmitting(true);
    try {
      await onShorten({ url, customCode, title });
      setUrl('');
      setCustomCode('');
      setTitle('');
      setCopied(false);
    } catch (err) {
      setError(err.message || 'Could not shorten URL.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyLatest() {
    if (!latestLink?.shortUrl) return;
    try {
      await navigator.clipboard.writeText(latestLink.shortUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  }

  return (
    <section className="card shorten-card">
      <div className="shorten-header">
        <div>
          <h2>Shorten a long link</h2>
          <p className="muted">
            Generate a compact short slug with <code>nanoid</code> and track every click in real time.
          </p>
        </div>
        <button
          type="button"
          className="ghost-btn"
          onClick={() => setShowOptions((v) => !v)}
        >
          <Sparkles size={15} />
          {showOptions ? 'Hide options' : 'Custom slug & label'}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="shorten-form">
        <div className="url-input-row">
          <div className="input-with-icon">
            <Link2 size={18} className="input-icon" />
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/your/very/long/article-or-campaign-url"
              aria-label="Long URL"
              disabled={submitting}
            />
          </div>
          <button type="submit" className="primary-btn" disabled={submitting}>
            {submitting ? 'Shortening...' : 'Shorten URL'}
          </button>
        </div>

        {showOptions && (
          <div className="options-row">
            <label className="field">
              <span>Custom slug (optional)</span>
              <input
                type="text"
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value)}
                placeholder="e.g. launch-2026"
                maxLength={32}
                disabled={submitting}
              />
            </label>
            <label className="field">
              <span>Label / Note (optional)</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Product Launch Blog"
                maxLength={120}
                disabled={submitting}
              />
            </label>
          </div>
        )}

        {error && <div className="error-banner">{error}</div>}
      </form>

      {latestLink && (
        <div className="result-banner">
          <div className="result-meta">
            <span className="badge">Ready to share</span>
            <a
              href={latestLink.shortUrl}
              target="_blank"
              rel="noreferrer"
              className="short-url-preview"
            >
              {latestLink.shortUrl}
              <ExternalLink size={14} />
            </a>
          </div>
          <button type="button" className="copy-btn" onClick={handleCopyLatest}>
            {copied ? (
              <>
                <Check size={15} />
                Copied!
              </>
            ) : (
              <>
                <Copy size={15} />
                Copy Short URL
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
}
