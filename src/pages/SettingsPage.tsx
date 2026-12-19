import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Lock, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LanguageThemeSettingsPanel } from '../components/PreferenceControls';
import { PasswordCriteriaChecklist } from '../components/PasswordCriteriaChecklist';
import { evaluatePassword, getPasswordValidationError } from '../utils/passwordPolicy';
import { PWAInstallButton } from '../components/PWAInstallUI';
import { useAuth } from '../context/AuthContext';

export function SettingsPage() {
  const { t } = useTranslation();
  const { user, apiFetch, pushToast } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');

  const backTarget =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'tailor'
      ? '/tailor-dashboard'
      : user?.role === 'customer'
      ? '/dashboard'
      : '/';

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError('');
    setPwdSuccess('');

    const validationErr = getPasswordValidationError(newPassword);
    if (validationErr || !evaluatePassword(newPassword).isValid) {
      setPwdError(validationErr || t('auth.pwdRulesTitle'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError(t('auth.pwdMismatch', 'Passwords do not match.'));
      return;
    }

    setSavingPwd(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      const msg = t('auth.passwordUpdated', 'Password updated successfully.');
      setPwdSuccess(msg);
      pushToast(t('common.saved'), msg, 'success');
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--vk-bg)] text-[var(--vk-ink)] py-12 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[var(--vk-border)]">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--vk-gold)] inline-flex items-center gap-1.5">
              <Settings className="w-3.5 h-3.5" /> {t('settings.eyebrow')}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[var(--vk-ink)]">
              {t('settings.title')}
            </h1>
            <p className="text-sm text-[var(--vk-muted)] max-w-2xl">
              {t('settings.subtitle')}
            </p>
          </div>

          <Link
            to={backTarget}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[var(--vk-border)] bg-[var(--vk-surface)] text-xs font-medium text-[var(--vk-ink)] hover:border-[var(--vk-primary)] transition-colors shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> {t('common.back')}
          </Link>
        </div>

        <div className="p-4 rounded-xl bg-[var(--vk-beige)] border border-[var(--vk-border)] flex items-center gap-2.5 text-xs text-[var(--vk-ink)]">
          <CheckCircle2 className="w-4 h-4 text-[var(--vk-emerald)] shrink-0" />
          <span>{t('settings.savedBanner')}</span>
        </div>

        <PWAInstallButton variant="card" />

        <LanguageThemeSettingsPanel showPreview />

        {user && (
          <form
            onSubmit={handleChangePassword}
            className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-6 sm:p-8 space-y-5 shadow-[var(--vk-shadow)]"
          >
            <div className="flex items-center gap-2 text-sm font-medium text-[var(--vk-ink)]">
              <Lock className="w-4 h-4 text-[var(--vk-gold)]" />
              <span>{t('auth.changePasswordTitle', 'Security & Password Update')}</span>
            </div>

            {pwdError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/60 text-xs text-red-800 dark:text-red-200">
                {pwdError}
              </div>
            )}
            {pwdSuccess && (
              <div className="p-3 rounded-lg bg-[var(--vk-beige)] border border-[var(--vk-gold)]/40 text-xs text-[var(--vk-ink)] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--vk-emerald)] shrink-0" />
                <span>{pwdSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">
                  {t('auth.currentPassword', 'Current Password')}
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">
                  {t('auth.newPassword', 'New Password')}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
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
                  className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
                />
              </div>
            </div>

            <PasswordCriteriaChecklist password={newPassword} compact />

            <button
              type="submit"
              disabled={savingPwd}
              className="px-6 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] cursor-pointer disabled:opacity-50"
            >
              {savingPwd ? t('common.saving') : t('common.save')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
