import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import { scansApi, extractErrorMessage } from '../services/api';
import ScanReportView from '../components/ScanReportView';

export default function ScanDetailPage() {
  const { id } = useParams();
  const [scan, setScan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    scansApi
      .get(id)
      .then((res) => {
        if (active) setScan(res.scan);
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
  }, [id]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/scans"
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-cyan-300"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Scan History
        </Link>
      </div>

      {loading && (
        <div className="h-64 bg-surface border border-slate-800 rounded-xl animate-pulse" />
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && scan && <ScanReportView scan={scan} />}
    </div>
  );
}
