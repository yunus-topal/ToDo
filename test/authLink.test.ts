import { expect, it } from 'vitest';

import { readAuthLink } from '../src/domain/authLink';

it('reads the link from a confirmation email', () => {
  expect(readAuthLink('todo://account?code=ab-12')).toEqual({ code: 'ab-12' });
  expect(readAuthLink('todo:///account?code=ab-12')).toEqual({ code: 'ab-12' });
  expect(
    readAuthLink('todo://account#error=access_denied&error_code=otp_expired&error_description=x'),
  ).toEqual({ error: 'otp_expired' });
  expect(readAuthLink('todo://account?error=server_error#error=server_error')).toEqual({
    error: 'server_error',
  });
});

it('ignores other links', () => {
  expect(readAuthLink('todo://account')).toBeNull();
  expect(readAuthLink('todo://?log=1&code=2')).toBeNull();
  expect(readAuthLink('https://example.com/account?code=1')).toBeNull();
});
