import type { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { AiProviderClient } from '../src/services/aiProvider.service.js';
import { ChatService } from '../src/services/chat.service.js';
import { ChatModerationService } from '../src/services/chatModeration.service.js';
import { RollingWindowRateLimiter } from '../src/utils/chatRateLimiter.js';
import { signAuthToken } from '../src/utils/jwt.js';

describe('Fan Chat, Rate Limiting & AI Moderation (M5)', () => {
  const fan1Token = signAuthToken({
    id: 'fan-1',
    email: 'fan1@example.com',
    name: 'Fan One',
    role: 'FAN',
    createdAt: new Date(),
  });
  const fan2Token = signAuthToken({
    id: 'fan-2',
    email: 'fan2@example.com',
    name: 'Fan Two',
    role: 'FAN',
    createdAt: new Date(),
  });

  let createdMessages: Array<{ id: string; userId: string; text: string }>;
  let broadcastSpy: ReturnType<typeof vi.fn>;
  let mockDb: PrismaClient;
  let nowMs: number;
  let rateLimiter: RollingWindowRateLimiter;

  beforeEach(() => {
    createdMessages = [];
    broadcastSpy = vi.fn();
    nowMs = 1_000_000;
    rateLimiter = new RollingWindowRateLimiter(5, 10_000, () => nowMs);

    mockDb = {
      match: {
        findUnique: vi.fn().mockResolvedValue({ id: 'demo' }),
      },
      chatMessage: {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockImplementation(async ({ data }) => {
          const row = {
            id: `msg-${createdMessages.length + 1}`,
            matchId: data.matchId,
            userId: data.userId,
            text: data.text,
            createdAt: new Date(nowMs),
            user: { name: data.userId === 'fan-1' ? 'Fan One' : 'Fan Two' },
          };
          createdMessages.push(row);
          return row;
        }),
      },
    } as unknown as PrismaClient;
  });

  function buildApp(aiClient: AiProviderClient) {
    const moderation = new ChatModerationService(aiClient);
    const chatService = new ChatService(mockDb, moderation, broadcastSpy);
    return createApp({ chatService, chatRateLimiter: rateLimiter });
  }

  const unconfiguredAi: AiProviderClient = {
    isConfigured: false,
    providerName: 'none',
    generateText: vi.fn(),
  };

  it('requires authentication and validates message text', async () => {
    const app = buildApp(unconfiguredAi);

    const noAuth = await request(app)
      .post('/api/matches/demo/chat')
      .send({ text: 'Hello!' });
    expect(noAuth.status).toBe(401);

    const empty = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ text: '   \u0007  ' });
    expect(empty.status).toBe(400);

    const tooLong = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ text: 'a'.repeat(301) });
    expect(tooLong.status).toBe(400);
  });

  it('persists and broadcasts safe messages including cricket slang', async () => {
    const app = buildApp(unconfiguredAi);

    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ text: 'India is going to kill the chase! Smash that ball!' });

    expect(res.status).toBe(201);
    expect(res.body.message).toMatchObject({
      matchId: 'demo',
      userName: 'Fan One',
      text: 'India is going to kill the chase! Smash that ball!',
    });
    expect(createdMessages).toHaveLength(1);
    expect(broadcastSpy).toHaveBeenCalledTimes(1);
  });

  it('enforces rolling 5 messages per 10s rate limit per user and returns 429', async () => {
    const app = buildApp(unconfiguredAi);

    for (let i = 1; i <= 5; i += 1) {
      const res = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fan1Token}`)
        .send({ text: `Cheer ${i}` });
      expect(res.status).toBe(201);
      nowMs += 1000; // t = 0, 1, 2, 3, 4s
    }

    // 6th message within rolling 10s window -> 429
    const blocked = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ text: 'Cheer 6' });
    expect(blocked.status).toBe(429);
    expect(blocked.headers).toHaveProperty('retry-after');
    expect(broadcastSpy).toHaveBeenCalledTimes(5);

    // Different user is NOT blocked
    const otherUser = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ text: 'Go Australia!' });
    expect(otherUser.status).toBe(201);

    // Advance past first message's 10s window -> fan1 can send again!
    nowMs += 6000;
    const allowedAgain = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ text: 'Back after cooldown!' });
    expect(allowedAgain.status).toBe(201);
  });

  it('blocks abusive or threatening messages with 422 and never persists or broadcasts them', async () => {
    const app = buildApp(unconfiguredAi);

    const abusive = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ text: 'I will kill you after this match' });

    expect(abusive.status).toBe(422);
    expect(createdMessages).toHaveLength(0);
    expect(broadcastSpy).not.toHaveBeenCalled();
  });

  it('uses AI moderation when configured and blocks flagged messages with 422', async () => {
    const aiFlaggingClient: AiProviderClient = {
      isConfigured: true,
      providerName: 'gemini',
      generateText: vi.fn().mockResolvedValue('{"allowed": false, "reason": "Harassment detected."}'),
    };
    const app = buildApp(aiFlaggingClient);

    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ text: 'Some subtle coded harassment' });

    expect(res.status).toBe(422);
    expect(res.body.error).toBe('Harassment detected.');
    expect(createdMessages).toHaveLength(0);
    expect(broadcastSpy).not.toHaveBeenCalled();
  });

  it('fails closed (503) when AI moderation throws or returns invalid JSON', async () => {
    const failingAi: AiProviderClient = {
      isConfigured: true,
      providerName: 'groq',
      generateText: vi.fn().mockRejectedValue(new Error('Provider timeout')),
    };
    const app = buildApp(failingAi);

    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ text: 'Great match everyone!' });

    expect(res.status).toBe(503);
    expect(createdMessages).toHaveLength(0);
    expect(broadcastSpy).not.toHaveBeenCalled();
  });
});
