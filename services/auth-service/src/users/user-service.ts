import type { RegisterUserRequest, UserResponse } from '@platform/contracts';
import type { User } from '@platform/db';
import { NotFoundError } from '@platform/errors';

import { hashPassword } from '../crypto/password.js';
import type { UserRepository } from './user-repository.js';

interface AdminSeed {
  readonly email: string;
  readonly password: string;
  readonly name: string;
}

function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

class UserService {
  public constructor(private readonly users: UserRepository) {}

  public async register(input: RegisterUserRequest): Promise<UserResponse> {
    const user = await this.users.create({
      email: input.email,
      name: input.name,
      passwordHash: await hashPassword(input.password),
      role: 'user',
    });

    return toUserResponse(user);
  }

  public async getById(id: string): Promise<UserResponse> {
    const user = await this.users.findById(id);

    if (!user) {
      throw new NotFoundError({ message: 'User not found' });
    }

    return toUserResponse(user);
  }

  public async ensureAdmin(seed: AdminSeed): Promise<void> {
    const email = seed.email.trim().toLowerCase();
    const existing = await this.users.findByEmail(email);

    if (!existing) {
      await this.users.create({
        email,
        name: seed.name,
        passwordHash: await hashPassword(seed.password),
        role: 'admin',
      });

      return;
    }

    if (existing.role !== 'admin') {
      await this.users.setRole(existing.id, 'admin');
    }
  }
}

export { toUserResponse, UserService };

export type { AdminSeed };
