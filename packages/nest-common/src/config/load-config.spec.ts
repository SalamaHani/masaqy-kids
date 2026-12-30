import { z } from 'zod';
import { baseEnvSchema, ConfigError, loadConfig } from './load-config';

describe('loadConfig', () => {
  const schema = baseEnvSchema.extend({ DATABASE_URL: z.string().url() });

  it('returns typed, coerced values with defaults', () => {
    const cfg = loadConfig(schema, { PORT: '3001', DATABASE_URL: 'postgres://u:p@h:5432/db' });
    expect(cfg).toEqual({
      NODE_ENV: 'development',
      PORT: 3001,
      LOG_LEVEL: 'info',
      DATABASE_URL: 'postgres://u:p@h:5432/db',
    });
  });

  it('lists every invalid key', () => {
    expect.assertions(3);
    try {
      loadConfig(schema, { PORT: 'abc', DATABASE_URL: 'nope' });
    } catch (e) {
      expect(e).toBeInstanceOf(ConfigError);
      const issues = (e as ConfigError).issues.join('\n');
      expect(issues).toContain('PORT');
      expect(issues).toContain('DATABASE_URL');
    }
  });

  it('never puts the rejected value in the error message', () => {
    const secret = 'super-secret-password-value';
    expect(() =>
      loadConfig(baseEnvSchema.extend({ JWT_SECRET: z.string().min(64) }), {
        PORT: '1',
        JWT_SECRET: secret,
      }),
    ).toThrow(expect.objectContaining({ message: expect.not.stringContaining(secret) }));
  });
});
