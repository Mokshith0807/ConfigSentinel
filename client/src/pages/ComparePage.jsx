import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  GitCompareArrows,
  ArrowLeftRight,
  Play,
  AlertCircle,
  Server,
} from 'lucide-react';
import { environmentsApi, scansApi, extractErrorMessage } from '../services/api';
import ScanReportView from '../components/ScanReportView';

export default function ComparePage() {
  const [environments, setEnvironments] = useState([]);
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [loadingEnvs, setLoadingEnvs] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [scanResult, setScanResult] = useState(null);

  useEffect(() => {
    let active = true;
    environmentsApi
      .list()
      .then((res) => {
        if (!active) return;
        const list = res.environments || [];
        setEnvironments(list);
        const configured = list.filter((e) => Boolean(e.configMeta?.fileName));
        if (configured.length >= 2) {
          const dev = configured.find((e) => e.type === 'Development') || configured[0];
          const prod =
            configured.find((e) => e.type === 'Production' && e.id !== dev.id) ||
            configured.find((e) => e.id !== dev.id);
          setSourceId(dev.id);
          setTargetId(prod.id);
        }
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoadingEnvs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const configuredEnvs = environments.filter((e) => Boolean(e.configMeta?.fileName));

  const handleSwap = () => {
    setSourceId(targetId);
    setTargetId(sourceId);
  };

  const handleRunScan = async (e) => {
    e.preventDefault();
    setError('');
    if (!sourceId || !targetId) {
      setError('Select both a source and a target environment.');
      return;
    }
    if (sourceId === targetId) {
      setError('Source and target environments must be different.');
      return;
    }

    setRunning(true);
    try {
      const res = await scansApi.compare(sourceId, targetId);
      setScanResult(res.scan);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
          <GitCompareArrows className="w-6 h-6 text-cyan-400" />
          Drift &amp; Deployment Risk Analyzer
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Compare a baseline environment against a target environment to detect drift, security
          misconfigurations, and deployment risk.
        </p>
      </div>

      {/* Selector Card */}
      <form
        onSubmit={handleRunScan}
        className="bg-surface border border-slate-800 rounded-xl p-5 space-y-4"
      >
        {loadingEnvs ? (
          <p className="text-xs text-slate-400">Loading environments...</p>
        ) : configuredEnvs.length < 2 ? (
          <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                You need at least <strong>2 environments with uploaded configuration files</strong>{' '}
                to run a comparison ({configuredEnvs.length} ready).
              </span>
            </div>
            <Link
              to="/environments"
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-semibold whitespace-nowrap"
            >
              Go to Environments
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Source / Baseline Environment
              </label>
              <select
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="">Select source...</option>
                {configuredEnvs.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.name} ({env.type}) — {env.configMeta.fileName}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1 flex justify-center">
              <button
                type="button"
                onClick={handleSwap}
                title="Swap source and target"
                className="p-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Target Deployment Environment
              </label>
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="">Select target...</option>
                {configuredEnvs.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.name} ({env.type}) — {env.configMeta.fileName}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={running}
                className="w-full py-2.5 px-4 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                <Play className="w-4 h-4" />
                {running ? 'Analyzing...' : 'Analyze Drift'}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </form>

      {scanResult && <ScanReportView scan={scanResult} />}
    </div>
  );
}
