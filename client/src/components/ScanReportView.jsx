import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileWarning,
  Lock,
  Search,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { EnvTypeBadge, RiskBadge, SeverityBadge } from './RiskBadge';

const DIFF_TABS = [
  { id: 'all_drift', label: 'All Drift' },
  { id: 'dangerousSettings', label: 'Dangerous Settings' },
  { id: 'missingInTarget', label: 'Missing in Target' },
  { id: 'additionalInTarget', label: 'Additional in Target' },
  { id: 'valueMismatches', label: 'Value Mismatches' },
  { id: 'typeMismatches', label: 'Type Mismatches' },
  { id: 'versionMismatches', label: 'Version Mismatches' },
  { id: 'sensitiveDifferences', label: 'Sensitive Keys' },
  { id: 'matchingKeys', label: 'Matching Keys' },
];

function formatVal(val) {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

export default function ScanReportView({ scan }) {
  const [activeTab, setActiveTab] = useState('all_drift');
  const [query, setQuery] = useState('');

  const diffs = scan?.diffs || {};
  const summary = scan?.summary || {};
  const rulesTriggered = scan?.rulesTriggered || [];
  const recommendations = scan?.recommendations || [];
  const riskBreakdown = scan?.riskBreakdown || {};

  const tabItems = useMemo(() => {
    if (activeTab === 'all_drift') {
      return [
        ...(diffs.dangerousSettings || []),
        ...(diffs.missingInTarget || []),
        ...(diffs.typeMismatches || []),
        ...(diffs.versionMismatches || []),
        ...(diffs.sensitiveDifferences || []),
        ...(diffs.valueMismatches || []),
        ...(diffs.additionalInTarget || []),
      ];
    }
    return diffs[activeTab] || [];
  }, [activeTab, diffs]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tabItems;
    return tabItems.filter(
      (item) =>
        item.key?.toLowerCase().includes(q) ||
        item.explanation?.toLowerCase().includes(q) ||
        item.category?.toLowerCase().includes(q)
    );
  }, [tabItems, query]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(scan, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `configsentinel-scan-${scan.id || 'report'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!scan) return null;

  const scoreColor =
    scan.riskScore >= 75
      ? 'text-rose-400'
      : scan.riskScore >= 50
        ? 'text-orange-400'
        : scan.riskScore >= 25
          ? 'text-amber-400'
          : 'text-emerald-400';

  const scoreRing =
    scan.riskScore >= 75
      ? 'border-rose-500/40 bg-rose-500/10'
      : scan.riskScore >= 50
        ? 'border-orange-500/40 bg-orange-500/10'
        : scan.riskScore >= 25
          ? 'border-amber-500/40 bg-amber-500/10'
          : 'border-emerald-500/40 bg-emerald-500/10';

  return (
    <div className="space-y-6">
      {/* Header Risk Summary Card */}
      <div className="bg-surface border border-slate-800 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-sm font-semibold text-white">
                {scan.sourceSnapshot?.name}
              </span>
              <EnvTypeBadge type={scan.sourceSnapshot?.type} />
              <span className="text-slate-500 text-sm">→</span>
              <span className="text-sm font-semibold text-white">
                {scan.targetSnapshot?.name}
              </span>
              <EnvTypeBadge type={scan.targetSnapshot?.type} />
              <RiskBadge level={scan.riskLevel} />
            </div>

            <h2 className="text-xl font-bold text-white">{scan.deploymentVerdict}</h2>

            <p className="text-xs text-slate-400">
              Compared{' '}
              <code className="text-slate-200">{scan.sourceSnapshot?.fileName}</code> (
              {scan.sourceSnapshot?.format?.toUpperCase()}) against{' '}
              <code className="text-slate-200">{scan.targetSnapshot?.fileName}</code> (
              {scan.targetSnapshot?.format?.toUpperCase()}) •{' '}
              {new Date(scan.createdAt).toLocaleString()}
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div
              className={`px-5 py-3 rounded-xl border text-center min-w-[130px] ${scoreRing}`}
            >
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                Risk Score
              </p>
              <p className={`text-3xl font-extrabold ${scoreColor}`}>
                {scan.riskScore}
                <span className="text-sm text-slate-400 font-normal">/100</span>
              </p>
            </div>

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition-colors"
            >
              <Download className="w-4 h-4 text-cyan-400" />
              Export JSON
            </button>
          </div>
        </div>

        {/* Risk Breakdown Bars */}
        <div className="mt-6 pt-5 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-slate-900/70 rounded-lg p-3 border border-slate-800/80">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-400">Security &amp; Rule Impact</span>
              <span className="text-slate-200 font-mono">{riskBreakdown.ruleScore || 0} / 70</span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-rose-400 rounded-full"
                style={{ width: `${Math.min(100, ((riskBreakdown.ruleScore || 0) / 70) * 100)}%` }}
              />
            </div>
          </div>

          <div className="bg-slate-900/70 rounded-lg p-3 border border-slate-800/80">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-400">Structural Drift ({summary.driftPercentage || 0}%)</span>
              <span className="text-slate-200 font-mono">{riskBreakdown.driftScore || 0} / 20</span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-400 rounded-full"
                style={{ width: `${Math.min(100, ((riskBreakdown.driftScore || 0) / 20) * 100)}%` }}
              />
            </div>
          </div>

          <div className="bg-slate-900/70 rounded-lg p-3 border border-slate-800/80">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-400">
                Missing / Type Exposure
                {riskBreakdown.productionMultiplierApplied ? ' (+12% Prod)' : ''}
              </span>
              <span className="text-slate-200 font-mono">
                {riskBreakdown.sensitiveScore || 0} / 10
              </span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-cyan-400 rounded-full"
                style={{
                  width: `${Math.min(100, ((riskBreakdown.sensitiveScore || 0) / 10) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          { label: 'Total Keys', val: summary.totalKeysCompared ?? 0, color: 'text-white' },
          { label: 'Matching', val: summary.matchingCount ?? 0, color: 'text-emerald-400' },
          { label: 'Missing', val: summary.missingInTargetCount ?? 0, color: 'text-rose-400' },
          { label: 'Additional', val: summary.additionalInTargetCount ?? 0, color: 'text-sky-400' },
          { label: 'Value Diff', val: summary.valueMismatchCount ?? 0, color: 'text-amber-400' },
          { label: 'Type Diff', val: summary.typeMismatchCount ?? 0, color: 'text-orange-400' },
          { label: 'Version Diff', val: summary.versionMismatchCount ?? 0, color: 'text-purple-400' },
          { label: 'Dangerous', val: summary.dangerousSettingCount ?? 0, color: 'text-rose-400' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-surface border border-slate-800 rounded-xl p-3.5 text-center"
          >
            <p className="text-[11px] text-slate-400 mb-1">{stat.label}</p>
            <p className={`text-xl font-bold ${stat.color}`}>{stat.val}</p>
          </div>
        ))}
      </div>

      {/* Triggered Rules + Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400" />
              Triggered Drift &amp; Security Rules ({rulesTriggered.length})
            </h3>
          </div>

          {rulesTriggered.length === 0 ? (
            <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Zero security or critical drift rules triggered.</span>
            </div>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {rulesTriggered.map((rule, idx) => (
                <div
                  key={`${rule.ruleId}-${idx}`}
                  className="p-3.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono">
                        {rule.ruleId}
                      </code>
                      <SeverityBadge severity={rule.severity} />
                      <span className="text-xs font-semibold text-white">{rule.title}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      +{rule.scoreImpact} risk
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{rule.explanation}</p>
                  {rule.affectedKeys?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {rule.affectedKeys.map((k) => (
                        <code
                          key={k}
                          className="text-[11px] px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300 font-mono"
                        >
                          {k}
                        </code>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-surface border border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Wrench className="w-4 h-4 text-cyan-400" />
            Actionable Recommendations ({recommendations.length})
          </h3>

          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {recommendations.map((rec, idx) => (
              <div
                key={`${rec.title}-${idx}`}
                className="p-3.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1.5"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      rec.priority === 'P0'
                        ? 'bg-rose-500/20 text-rose-300'
                        : rec.priority === 'P1'
                          ? 'bg-orange-500/20 text-orange-300'
                          : rec.priority === 'P2'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {rec.priority}
                  </span>
                  <span className="text-xs font-semibold text-white">{rec.title}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{rec.action}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Detailed Configuration Diff Explorer */}
      <div className="bg-surface border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <FileWarning className="w-4 h-4 text-amber-400" />
            Configuration Comparison Matrix
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter keys or explanations..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="px-5 pt-3 border-b border-slate-800 flex gap-2 overflow-x-auto">
          {DIFF_TABS.map((tab) => {
            const count =
              tab.id === 'all_drift'
                ? (diffs.dangerousSettings?.length || 0) +
                  (diffs.missingInTarget?.length || 0) +
                  (diffs.typeMismatches?.length || 0) +
                  (diffs.versionMismatches?.length || 0) +
                  (diffs.sensitiveDifferences?.length || 0) +
                  (diffs.valueMismatches?.length || 0) +
                  (diffs.additionalInTarget?.length || 0)
                : diffs[tab.id]?.length || 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-cyan-400 text-cyan-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="overflow-x-auto">
          {filteredItems.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No configuration items match this filter.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-900/60 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4">Key</th>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4">Source ({scan.sourceSnapshot?.name})</th>
                  <th className="py-3 px-4">Target ({scan.targetSnapshot?.name})</th>
                  <th className="py-3 px-4">Explanation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs">
                {filteredItems.map((item, idx) => (
                  <tr key={`${item.key}-${item.category}-${idx}`} className="hover:bg-slate-900/40">
                    <td className="py-3 px-4 font-mono text-slate-200 align-top whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {item.isSensitive && (
                          <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" title="Masked sensitive key" />
                        )}
                        <span>{item.key}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <SeverityBadge severity={item.severity} />
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300 align-top max-w-[200px] break-all">
                      {formatVal(item.sourceValue)}
                      {item.sourceType && (
                        <span className="ml-1.5 text-[10px] text-slate-500">({item.sourceType})</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300 align-top max-w-[200px] break-all">
                      {formatVal(item.targetValue)}
                      {item.targetType && (
                        <span className="ml-1.5 text-[10px] text-slate-500">({item.targetType})</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-300 align-top min-w-[240px]">
                      {item.explanation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
