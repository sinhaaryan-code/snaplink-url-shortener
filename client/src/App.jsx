import { useCallback, useEffect, useState } from 'react';
import { Link2, RefreshCw } from 'lucide-react';
import {
  createShortLink,
  deleteShortLink,
  fetchHealth,
  fetchLinkAnalytics,
  fetchLinks,
  updateShortLink,
} from './api.js';
import ClicksChart from './components/ClicksChart.jsx';
import LinksTable from './components/LinksTable.jsx';
import ShortenForm from './components/ShortenForm.jsx';
import StatsOverview from './components/StatsOverview.jsx';

export default function App() {
  const [links, setLinks] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [latestLink, setLatestLink] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [search, setSearch] = useState('');
  const [dbDriver, setDbDriver] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(
    async (query = search) => {
      try {
        setError('');
        const data = await fetchLinks(query);
        setLinks(data.links);
        setAnalytics(data.analytics);
      } catch (err) {
        setError(err.message || 'Unable to connect to the server.');
      } finally {
        setLoading(false);
      }
    },
    [search]
  );

  useEffect(() => {
    fetchHealth()
      .then((h) => setDbDriver(h.database || ''))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData(search);
    }, 150);
    return () => clearTimeout(timer);
  }, [search, loadData]);

  // Refresh stats when returning from a redirected tab
  useEffect(() => {
    const onFocus = () => {
      loadData(search);
      if (selectedDetail?.link?.code) {
        fetchLinkAnalytics(selectedDetail.link.code)
          .then(setSelectedDetail)
          .catch(() => {});
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadData, search, selectedDetail?.link?.code]);

  async function handleShorten(payload) {
    const res = await createShortLink(payload);
    setLatestLink(res.link);
    await loadData(search);
  }

  async function handleInspect(code) {
    if (selectedDetail?.link?.code === code) {
      setSelectedDetail(null);
      return;
    }
    const detail = await fetchLinkAnalytics(code, 14);
    setSelectedDetail(detail);
  }

  async function handleUpdate(code, payload) {
    await updateShortLink(code, payload);
    await loadData(search);
    if (selectedDetail?.link?.code === code) {
      const detail = await fetchLinkAnalytics(code, 14);
      setSelectedDetail(detail);
    }
  }

  async function handleDelete(code) {
    await deleteShortLink(code);
    if (latestLink?.code === code) {
      setLatestLink(null);
    }
    if (selectedDetail?.link?.code === code) {
      setSelectedDetail(null);
    }
    await loadData(search);
  }

  function handleVisitShortLink() {
    setTimeout(() => {
      loadData(search);
      if (selectedDetail?.link?.code) {
        fetchLinkAnalytics(selectedDetail.link.code)
          .then(setSelectedDetail)
          .catch(() => {});
      }
    }, 450);
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Link2 size={20} />
          </div>
          <div>
            <h1>SnapLink</h1>
            <p className="brand-sub">URL Shortener & Click Analytics</p>
          </div>
        </div>

        <div className="topbar-right">
          {dbDriver && (
            <span className="db-pill" title="Active database driver">
              DB: {dbDriver}
            </span>
          )}
          <button
            type="button"
            className="ghost-btn"
            onClick={() => loadData(search)}
            title="Refresh click stats"
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </header>

      <main className="container">
        {error && <div className="error-banner global-error">{error}</div>}

        <ShortenForm onShorten={handleShorten} latestLink={latestLink} />

        <StatsOverview analytics={analytics} />

        <div className="dashboard-grid">
          <LinksTable
            links={links}
            search={search}
            onSearchChange={setSearch}
            selectedCode={selectedDetail?.link?.code}
            onInspect={handleInspect}
            onVisit={handleVisitShortLink}
            onUpdate={handleUpdate}
            onDelete={handleDelete}
            loading={loading}
          />

          <ClicksChart
            analytics={analytics}
            selectedDetail={selectedDetail}
            onClearSelection={() => setSelectedDetail(null)}
          />
        </div>
      </main>
    </div>
  );
}
