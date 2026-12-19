export function RiskBadge({ level }) {
  const styles = {
    Low: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    Moderate: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    High: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    Critical: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  };

  const label = level || 'Unscanned';
  const cls =
    styles[level] || 'bg-slate-800 text-slate-400 border-slate-700';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          level === 'Critical'
            ? 'bg-rose-400'
            : level === 'High'
              ? 'bg-orange-400'
              : level === 'Moderate'
                ? 'bg-amber-400'
                : level === 'Low'
                  ? 'bg-emerald-400'
                  : 'bg-slate-500'
        }`}
      />
      {label}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const styles = {
    critical: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    high: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    medium: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    low: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    info: 'bg-slate-700/40 text-slate-300 border-slate-600/50',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider border ${
        styles[severity] || styles.info
      }`}
    >
      {severity || 'info'}
    </span>
  );
}

export function EnvTypeBadge({ type }) {
  const styles = {
    Development: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    Testing: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    Staging: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    Production: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border ${
        styles[type] || 'bg-slate-800 text-slate-300 border-slate-700'
      }`}
    >
      {type}
    </span>
  );
}
