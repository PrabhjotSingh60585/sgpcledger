export interface PasswordPolicyResult {
  isValid: boolean;
  score: number; // 0 to 100
  strengthLabel: 'Very Weak' | 'Weak' | 'Moderate' | 'Strong' | 'Institutional Grade';
  strengthColor: string;
  errors: string[];
  criteria: {
    hasMinLength: boolean;
    hasUppercase: boolean;
    hasLowercase: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
}

export const MIN_PASSWORD_LENGTH = 12;

/**
 * Validates a password against the SGPC Institutional Security Policy:
 * - Minimum 12 characters
 * - At least 1 uppercase letter (A-Z)
 * - At least 1 lowercase letter (a-z)
 * - At least 1 numeric digit (0-9)
 * - At least 1 special symbol (!@#$%^&*...)
 */
export function validatePasswordPolicy(password: string = ''): PasswordPolicyResult {
  const pwd = password || '';

  const hasMinLength = pwd.length >= MIN_PASSWORD_LENGTH;
  const hasUppercase = /[A-Z]/.test(pwd);
  const hasLowercase = /[a-z]/.test(pwd);
  const hasNumber = /[0-9]/.test(pwd);
  const hasSymbol = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~` ]/.test(pwd);

  const errors: string[] = [];
  if (!hasMinLength) {
    errors.push(`Must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }
  if (!hasUppercase) {
    errors.push('Must contain at least one uppercase letter (A-Z)');
  }
  if (!hasLowercase) {
    errors.push('Must contain at least one lowercase letter (a-z)');
  }
  if (!hasNumber) {
    errors.push('Must contain at least one number (0-9)');
  }
  if (!hasSymbol) {
    errors.push('Must contain at least one special symbol (!@#$%^&*...)');
  }

  // Calculate score
  let passedCount = 0;
  if (hasMinLength) passedCount += 2;
  if (hasUppercase) passedCount += 1;
  if (hasLowercase) passedCount += 1;
  if (hasNumber) passedCount += 1;
  if (hasSymbol) passedCount += 1;

  // Max points = 6
  const score = Math.round((passedCount / 6) * 100);

  let strengthLabel: PasswordPolicyResult['strengthLabel'] = 'Very Weak';
  let strengthColor = 'bg-rose-500';

  if (score >= 100) {
    strengthLabel = 'Institutional Grade';
    strengthColor = 'bg-emerald-500';
  } else if (score >= 80) {
    strengthLabel = 'Strong';
    strengthColor = 'bg-teal-500';
  } else if (score >= 50) {
    strengthLabel = 'Moderate';
    strengthColor = 'bg-amber-500';
  } else if (score >= 30) {
    strengthLabel = 'Weak';
    strengthColor = 'bg-orange-500';
  }

  const isValid = hasMinLength && hasUppercase && hasLowercase && hasNumber && hasSymbol;

  return {
    isValid,
    score,
    strengthLabel,
    strengthColor,
    errors,
    criteria: {
      hasMinLength,
      hasUppercase,
      hasLowercase,
      hasNumber,
      hasSymbol,
    },
  };
}
