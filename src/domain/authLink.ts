export type AuthLink = { code: string } | { error: string };

/**
 * Reads the link that Supabase opens after an email was confirmed: `todo://account?code=…`, or with
 * an `error_code` after a ? or #. Returns null for any other link.
 */
export function readAuthLink(url: string): AuthLink | null {
  const match = /^todo:\/\/\/?account\/?(?:\?([^#]*))?(?:#(.*))?$/.exec(url);
  if (!match) return null;
  const params = new URLSearchParams(`${match[1] ?? ''}&${match[2] ?? ''}`);
  const error = params.get('error_code') ?? params.get('error');
  if (error) return { error };
  const code = params.get('code');
  return code ? { code } : null;
}
