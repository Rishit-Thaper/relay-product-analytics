export const ACCESS_TOKEN_SECONDS = 15 * 60;
export const REFRESH_SESSION_SECONDS = 7 * 24 * 60 * 60;
export const ROTATION_RACE_SECONDS = 10;

export function jwtOptions() {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_ACCESS_SECRET must be at least 32 bytes');
  }

  return {
    secret,
    signOptions: { algorithm: 'HS256' as const, issuer: 'relay', audience: 'relay-api' },
    verifyOptions: { algorithms: ['HS256' as const], issuer: 'relay', audience: 'relay-api' },
  };
}
