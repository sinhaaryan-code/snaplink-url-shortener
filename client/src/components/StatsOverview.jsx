import { BarChart3, Link, MousePointerClick, TrendingUp } from 'lucide-react';

export default function StatsOverview({ analytics }) {
  const totalLinks = analytics?.totalLinks ?? 0;
  const totalClicks = analytics?.totalClicks ?? 0;
  const topLink = analytics?.topLinks?.[0];
  const avgClicks = totalLinks > 0 ? (totalClicks / totalLinks).toFixed(1) : '0.0';

  return (
    <section className="stats-grid" aria-label="Click analytics overview">
      <div className="stat-card">
        <div className="stat-icon blue">
          <Link size={18} />
        </div>
        <div>
          <span className="stat-label">Total Links</span>
          <strong className="stat-value">{totalLinks}</strong>
        </div>
      </div>

      <div className="stat-card">
        <div className="stat-icon indigo">
          <MousePointerClick size={18} />
        </div>
        <div>
          <span className="stat-label">Total Clicks</span>
          <strong className="stat-value">{totalClicks}</strong>
        </div>
      </div>

      <div className="stat-card">
        <div className="stat-icon teal">
          <BarChart3 size={18} />
        </div>
        <div>
          <span className="stat-label">Avg. Clicks / Link</span>
          <strong className="stat-value">{avgClicks}</strong>
        </div>
      </div>

      <div className="stat-card">
        <div className="stat-icon amber">
          <TrendingUp size={18} />
        </div>
        <div className="stat-top-link">
          <span className="stat-label">Top Performing Slug</span>
          <strong className="stat-value truncate">
            {topLink ? `/${topLink.code} (${topLink.clicks})` : '—'}
          </strong>
        </div>
      </div>
    </section>
  );
}
