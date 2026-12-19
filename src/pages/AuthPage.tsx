import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Scissors,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  LocateFixed,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { IndiaCityCombobox } from '../components/IndiaCityCombobox';
import { VastraKartLogo } from '../components/VastraKartLogo';
import { PasswordCriteriaChecklist } from '../components/PasswordCriteriaChecklist';
import {
  detectIdentifierType,
  evaluatePassword,
  getPasswordValidationError,
  normalizeIndianPhone,
} from '../utils/passwordPolicy';
import { getResilientPosition } from '../utils/geolocation';
import { ORDER_STATUS_STEPS, SUPPORTED_LANGUAGES, type AppLanguage, type User, type VerificationDoc } from '../types';

type AuthMode = 'login' | 'register' | 'partner' | 'forgot';

interface LoginOtpState {
  challengeToken: string;
  channel: 'email' | 'phone';
  maskedTarget: string;
  hasPhone: boolean;
  hasEmail: boolean;
  expiresInSeconds: number;
  deliveryMode?: 'gateway' | 'sandbox_preview';
  deliveryProvider?: string;
  gatewayError?: string;
  devPreviewCode?: string;
}

export function AuthPage() {
  const { t } = useTranslation();
  const { user, loginWithToken, apiFetch, pushToast } = useAuth();
  const { language, setLanguage } = usePreferences();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const rawRedirect = searchParams.get('redirect') || '';
  const safeRedirect = rawRedirect.startsWith('/') ? rawRedirect : '';

  const [mode, setMode] = useState<AuthMode>(() =>
    searchParams.get('mode') === 'partner' ? 'partner' : 'login'
  );
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Mumbai');

  // Login Step 2 OTP state
  const [loginChallenge, setLoginChallenge] = useState<LoginOtpState | null>(null);
  const [loginOtp, setLoginOtp] = useState('');
  const [loginCountdown, setLoginCountdown] = useState(0);

  // Registration Mobile Number OTP Verification state
  const [regOtpChallengeToken, setRegOtpChallengeToken] = useState('');
  const [regOtpMaskedTarget, setRegOtpMaskedTarget] = useState('');
  const [regOtpDeliveryMode, setRegOtpDeliveryMode] = useState<'gateway' | 'sandbox_preview' | ''>('');
  const [regOtpProvider, setRegOtpProvider] = useState('');
  const [regOtpGatewayError, setRegOtpGatewayError] = useState('');
  const [regOtpDevCode, setRegOtpDevCode] = useState('');
  const [regOtpInput, setRegOtpInput] = useState('');
  const [regOtpVerified, setRegOtpVerified] = useState(false);
  const [regVerifiedTarget, setRegVerifiedTarget] = useState('');
  const [sendingRegOtp, setSendingRegOtp] = useState(false);
  const [verifyingRegOtp, setVerifyingRegOtp] = useState(false);
  const [regCountdown, setRegCountdown] = useState(0);

  // Partner-only fields
  const [shopName, setShopName] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [pincode, setPincode] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [address, setAddress] = useState('');
  const [workingHours, setWorkingHours] = useState('10:30 AM – 8:30 PM');
  const [experienceYears, setExperienceYears] = useState('3');
  const [startingPrice, setStartingPrice] = useState('1200');
  const [shopLat, setShopLat] = useState('');
  const [shopLng, setShopLng] = useState('');
  const [locatingShop, setLocatingShop] = useState(false);

  // Partner Payout & Docs
  const [bankAccountName, setBankAccountName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [upiId, setUpiId] = useState('');
  const [verificationDocs, setVerificationDocs] = useState<VerificationDoc[]>([]);
  const [uploadingDocs, setUploadingDocs] = useState(false);

  // Password Reset
  const [resetRequested, setResetRequested] = useState(false);
  const [resetChallengeToken, setResetChallengeToken] = useState('');
  const [resetChannel, setResetChannel] = useState<'email' | 'phone'>('phone');
  const [resetHasPhone, setResetHasPhone] = useState(false);
  const [resetHasEmail, setResetHasEmail] = useState(false);
  const [resetMaskedTarget, setResetMaskedTarget] = useState('');
  const [resetDeliveryMode, setResetDeliveryMode] = useState<'gateway' | 'sandbox_preview' | ''>('');
  const [resetProvider, setResetProvider] = useState('');
  const [resetGatewayError, setResetGatewayError] = useState('');
  const [resetDevCode, setResetDevCode] = useState('');
  const [resetCountdown, setResetCountdown] = useState(0);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const getDestination = (role?: string) => {
    if (role === 'admin') return '/admin';
    if (role === 'tailor') return '/tailor-dashboard';
    return safeRedirect || '/dashboard';
  };

  useEffect(() => {
    const paramMode = searchParams.get('mode');
    if (paramMode === 'partner' || paramMode === 'register' || paramMode === 'forgot' || paramMode === 'login') {
      setMode(paramMode);
    }
  }, [searchParams]);

  useEffect(() => {
    if (user) {
      navigate(getDestination(user.role), { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, navigate]);

  useEffect(() => {
    if (loginCountdown <= 0) return;
    const tmr = setTimeout(() => setLoginCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(tmr);
  }, [loginCountdown]);

  useEffect(() => {
    if (regCountdown <= 0) return;
    const tmr = setTimeout(() => setRegCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(tmr);
  }, [regCountdown]);

  useEffect(() => {
    if (resetCountdown <= 0) return;
    const tmr = setTimeout(() => setResetCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(tmr);
  }, [resetCountdown]);

  const resetRegOtpState = () => {
    setRegOtpChallengeToken('');
    setRegOtpMaskedTarget('');
    setRegOtpDeliveryMode('');
    setRegOtpProvider('');
    setRegOtpGatewayError('');
    setRegOtpDevCode('');
    setRegOtpInput('');
    setRegOtpVerified(false);
    setRegVerifiedTarget('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const idType = detectIdentifierType(identifier);
    if (idType === 'invalid') {
      setError(t('auth.invalidIdentifier', 'Enter a valid email address or 10-digit Indian mobile number.'));
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch<{
        otpRequired?: boolean;
        token?: string;
        user?: User;
        challengeToken?: string;
        channel?: 'email' | 'phone';
        maskedTarget?: string;
        hasPhone?: boolean;
        hasEmail?: boolean;
        expiresInSeconds?: number;
        deliveryMode?: 'gateway' | 'sandbox_preview';
        deliveryProvider?: string;
        gatewayError?: string;
        devPreviewCode?: string;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      if (data.otpRequired && data.challengeToken) {
        setLoginChallenge({
          challengeToken: data.challengeToken,
          channel: data.channel || 'phone',
          maskedTarget: data.maskedTarget || identifier.trim(),
          hasPhone: Boolean(data.hasPhone),
          hasEmail: Boolean(data.hasEmail),
          expiresInSeconds: Number(data.expiresInSeconds || 300),
          deliveryMode: data.deliveryMode,
          deliveryProvider: data.deliveryProvider,
          gatewayError: data.gatewayError,
          devPreviewCode: data.devPreviewCode,
        });
        setLoginOtp('');
        setLoginCountdown(20);
        setInfo(
          data.deliveryMode === 'gateway' && data.channel === 'phone'
            ? t('auth.smsDeliveredAlert', { target: data.maskedTarget })
            : t('auth.otpRequiredAlert', 'Credentials verified. Enter the 6-digit OTP to finish signing in.')
        );
      } else if (data.token && data.user) {
        loginWithToken(data.token, data.user);
        navigate(getDestination(data.user.role), { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.invalidCredentials'));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestLoginOtpChannel = async (channelOverride?: 'email' | 'phone') => {
    if (!loginChallenge) return;
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const targetChannel = channelOverride || loginChallenge.channel;
      const data = await apiFetch<{
        otpRequired?: boolean;
        challengeToken?: string;
        channel?: 'email' | 'phone';
        maskedTarget?: string;
        hasPhone?: boolean;
        hasEmail?: boolean;
        expiresInSeconds?: number;
        deliveryMode?: 'gateway' | 'sandbox_preview';
        deliveryProvider?: string;
        gatewayError?: string;
        devPreviewCode?: string;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          otpChannel: targetChannel,
        }),
      });
      if (data.challengeToken) {
        const resolvedChannel = data.channel || targetChannel;
        const resolvedMasked = data.maskedTarget || loginChallenge.maskedTarget;
        setLoginChallenge({
          challengeToken: data.challengeToken,
          channel: resolvedChannel,
          maskedTarget: resolvedMasked,
          hasPhone: Boolean(data.hasPhone),
          hasEmail: Boolean(data.hasEmail),
          expiresInSeconds: Number(data.expiresInSeconds || 300),
          deliveryMode: data.deliveryMode,
          deliveryProvider: data.deliveryProvider,
          gatewayError: data.gatewayError,
          devPreviewCode: data.devPreviewCode,
        });
        setLoginOtp('');
        setLoginCountdown(20);
        setInfo(
          data.deliveryMode === 'gateway' && resolvedChannel === 'phone'
            ? t('auth.smsDeliveredAlert', { target: resolvedMasked })
            : t('auth.otpRequiredAlert', 'Credentials verified. Enter the 6-digit OTP to finish signing in.')
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginChallenge) return;
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: User }>('/api/auth/verify-login-otp', {
        method: 'POST',
        body: JSON.stringify({
          challengeToken: loginChallenge.challengeToken,
          otp: loginOtp.trim(),
        }),
      });
      loginWithToken(data.token, data.user);
      navigate(getDestination(data.user.role), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.invalidCredentials'));
    } finally {
      setLoading(false);
    }
  };

  const handleSendRegOtp = async () => {
    setError('');
    setInfo('');
    const target = normalizeIndianPhone(phone);
    if (!target) {
      setError(t('auth.invalidPhoneOtp', 'Enter a valid 10-digit Indian mobile number before sending OTP.'));
      return;
    }

    setSendingRegOtp(true);
    try {
      const data = await apiFetch<{
        challengeToken: string;
        channel: 'email' | 'phone';
        maskedTarget: string;
        expiresInSeconds: number;
        deliveryMode?: 'gateway' | 'sandbox_preview';
        deliveryProvider?: string;
        gatewayError?: string;
        devPreviewCode?: string;
      }>('/api/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          channel: 'phone',
          target,
          purpose: 'register',
        }),
      });
      setRegOtpChallengeToken(data.challengeToken);
      setRegOtpMaskedTarget(data.maskedTarget);
      setRegOtpDeliveryMode(data.deliveryMode || 'sandbox_preview');
      setRegOtpProvider(data.deliveryProvider || '');
      setRegOtpGatewayError(data.gatewayError || '');
      setRegOtpDevCode(data.devPreviewCode || '');
      setRegOtpInput('');
      setRegOtpVerified(false);
      setRegVerifiedTarget('');
      setRegCountdown(20);
      pushToast(t('auth.verifyContactTitle'), `${t('auth.sendPhoneOtpBtn')} · ${data.maskedTarget}`, 'info');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setSendingRegOtp(false);
    }
  };

  const handleVerifyRegOtp = async () => {
    if (!regOtpChallengeToken || regOtpInput.trim().length < 4) {
      setError(t('auth.enterOtpError', 'Enter the 6-digit verification code sent to you.'));
      return;
    }
    setError('');
    setVerifyingRegOtp(true);
    try {
      const res = await apiFetch<{ verified: boolean; challengeToken: string; channel: string; target: string }>(
        '/api/auth/verify-otp-challenge',
        {
          method: 'POST',
          body: JSON.stringify({
            challengeToken: regOtpChallengeToken,
            otp: regOtpInput.trim(),
          }),
        }
      );
      if (res.verified) {
        setRegOtpVerified(true);
        setRegVerifiedTarget(res.target);
        setInfo(t('auth.otpVerifiedBadge'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setVerifyingRegOtp(false);
    }
  };

  const handleDetectShopGPS = async () => {
    setLocatingShop(true);
    setError('');
    try {
      const pos = await getResilientPosition(language);
      if (!pos) {
        setError(t('explore.gpsDenied'));
        return;
      }
      setShopLat(pos.lat.toFixed(5));
      setShopLng(pos.lng.toFixed(5));
    } catch {
      setError(t('explore.gpsDenied'));
    } finally {
      setLocatingShop(false);
    }
  };

  const handleUploadVerificationDocs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingDocs(true);
    setError('');
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append('files', f));
      const res = await fetch('/api/uploads/partner-doc', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('errors.generic'));
      setVerificationDocs((prev) => [...prev, ...(data.docs || [])]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setUploadingDocs(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!regOtpVerified || !regOtpChallengeToken) {
      setError(t('auth.verifyContactTitle'));
      return;
    }
    const pwdErr = getPasswordValidationError(password);
    if (pwdErr || !evaluatePassword(password).isValid) {
      setError(pwdErr || t('auth.pwdRulesTitle'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('auth.pwdMismatch', 'Passwords do not match.'));
      return;
    }

    setLoading(true);
    try {
      const payload = {
        name,
        email,
        password,
        phone,
        city,
        otpChallengeToken: regOtpChallengeToken,
        preferred_language: language,
        role: mode === 'partner' ? 'tailor' : 'customer',
        shopName,
        neighborhood,
        pincode,
        specialty,
        address,
        workingHours,
        experienceYears: Number(experienceYears) || 1,
        startingPrice: Number(startingPrice) || 1200,
        ...(shopLat ? { lat: Number(shopLat) } : {}),
        ...(shopLng ? { lng: Number(shopLng) } : {}),
        bankDetails:
          mode === 'partner'
            ? {
                accountName: bankAccountName || name,
                accountNumber: bankAccountNumber,
                ifsc: bankIfsc.toUpperCase(),
                upiId,
              }
            : undefined,
        verificationDocs: mode === 'partner' ? verificationDocs : undefined,
      };
      const data = await apiFetch<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      loginWithToken(data.token, data.user);
      navigate(getDestination(data.user.role), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setLoading(false);
    }
  };

  const requestForgotOtp = async (channelOverride?: 'email' | 'phone') => {
    setError('');
    setInfo('');
    if (detectIdentifierType(identifier) === 'invalid') {
      setError(t('auth.invalidIdentifier', 'Enter a valid email address or 10-digit Indian mobile number.'));
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{
        challengeToken: string;
        channel: 'email' | 'phone';
        maskedTarget: string;
        hasPhone?: boolean;
        hasEmail?: boolean;
        deliveryMode?: 'gateway' | 'sandbox_preview';
        deliveryProvider?: string;
        gatewayError?: string;
        devPreviewCode?: string;
        message: string;
      }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          identifier: identifier.trim(),
          ...(channelOverride ? { channel: channelOverride } : {}),
        }),
      });
      setResetRequested(true);
      setResetChallengeToken(res.challengeToken);
      setResetChannel(res.channel || channelOverride || 'phone');
      setResetHasPhone(Boolean(res.hasPhone));
      setResetHasEmail(Boolean(res.hasEmail));
      setResetMaskedTarget(res.maskedTarget);
      setResetDeliveryMode(res.deliveryMode || 'sandbox_preview');
      setResetProvider(res.deliveryProvider || '');
      setResetGatewayError(res.gatewayError || '');
      setResetDevCode(res.devPreviewCode || '');
      setOtp('');
      setResetCountdown(20);
      setInfo(res.message || t('auth.resetDone'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestForgotOtp();
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (otp.trim().length < 4) {
      setError(t('auth.enterOtpError', 'Enter the 6-digit verification code sent to you.'));
      return;
    }
    const pwdErr = getPasswordValidationError(newPassword);
    if (pwdErr || !evaluatePassword(newPassword).isValid) {
      setError(pwdErr || t('auth.pwdRulesTitle'));
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError(t('auth.pwdMismatch', 'Passwords do not match.'));
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ message?: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          identifier: identifier.trim(),
          challengeToken: resetChallengeToken,
          otp: otp.trim(),
          newPassword,
        }),
      });
      setInfo(res.message || t('auth.passwordUpdated', 'Password updated successfully.'));
      setResetRequested(false);
      setResetChallengeToken('');
      setResetDevCode('');
      setResetCountdown(0);
      setOtp('');
      setPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[var(--vk-bg)] min-h-screen py-14 md:py-20 text-[var(--vk-ink)] transition-colors">
      <div className="max-w-5xl mx-auto px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        {/* Left: Editorial context */}
        <div className="lg:col-span-5 space-y-8">
          <div className="space-y-4">
            <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--vk-gold)]">
              {t('auth.eyebrow')}
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[var(--vk-ink)] leading-tight">
              {mode === 'partner'
                ? t('auth.registerTailorBtn')
                : mode === 'register'
                ? t('auth.registerTitle')
                : mode === 'forgot'
                ? t('auth.forgotTitle')
                : t('auth.signInTitle')}
            </h1>
            <p className="text-sm text-[var(--vk-muted)] leading-relaxed">
              {t('home.heroDesc')} (<span className="tabular-nums">{ORDER_STATUS_STEPS.length}</span>)
            </p>
          </div>

          {safeRedirect && (
            <div className="p-4 rounded-xl bg-[var(--vk-surface)] border border-[var(--vk-border)] flex items-start gap-3">
              <Lock className="w-4 h-4 text-[var(--vk-gold)] shrink-0 mt-0.5" />
              <p className="text-xs text-[var(--vk-ink)] leading-relaxed">
                <strong>{t('order.authGateTitle')}:</strong> {t('order.authGateDesc')}
              </p>
            </div>
          )}

          <div className="bg-[var(--vk-beige)] border border-[var(--vk-border)] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <VastraKartLogo variant="full" size="sm" label={t('brand.name')} subtitle={t('brand.tagline')} />
              <Sparkles className="w-4 h-4 text-[var(--vk-gold)] shrink-0" />
            </div>
            <div className="space-y-3 text-xs text-[var(--vk-muted)] leading-relaxed">
              <div className="p-3.5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl">
                <p className="font-semibold text-[var(--vk-ink)] mb-0.5">{t('auth.customerRole')}</p>
                <p>{t('auth.customerHint')}</p>
              </div>
              <div className="p-3.5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl">
                <p className="font-semibold text-[var(--vk-ink)] mb-0.5 inline-flex items-center gap-1.5">
                  <Scissors className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                  {t('auth.tailorRole')}
                </p>
                <p>{t('auth.tailorHint')}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Auth Forms */}
        <div className="lg:col-span-7 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-8 md:p-10 space-y-6 shadow-[var(--vk-shadow)]">
          <div className="flex flex-wrap gap-2 pb-4 border-b border-[var(--vk-border)]">
            {[
              { key: 'login', label: t('auth.tabSignIn') },
              { key: 'register', label: `${t('auth.customerRole')} · ${t('auth.tabRegister')}` },
              { key: 'partner', label: `${t('auth.tailorRole')} · ${t('auth.tabRegister')}` },
              { key: 'forgot', label: t('auth.forgotTitle') },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setError('');
                  setInfo('');
                  setLoginChallenge(null);
                  setMode(tab.key as AuthMode);
                }}
                className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === tab.key
                    ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]'
                    : 'text-[var(--vk-muted)] hover:text-[var(--vk-ink)] hover:bg-[var(--vk-bg)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/60 text-xs text-red-800 dark:text-red-200">
              {error}
            </div>
          )}
          {info && (
            <div className="p-3.5 rounded-lg bg-[var(--vk-beige)] border border-[var(--vk-gold)]/40 text-xs text-[var(--vk-ink)] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--vk-emerald)] shrink-0" />
              <span>{info}</span>
            </div>
          )}

          {/* LOGIN MODE */}
          {mode === 'login' && !loginChallenge && (
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">
                  {t('auth.identifier', 'Email Address or Mobile Number')}
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={t('auth.identifierPlaceholder', 'you@example.com or +91 98200 00000')}
                  className="w-full px-4 py-3 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-[var(--vk-ink)]">{t('auth.password')}</label>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setInfo('');
                      setLoginChallenge(null);
                      setMode('forgot');
                    }}
                    className="text-[11px] font-medium text-[var(--vk-gold)] hover:underline cursor-pointer"
                  >
                    {t('auth.forgotPassword')}
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-sm font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors cursor-pointer disabled:opacity-50"
              >
                {loading ? t('common.loading') : t('auth.signInBtn')}
              </button>
            </form>
          )}

          {/* LOGIN STEP 2: OTP VERIFICATION */}
          {mode === 'login' && loginChallenge && (
            <form onSubmit={handleVerifyLoginOtp} className="space-y-5">
              <div className="p-4 rounded-xl bg-[var(--vk-beige)] border border-[var(--vk-border)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--vk-ink)]">
                    <ShieldCheck className="w-4 h-4 text-[var(--vk-gold)]" />
                    {t('auth.loginOtpTitle', 'Two-Step OTP Verification')}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--vk-gold)]">
                    {loginChallenge.channel === 'phone' ? (
                      <Smartphone className="w-3.5 h-3.5" />
                    ) : (
                      <Mail className="w-3.5 h-3.5" />
                    )}
                    {loginChallenge.maskedTarget}
                  </span>
                </div>
                <p className="text-xs text-[var(--vk-muted)]">
                  {t(
                    'auth.loginOtpDesc',
                    'Enter the 6-digit verification code dispatched to complete your sign-in.'
                  )}
                </p>
              </div>

              {loginChallenge.deliveryMode === 'gateway' && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300/60 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {t('auth.smsDeliveredBadge', {
                      target: loginChallenge.maskedTarget,
                      provider: (loginChallenge.deliveryProvider || 'SMS').toUpperCase(),
                    })}
                  </span>
                </div>
              )}

              {loginChallenge.devPreviewCode && (
                <div className="p-3.5 rounded-lg bg-[var(--vk-bg)] border border-dashed border-[var(--vk-gold)]/70 flex items-center justify-between gap-3">
                  <div className="text-xs space-y-0.5">
                    <p className="font-semibold text-[var(--vk-gold)]">
                      {t('auth.sandboxOtpLabel', 'Demo OTP')} ({loginChallenge.maskedTarget})
                    </p>
                    <p className="text-[11px] text-[var(--vk-muted)]">
                      {t('auth.sandboxSmsNote')}
                    </p>
                    <p className="text-[11px] text-[var(--vk-muted)]">
                      {t('auth.otpCodePlaceholder', '6-digit verification code')}:{' '}
                      <strong className="font-mono text-sm tracking-widest text-[var(--vk-ink)]">
                        {loginChallenge.devPreviewCode}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLoginOtp(loginChallenge.devPreviewCode || '')}
                    className="px-3 py-1.5 rounded-md bg-[var(--vk-beige)] border border-[var(--vk-border)] text-[11px] font-medium text-[var(--vk-ink)] hover:border-[var(--vk-gold)] cursor-pointer shrink-0"
                  >
                    {t('common.apply', 'Apply')}
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">
                  {t('auth.otpCodePlaceholder', '6-digit verification code')}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={loginOtp}
                  onChange={(e) => setLoginOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="• • • • • •"
                  className="w-full px-4 py-3 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-lg font-mono tracking-[0.4em] text-center text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  disabled={loginCountdown > 0 || loading}
                  onClick={() => handleRequestLoginOtpChannel()}
                  className="text-[var(--vk-gold)] hover:underline disabled:opacity-50 cursor-pointer"
                >
                  {loginCountdown > 0
                    ? `${t('auth.resendOtpBtn', 'Resend OTP')} (${loginCountdown}s)`
                    : t('auth.resendOtpBtn', 'Resend OTP')}
                </button>

                {loginChallenge.hasPhone && loginChallenge.hasEmail && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      handleRequestLoginOtpChannel(loginChallenge.channel === 'phone' ? 'email' : 'phone')
                    }
                    className="text-[var(--vk-muted)] hover:text-[var(--vk-ink)] underline cursor-pointer"
                  >
                    {loginChallenge.channel === 'phone'
                      ? t('auth.switchChannelToEmail', 'Verify via Email instead')
                      : t('auth.switchChannelToPhone', 'Verify via Mobile SMS instead')}
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setLoginChallenge(null);
                    setLoginOtp('');
                    setError('');
                    setInfo('');
                  }}
                  className="px-4 py-3 rounded-lg border border-[var(--vk-border)] text-xs font-medium text-[var(--vk-ink)] hover:border-[var(--vk-primary)] cursor-pointer"
                >
                  {t('auth.backToCredentials', 'Edit Credentials')}
                </button>
                <button
                  type="submit"
                  disabled={loading || loginOtp.length < 4}
                  className="flex-1 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-sm font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {loading ? t('common.loading') : t('auth.verifyOtpBtn', 'Verify & Sign In')}
                </button>
              </div>
            </form>
          )}

          {/* CUSTOMER OR TAILOR REGISTRATION */}
          {(mode === 'register' || mode === 'partner') && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.fullName')}</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('auth.fullName')}
                    className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.phone')}</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPhone(next);
                      if (regVerifiedTarget && normalizeIndianPhone(next) !== regVerifiedTarget) {
                        resetRegOtpState();
                      }
                    }}
                    placeholder="+91 98200 00000"
                    className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.email')}</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.selectCity')}</label>
                  <IndiaCityCombobox
                    value={city}
                    onSelect={(nextCity, cityMeta) => {
                      setCity(nextCity);
                      if (cityMeta && mode === 'partner') {
                        setShopLat(cityMeta.lat.toFixed(5));
                        setShopLng(cityMeta.lng.toFixed(5));
                      }
                    }}
                    ariaLabel={t('auth.selectCity')}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.preferredLanguage')}</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as AppLanguage)}
                    className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                  >
                    {SUPPORTED_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.nativeName} — {lang.englishName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* REAL-TIME MOBILE NUMBER OTP VERIFICATION */}
              <div className="p-4 rounded-xl bg-[var(--vk-beige)] border border-[var(--vk-border)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[var(--vk-ink)] inline-flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-[var(--vk-gold)]" />
                      {t('auth.verifyPhoneTitle', 'Verify Registered Mobile Number via SMS OTP')}
                    </p>
                    <p className="text-[11px] text-[var(--vk-muted)] mt-0.5">
                      {t(
                        'auth.verifyContactDesc',
                        'Required for both Customers and Tailor Partners before creating an account.'
                      )}
                    </p>
                  </div>
                  {regOtpVerified && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t('auth.otpVerifiedBadge', 'Mobile Verified')}
                    </span>
                  )}
                </div>

                {!regOtpVerified && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[var(--vk-ink)] font-mono">
                        {normalizeIndianPhone(phone) || t('auth.phone')}
                      </span>
                      <button
                        type="button"
                        disabled={sendingRegOtp || regCountdown > 0}
                        onClick={handleSendRegOtp}
                        className="px-4 py-1.5 rounded-lg bg-[var(--vk-gold)] text-[#0E1015] text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                      >
                        {sendingRegOtp
                          ? t('common.loading')
                          : regCountdown > 0
                          ? `${t('auth.resendOtpBtn', 'Resend OTP')} (${regCountdown}s)`
                          : regOtpChallengeToken
                          ? t('auth.resendOtpBtn', 'Resend OTP')
                          : t('auth.sendPhoneOtpBtn', 'Send OTP to Mobile Number')}
                      </button>
                    </div>

                    {regOtpDeliveryMode === 'gateway' && regOtpMaskedTarget && (
                      <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300/60 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>
                          {t('auth.smsDeliveredBadge', {
                            target: regOtpMaskedTarget,
                            provider: (regOtpProvider || 'SMS').toUpperCase(),
                          })}
                        </span>
                      </div>
                    )}

                    {regOtpDevCode && (
                      <div className="p-2.5 rounded-lg bg-[var(--vk-surface)] border border-dashed border-[var(--vk-gold)]/70 flex items-center justify-between gap-2 text-xs">
                        <div className="space-y-0.5">
                          <p>
                            {t('auth.sandboxOtpLabel', 'Demo OTP')} ({regOtpMaskedTarget}):{' '}
                            <strong className="font-mono tracking-widest text-[var(--vk-ink)]">{regOtpDevCode}</strong>
                          </p>
                          <p className="text-[11px] text-[var(--vk-muted)]">{t('auth.sandboxSmsNote')}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRegOtpInput(regOtpDevCode)}
                          className="px-2.5 py-1 rounded bg-[var(--vk-beige)] border border-[var(--vk-border)] text-[11px] font-medium cursor-pointer shrink-0"
                        >
                          {t('common.apply', 'Apply')}
                        </button>
                      </div>
                    )}

                    {regOtpChallengeToken && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={regOtpInput}
                          onChange={(e) => setRegOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder={`${t('auth.otpCodePlaceholder', '6-digit code')} (${regOtpMaskedTarget})`}
                          className="flex-1 px-3.5 py-2 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-lg text-sm font-mono tracking-widest text-[var(--vk-ink)]"
                        />
                        <button
                          type="button"
                          disabled={verifyingRegOtp || regOtpInput.length < 4}
                          onClick={handleVerifyRegOtp}
                          className="px-4 py-2 rounded-lg bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium hover:bg-[var(--vk-primary-hover)] cursor-pointer disabled:opacity-50"
                        >
                          {verifyingRegOtp ? t('common.loading') : t('auth.verifyOtpBtn', 'Verify Code')}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              {mode === 'partner' && (
                <div className="pt-2 space-y-4 border-t border-[var(--vk-border)]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                    {t('auth.tailorRole')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.shopName')}</label>
                      <input
                        type="text"
                        required
                        value={shopName}
                        onChange={(e) => setShopName(e.target.value)}
                        placeholder={t('auth.shopName')}
                        className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.neighborhood')}</label>
                      <input
                        type="text"
                        required
                        value={neighborhood}
                        onChange={(e) => setNeighborhood(e.target.value)}
                        placeholder={t('auth.neighborhood')}
                        className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.pincode')}</label>
                      <input
                        type="text"
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value)}
                        placeholder="560001"
                        className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm font-mono text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('common.startingFrom')} (₹)</label>
                      <input
                        type="number"
                        min={200}
                        required
                        value={startingPrice}
                        onChange={(e) => setStartingPrice(e.target.value)}
                        className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.experienceYears')}</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={experienceYears}
                        onChange={(e) => setExperienceYears(e.target.value)}
                        className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.specialty')}</label>
                    <input
                      type="text"
                      required
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      placeholder={t('auth.specialty')}
                      className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.address')}</label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={t('auth.address')}
                      className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                    <div>
                      <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.workingHours')}</label>
                      <input
                        type="text"
                        value={workingHours}
                        onChange={(e) => setWorkingHours(e.target.value)}
                        placeholder="10:30 AM – 8:30 PM"
                        className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs text-[var(--vk-ink)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">Lat</label>
                      <input
                        type="text"
                        value={shopLat}
                        onChange={(e) => setShopLat(e.target.value)}
                        placeholder="12.9716"
                        className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs font-mono text-[var(--vk-ink)]"
                      />
                    </div>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">Lng</label>
                        <input
                          type="text"
                          value={shopLng}
                          onChange={(e) => setShopLng(e.target.value)}
                          placeholder="77.5946"
                          className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs font-mono text-[var(--vk-ink)]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleDetectShopGPS}
                        disabled={locatingShop}
                        title={t('tailor.detectGps')}
                        className="px-3 py-2.5 bg-[var(--vk-beige)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded-lg hover:bg-[var(--vk-primary)] hover:text-[var(--vk-btn-fg)] cursor-pointer self-end"
                      >
                        <LocateFixed className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--vk-border)] space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                      {t('auth.bankDetails')}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={bankAccountName}
                        onChange={(e) => setBankAccountName(e.target.value)}
                        placeholder={t('auth.bankAccountName')}
                        className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs text-[var(--vk-ink)]"
                      />
                      <input
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder={t('auth.bankUpi')}
                        className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs text-[var(--vk-ink)]"
                      />
                      <input
                        type="text"
                        value={bankAccountNumber}
                        onChange={(e) => setBankAccountNumber(e.target.value)}
                        placeholder={t('auth.bankAccountNo')}
                        className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs font-mono text-[var(--vk-ink)]"
                      />
                      <input
                        type="text"
                        value={bankIfsc}
                        onChange={(e) => setBankIfsc(e.target.value)}
                        placeholder={t('auth.bankIfsc')}
                        className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs font-mono uppercase text-[var(--vk-ink)]"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--vk-border)] space-y-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                      {t('auth.verificationDocs')}
                    </p>
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--vk-beige)] border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-lg cursor-pointer hover:bg-[var(--vk-primary)] hover:text-[var(--vk-btn-fg)] transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingDocs ? t('common.loading') : t('auth.uploadDocsBtn')}</span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        multiple
                        onChange={handleUploadVerificationDocs}
                        className="hidden"
                      />
                    </label>
                    {verificationDocs.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {verificationDocs.map((doc) => (
                          <span
                            key={doc.url}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-md text-[11px] text-[var(--vk-ink)]"
                          >
                            <span className="truncate max-w-[160px]">{doc.name}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setVerificationDocs((prev) => prev.filter((d) => d.url !== doc.url))
                              }
                              className="text-red-600 dark:text-red-400 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="text-[11px] text-[var(--vk-muted)]">
                      {t('tailor.approvalBannerPending')}
                    </p>
                  </div>
                </div>
              )}

              {/* PASSWORD + CONFIRM PASSWORD + LIVE CRITERIA */}
              <div className="space-y-3 pt-2 border-t border-[var(--vk-border)]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('auth.password')}</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">
                      {t('auth.confirmPassword', 'Confirm Password')}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                    />
                  </div>
                </div>
                {confirmPassword && password !== confirmPassword && (
                  <p className="text-xs text-red-600 dark:text-red-400">
                    {t('auth.pwdMismatch', 'Passwords do not match.')}
                  </p>
                )}
                <PasswordCriteriaChecklist password={password} compact />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-sm font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors cursor-pointer disabled:opacity-50"
              >
                {loading
                  ? t('common.saving')
                  : mode === 'partner'
                  ? t('auth.registerTailorBtn')
                  : t('auth.registerBtn')}
              </button>
            </form>
          )}

          {/* FORGOT / RESET PASSWORD */}
          {mode === 'forgot' && (
            <div className="space-y-6">
              <form onSubmit={handleForgotDispatch} className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-medium text-[var(--vk-ink)]">
                  <KeyRound className="w-4 h-4 text-[var(--vk-gold)]" />
                  <span>{t('auth.forgotTitle')}</span>
                </div>
                <p className="text-xs text-[var(--vk-muted)]">{t('auth.forgotDesc')}</p>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={t('auth.identifierPlaceholder', 'you@example.com or +91 98200 00000')}
                  className="w-full px-4 py-3 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] cursor-pointer disabled:opacity-50"
                >
                  {t('auth.sendResetBtn')}
                </button>
              </form>

              {resetRequested && (
                <form onSubmit={handleResetPassword} className="space-y-4 pt-4 border-t border-[var(--vk-border)]">
                  {resetMaskedTarget && (
                    <p className="text-xs text-[var(--vk-muted)]">
                      {t('auth.loginOtpDesc')} <strong className="text-[var(--vk-ink)]">{resetMaskedTarget}</strong>
                    </p>
                  )}
                  {resetDeliveryMode === 'gateway' && resetMaskedTarget && (
                    <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300/60 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        {t('auth.smsDeliveredBadge', {
                          target: resetMaskedTarget,
                          provider: (resetProvider || 'SMS').toUpperCase(),
                        })}
                      </span>
                    </div>
                  )}
                  {resetDevCode && (
                    <div className="p-3 rounded-lg bg-[var(--vk-beige)] border border-dashed border-[var(--vk-gold)]/70 flex items-center justify-between gap-2 text-xs">
                      <div className="space-y-0.5">
                        <p>
                          {t('auth.sandboxOtpLabel', 'Demo OTP')} ({resetMaskedTarget}):{' '}
                          <strong className="font-mono tracking-widest">{resetDevCode}</strong>
                        </p>
                        <p className="text-[11px] text-[var(--vk-muted)]">{t('auth.sandboxSmsNote')}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOtp(resetDevCode)}
                        className="px-2.5 py-1 rounded bg-[var(--vk-surface)] border border-[var(--vk-border)] text-[11px] font-medium cursor-pointer shrink-0"
                      >
                        {t('common.apply', 'Apply')}
                      </button>
                    </div>
                  )}
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder={t('auth.otpCodePlaceholder', '6-digit verification code')}
                    className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm font-mono tracking-widest text-[var(--vk-ink)]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      disabled={resetCountdown > 0 || loading}
                      onClick={() => void requestForgotOtp(resetChannel)}
                      className="text-[var(--vk-gold)] hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      {resetCountdown > 0
                        ? `${t('auth.resendOtpBtn', 'Resend OTP')} (${resetCountdown}s)`
                        : t('auth.resendOtpBtn', 'Resend OTP')}
                    </button>
                    {resetHasPhone && resetHasEmail && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void requestForgotOtp(resetChannel === 'phone' ? 'email' : 'phone')}
                        className="text-[var(--vk-muted)] hover:text-[var(--vk-ink)] underline cursor-pointer"
                      >
                        {resetChannel === 'phone'
                          ? t('auth.switchChannelToEmail', 'Verify via Email instead')
                          : t('auth.switchChannelToPhone', 'Verify via Mobile SMS instead')}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={t('auth.newPassword', 'New Password')}
                      className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
                    />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder={t('auth.confirmPassword', 'Confirm Password')}
                      className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
                    />
                  </div>
                  {confirmNewPassword && newPassword !== confirmNewPassword && (
                    <p className="text-xs text-red-600 dark:text-red-400">
                      {t('auth.pwdMismatch', 'Passwords do not match.')}
                    </p>
                  )}
                  <PasswordCriteriaChecklist password={newPassword} compact />
                  <button
                    type="submit"
                    disabled={loading || otp.length < 4}
                    className="w-full py-3 bg-[var(--vk-gold)] text-[#0E1015] text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {loading ? t('common.saving') : t('auth.forgotTitle')}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
