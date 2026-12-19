import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History, Trash2, AlertCircle, ExternalLink } from 'lucide-react';
import { scansApi, extractErrorMessage } from '../services/api';
import { EnvTypeBadge, RiskBadge } from '../components/RiskBadge';

const RISK_FILTERS = ['All', 'Critical', 'High', 'Moderate', 'Low'];

export default function ScansPage() {
  const navigate = useNavigate();
  const [scans, setScans] = useState([]);
  const [riskFilter, setRiskFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadScans = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await scansApi.list(riskFilter === 'All' ? {} : { riskLevel: riskFilter });
      setScans(res.scans || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadScans();
  }, [riskFilter]);

  const handleDelete = async (e, scanId) => {
    e.stopPropagation();
    if (!window.confirm('Delete this scan report?')) return;
    try {
      await scansApi.remove(scanId);
      setScans((prev) => prev.filter((s) => s.id !== scanId));
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
          <History className="w-6 h-6 text-cyan-400" />
          Scan History
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Review historical configuration comparisons, triggered rules, and deployment risk verdicts.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {RISK_FILTERS.map((level) => (
          <button
            key={level}
            type="button"
            onClick={() => setRiskFilter(level)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              riskFilter === level
                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                : 'bg-surface text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            {level}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      <div className="bg-surface border border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading scan history...</div>
        ) : scans.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No drift scans found for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900/60 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4">Source → Target</th>
                  <th className="py-3 px-4">Risk Score</th>
                  <th className="py-3 px-4">Verdict</th>
                  <th className="py-3 px-4">Drift</th>
                  <th className="py-3 px-4">Rules</th>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {scans.map((scan) => (
                  <tr
                    key={scan.id}
                    onClick={() => navigate(`/scans/${scan.id}`)}
                    className="hover:bg-slate-900/50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-white">{scan.sourceSnapshot?.name}</span>
                        <EnvTypeBadge type={scan.sourceSnapshot?.type} />
                        <span className="text-slate-500">→</span>
                        <span className="font-medium text-white">{scan.targetSnapshot?.name}</span>
                        <EnvTypeBadge type={scan.targetSnapshot?.type} />
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-white">{scan.riskScore}/100</span>
                        <RiskBadge level={scan.riskLevel} />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-300">{scan.deploymentVerdict}</td>
                    <td className="py-3 px-4 font-mono text-slate-300">
                      {scan.summary?.driftPercentage ?? 0}%
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300">
                      {scan.rulesTriggeredCount}
                    </td>
                    <td className="py-3 px-4 text-slate-400">
                      {new Date(scan.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/scans/${scan.id}`)}
                          title="Open report"
                          className="p-1.5 rounded text-slate-400 hover:text-cyan-300 hover:bg-slate-800"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, scan.id)}
                          title="Delete scan"
                          className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
