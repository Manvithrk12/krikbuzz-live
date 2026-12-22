import type { PrismaClient } from '@prisma/client';
import type { PublicUser, StoredUser, UserRole } from '../types/auth.js';

export interface CreateUserData {
  email: string;
  name: string;
  passwordHash: string;
  role: UserRole;
}

export interface UserRepository {
  findByEmail(email: string): Promise<StoredUser | null>;
  findPublicById(id: string): Promise<PublicUser | null>;
  create(data: CreateUserData): Promise<PublicUser>;
}

const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  createdAt: true,
} as const;

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly db: PrismaClient) {}

  async findByEmail(email: string): Promise<StoredUser | null> {
    return this.db.user.findUnique({
      where: { email },
      select: {
        ...publicUserSelect,
        passwordHash: true,
      },
    });
  }

  async findPublicById(id: string): Promise<PublicUser | null> {
    return this.db.user.findUnique({
      where: { id },
      select: publicUserSelect,
    });
  }

  async create(data: CreateUserData): Promise<PublicUser> {
    return this.db.user.create({
      data,
      select: publicUserSelect,
    });
  }
}
