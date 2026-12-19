import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, Lock, ArrowLeft, CheckCircle2, Mail, Smartphone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { VastraKartLogo } from '../components/VastraKartLogo';
import { PasswordCriteriaChecklist } from '../components/PasswordCriteriaChecklist';
import {
  detectIdentifierType,
  evaluatePassword,
  getPasswordValidationError,
  isValidEmailFormat,
} from '../utils/passwordPolicy';
import type { User } from '../types';

interface AdminOtpState {
  challengeToken: string;
  channel: 'email' | 'phone';
  maskedTarget: string;
  hasPhone: boolean;
  hasEmail: boolean;
  deliveryMode?: 'gateway' | 'sandbox_preview';
  deliveryProvider?: string;
  gatewayError?: string;
  devPreviewCode?: string;
}

export function AdminAuthPage() {
  const { t } = useTranslation();
  const { user, loginWithToken, apiFetch } = useAuth();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [hasAdmin, setHasAdmin] = useState(true);

  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [otpChallenge, setOtpChallenge] = useState<AdminOtpState | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpCountdown, setOtpCountdown] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (otpCountdown <= 0) return;
    const tmr = setTimeout(() => setOtpCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(tmr);
  }, [otpCountdown]);

  useEffect(() => {
    if (user?.role === 'admin') {
      navigate('/admin', { replace: true });
      return;
    }
    fetch('/api/admin/bootstrap-status')
      .then((r) => r.json())
      .then((d) => setHasAdmin(Boolean(d.hasAdmin)))
      .catch(() => setHasAdmin(true))
      .finally(() => setChecking(false));
  }, [user, navigate]);

  const submitAdminLogin = async (preferredChannel?: 'email' | 'phone') => {
    const res = await apiFetch<{
      otpRequired?: boolean;
      challengeToken?: string;
      channel?: 'email' | 'phone';
      maskedTarget?: string;
      hasPhone?: boolean;
      hasEmail?: boolean;
      deliveryMode?: 'gateway' | 'sandbox_preview';
      deliveryProvider?: string;
      gatewayError?: string;
      devPreviewCode?: string;
      token?: string;
      user?: User;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: identifier.trim(),
        password,
        otpChannel: preferredChannel,
        portal: 'admin',
      }),
    });
    if (res.otpRequired && res.challengeToken) {
      const resolvedChannel = res.channel || preferredChannel || 'phone';
      const resolvedMasked = res.maskedTarget || identifier.trim();
      setOtpChallenge({
        challengeToken: res.challengeToken,
        channel: resolvedChannel,
        maskedTarget: resolvedMasked,
        hasPhone: Boolean(res.hasPhone),
        hasEmail: Boolean(res.hasEmail),
        deliveryMode: res.deliveryMode,
        deliveryProvider: res.deliveryProvider,
        gatewayError: res.gatewayError,
        devPreviewCode: res.devPreviewCode,
      });
      setOtpCode('');
      setOtpCountdown(20);
      setInfo(
        res.deliveryMode === 'gateway' && resolvedChannel === 'phone'
          ? t('auth.smsDeliveredAlert', { target: resolvedMasked })
          : t('auth.otpRequiredAlert', 'Credentials verified. Enter the 6-digit OTP to finish signing in.')
      );
    } else if (res.token && res.user) {
      if (res.user.role !== 'admin') {
        setError(t('adminAuth.roleError'));
        return;
      }
      loginWithToken(res.token, res.user);
      navigate('/admin', { replace: true });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (!hasAdmin) {
      if (!isValidEmailFormat(identifier)) {
        setError(t('auth.invalidEmailOtp', 'Enter a valid email address.'));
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
    } else if (detectIdentifierType(identifier) === 'invalid') {
      setError(t('auth.invalidIdentifier', 'Enter a valid email address or 10-digit Indian mobile number.'));
      return;
    }

    setSubmitting(true);
    try {
      if (!hasAdmin) {
        const res = await apiFetch<{ token: string; user: User }>('/api/admin/setup', {
          method: 'POST',
          body: JSON.stringify({ name, email: identifier.trim(), phone, password }),
        });
        loginWithToken(res.token, res.user);
        navigate('/admin', { replace: true });
      } else {
        await submitAdminLogin();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.invalidCredentials'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestAdminOtp = async (channelOverride?: 'email' | 'phone') => {
    if (!otpChallenge) return;
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      await submitAdminLogin(channelOverride || otpChallenge.channel);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyAdminOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/verify-login-otp', {
        method: 'POST',
        body: JSON.stringify({
          challengeToken: otpChallenge.challengeToken,
          otp: otpCode.trim(),
        }),
      });
      if (res.user.role !== 'admin') {
        setError(t('adminAuth.roleError'));
        setOtpChallenge(null);
        return;
      }
      loginWithToken(res.token, res.user);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.invalidCredentials'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0E1015] text-[#F2EFE9] flex flex-col justify-center py-12 px-6">
      <div className="max-w-md w-full mx-auto space-y-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs text-[#F2EFE9]/65 hover:text-[#F2EFE9] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> {t('adminAuth.backToStore')}
        </Link>

        <div className="bg-[#161920] border border-[#F2EFE9]/12 rounded-xl p-8 space-y-6 shadow-xl">
          <div className="space-y-3">
            <VastraKartLogo variant="full" size="sm" surface="dark" label={t('brand.name')} subtitle={t('adminAuth.badge')} />
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#D4A853] pt-1">
              <ShieldCheck className="w-4 h-4" />
              <span>{t('adminAuth.badge')}</span>
            </div>
            <h1 className="font-serif text-3xl font-medium text-[#F2EFE9]">
              {checking ? t('common.loading') : t('adminAuth.title')}
            </h1>
            <p className="text-xs text-[#F2EFE9]/65 leading-relaxed">
              {t('adminAuth.subtitle')}
            </p>
          </div>

          {!checking && !hasAdmin && (
            <div className="p-3.5 rounded-lg bg-[#1D212B] border border-[#F2EFE9]/12 text-xs text-[#F2EFE9]/90 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#D4A853] shrink-0 mt-0.5" />
              <span>{t('adminAuth.subtitle')}</span>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-200">
              {error}
            </div>
          )}
          {info && (
            <div className="p-3.5 rounded-lg bg-[#1D212B] border border-[#D4A853]/45 text-xs text-[#F2EFE9] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#D4A853] shrink-0" />
              <span>{info}</span>
            </div>
          )}

          {!checking && !otpChallenge && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {!hasAdmin && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#F2EFE9]/80 mb-1.5">
                      {t('auth.fullName')}
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t('auth.fullName')}
                      className="w-full px-3.5 py-2.5 bg-[#0E1015] border border-[#F2EFE9]/15 rounded-md text-sm text-[#F2EFE9] focus:outline-none focus:border-[#D4A853]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#F2EFE9]/80 mb-1.5">{t('auth.phone')}</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98000 00000"
                      className="w-full px-3.5 py-2.5 bg-[#0E1015] border border-[#F2EFE9]/15 rounded-md text-sm text-[#F2EFE9] focus:outline-none focus:border-[#D4A853]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-[#F2EFE9]/80 mb-1.5">
                  {hasAdmin ? t('auth.identifier', 'Email Address or Mobile Number') : t('auth.email')}
                </label>
                <input
                  type={hasAdmin ? 'text' : 'email'}
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="admin@vastrakart.in"
                  className="w-full px-3.5 py-2.5 bg-[#0E1015] border border-[#F2EFE9]/15 rounded-md text-sm text-[#F2EFE9] focus:outline-none focus:border-[#D4A853]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#F2EFE9]/80 mb-1.5">
                  {t('auth.password')}
                </label>
                <input
                  type="password"
                  required
                  minLength={!hasAdmin ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 bg-[#0E1015] border border-[#F2EFE9]/15 rounded-md text-sm text-[#F2EFE9] focus:outline-none focus:border-[#D4A853]"
                />
              </div>

              {!hasAdmin && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#F2EFE9]/80 mb-1.5">
                      {t('auth.confirmPassword', 'Confirm Password')}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2.5 bg-[#0E1015] border border-[#F2EFE9]/15 rounded-md text-sm text-[#F2EFE9] focus:outline-none focus:border-[#D4A853]"
                    />
                  </div>
                  {confirmPassword && password !== confirmPassword && (
                    <p className="text-xs text-red-300">{t('auth.pwdMismatch', 'Passwords do not match.')}</p>
                  )}
                  <PasswordCriteriaChecklist password={password} surface="dark" />
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-[#D4A853] hover:bg-[#E1BA6D] text-[#0E1015] text-xs font-semibold rounded-md inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {submitting ? t('adminAuth.signingIn') : t('adminAuth.signInBtn')}
                </span>
              </button>
            </form>
          )}

          {!checking && otpChallenge && (
            <form onSubmit={handleVerifyAdminOtp} className="space-y-4">
              <div className="p-3.5 rounded-lg bg-[#0E1015] border border-[#F2EFE9]/15 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#D4A853]">{t('auth.loginOtpTitle')}</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[#F2EFE9]/80">
                    {otpChallenge.channel === 'phone' ? (
                      <Smartphone className="w-3.5 h-3.5" />
                    ) : (
                      <Mail className="w-3.5 h-3.5" />
                    )}
                    {otpChallenge.maskedTarget}
                  </span>
                </div>
                <p className="text-[11px] text-[#F2EFE9]/65">{t('auth.loginOtpDesc')}</p>
              </div>

              {otpChallenge.deliveryMode === 'gateway' && (
                <div className="p-2.5 rounded-lg bg-emerald-950/50 border border-emerald-700/60 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>
                    {t('auth.smsDeliveredBadge', {
                      target: otpChallenge.maskedTarget,
                      provider: (otpChallenge.deliveryProvider || 'SMS').toUpperCase(),
                    })}
                  </span>
                </div>
              )}

              {otpChallenge.devPreviewCode && (
                <div className="p-3 rounded-lg bg-[#1D212B] border border-dashed border-[#D4A853]/60 flex items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <p>
                      {t('auth.sandboxOtpLabel', 'Demo OTP')}:{' '}
                      <strong className="font-mono tracking-widest text-[#D4A853]">
                        {otpChallenge.devPreviewCode}
                      </strong>
                    </p>
                    <p className="text-[11px] text-[#F2EFE9]/65">{t('auth.sandboxSmsNote')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOtpCode(otpChallenge.devPreviewCode || '')}
                    className="px-2.5 py-1 rounded bg-[#0E1015] border border-[#F2EFE9]/20 text-[11px] cursor-pointer shrink-0"
                  >
                    {t('common.apply', 'Apply')}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  disabled={otpCountdown > 0 || submitting}
                  onClick={() => void handleRequestAdminOtp()}
                  className="text-[#D4A853] hover:underline disabled:opacity-50 cursor-pointer"
                >
                  {otpCountdown > 0
                    ? `${t('auth.resendOtpBtn', 'Resend OTP')} (${otpCountdown}s)`
                    : t('auth.resendOtpBtn', 'Resend OTP')}
                </button>

                {otpChallenge.hasPhone && otpChallenge.hasEmail && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      void handleRequestAdminOtp(otpChallenge.channel === 'phone' ? 'email' : 'phone')
                    }
                    className="text-[#F2EFE9]/75 hover:text-[#F2EFE9] underline cursor-pointer disabled:opacity-50"
                  >
                    {otpChallenge.channel === 'phone'
                      ? t('auth.switchChannelToEmail', 'Verify via Email instead')
                      : t('auth.switchChannelToPhone', 'Verify via Mobile SMS instead')}
                  </button>
                )}
              </div>

              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="• • • • • •"
                className="w-full px-3.5 py-3 bg-[#0E1015] border border-[#F2EFE9]/15 rounded-md text-lg font-mono tracking-[0.4em] text-center text-[#F2EFE9] focus:outline-none focus:border-[#D4A853]"
              />

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOtpChallenge(null);
                    setOtpCode('');
                    setError('');
                    setInfo('');
                  }}
                  className="px-4 py-2.5 rounded-md border border-[#F2EFE9]/20 text-xs text-[#F2EFE9]/80 hover:border-[#D4A853] cursor-pointer"
                >
                  {t('auth.backToCredentials')}
                </button>
                <button
                  type="submit"
                  disabled={submitting || otpCode.length < 4}
                  className="flex-1 py-2.5 bg-[#D4A853] hover:bg-[#E1BA6D] text-[#0E1015] text-xs font-semibold rounded-md cursor-pointer disabled:opacity-50"
                >
                  {submitting ? t('adminAuth.signingIn') : t('auth.verifyOtpBtn')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
