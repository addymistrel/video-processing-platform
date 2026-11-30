import type { UserRole } from '@platform/contracts';
import type { Database, NewUser, User } from '@platform/db';
import { users } from '@platform/db';
import { ConflictError } from '@platform/errors';
import { eq } from 'drizzle-orm';

interface UserRepository {
  readonly findByEmail: (email: string) => Promise<User | null>;
  readonly findById: (id: string) => Promise<User | null>;
  readonly create: (user: NewUser) => Promise<User>;
  readonly setRole: (id: string, role: UserRole) => Promise<void>;
}

const UNIQUE_VIOLATION = '23505';

function hasCode(value: unknown): value is { readonly code: string } {
  return typeof value === 'object' && value !== null && 'code' in value;
}

function isUniqueViolation(error: unknown): boolean {
  if (hasCode(error) && error.code === UNIQUE_VIOLATION) {
    return true;
  }

  const cause = error instanceof Error ? error.cause : undefined;

  return hasCode(cause) && cause.code === UNIQUE_VIOLATION;
}

class DrizzleUserRepository implements UserRepository {
  public constructor(private readonly db: Database) {}

  public async findByEmail(email: string): Promise<User | null> {
    const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);

    return user ?? null;
  }

  public async findById(id: string): Promise<User | null> {
    const [user] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);

    return user ?? null;
  }

  public async create(user: NewUser): Promise<User> {
    try {
      const [created] = await this.db.insert(users).values(user).returning();

      if (!created) {
        throw new Error('User insert returned no row');
      }

      return created;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictError({ message: 'Email is already registered', cause: error });
      }

      throw error;
    }
  }

  public async setRole(id: string, role: UserRole): Promise<void> {
    await this.db.update(users).set({ role }).where(eq(users.id, id));
  }
}

export { DrizzleUserRepository };

export type { UserRepository };
