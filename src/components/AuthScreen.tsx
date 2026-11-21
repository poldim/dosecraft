import { useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api.js';
import { BrandLogo } from './BrandLogo.js';

interface AuthScreenProps {
  onSuccess: () => Promise<void>;
}

export function AuthScreen({ onSuccess }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [canRegister, setCanRegister] = useState(false);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void api
      .getAuthStatus()
      .then((status) => {
        setCanRegister(status.allowPublicRegistration || status.userCount === 0);
      })
      .catch(() => setCanRegister(false));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await api.login(username, password);
      } else {
        await api.register({ username, displayName, password });
      }
      await onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="dc-card w-full max-w-md rounded-3xl p-6 space-y-6">
        <div className="flex flex-col items-center text-center gap-2">
          <BrandLogo
            logoId="orbit"
            accentColor="#F97316"
            accentLightColor="#FB7185"
            className="w-14 h-14"
          />
          <h1 className="text-2xl font-bold tracking-tight">DoseCraft</h1>
          <p className="text-xs text-[var(--dc-muted)]">
            Self-hosted FOSS GLP-1 Journey &amp; Pharmacokinetics Tracker
          </p>
        </div>

        {canRegister ? (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full dc-card-elevated">
            {(['login', 'register'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className="py-2 rounded-full text-xs font-semibold capitalize transition"
                style={
                  mode === m
                    ? { backgroundColor: '#F97316', color: '#fff' }
                    : { color: 'var(--dc-muted)' }
                }
              >
                {m === 'login' ? 'Sign In' : 'Create Profile'}
              </button>
            ))}
          </div>
        ) : (
          <div className="dc-card-elevated rounded-2xl px-3.5 py-2.5 flex items-center gap-2 text-xs text-[var(--dc-muted)]">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>New accounts are provisioned by the system administrator.</span>
          </div>
        )}

        {error && (
          <div className="rounded-2xl bg-red-500/15 border border-red-500/30 px-4 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'register' && canRegister && (
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display Name (e.g. Alex)"
              className="w-full dc-card-elevated rounded-2xl px-4 py-3 text-sm focus:outline-none"
            />
          )}
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username"
            required
            className="w-full dc-card-elevated rounded-2xl px-4 py-3 text-sm focus:outline-none"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (default initial user: dosecraft)"
            required
            className="w-full dc-card-elevated rounded-2xl px-4 py-3 text-sm focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-full text-white font-semibold text-sm transition"
            style={{ backgroundColor: '#F97316' }}
          >
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Profile'}
          </button>
        </form>

        <div className="dc-card-elevated rounded-2xl p-3 flex items-start gap-2.5 text-xs text-[var(--dc-muted)]">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Running behind <strong>Authelia</strong>? Enable{' '}
            <code>AUTH_TRUST_PROXY_HEADERS=true</code> in Docker for zero-click SSO login.
          </span>
        </div>
      </div>
    </div>
  );
}
