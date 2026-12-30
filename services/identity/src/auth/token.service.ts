import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { JWT_ALG, JWT_AUDIENCE, JWT_ISSUER, type AccessTokenClaims } from '@masaqy/contracts';
import {
  calculateJwkThumbprint,
  exportJWK,
  importPKCS8,
  importSPKI,
  jwtVerify,
  SignJWT,
  type JWK,
  type KeyLike,
} from 'jose';
import { IDENTITY_CONFIG, type IdentityConfig } from '../config';

/** Signs and verifies access tokens (Ed25519). Publishes the public key as a JWKS. */
@Injectable()
export class TokenService implements OnModuleInit {
  private privateKey!: KeyLike;
  private publicKey!: KeyLike;
  private jwk!: JWK & { kid: string };

  constructor(@Inject(IDENTITY_CONFIG) private readonly config: IdentityConfig) {}

  async onModuleInit(): Promise<void> {
    this.privateKey = await importPKCS8(this.config.JWT_PRIVATE_KEY, JWT_ALG);
    this.publicKey = await importSPKI(this.config.JWT_PUBLIC_KEY, JWT_ALG);
    const jwk = await exportJWK(this.publicKey);
    const kid = await calculateJwkThumbprint(jwk);
    this.jwk = { ...jwk, kid, alg: JWT_ALG, use: 'sig' };
  }

  get accessTtlSeconds(): number {
    return this.config.ACCESS_TOKEN_TTL_SECONDS;
  }

  signAccessToken(claims: AccessTokenClaims): Promise<string> {
    const { sub, ...rest } = claims;
    return new SignJWT({ ...rest })
      .setProtectedHeader({ alg: JWT_ALG, kid: this.jwk.kid, typ: 'at+jwt' })
      .setSubject(sub)
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${this.config.ACCESS_TOKEN_TTL_SECONDS}s`)
      .sign(this.privateKey);
  }

  /** A child-scoped token: no permissions, only the CHILD role, and the owning parent id. */
  signChildAccessToken(
    child: { id: string; parentId: string },
    sessionId: string,
  ): Promise<string> {
    return this.signAccessToken({
      sub: child.id,
      roles: ['CHILD'],
      perms: [],
      sid: sessionId,
      scope: 'child',
      pid: child.parentId,
    });
  }

  /** Throws if the token is invalid, expired, or not ours. */
  async verifyAccessToken(token: string): Promise<AccessTokenClaims> {
    const { payload } = await jwtVerify(token, this.publicKey, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: [JWT_ALG],
      typ: 'at+jwt',
    });
    return payload as unknown as AccessTokenClaims;
  }

  jwks(): { keys: JWK[] } {
    return { keys: [this.jwk] };
  }
}
