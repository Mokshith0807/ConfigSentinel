import { useEffect, useState } from 'react';
import { X, Lock, AlertTriangle, FileCode2 } from 'lucide-react';
import { environmentsApi, extractErrorMessage } from '../services/api';
import { EnvTypeBadge } from './RiskBadge';

export default function ConfigInspectorModal({ isOpen, onClose, environmentId }) {
  const [env, setEnv] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !environmentId) return;
    let active = true;
    setLoading(true);
    setError('');
    environmentsApi
      .get(environmentId)
      .then((res) => {
        if (active) setEnv(res.environment);
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, environmentId]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-3xl bg-surface border border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <FileCode2 className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-base font-semibold text-white">
                {env?.name || 'Configuration Inspector'}
              </h2>
              {env && (
                <div className="flex items-center gap-2 mt-0.5">
                  <EnvTypeBadge type={env.type} />
                  <span className="text-xs text-slate-400 font-mono">
                    {env.configMeta?.fileName || 'No file uploaded'}
                  </span>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {loading && <p className="text-xs text-slate-400">Loading masked configuration...</p>}
          {error && <p className="text-xs text-rose-400">{error}</p>}

          {!loading && env && !env.configEntries?.length && (
            <p className="text-xs text-slate-400">
              No configuration file has been uploaded for this environment yet.
            </p>
          )}

          {!loading && env && env.configEntries?.length > 0 && (
            <>
              <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-between text-xs text-slate-300">
                <span className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-emerald-400" />
                  Sensitive values are permanently masked; raw secrets are never stored or returned.
                </span>
                <span className="font-mono text-slate-400">
                  {env.configMeta?.keyCount} keys ({env.configMeta?.sensitiveKeyCount} masked)
                </span>
              </div>

              <div className="border border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-slate-400 border-b border-slate-800 text-[11px] uppercase">
                      <th className="py-2.5 px-4">Key Path</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4">Masked Value</th>
                      <th className="py-2.5 px-4">Security Flags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {env.configEntries.map((entry) => (
                      <tr key={entry.path} className="hover:bg-slate-900/40">
                        <td className="py-2.5 px-4 font-mono text-slate-200">{entry.path}</td>
                        <td className="py-2.5 px-4 text-slate-400 font-mono">{entry.valueType}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-300 break-all">
                          {typeof entry.maskedValue === 'object'
                            ? JSON.stringify(entry.maskedValue)
                            : String(entry.maskedValue)}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex flex-wrap gap-1.5">
                            {entry.isSensitive && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold">
                                <Lock className="w-3 h-3" /> Masked
                              </span>
                            )}
                            {entry.isWeakSecret && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-semibold">
                                <AlertTriangle className="w-3 h-3" /> Weak Secret
                              </span>
                            )}
                            {entry.isEmpty && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px]">
                                Empty
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
