import type { PrismaClient } from '@prisma/client';
import { HttpError } from '../utils/errors.js';
import type { ChatModerationService } from './chatModeration.service.js';

export interface ChatMessageView {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export class ChatService {
  constructor(
    private readonly db: PrismaClient,
    private readonly moderationService: ChatModerationService,
    private readonly onMessageAccepted?: (message: ChatMessageView) => void,
  ) {}

  async listRecentMessages(matchId: string, limit = 50): Promise<ChatMessageView[]> {
    const match = await this.db.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });
    if (!match) {
      throw new HttpError(404, `Match "${matchId}" not found.`);
    }

    const rows = await this.db.chatMessage.findMany({
      where: { matchId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { user: { select: { name: true } } },
    });

    return rows.reverse().map((row) => ({
      id: row.id,
      matchId: row.matchId,
      userId: row.userId,
      userName: row.user.name,
      text: row.text,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async postMessage(params: {
    matchId: string;
    userId: string;
    text: string;
  }): Promise<ChatMessageView> {
    const match = await this.db.match.findUnique({
      where: { id: params.matchId },
      select: { id: true },
    });
    if (!match) {
      throw new HttpError(404, `Match "${params.matchId}" not found.`);
    }

    // Moderate BEFORE persisting or broadcasting.
    const moderation = await this.moderationService.moderate(params.text);
    if (!moderation.allowed) {
      if (moderation.providerFailed) {
        throw new HttpError(
          503,
          moderation.reason ?? 'Chat moderation is temporarily unavailable. Message not published.',
        );
      }
      throw new HttpError(
        422,
        moderation.reason ?? 'Message blocked by content moderation.',
      );
    }

    const created = await this.db.chatMessage.create({
      data: {
        matchId: params.matchId,
        userId: params.userId,
        text: params.text,
      },
      include: { user: { select: { name: true } } },
    });

    const view: ChatMessageView = {
      id: created.id,
      matchId: created.matchId,
      userId: created.userId,
      userName: created.user.name,
      text: created.text,
      createdAt: created.createdAt.toISOString(),
    };

    // Broadcast strictly AFTER PostgreSQL persistence succeeds.
    this.onMessageAccepted?.(view);

    return view;
  }
}
