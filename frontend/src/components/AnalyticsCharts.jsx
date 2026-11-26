import React from 'react';

export const HorizontalBarChart = ({ title, subtitle, items = [] }) => {
  const maxVal = Math.max(1, ...items.map(i => Number(i.value) || 0));

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div>
        <h4 style={{ fontSize: '0.98rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>{title}</h4>
        {subtitle && (
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0.15rem 0 0' }}>{subtitle}</p>
        )}
      </div>

      {items.length === 0 ? (
        <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          No data available to chart yet.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {items.map((item, idx) => {
            const val = Number(item.value) || 0;
            const pct = Math.max(val > 0 ? 4 : 0, Math.round((val / maxVal) * 100));
            return (
              <div key={idx}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '0.25rem' }}>
                  <span style={{ fontWeight: 600, color: '#1e293b' }}>{item.label}</span>
                  <span style={{ fontWeight: 700, color: item.color || 'var(--primary)' }}>
                    {val.toLocaleString()} {item.unit || ''}
                  </span>
                </div>
                <div style={{ width: '100%', height: '12px', background: '#f1f5f9', borderRadius: '9999px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      background: item.color || 'linear-gradient(90deg, #1e3a8a, #3b82f6)',
                      borderRadius: '9999px',
                      transition: 'width 0.35s ease'
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const DonutStatusChart = ({ title, subtitle, segments = [] }) => {
  const total = segments.reduce((sum, s) => sum + (Number(s.value) || 0), 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  let cumulativePercent = 0;

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div>
        <h4 style={{ fontSize: '0.98rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>{title}</h4>
        {subtitle && (
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0.15rem 0 0' }}>{subtitle}</p>
        )}
      </div>

      {total === 0 ? (
        <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          No records available yet.
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <svg width="140" height="140" viewBox="0 0 140 140" aria-label={title}>
            <circle cx="70" cy="70" r={radius} fill="transparent" stroke="#f1f5f9" strokeWidth="18" />
            {segments.map((seg, idx) => {
              const val = Number(seg.value) || 0;
              if (val <= 0) return null;
              const pct = val / total;
              const dashLength = pct * circumference;
              const dashOffset = -cumulativePercent * circumference;
              cumulativePercent += pct;
              return (
                <circle
                  key={idx}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="transparent"
                  stroke={seg.color}
                  strokeWidth="18"
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 70 70)"
                />
              );
            })}
            <text x="70" y="66" textAnchor="middle" style={{ fontSize: '1.25rem', fontWeight: 800, fill: '#0f172a' }}>
              {total.toLocaleString()}
            </text>
            <text x="70" y="83" textAnchor="middle" style={{ fontSize: '0.68rem', fontWeight: 600, fill: '#64748b' }}>
              TOTAL
            </text>
          </svg>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1, minWidth: '150px' }}>
            {segments.map((seg, idx) => {
              const val = Number(seg.value) || 0;
              const pct = total > 0 ? Math.round((val / total) * 100) : 0;
              return (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: seg.color, display: 'inline-block' }} />
                    <span style={{ color: '#334155', fontWeight: 600 }}>{seg.label}</span>
                  </div>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>
                    {val.toLocaleString()} <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>({pct}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
