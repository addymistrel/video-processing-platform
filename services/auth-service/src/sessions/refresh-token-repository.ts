import type { Database, NewRefreshToken, RefreshToken } from '@platform/db';
import { refreshTokens } from '@platform/db';
import { and, eq, isNull } from 'drizzle-orm';

interface RefreshTokenRepository {
  readonly create: (token: NewRefreshToken) => Promise<RefreshToken>;
  readonly findByHash: (tokenHash: string) => Promise<RefreshToken | null>;
  readonly rotate: (currentId: string, next: NewRefreshToken) => Promise<RefreshToken | null>;
  readonly revoke: (id: string) => Promise<void>;
  readonly revokeAllForUser: (userId: string) => Promise<void>;
}

class DrizzleRefreshTokenRepository implements RefreshTokenRepository {
  public constructor(private readonly db: Database) {}

  public async create(token: NewRefreshToken): Promise<RefreshToken> {
    const [created] = await this.db.insert(refreshTokens).values(token).returning();

    if (!created) {
      throw new Error('Refresh token insert returned no row');
    }

    return created;
  }

  public async findByHash(tokenHash: string): Promise<RefreshToken | null> {
    const [token] = await this.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    return token ?? null;
  }

  public rotate(currentId: string, next: NewRefreshToken): Promise<RefreshToken | null> {
    return this.db.transaction(async (tx) => {
      const revoked = await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.id, currentId), isNull(refreshTokens.revokedAt)))
        .returning({ id: refreshTokens.id });

      if (revoked.length === 0) {
        return null;
      }

      const [created] = await tx.insert(refreshTokens).values(next).returning();

      return created ?? null;
    });
  }

  public async revoke(id: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.id, id), isNull(refreshTokens.revokedAt)));
  }

  public async revokeAllForUser(userId: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }
}

export { DrizzleRefreshTokenRepository };

export type { RefreshTokenRepository };
