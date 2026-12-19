import { useEffect, useState } from 'react';
import {
  Plus,
  Upload,
  Eye,
  Pencil,
  Trash2,
  FileCode2,
  Server,
  Tag,
  CheckCircle2,
  AlertCircle,
  Download,
} from 'lucide-react';
import { environmentsApi, extractErrorMessage } from '../services/api';
import { EnvTypeBadge, RiskBadge } from '../components/RiskBadge';
import EnvironmentModal from '../components/EnvironmentModal';
import UploadConfigModal from '../components/UploadConfigModal';
import ConfigInspectorModal from '../components/ConfigInspectorModal';

const TYPE_FILTERS = ['All', 'Development', 'Testing', 'Staging', 'Production'];

export default function EnvironmentsPage() {
  const [environments, setEnvironments] = useState([]);
  const [typeFilter, setTypeFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  const [envModalOpen, setEnvModalOpen] = useState(false);
  const [editingEnv, setEditingEnv] = useState(null);
  const [uploadEnv, setUploadEnv] = useState(null);
  const [inspectEnvId, setInspectEnvId] = useState(null);

  const loadEnvironments = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await environmentsApi.list(typeFilter === 'All' ? undefined : typeFilter);
      setEnvironments(res.environments || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEnvironments();
  }, [typeFilter]);

  const handleDelete = async (env) => {
    if (!window.confirm(`Delete environment "${env.name}" and its associated scans?`)) return;
    try {
      await environmentsApi.remove(env.id);
      setBanner(`Environment "${env.name}" deleted.`);
      loadEnvironments();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Environments</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Create environments, assign tiers, and upload JSON, YAML, or ENV configuration snapshots.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingEnv(null);
            setEnvModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-semibold text-slate-950 transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Environment
        </button>
      </div>

      {/* Type Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {TYPE_FILTERS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                typeFilter === t
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                  : 'bg-surface text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">Sample files:</span>
          {[
            { name: 'development.json', href: '/samples/development.json' },
            { name: 'staging.yaml', href: '/samples/staging.yaml' },
            { name: 'production-risky.env', href: '/samples/production-risky.env' },
            { name: 'production-healthy.json', href: '/samples/production-healthy.json' },
          ].map((s) => (
            <a
              key={s.name}
              href={s.href}
              download={s.name}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-cyan-300 font-mono text-[11px] transition-colors"
            >
              <Download className="w-3 h-3" />
              {s.name}
            </a>
          ))}
        </div>
      </div>

      {banner && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {banner}
          </span>
          <button type="button" onClick={() => setBanner('')} className="text-emerald-400 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-48 bg-surface border border-slate-800 rounded-xl" />
          ))}
        </div>
      ) : environments.length === 0 ? (
        <div className="bg-surface border border-slate-800 rounded-xl p-10 text-center space-y-3">
          <Server className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-sm font-medium text-slate-200">No environments found</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Create your Development, Staging, or Production environments and upload configuration files to start detecting drift.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingEnv(null);
              setEnvModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-semibold text-slate-950"
          >
            <Plus className="w-4 h-4" /> Create First Environment
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {environments.map((env) => {
            const hasConfig = Boolean(env.configMeta?.fileName);
            const scanStatus = env.latestScanStatus;
            return (
              <div
                key={env.id}
                className="bg-surface border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-700 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-white">{env.name}</h3>
                        <EnvTypeBadge type={env.type} />
                      </div>
                      {env.description && (
                        <p className="text-xs text-slate-400 mt-1">{env.description}</p>
                      )}
                    </div>
                    {scanStatus?.riskLevel && <RiskBadge level={scanStatus.riskLevel} />}
                  </div>

                  {env.labels?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {env.labels.map((label) => (
                        <span
                          key={label}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px] text-slate-300"
                        >
                          <Tag className="w-3 h-3 text-slate-500" />
                          {label}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Config Metadata Box */}
                  <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800/80 text-xs">
                    {hasConfig ? (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileCode2 className="w-4 h-4 text-cyan-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-mono text-slate-200 truncate">
                              {env.configMeta.fileName}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {env.configMeta.format?.toUpperCase()} • {env.configMeta.keyCount} keys •{' '}
                              {env.configMeta.sensitiveKeyCount} masked
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {new Date(env.configMeta.uploadedAt).toLocaleDateString()}
                        </span>
                      </div>
                    ) : (
                      <p className="text-slate-400">
                        No configuration file uploaded yet. Upload a .json, .yaml, .yml, or .env file.
                      </p>
                    )}
                  </div>

                  {scanStatus?.scannedAt && (
                    <p className="text-[11px] text-slate-400">
                      Latest scan vs <span className="text-slate-200">{scanStatus.comparedWith}</span>:{' '}
                      <span className="font-mono text-white">{scanStatus.riskScore}/100</span> •{' '}
                      {new Date(scanStatus.scannedAt).toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setUploadEnv(env)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-medium transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {hasConfig ? 'Replace Config' : 'Upload Config'}
                    </button>
                    {hasConfig && (
                      <button
                        type="button"
                        onClick={() => setInspectEnvId(env.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Inspect
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEnv(env);
                        setEnvModalOpen(true);
                      }}
                      title="Edit environment"
                      className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(env)}
                      title="Delete environment"
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <EnvironmentModal
        isOpen={envModalOpen}
        onClose={() => setEnvModalOpen(false)}
        environment={editingEnv}
        onSaved={() => {
          setBanner(editingEnv ? 'Environment updated.' : 'Environment created.');
          loadEnvironments();
        }}
      />

      <UploadConfigModal
        isOpen={Boolean(uploadEnv)}
        onClose={() => setUploadEnv(null)}
        environment={uploadEnv}
        onUploaded={(_updated, msg) => {
          setBanner(msg || 'Configuration uploaded.');
          loadEnvironments();
        }}
      />

      <ConfigInspectorModal
        isOpen={Boolean(inspectEnvId)}
        onClose={() => setInspectEnvId(null)}
        environmentId={inspectEnvId}
      />
    </div>
  );
}
