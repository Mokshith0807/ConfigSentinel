import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Server,
  Activity,
  ShieldAlert,
  AlertTriangle,
  Plus,
  GitCompareArrows,
  ArrowRight,
  History,
  Clock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { dashboardApi, extractErrorMessage } from '../services/api';
import { EnvTypeBadge, RiskBadge } from '../components/RiskBadge';
import EnvironmentModal from '../components/EnvironmentModal';

const RISK_COLORS = {
  Low: '#34d399',
  Moderate: '#fbbf24',
  High: '#fb923c',
  Critical: '#f43f5e',
};

export default function DashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await dashboardApi.getStats();
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-slate-800 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-surface border border-slate-800 rounded-xl" />
          ))}
        </div>
        <div className="h-72 bg-surface border border-slate-800 rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
        Failed to load dashboard metrics: {error}
      </div>
    );
  }

  const stats = data?.stats || {};
  const latestScan = data?.latestScan;
  const riskDistribution = data?.riskDistribution || [];
  const environmentOverview = data?.environmentOverview || [];
  const recentScans = data?.recentScans || [];

  const kpis = [
    {
      label: 'Total Environments',
      value: stats.totalEnvironments ?? 0,
      sub: `${stats.configuredEnvironments ?? 0} with uploaded config`,
      icon: Server,
      color: 'text-cyan-400',
      bg: 'bg-cyan-500/10 border-cyan-500/20',
    },
    {
      label: 'Total Drift Scans',
      value: stats.totalScans ?? 0,
      sub: 'Completed analyses',
      icon: Activity,
      color: 'text-indigo-400',
      bg: 'bg-indigo-500/10 border-indigo-500/20',
    },
    {
      label: 'Critical Drift Issues',
      value: stats.criticalDriftIssues ?? 0,
      sub: 'Critical rules across scans',
      icon: ShieldAlert,
      color: 'text-rose-400',
      bg: 'bg-rose-500/10 border-rose-500/20',
    },
    {
      label: 'High-Risk Configurations',
      value: stats.highRiskConfigurations ?? 0,
      sub: 'High / Critical environments',
      icon: AlertTriangle,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10 border-amber-500/20',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Security &amp; Drift Dashboard</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time overview computed from your stored environments and drift scans.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white transition-colors"
          >
            <Plus className="w-4 h-4 text-cyan-400" />
            New Environment
          </button>
          <Link
            to="/compare"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-semibold text-slate-950 transition-colors"
          >
            <GitCompareArrows className="w-4 h-4" />
            Run Comparison
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-surface border border-slate-800 rounded-xl p-5 flex items-start justify-between"
            >
              <div>
                <p className="text-xs font-medium text-slate-400">{kpi.label}</p>
                <p className="text-3xl font-bold text-white mt-2">{kpi.value}</p>
                <p className="text-[11px] text-slate-500 mt-1">{kpi.sub}</p>
              </div>
              <div className={`p-2.5 rounded-lg border ${kpi.bg}`}>
                <Icon className={`w-5 h-5 ${kpi.color}`} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Latest Scan Activity & Quick Actions Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-surface border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-cyan-400" />
              Latest Scan Activity
            </h2>
            {latestScan && (
              <Link
                to={`/scans/${latestScan.id}`}
                className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
              >
                Inspect Report <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>

          {!latestScan ? (
            <div className="p-6 rounded-lg bg-slate-900/60 border border-slate-800 text-center space-y-2">
              <p className="text-sm font-medium text-slate-300">No drift scans recorded yet</p>
              <p className="text-xs text-slate-400">
                Create at least two environments, upload their configuration files, and run a comparison.
              </p>
              <div className="pt-2">
                <Link
                  to="/environments"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-medium hover:bg-cyan-500/25"
                >
                  Manage Environments <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-white">{latestScan.sourceName}</span>
                  <EnvTypeBadge type={latestScan.sourceType} />
                  <span className="text-slate-500">→</span>
                  <span className="text-sm font-semibold text-white">{latestScan.targetName}</span>
                  <EnvTypeBadge type={latestScan.targetType} />
                </div>
                <p className="text-xs text-slate-300">{latestScan.deploymentVerdict}</p>
                <p className="text-[11px] text-slate-500">
                  {new Date(latestScan.createdAt).toLocaleString()} • {latestScan.rulesTriggeredCount} rule(s) triggered • {latestScan.driftPercentage}% drift
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <p className="text-2xl font-bold text-white">{latestScan.riskScore}/100</p>
                  <RiskBadge level={latestScan.riskLevel} />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="bg-surface border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-white mb-1">Quick Actions</h2>
            <p className="text-xs text-slate-400">Common DevSecOps workflows</p>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-cyan-400" /> Add &amp; Upload Environment
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
            </button>
            <Link
              to="/compare"
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 transition-colors"
            >
              <span className="flex items-center gap-2">
                <GitCompareArrows className="w-4 h-4 text-emerald-400" /> Compare Environments
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
            </Link>
            <Link
              to="/scans"
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 transition-colors"
            >
              <span className="flex items-center gap-2">
                <History className="w-4 h-4 text-amber-400" /> Audit Scan History
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
            </Link>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface border border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-1">Scan Risk Distribution</h2>
          <p className="text-xs text-slate-400 mb-4">Number of scans categorized by risk severity</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskDistribution} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Scans" radius={[6, 6, 0, 0]}>
                  {riskDistribution.map((entry) => (
                    <Cell key={entry.name} fill={RISK_COLORS[entry.name] || '#38bdf8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-surface border border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-1">Environment Comparison Overview</h2>
          <p className="text-xs text-slate-400 mb-4">
            Environments registered &amp; configured across deployment tiers
          </p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={environmentOverview} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="type" stroke="#94a3b8" fontSize={12} />
                <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="total" name="Total Environments" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="configured" name="With Config" fill="#34d399" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Scans Table */}
      <div className="bg-surface border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Recent Drift Scans</h2>
          <Link to="/scans" className="text-xs text-cyan-400 hover:text-cyan-300">
            View all
          </Link>
        </div>

        {recentScans.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No scans executed yet. Run your first comparison to populate scan history.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900/60 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4">Comparison</th>
                  <th className="py-3 px-4">Risk Score</th>
                  <th className="py-3 px-4">Risk Level</th>
                  <th className="py-3 px-4">Drift</th>
                  <th className="py-3 px-4">Critical / High</th>
                  <th className="py-3 px-4">Scanned At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {recentScans.map((scan) => (
                  <tr
                    key={scan.id}
                    onClick={() => navigate(`/scans/${scan.id}`)}
                    className="hover:bg-slate-900/50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-slate-200">
                      {scan.sourceName} <span className="text-slate-500">→</span> {scan.targetName}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-white">
                      {scan.riskScore}/100
                    </td>
                    <td className="py-3 px-4">
                      <RiskBadge level={scan.riskLevel} />
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300">{scan.driftPercentage}%</td>
                    <td className="py-3 px-4 font-mono">
                      <span className="text-rose-400">{scan.criticalIssuesCount}</span> /{' '}
                      <span className="text-orange-400">{scan.highRiskIssuesCount}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-400">
                      {new Date(scan.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <EnvironmentModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        environment={null}
        onSaved={() => loadDashboard()}
      />
    </div>
  );
}
