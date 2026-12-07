import React, { useEffect, useState } from 'react';
import { Sprout, ShieldCheck, KeyRound, ArrowRight, UserPlus, LogIn, Globe, Loader2 } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import { SUPPORTED_LANGUAGES, type LanguageCode, type UserProfile } from '../types';

interface AuthScreenProps {
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  isTranslating: boolean;
  onAuthenticated: (user: UserProfile) => void;
}

type AuthMode = 'login' | 'register' | 'recover';

const RECOVERY_QUESTIONS = [
  'What is the name of your village or home district?',
  'What was the first crop you grew on your farm?',
  'What is your mother’s first name?',
  'What is the name of your nearest agricultural market (mandi)?',
];

const INDIAN_STATES = [
  'Telangana',
  'Andhra Pradesh',
  'Maharashtra',
  'Karnataka',
  'Tamil Nadu',
  'Madhya Pradesh',
  'Gujarat',
  'Punjab',
  'Uttar Pradesh',
  'Rajasthan',
  'West Bengal',
  'Kerala',
  'Bihar',
  'Odisha',
];

export default function AuthScreen({
  language,
  onLanguageChange,
  isTranslating,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Login state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state
  const [regUsername, setRegUsername] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regState, setRegState] = useState('Telangana');
  const [regDistrict, setRegDistrict] = useState('Warangal');
  const [regAcres, setRegAcres] = useState('3.5');
  const [regLanguage, setRegLanguage] = useState<LanguageCode>(language);
  const [regQuestion, setRegQuestion] = useState(RECOVERY_QUESTIONS[0]);
  const [regAnswer, setRegAnswer] = useState('');

  useEffect(() => {
    setRegLanguage(language);
  }, [language]);

  // Recovery state
  const [recUsername, setRecUsername] = useState('');
  const [recQuestionFetched, setRecQuestionFetched] = useState<string | null>(null);
  const [recAnswer, setRecAnswer] = useState('');
  const [recNewPassword, setRecNewPassword] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: { username: loginUsername, password: loginPassword },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: {
          username: regUsername,
          fullName: regFullName,
          password: regPassword,
          stateRegion: regState,
          district: regDistrict,
          farmSizeAcres: Number(regAcres) || 2,
          preferredLanguage: regLanguage,
          recoveryQuestion: regQuestion,
          recoveryAnswer: regAnswer,
        },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSession = async () => {
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/demo-session', {
        method: 'POST',
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open sample workspace.');
    } finally {
      setLoading(false);
    }
  };

  const handleFetchRecoveryQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ recoveryQuestion: string }>('/api/auth/recovery-question', {
        method: 'POST',
        body: { username: recUsername },
      });
      setRecQuestionFetched(res.recoveryQuestion);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account lookup failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: {
          username: recUsername,
          recoveryAnswer: recAnswer,
          newPassword: recNewPassword,
        },
      });
      setInfoMsg(res.message);
      setLoginUsername(recUsername);
      setRecQuestionFetched(null);
      setRecAnswer('');
      setRecNewPassword('');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F9F6] grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Editorial Agricultural Panel */}
      <div className="lg:col-span-6 relative bg-[#0D331F] text-white flex flex-col justify-between overflow-hidden min-h-[280px] lg:min-h-screen">
        <img
          src="/src/assets/images/hero_fertile_farm_1796569786683.jpg"
          alt="Lush green agricultural fields with rich dark loam soil furrows in morning sunlight"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D331F]/95 via-[#0D331F]/65 to-[#0D331F]/40" />

        <div className="relative z-10 p-8 lg:p-12">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center">
              <Sprout className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight font-[var(--font-display)] notranslate">
              AgriNexcus
            </span>
          </div>
        </div>

        <div className="relative z-10 p-8 lg:p-12 max-w-xl">
          <p className="text-sm text-[#CBE3D4] mb-3 font-medium">
            Scientifically Transparent Agronomy Workspace
          </p>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight leading-tight text-white mb-5">
            Laboratory-grounded soil health and smart farming guidance.
          </h1>
          <p className="text-[#E2EFE7] text-base leading-relaxed mb-8">
            Analyze soil reports via OCR, compare crops against your exact soil pH and NPK,
            scan plants and fruits, calculate realistic harvest profitability, and listen to
            explanations in Telugu, Hindi, Tamil, Kannada, Marathi, Bengali, or English.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-white/20 text-sm">
            <div>
              <div className="font-semibold text-white text-base">ICAR Standard</div>
              <div className="text-[#D8EFE2] text-sm mt-1">Transparent lab scoring</div>
            </div>
            <div>
              <div className="font-semibold text-white text-base">7 Languages</div>
              <div className="text-[#D8EFE2] text-sm mt-1">Voice &amp; audio advisory</div>
            </div>
            <div>
              <div className="font-semibold text-white text-base">Private Records</div>
              <div className="text-[#D8EFE2] text-sm mt-1">No mandatory Google login</div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Workspace */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-lg">
          <div className="flex items-center justify-end gap-2.5 mb-5">
            {isTranslating && (
              <span className="inline-flex items-center gap-1.5 text-sm text-[#1B5E3A] font-medium whitespace-nowrap">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Translating...</span>
              </span>
            )}
            <div className="flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-[#2B3E33]" />
              <select
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
                aria-label="Select website language"
                className="px-2.5 py-1.5 rounded-lg border border-[#B5C8BC] bg-white text-sm font-medium text-[#0F1F16] cursor-pointer notranslate"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mb-7">
            <h2 className="text-2xl font-bold text-[#0F1F16] tracking-tight">
              {mode === 'login' && 'Farmer Sign In'}
              {mode === 'register' && 'Create Farmer Account'}
              {mode === 'recover' && 'Recover Your Password'}
            </h2>
            <p className="text-sm text-[#2B3E33] mt-1.5">
              {mode === 'login' && 'Sign in with your username and password to access your saved soil reports.'}
              {mode === 'register' && 'Register directly with a unique username. Your soil history stays private.'}
              {mode === 'recover' && 'Reset your password using your personal recovery question.'}
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1.5 bg-[#E7F0EA] rounded-xl mb-6">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(null); }}
              className={`py-2.5 px-2 text-sm font-semibold rounded-lg transition-colors leading-snug cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-[#0F1F16] shadow-xs'
                  : 'text-[#2B3E33] hover:text-[#0F1F16]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(null); }}
              className={`py-2.5 px-2 text-sm font-semibold rounded-lg transition-colors leading-snug cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-[#0F1F16] shadow-xs'
                  : 'text-[#2B3E33] hover:text-[#0F1F16]'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => { setMode('recover'); setError(null); }}
              className={`py-2.5 px-2 text-sm font-semibold rounded-lg transition-colors leading-snug cursor-pointer ${
                mode === 'recover'
                  ? 'bg-white text-[#0F1F16] shadow-xs'
                  : 'text-[#2B3E33] hover:text-[#0F1F16]'
              }`}
            >
              Recover
            </button>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#F5A8A8] text-sm text-[#991B1B]">
              {error}
            </div>
          )}

          {infoMsg && (
            <div className="mb-5 p-3.5 rounded-lg bg-[#F2F8F4] border border-[#BFE0CB] text-sm text-[#144A2C]">
              {infoMsg}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1.5">Username</label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="e.g. ramesh_farm"
                  className="w-full px-4 py-3 rounded-xl border border-[#B5C8BC] min-h-[46px] bg-white text-[#0F1F16] text-sm focus:border-[#1B5E3A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-4 py-3 rounded-xl border border-[#B5C8BC] min-h-[46px] bg-white text-[#0F1F16] text-sm focus:border-[#1B5E3A] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{loading ? 'Signing in...' : 'Sign In to AgriNexcus'}</span>
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-sm font-medium text-[#0F1F16] mb-1">Unique Username</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="ramesh_kisan"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0F1F16] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={regFullName}
                    onChange={(e) => setRegFullName(e.target.value)}
                    placeholder="Ramesh Kumar"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Password (min 6 characters)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Create a secure password"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-[#0F1F16] mb-1">State</label>
                  <select
                    value={regState}
                    onChange={(e) => setRegState(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm"
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0F1F16] mb-1">District</label>
                  <input
                    type="text"
                    required
                    value={regDistrict}
                    onChange={(e) => setRegDistrict(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0F1F16] mb-1">Farm (Acres)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.1"
                    value={regAcres}
                    onChange={(e) => setRegAcres(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Preferred Language</label>
                <select
                  value={regLanguage}
                  onChange={(e) => {
                    const next = e.target.value as LanguageCode;
                    setRegLanguage(next);
                    onLanguageChange(next);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm notranslate"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} — {l.nativeLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 border-t border-[#CFDCD4]">
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">
                  Account Recovery Question
                </label>
                <select
                  value={regQuestion}
                  onChange={(e) => setRegQuestion(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm mb-2.5"
                >
                  {RECOVERY_QUESTIONS.map((q) => (
                    <option key={q} value={q}>{q}</option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={regAnswer}
                  onChange={(e) => setRegAnswer(e.target.value)}
                  placeholder="Your recovery answer (stored securely hashed)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>{loading ? 'Creating account...' : 'Create Farmer Account'}</span>
              </button>
            </form>
          )}

          {mode === 'recover' && (
            <div className="space-y-4">
              {!recQuestionFetched ? (
                <form onSubmit={handleFetchRecoveryQuestion} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-[#0F1F16] mb-1.5">
                      Enter Your Registered Username
                    </label>
                    <input
                      type="text"
                      required
                      value={recUsername}
                      onChange={(e) => setRecUsername(e.target.value)}
                      placeholder="e.g. ramesh_kisan"
                      className="w-full px-4 py-3 rounded-xl border border-[#B5C8BC] min-h-[46px] bg-white text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{loading ? 'Looking up...' : 'Continue Recovery'}</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div className="p-3.5 rounded-lg bg-[#F2F8F4] border border-[#CFE3D6] text-sm text-[#0F1F16]">
                    <div className="text-sm text-[#2B3E33] mb-1">Recovery Question</div>
                    <div className="font-medium">{recQuestionFetched}</div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0F1F16] mb-1">Your Answer</label>
                    <input
                      type="text"
                      required
                      value={recAnswer}
                      onChange={(e) => setRecAnswer(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-[#B5C8BC] min-h-[46px] bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0F1F16] mb-1">New Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={recNewPassword}
                      onChange={(e) => setRecNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full px-4 py-3 rounded-xl border border-[#B5C8BC] min-h-[46px] bg-white text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] text-white font-semibold text-sm cursor-pointer"
                  >
                    {loading ? 'Updating password...' : 'Reset Password'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Isolated Judge / Quick Preview Sandbox */}
          <div className="mt-7 pt-6 border-t border-[#CFDCD4]">
            <div className="flex items-start gap-3 mb-3">
              <ShieldCheck className="w-4 h-4 text-[#1B5E3A] mt-0.5 shrink-0" />
              <div className="text-sm text-[#2B3E33] leading-relaxed">
                Evaluating AgriNexcus? Open an isolated sample farmer workspace pre-loaded with
                Before &amp; After lab soil reports to inspect every feature right away.
              </div>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={handleDemoSession}
              className="w-full py-3 px-4 rounded-xl border border-[#1B5E3A] text-[#144A2C] hover:bg-[#EAF4EE] font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer min-h-[46px]"
            >
              <span>Open Sample Farmer Workspace</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
