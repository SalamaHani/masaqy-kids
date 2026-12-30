import { JWT_ALG, JWT_AUDIENCE, JWT_ISSUER, type AccessTokenClaims } from '@masaqy/contracts';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

/**
 * Verifies access tokens with the identity service's public keys (JWKS).
 * Keys are fetched once and cached; an unknown key id triggers a refetch (key rotation).
 */
export class TokenVerifier {
  private readonly keys: JWTVerifyGetKey;

  constructor(identityUrl: string) {
    this.keys = createRemoteJWKSet(new URL('/.well-known/jwks.json', identityUrl), {
      cacheMaxAge: 10 * 60_000,
      cooldownDuration: 30_000,
    });
  }

  async verify(token: string): Promise<AccessTokenClaims> {
    const { payload } = await jwtVerify(token, this.keys, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: [JWT_ALG],
      typ: 'at+jwt',
    });
    return payload as unknown as AccessTokenClaims;
  }
}
