import { useEffect, useState } from 'react';
import { X, Upload, AlertCircle } from 'lucide-react';
import { environmentsApi, extractErrorMessage } from '../services/api';

const ENV_TYPES = ['Development', 'Testing', 'Staging', 'Production'];

export default function EnvironmentModal({ isOpen, onClose, environment, onSaved }) {
  const isEditing = Boolean(environment);
  const [name, setName] = useState('');
  const [type, setType] = useState('Development');
  const [description, setDescription] = useState('');
  const [labelsInput, setLabelsInput] = useState('');
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (environment) {
      setName(environment.name || '');
      setType(environment.type || 'Development');
      setDescription(environment.description || '');
      setLabelsInput((environment.labels || []).join(', '));
      setFile(null);
    } else {
      setName('');
      setType('Development');
      setDescription('');
      setLabelsInput('');
      setFile(null);
    }
    setError('');
  }, [environment, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (isEditing) {
        const res = await environmentsApi.update(environment.id, {
          name: name.trim(),
          type,
          description: description.trim(),
          labels: labelsInput,
        });
        onSaved(res.environment);
      } else {
        const formData = new FormData();
        formData.append('name', name.trim());
        formData.append('type', type);
        formData.append('description', description.trim());
        formData.append('labels', labelsInput);
        if (file) {
          formData.append('configFile', file);
        }
        const res = await environmentsApi.create(formData);
        onSaved(res.environment);
      }
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-surface border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h2 className="text-base font-semibold text-white">
            {isEditing ? 'Edit Environment' : 'Create Environment'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Environment Name *
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Payments API — Production"
              className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Environment Type *
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
            >
              {ENV_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Description
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Cluster, region, or service scope..."
              className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Labels (comma-separated)
            </label>
            <input
              type="text"
              value={labelsInput}
              onChange={(e) => setLabelsInput(e.target.value)}
              placeholder="us-east-1, payments, k8s"
              className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {!isEditing && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Initial Configuration File (Optional: .json, .yaml, .yml, .env)
              </label>
              <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-slate-900 border border-dashed border-slate-700 hover:border-cyan-500/60 cursor-pointer transition-colors">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Upload className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span className="text-xs text-slate-300 truncate">
                    {file ? file.name : 'Choose configuration file...'}
                  </span>
                </div>
                <input
                  type="file"
                  accept=".json,.yaml,.yml,.env"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
                {file && (
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {(file.size / 1024).toFixed(1)} KB
                  </span>
                )}
              </label>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Environment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
