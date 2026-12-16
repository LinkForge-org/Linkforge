import { describe, expect, it } from '@jest/globals';
import { validateEnv } from './env';

const baseEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://linkforge:dev_password@localhost:5432/linkforge',
  REDIS_URL: 'redis://localhost:6379',
  BETTER_AUTH_URL: 'http://localhost:4000',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
};

const resendEnv = {
  EMAIL_PROVIDER: 'resend',
  RESEND_API_KEY: 're_test_key_1234567890',
  EMAIL_FROM: 'LinkForge <no-reply@example.com>',
};

describe('validateEnv email configuration', () => {
  it('defaults to development log mode when email settings are omitted', () => {
    const env = validateEnv(baseEnv);

    expect(env.EMAIL_PROVIDER).toBe('log');
    expect(env.EMAIL_DELIVERY_TIMEOUT_MS).toBe(10000);
    expect(env.RESEND_API_KEY).toBeUndefined();
    expect(env.EMAIL_FROM).toBeUndefined();
  });

  it('accepts Resend configuration in non-production environments', () => {
    const env = validateEnv({
      ...baseEnv,
      ...resendEnv,
      EMAIL_REPLY_TO: 'support@example.com',
      EMAIL_DELIVERY_TIMEOUT_MS: '15000',
    });

    expect(env).toMatchObject({
      EMAIL_PROVIDER: 'resend',
      RESEND_API_KEY: resendEnv.RESEND_API_KEY,
      EMAIL_FROM: resendEnv.EMAIL_FROM,
      EMAIL_REPLY_TO: 'support@example.com',
      EMAIL_DELIVERY_TIMEOUT_MS: 15000,
    });
  });

  it('requires EMAIL_PROVIDER=resend in production', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        NODE_ENV: 'production',
      }),
    ).toThrow(/EMAIL_PROVIDER: must be resend when NODE_ENV is production/);
  });

  it('requires Resend credentials and sender when Resend is selected', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        EMAIL_PROVIDER: 'resend',
      }),
    ).toThrow(/RESEND_API_KEY: is required when EMAIL_PROVIDER is resend/);

    expect(() =>
      validateEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        EMAIL_PROVIDER: 'resend',
      }),
    ).toThrow(/EMAIL_FROM: is required when EMAIL_PROVIDER is resend/);
  });

  it('accepts production Resend configuration', () => {
    const env = validateEnv({
      ...baseEnv,
      ...resendEnv,
      NODE_ENV: 'production',
      EMAIL_REPLY_TO: 'support@example.com',
    });

    expect(env.NODE_ENV).toBe('production');
    expect(env.EMAIL_PROVIDER).toBe('resend');
  });

  it.each([
    'LinkForge',
    '<no-reply@example.com>',
    'LinkForge <not-an-email>',
    'LinkForge\n<no-reply@example.com>',
    'LinkForge <no-reply@example.com> extra',
  ])('rejects invalid EMAIL_FROM value %s', (value) => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        ...resendEnv,
        EMAIL_FROM: value,
      }),
    ).toThrow(/EMAIL_FROM/);
  });

  it.each([
    'no-reply@example.com',
    'LinkForge <no-reply@example.com>',
    'Support Team <support@example.com>',
  ])('accepts valid EMAIL_FROM value %s', (value) => {
    const env = validateEnv({
      ...baseEnv,
      ...resendEnv,
      EMAIL_FROM: value,
    });

    expect(env.EMAIL_FROM).toBe(value);
  });

  it('rejects an invalid EMAIL_REPLY_TO value', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        ...resendEnv,
        EMAIL_REPLY_TO: 'not-an-email',
      }),
    ).toThrow(/EMAIL_REPLY_TO/);
  });

  it('bounds EMAIL_DELIVERY_TIMEOUT_MS', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        ...resendEnv,
        EMAIL_DELIVERY_TIMEOUT_MS: '500',
      }),
    ).toThrow(/EMAIL_DELIVERY_TIMEOUT_MS/);
  });
});
