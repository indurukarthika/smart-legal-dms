import React, { useState } from 'react';
import {
  Scale,
  KeyRound,
  Sparkles,
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Laptop,
  Eye,
  EyeOff,
  UserCheck,
  Briefcase,
} from 'lucide-react';
import { api, setToken } from '../api';
import type { AccountRole, Advocate } from '../types';

interface AuthPageProps {
  onAuthenticated: (advocate: Advocate) => void;
}

function getPasswordStrength(pw: string): { label: string; color: string; pct: number } {
  if (!pw) return { label: 'Enter a password', color: '#94a3b8', pct: 0 };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 2) return { label: 'Weak', color: '#dc2626', pct: 35 };
  if (score <= 3) return { label: 'Moderate', color: '#d97706', pct: 65 };
  return { label: 'Strong Complex Password', color: '#16a34a', pct: 100 };
}

export const AuthPage: React.FC<AuthPageProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<AccountRole>('Advocate');
  const [name, setName] = useState('');
  const [officeName, setOfficeName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [passwordMode, setPasswordMode] = useState<'own' | 'generated'>('own');
  const [generatedPassword, setGeneratedPassword] = useState('');
  const [copied, setCopied] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGeneratePassword = async () => {
    setError('');
    try {
      const { password: pw } = await api.generatePassword(16);
      setGeneratedPassword(pw);
      setPassword(pw);
      setPasswordMode('generated');
      setShowPassword(true);
    } catch {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*';
      let fallback = '';
      for (let i = 0; i < 16; i++) {
        fallback += chars[Math.floor(Math.random() * chars.length)];
      }
      setGeneratedPassword(fallback);
      setPassword(fallback);
      setPasswordMode('generated');
      setShowPassword(true);
    }
  };

  const handleCopyGenerated = async () => {
    if (!generatedPassword) return;
    try {
      await navigator.clipboard.writeText(generatedPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard permission error
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[a-z0-9._%+-]+@gmail\.com$/.test(normalizedEmail)) {
      setError('Please enter a valid Gmail address (e.g., advocate@gmail.com).');
      return;
    }

    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await api.register({
          name: name.trim() || normalizedEmail.split('@')[0],
          email: normalizedEmail,
          password,
          role,
          officeName:
            officeName.trim() ||
            (role === 'Junior' ? 'Junior Legal Desk' : 'Independent Law Chambers'),
        });
        setToken(res.token);
        onAuthenticated(res.advocate);
      } else {
        const res = await api.login({ email: normalizedEmail, password, role });
        setToken(res.token);
        onAuthenticated(res.advocate);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoRole: AccountRole) => {
    setError('');
    setLoading(true);
    try {
      const creds =
        demoRole === 'Advocate'
          ? { email: 'arjun.mehta@gmail.com', password: 'Vakilis@2026!', role: 'Advocate' as const }
          : { email: 'rohan.junior@gmail.com', password: 'Junior@2026!', role: 'Junior' as const };
      const res = await api.login(creds);
      setToken(res.token);
      onAuthenticated(res.advocate);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  const strength = getPasswordStrength(password);

  return (
    <div className="auth-shell">
      <div className="auth-brand">
        <div className="brand-mark">
          <div className="brand-icon">
            <Scale size={24} />
          </div>
          <div>
            <div className="brand-title">Vakilis Pro</div>
            <div className="brand-sub">Smart Legal DMS</div>
          </div>
        </div>

        <div className="auth-hero">
          <h1>Built for Advocates & Junior Advocates.</h1>
          <p>
            Manage legal cases, clients, court hearings, mobile scanned PDFs, and granular Junior
            Work sharing in one secure platform.
          </p>

          <div className="auth-feature-list">
            <div className="auth-feature-item">
              <ShieldCheck size={18} color="#e5b85b" />
              <span>Two dedicated roles: Advocate & Junior with permission-based case sharing</span>
            </div>
            <div className="auth-feature-item">
              <Laptop size={18} color="#e5b85b" />
              <span>Full desktop chambers with calendar, lifecycle management & reports</span>
            </div>
            <div className="auth-feature-item">
              <Smartphone size={18} color="#e5b85b" />
              <span>Mobile Single-Photo & Multi-Page PDF Scanner with page editing</span>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.65)' }}>
          Smart Legal Document Management System • Desktop, Tablet & Mobile Unified Platform
        </div>
      </div>

      <div className="auth-panel">
        <div className="auth-card">
          <div style={{ marginBottom: 18 }}>
            <h2 style={{ margin: '0 0 4px', fontSize: 22, color: 'var(--navy)' }}>
              {mode === 'login' ? 'Sign In to Vakilis Pro' : 'Create Legal Account'}
            </h2>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-muted)' }}>
              Select your account type (Advocate or Junior) and enter your Gmail credentials.
            </p>
          </div>

          <div className="auth-tabs" style={{ marginBottom: 14 }}>
            <button
              type="button"
              className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Register
            </button>
          </div>

          {/* Account Type Selector: Advocate vs Junior */}
          <div className="form-group">
            <label className="form-label">Account Type</label>
            <div className="pw-mode-switch">
              <button
                type="button"
                className={`pw-mode-btn ${role === 'Advocate' ? 'active' : ''}`}
                onClick={() => setRole('Advocate')}
              >
                <Briefcase size={14} /> Advocate
              </button>
              <button
                type="button"
                className={`pw-mode-btn ${role === 'Junior' ? 'active' : ''}`}
                onClick={() => setRole('Junior')}
              >
                <UserCheck size={14} /> Junior
              </button>
            </div>
          </div>

          {error && <div className="error-banner">{error}</div>}

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <>
                <div className="form-group">
                  <label className="form-label">
                    {role === 'Junior' ? 'Junior Full Name' : 'Advocate Full Name'}{' '}
                    <span className="req-star">*</span>
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder={
                      role === 'Junior' ? 'e.g., Rohan Kulkarni' : 'e.g., Adv. Kavya Sharma'
                    }
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Law Office / Chambers Name</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g., Sharma Legal Chambers"
                    value={officeName}
                    onChange={(e) => setOfficeName(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="form-group">
              <label className="form-label">
                Gmail Address <span className="req-star">*</span>
              </label>
              <input
                type="email"
                className="form-control"
                placeholder="name@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            {mode === 'register' && (
              <div className="form-group">
                <label className="form-label">Password Creation Method</label>
                <div className="pw-mode-switch">
                  <button
                    type="button"
                    className={`pw-mode-btn ${passwordMode === 'own' ? 'active' : ''}`}
                    onClick={() => {
                      setPasswordMode('own');
                      setPassword('');
                    }}
                  >
                    <KeyRound size={14} /> Create Own Password
                  </button>
                  <button
                    type="button"
                    className={`pw-mode-btn ${passwordMode === 'generated' ? 'active' : ''}`}
                    onClick={handleGeneratePassword}
                  >
                    <Sparkles size={14} /> Generate Complex
                  </button>
                </div>

                {passwordMode === 'generated' && (
                  <div className="pw-generator-box">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--navy)',
                      }}
                    >
                      <span>Complex Password Generator</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={handleGeneratePassword}
                        style={{ padding: '2px 6px' }}
                      >
                        <RefreshCw size={12} /> Regenerate
                      </button>
                    </div>
                    <div className="pw-generated-row">
                      <code className="pw-generated-code">{generatedPassword}</code>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleCopyGenerated}
                      >
                        {copied ? <Check size={14} /> : <Copy size={14} />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">
                Password <span className="req-star">*</span>
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="form-control"
                  style={{ paddingRight: 40 }}
                  placeholder={
                    mode === 'register' && passwordMode === 'generated'
                      ? 'Generated strong password applied'
                      : 'Enter your password'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--ink-muted)',
                    padding: 4,
                  }}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {mode === 'register' && password && (
                <div style={{ marginTop: 8 }}>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${strength.pct}%`, background: strength.color }}
                    />
                  </div>
                  <div style={{ fontSize: 11.5, color: strength.color, marginTop: 4, fontWeight: 600 }}>
                    {strength.label}
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', padding: '11px 16px', marginTop: 6 }}
              disabled={loading}
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                ? `Log In as ${role}`
                : `Create ${role} Account`}
            </button>
          </form>

          {mode === 'login' && (
            <div
              style={{
                marginTop: 18,
                paddingTop: 16,
                borderTop: '1px solid var(--border)',
                display: 'grid',
                gap: 8,
              }}
            >
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', textAlign: 'center' }}>
                Quick Demo Accounts (Advocate & Junior):
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleDemoLogin('Advocate')}
                disabled={loading}
              >
                Demo Advocate Sign In (arjun.mehta@gmail.com)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleDemoLogin('Junior')}
                disabled={loading}
              >
                Demo Junior Sign In (rohan.junior@gmail.com)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
