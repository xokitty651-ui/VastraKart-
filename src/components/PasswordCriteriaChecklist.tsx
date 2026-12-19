import React from 'react';
import { Check, Circle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { evaluatePassword, PASSWORD_RULE_KEYS } from '../utils/passwordPolicy';

interface PasswordCriteriaChecklistProps {
  password: string;
  surface?: 'light' | 'dark';
  compact?: boolean;
}

export function PasswordCriteriaChecklist({
  password,
  surface = 'light',
  compact = false,
}: PasswordCriteriaChecklistProps) {
  const { t } = useTranslation();
  const ev = evaluatePassword(password);
  const hasInput = password.length > 0;

  const isDark = surface === 'dark';

  const containerCls = isDark
    ? 'rounded-lg bg-[#0E1015] border border-[#F2EFE9]/15 p-3 space-y-2'
    : 'rounded-lg bg-[var(--vk-bg)] border border-[var(--vk-border)] p-3 space-y-2';

  const strengthColor =
    ev.score <= 2
      ? 'bg-red-500'
      : ev.score <= 4
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  return (
    <div className={containerCls} aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <p className={`text-[11px] font-semibold ${isDark ? 'text-[#F2EFE9]/85' : 'text-[var(--vk-ink)]'}`}>
          {t('auth.pwdRulesTitle', 'Password Security Criteria')}
        </p>
        {hasInput && (
          <span
            className={`text-[10px] font-mono tabular-nums font-semibold ${
              ev.isValid
                ? 'text-emerald-600 dark:text-emerald-400'
                : isDark
                ? 'text-[#D4A853]'
                : 'text-[var(--vk-gold)]'
            }`}
          >
            {ev.score}/5
          </span>
        )}
      </div>

      {/* Strength meter */}
      <div className="grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5].map((idx) => (
          <span
            key={idx}
            className={`h-1 rounded-full transition-colors ${
              hasInput && ev.score >= idx
                ? strengthColor
                : isDark
                ? 'bg-[#F2EFE9]/12'
                : 'bg-[var(--vk-border)]'
            }`}
          />
        ))}
      </div>

      <ul className={`grid ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'} gap-1.5 pt-0.5`}>
        {PASSWORD_RULE_KEYS.map((rule) => {
          const passed = ev[rule.key];
          return (
            <li
              key={rule.key}
              className={`flex items-center gap-1.5 text-[11px] transition-colors ${
                passed
                  ? isDark
                    ? 'text-emerald-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                  : hasInput
                  ? isDark
                    ? 'text-[#F2EFE9]/65'
                    : 'text-[var(--vk-muted)]'
                  : isDark
                  ? 'text-[#F2EFE9]/55'
                  : 'text-[var(--vk-muted)]'
              }`}
            >
              {passed ? (
                <Check className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
              ) : (
                <Circle className="w-3 h-3 shrink-0 opacity-45" />
              )}
              <span>{t(rule.i18nKey)}</span>
            </li>
          );
        })}
      </ul>

      {hasInput && !ev.noEdgeSpaces && (
        <p className="text-[11px] text-red-600 dark:text-red-400">
          {t('auth.pwdNoEdgeSpaces', 'Password cannot start or end with spaces.')}
        </p>
      )}
    </div>
  );
}
