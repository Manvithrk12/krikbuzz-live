import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import type { UserRepository } from '../repositories/user.repository.js';
import type { AuthResponse, PublicUser } from '../types/auth.js';
import type { LoginInput, SignupInput } from '../utils/auth.validators.js';
import { HttpError } from '../utils/errors.js';
import { signAuthToken } from '../utils/jwt.js';

// Constant dummy hash used to equalize login latency when an email does not exist,
// mitigating timing-based user enumeration.
const DUMMY_PASSWORD_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8uP2rG.3B2f5e7Y9k1M3n5P7q9R1s2';

export class AuthService {
  constructor(private readonly userRepo: UserRepository) {}

  async signup(input: SignupInput): Promise<AuthResponse> {
    const existing = await this.userRepo.findByEmail(input.email);
    if (existing) {
      throw new HttpError(409, 'An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);

    let user: PublicUser;
    try {
      // Signup ALWAYS creates a FAN account; any caller-supplied role is ignored.
      user = await this.userRepo.create({
        email: input.email,
        name: input.name,
        passwordHash,
        role: 'FAN',
      });
    } catch (error) {
      // Guard against concurrent signups hitting the database unique constraint (Prisma P2002).
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 'P2002'
      ) {
        throw new HttpError(409, 'An account with this email already exists.');
      }
      throw error;
    }

    const token = signAuthToken(user);
    return { token, user };
  }

  async login(input: LoginInput): Promise<AuthResponse> {
    const storedUser = await this.userRepo.findByEmail(input.email);
    if (!storedUser) {
      await bcrypt.compare(input.password, DUMMY_PASSWORD_HASH);
      throw new HttpError(401, 'Invalid email or password.');
    }

    const isPasswordValid = await bcrypt.compare(input.password, storedUser.passwordHash);
    if (!isPasswordValid) {
      throw new HttpError(401, 'Invalid email or password.');
    }

    const user: PublicUser = {
      id: storedUser.id,
      email: storedUser.email,
      name: storedUser.name,
      role: storedUser.role,
      createdAt: storedUser.createdAt,
    };

    const token = signAuthToken(user);
    return { token, user };
  }

  async getCurrentUser(userId: string): Promise<PublicUser> {
    const user = await this.userRepo.findPublicById(userId);
    if (!user) {
      throw new HttpError(401, 'User account not found.');
    }
    return user;
  }
}
