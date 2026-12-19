import { useEffect, useState } from 'react';
import { X, UploadCloud, FileCode2, AlertCircle, ShieldCheck } from 'lucide-react';
import { environmentsApi, extractErrorMessage } from '../services/api';

const ALLOWED_EXTS = ['.json', '.yaml', '.yml', '.env'];

export default function UploadConfigModal({ isOpen, onClose, environment, onUploaded }) {
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setFile(null);
    setError('');
  }, [environment, isOpen]);

  if (!isOpen || !environment) return null;

  const validateAndSelect = (selected) => {
    setError('');
    if (!selected) return;
    const lower = selected.name.toLowerCase();
    const isValid =
      ALLOWED_EXTS.some((ext) => lower.endsWith(ext)) || lower.startsWith('.env');
    if (!isValid) {
      setError(
        `Unsupported file "${selected.name}". Please upload a .json, .yaml, .yml, or .env file.`
      );
      return;
    }
    if (selected.size === 0) {
      setError('Selected file is empty (0 bytes).');
      return;
    }
    if (selected.size > 1048576) {
      setError('File exceeds the 1 MB maximum upload limit.');
      return;
    }
    setFile(selected);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a configuration file to upload.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const res = await environmentsApi.uploadConfig(environment.id, file);
      onUploaded(res.environment, res.message);
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-surface border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-white">Upload Configuration</h2>
            <p className="text-xs text-slate-400">
              Target: <span className="text-cyan-300 font-medium">{environment.name}</span> (
              {environment.type})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleUpload} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              validateAndSelect(e.dataTransfer.files?.[0]);
            }}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
              dragging
                ? 'border-cyan-400 bg-cyan-500/10'
                : 'border-slate-700 bg-slate-900/60 hover:border-slate-600'
            }`}
          >
            <UploadCloud className="w-9 h-9 text-cyan-400 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-200 mb-1">
              Drag &amp; drop configuration file here
            </p>
            <p className="text-xs text-slate-400 mb-4">
              Supports <code className="text-cyan-300">.json</code>,{' '}
              <code className="text-cyan-300">.yaml</code>,{' '}
              <code className="text-cyan-300">.yml</code>, and{' '}
              <code className="text-cyan-300">.env</code> (max 1 MB)
            </p>

            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer border border-slate-700">
              <span>Browse File</span>
              <input
                type="file"
                accept=".json,.yaml,.yml,.env"
                onChange={(e) => validateAndSelect(e.target.files?.[0])}
                className="hidden"
              />
            </label>

            {file && (
              <div className="mt-4 p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between text-left">
                <div className="flex items-center gap-2 min-w-0">
                  <FileCode2 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span className="text-xs font-mono text-slate-200 truncate">{file.name}</span>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {(file.size / 1024).toFixed(1)} KB
                </span>
              </div>
            )}
          </div>

          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-2.5 text-xs text-emerald-200">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Files are parsed safely in memory without execution. Passwords, tokens, API keys,
              and URI credentials are automatically masked and fingerprinted before storage.
            </span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || !file}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 disabled:opacity-50 transition-colors"
            >
              {uploading ? 'Parsing & Masking...' : 'Upload & Parse Config'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
