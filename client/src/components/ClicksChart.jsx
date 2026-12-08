import { useState } from 'react';
import { BarChart2, Calendar, X } from 'lucide-react';

function formatShortDate(isoDate) {
  const [, month, day] = isoDate.split('-');
  return `${month}/${day}`;
}

export default function ClicksChart({
  analytics,
  selectedDetail,
  onClearSelection,
}) {
  const [mode, setMode] = useState('links'); // 'links' | 'daily'

  const isInspectingLink = Boolean(selectedDetail?.link);

  let title = 'Click Analytics';
  let subtitle = 'Compare click performance across your top short links';
  let items = [];

  if (isInspectingLink) {
    title = `Clicks for /${selectedDetail.link.code}`;
    subtitle = selectedDetail.link.longUrl;
    items = (selectedDetail.dailyClicks || []).map((d) => ({
      key: d.date,
      label: formatShortDate(d.date),
      value: d.clicks,
      tooltip: `${d.date}: ${d.clicks} click${d.clicks === 1 ? '' : 's'}`,
    }));
  } else if (mode === 'daily') {
    title = '7-Day Click Activity';
    subtitle = 'Daily total redirects across all short links';
    items = (analytics?.dailyClicks || []).map((d) => ({
      key: d.date,
      label: formatShortDate(d.date),
      value: d.clicks,
      tooltip: `${d.date}: ${d.clicks} click${d.clicks === 1 ? '' : 's'}`,
    }));
  } else {
    const topLinks = analytics?.topLinks || [];
    items = topLinks.map((link) => ({
      key: link.code,
      label: `/${link.code}`,
      value: link.clicks,
      tooltip: `${link.shortUrl} — ${link.clicks} click${link.clicks === 1 ? '' : 's'}`,
    }));
  }

  const maxValue = Math.max(1, ...items.map((item) => item.value));

  return (
    <section className="card chart-card">
      <div className="chart-header">
        <div className="chart-title-wrap">
          <h3>{title}</h3>
          <p className="muted truncate" title={subtitle}>
            {subtitle}
          </p>
        </div>

        <div className="chart-controls">
          {isInspectingLink ? (
            <button
              type="button"
              className="ghost-btn"
              onClick={onClearSelection}
            >
              <X size={15} />
              All Links
            </button>
          ) : (
            <div className="segmented">
              <button
                type="button"
                className={mode === 'links' ? 'active' : ''}
                onClick={() => setMode('links')}
              >
                <BarChart2 size={14} />
                By Link
              </button>
              <button
                type="button"
                className={mode === 'daily' ? 'active' : ''}
                onClick={() => setMode('daily')}
              >
                <Calendar size={14} />
                7-Day Trend
              </button>
            </div>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="empty-chart">
          Create a short link and click it to see click analytics appear here.
        </div>
      ) : (
        <div className="bar-chart" role="img" aria-label={title}>
          {items.map((item) => {
            const heightPct = item.value === 0 ? 4 : Math.max(10, Math.round((item.value / maxValue) * 100));
            return (
              <div key={item.key} className="bar-col" title={item.tooltip}>
                <span className="bar-count">{item.value}</span>
                <div className="bar-track">
                  <div
                    className={`bar-fill ${item.value === 0 ? 'zero' : ''}`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span className="bar-label" title={item.label}>
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
