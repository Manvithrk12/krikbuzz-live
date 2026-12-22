import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { authenticate, requireRole } from '../src/middleware/auth.middleware.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import type { CreateUserData, UserRepository } from '../src/repositories/user.repository.js';
import { AuthService } from '../src/services/auth.service.js';
import type { PublicUser, StoredUser } from '../src/types/auth.js';
import { signAuthToken } from '../src/utils/jwt.js';

class InMemoryUserRepository implements UserRepository {
  private users: StoredUser[] = [];
  private nextId = 1;

  seed(user: StoredUser): void {
    this.users.push(user);
  }

  async findByEmail(email: string): Promise<StoredUser | null> {
    return this.users.find((user) => user.email === email) ?? null;
  }

  async findPublicById(id: string): Promise<PublicUser | null> {
    const found = this.users.find((user) => user.id === id);
    if (!found) return null;
    const { passwordHash: _passwordHash, ...publicUser } = found;
    return publicUser;
  }

  async create(data: CreateUserData): Promise<PublicUser> {
    const existing = await this.findByEmail(data.email);
    if (existing) {
      const duplicateErr = new Error('Unique constraint failed') as Error & { code?: string };
      duplicateErr.code = 'P2002';
      throw duplicateErr;
    }

    const stored: StoredUser = {
      id: `user-${this.nextId++}`,
      email: data.email,
      name: data.name,
      passwordHash: data.passwordHash,
      role: data.role,
      createdAt: new Date('2026-12-22T04:00:00.000Z'),
    };
    this.users.push(stored);

    const { passwordHash: _passwordHash, ...publicUser } = stored;
    return publicUser;
  }
}

describe('Authentication & Authorization (M1)', () => {
  let repo: InMemoryUserRepository;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repo = new InMemoryUserRepository();
    const authService = new AuthService(repo);
    app = createApp({ authService });
  });

  it('signs up a new user as FAN, returns JWT, and never exposes passwordHash', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: 'Fan@Example.com',
      password: 'SecurePassword123',
      name: 'Cricket Fan',
      // Attempt privilege escalation — must be ignored
      role: 'ADMIN',
    });

    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toMatchObject({
      email: 'fan@example.com',
      name: 'Cricket Fan',
      role: 'FAN',
    });
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(res.body.user).not.toHaveProperty('password');

    const stored = await repo.findByEmail('fan@example.com');
    expect(stored).not.toBeNull();
    expect(stored?.passwordHash).not.toBe('SecurePassword123');
    expect(stored?.passwordHash.startsWith('$2')).toBe(true);
  });

  it('rejects duplicate email signup with 409', async () => {
    await request(app).post('/api/auth/signup').send({
      email: 'fan@example.com',
      password: 'SecurePassword123',
      name: 'First Fan',
    });

    const dup = await request(app).post('/api/auth/signup').send({
      email: 'fan@example.com',
      password: 'AnotherPassword123',
      name: 'Second Fan',
    });

    expect(dup.status).toBe(409);
    expect(dup.body).toHaveProperty('error');
  });

  it('validates signup payload and returns 400 on invalid fields', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: 'not-an-email',
      password: 'short',
      name: 'A',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details).toHaveProperty('email');
    expect(res.body.details).toHaveProperty('password');
    expect(res.body.details).toHaveProperty('name');
  });

  it('logs in with valid credentials and returns token + user without passwordHash', async () => {
    await request(app).post('/api/auth/signup').send({
      email: 'fan@example.com',
      password: 'SecurePassword123',
      name: 'Cricket Fan',
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'FAN@example.com',
      password: 'SecurePassword123',
    });

    expect(loginRes.status).toBe(200);
    expect(typeof loginRes.body.token).toBe('string');
    expect(loginRes.body.user).toMatchObject({
      email: 'fan@example.com',
      name: 'Cricket Fan',
      role: 'FAN',
    });
    expect(loginRes.body.user).not.toHaveProperty('passwordHash');
  });

  it('rejects wrong password or unknown email with generic 401', async () => {
    await request(app).post('/api/auth/signup').send({
      email: 'fan@example.com',
      password: 'SecurePassword123',
      name: 'Cricket Fan',
    });

    const wrongPass = await request(app).post('/api/auth/login').send({
      email: 'fan@example.com',
      password: 'WrongPassword123',
    });
    const unknownUser = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'SecurePassword123',
    });

    expect(wrongPass.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPass.body.error).toBe('Invalid email or password.');
    expect(unknownUser.body.error).toBe('Invalid email or password.');
  });

  it('protects GET /api/auth/me with Bearer JWT', async () => {
    const missingToken = await request(app).get('/api/auth/me');
    expect(missingToken.status).toBe(401);

    const invalidToken = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(invalidToken.status).toBe(401);

    const signupRes = await request(app).post('/api/auth/signup').send({
      email: 'fan@example.com',
      password: 'SecurePassword123',
      name: 'Cricket Fan',
    });

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${signupRes.body.token}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.user).toMatchObject({
      email: 'fan@example.com',
      name: 'Cricket Fan',
      role: 'FAN',
    });
    expect(meRes.body.user).not.toHaveProperty('passwordHash');
  });

  it('enforces server-side role authorization via requireRole middleware', async () => {
    const roleApp = express();
    roleApp.get('/admin-only', authenticate, requireRole('ADMIN'), (_req, res) => {
      res.status(200).json({ ok: true });
    });
    roleApp.use(errorHandler);

    const fanToken = signAuthToken({
      id: 'fan-1',
      email: 'fan@example.com',
      name: 'Fan User',
      role: 'FAN',
      createdAt: new Date(),
    });
    const adminToken = signAuthToken({
      id: 'admin-1',
      email: 'admin@krikbuzz.live',
      name: 'Admin User',
      role: 'ADMIN',
      createdAt: new Date(),
    });

    const noAuth = await request(roleApp).get('/admin-only');
    expect(noAuth.status).toBe(401);

    const fanAttempt = await request(roleApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanAttempt.status).toBe(403);

    const adminAttempt = await request(roleApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminAttempt.status).toBe(200);
    expect(adminAttempt.body).toEqual({ ok: true });
  });
});
