export interface PasswordEvaluation {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  noEdgeSpaces: boolean;
  score: number;
  isValid: boolean;
}

export const PASSWORD_RULE_KEYS = [
  { key: 'minLength', i18nKey: 'auth.pwdRuleLength' },
  { key: 'hasUpper', i18nKey: 'auth.pwdRuleUpper' },
  { key: 'hasLower', i18nKey: 'auth.pwdRuleLower' },
  { key: 'hasNumber', i18nKey: 'auth.pwdRuleNumber' },
  { key: 'hasSpecial', i18nKey: 'auth.pwdRuleSpecial' },
] as const;

export function evaluatePassword(password: string): PasswordEvaluation {
  const pw = typeof password === 'string' ? password : '';
  const minLength = pw.length >= 8;
  const hasUpper = /[A-Z]/.test(pw);
  const hasLower = /[a-z]/.test(pw);
  const hasNumber = /[0-9]/.test(pw);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(pw);
  const noEdgeSpaces = pw.length > 0 && pw === pw.trim();

  const rules = [minLength, hasUpper, hasLower, hasNumber, hasSpecial];
  const score = rules.filter(Boolean).length;
  const isValid = rules.every(Boolean) && noEdgeSpaces;

  return {
    minLength,
    hasUpper,
    hasLower,
    hasNumber,
    hasSpecial,
    noEdgeSpaces,
    score,
    isValid,
  };
}

export function getPasswordValidationError(password: string): string | null {
  const ev = evaluatePassword(password);
  if (ev.isValid) return null;
  if (!ev.noEdgeSpaces) {
    return 'Password cannot start or end with spaces.';
  }
  return 'Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.';
}

export function isValidEmailFormat(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val.trim().toLowerCase());
}

export function normalizeIndianPhone(raw: string): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) {
    return `+91${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  if (cleaned.startsWith('+') && digits.length >= 8 && digits.length <= 15) {
    return `+${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return `+91${digits.slice(-10)}`;
  }
  return '';
}

export function getPhoneLookupCandidates(raw: string): string[] {
  const trimmed = String(raw || '').trim();
  const normalized = normalizeIndianPhone(trimmed);
  const digits = trimmed.replace(/\D/g, '');
  const set = new Set<string>();
  if (trimmed) set.add(trimmed);
  if (normalized) {
    set.add(normalized);
    const bare = normalized.replace(/^\+/, '');
    set.add(bare);
    if (bare.startsWith('91') && bare.length === 12) {
      const local10 = bare.slice(2);
      set.add(local10);
      set.add(`+91 ${local10.slice(0, 5)} ${local10.slice(5)}`);
      set.add(`+91-${local10}`);
      set.add(`0${local10}`);
    }
  }
  if (digits.length >= 10) {
    const last10 = digits.slice(-10);
    set.add(last10);
    set.add(`+91${last10}`);
    set.add(`91${last10}`);
  }
  return Array.from(set);
}

export function detectIdentifierType(raw: string): 'email' | 'phone' | 'invalid' {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return 'invalid';
  if (trimmed.includes('@')) {
    return isValidEmailFormat(trimmed) ? 'email' : 'invalid';
  }
  const phone = normalizeIndianPhone(trimmed);
  return phone ? 'phone' : 'invalid';
}

export function maskContactTarget(channel: 'email' | 'phone', target: string): string {
  if (channel === 'email') {
    const [userPart, domain] = target.split('@');
    if (!domain) return target;
    const head = userPart.slice(0, Math.min(2, userPart.length));
    return `${head}${'•'.repeat(Math.max(2, userPart.length - 2))}@${domain}`;
  }
  const digits = target.replace(/\D/g, '');
  if (digits.length >= 6) {
    return `+${digits.slice(0, Math.max(2, digits.length - 6))}••••${digits.slice(-4)}`;
  }
  return target;
}
