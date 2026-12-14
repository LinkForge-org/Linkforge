interface AuthErrorLike {
  code?: string;
  message?: string;
}

const MESSAGES: Record<string, string> = {
  USER_ALREADY_EXISTS: 'An account with this email already exists. Sign in instead.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    'An account with this email already exists. Sign in instead.',
  INVALID_EMAIL_OR_PASSWORD: 'The email or password is incorrect.',
  EMAIL_NOT_VERIFIED: 'Verify your email before signing in.',
  PASSWORD_TOO_SHORT: 'Use at least 10 characters for your password.',
  PASSWORD_TOO_LONG: 'Use 128 characters or fewer for your password.',
  INVALID_TOKEN: 'This link is invalid or has expired. Request a new one.',
  SESSION_EXPIRED: 'Your session expired. Sign in again.',
  TOO_MANY_REQUESTS: 'Too many attempts. Wait a moment and try again.',
};

export function authErrorMessage(
  error: AuthErrorLike | null | undefined,
  fallback = 'Something went wrong. Try again.',
): string {
  if (!error) {
    return fallback;
  }

  const message = error.code ? MESSAGES[error.code] : undefined;

  if (message) {
    return message;
  }

  if (error.message && error.message !== 'Invalid email or password') {
    return error.message;
  }

  return fallback;
}
