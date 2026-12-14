/**
 * Read an error from an Amplify GraphQL call.
 * Amplify rejects with { errors: [{ message }] } for GraphQL errors, or an Error for network
 * problems. Backend messages start with a code ("CODE: text"), which is split off.
 * @returns {{ code: string|null, message: string }}
 */
export function readError(err) {
  const raw = err?.errors?.[0]?.message || err?.message || 'Something went wrong. Please try again.';
  const match = raw.match(/^([A-Z_]+):\s*([\s\S]*)$/);
  return match ? { code: match[1], message: match[2] } : { code: null, message: raw };
}
