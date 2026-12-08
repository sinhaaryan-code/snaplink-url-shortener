import { useState } from 'react';
import {
  BarChart2,
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';

function formatRelativeDate(iso) {
  if (!iso) return 'Never';
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function LinksTable({
  links,
  search,
  onSearchChange,
  selectedCode,
  onInspect,
  onVisit,
  onUpdate,
  onDelete,
  loading,
}) {
  const [copiedCode, setCopiedCode] = useState(null);
  const [editingCode, setEditingCode] = useState(null);
  const [editUrl, setEditUrl] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleCopy(link) {
    try {
      await navigator.clipboard.writeText(link.shortUrl);
      setCopiedCode(link.code);
      setTimeout(() => {
        setCopiedCode((prev) => (prev === link.code ? null : prev));
      }, 1800);
    } catch {
      // Clipboard blocked
    }
  }

  function startEdit(link) {
    setEditingCode(link.code);
    setEditUrl(link.longUrl);
    setEditTitle(link.title || '');
    setEditError('');
  }

  function cancelEdit() {
    setEditingCode(null);
    setEditError('');
  }

  async function saveEdit(code) {
    setEditError('');
    setSaving(true);
    try {
      await onUpdate(code, { url: editUrl, title: editTitle });
      setEditingCode(null);
    } catch (err) {
      setEditError(err.message || 'Failed to update link.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card links-card">
      <div className="links-header">
        <div>
          <h3>Your Short Links</h3>
          <p className="muted">
            {links.length} link{links.length === 1 ? '' : 's'} tracked
          </p>
        </div>

        <div className="search-box">
          <Search size={15} className="search-icon" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter by slug, URL, or label..."
            aria-label="Filter links"
          />
        </div>
      </div>

      {loading && links.length === 0 ? (
        <div className="empty-state">Loading links...</div>
      ) : links.length === 0 ? (
        <div className="empty-state">
          {search
            ? 'No links match your filter.'
            : 'No short links yet. Paste a URL above to create your first one.'}
        </div>
      ) : (
        <div className="links-list">
          {links.map((link) => {
            const isEditing = editingCode === link.code;
            const isSelected = selectedCode === link.code;

            return (
              <article
                key={link.code}
                className={`link-item ${isSelected ? 'selected' : ''}`}
              >
                <div className="link-main">
                  <div className="link-top-row">
                    <a
                      href={link.shortUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="slug-link"
                      onClick={onVisit}
                    >
                      /{link.code}
                      <ExternalLink size={13} />
                    </a>

                    {link.title && <span className="link-tag">{link.title}</span>}

                    <span className="click-pill" title="Total clicks">
                      {link.clicks} click{link.clicks === 1 ? '' : 's'}
                    </span>
                  </div>

                  {isEditing ? (
                    <div className="edit-panel">
                      <input
                        type="text"
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        placeholder="Target URL"
                        aria-label="Edit destination URL"
                      />
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Label (optional)"
                        aria-label="Edit label"
                      />
                      {editError && <p className="error-inline">{editError}</p>}
                      <div className="edit-actions">
                        <button
                          type="button"
                          className="primary-btn small"
                          onClick={() => saveEdit(link.code)}
                          disabled={saving}
                        >
                          {saving ? 'Saving...' : 'Save'}
                        </button>
                        <button
                          type="button"
                          className="ghost-btn small"
                          onClick={cancelEdit}
                          disabled={saving}
                        >
                          <X size={14} />
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="long-url" title={link.longUrl}>
                        {link.longUrl}
                      </p>
                      <div className="link-meta-row">
                        <span>Created {formatRelativeDate(link.createdAt)}</span>
                        <span>•</span>
                        <span>
                          Last click: {link.lastClickedAt ? formatRelativeDate(link.lastClickedAt) : 'Never'}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div className="link-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => handleCopy(link)}
                    title="Copy short URL"
                  >
                    {copiedCode === link.code ? (
                      <>
                        <Check size={15} />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy size={15} />
                        <span>Copy</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    className={`icon-btn ${isSelected ? 'active' : ''}`}
                    onClick={() => onInspect(link.code)}
                    title="Inspect click chart"
                  >
                    <BarChart2 size={15} />
                    <span>Chart</span>
                  </button>

                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => startEdit(link)}
                    title="Edit destination URL"
                  >
                    <Pencil size={15} />
                  </button>

                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => onDelete(link.code)}
                    title="Delete link"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
