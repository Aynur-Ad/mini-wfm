import { RpcException } from '@nestjs/microservices';
import type { Actor } from '../common/logging/actor.js';
export const COMMENT_WINDOW_MS = 15 * 60 * 1000;
export function commentBody(value: unknown): string {
  const body = typeof value === 'string' ? value.trim() : '';
  if (!body || Array.from(body).length > 2000)
    throw new RpcException({
      statusCode: 400,
      message: 'Yorum 1–2.000 karakter olmalıdır',
    });
  return body;
}
export function assertCommentAccess(
  actor: Actor | null | undefined,
  comment: { authorId: number; createdAt: Date },
  action: 'update' | 'delete',
  now = new Date(),
) {
  if (!actor || actor.role === 'VIEWER')
    throw new RpcException({
      statusCode: 403,
      message: 'Bu işlem için yetkiniz yok',
    });
  if (action === 'delete' && actor.role === 'ADMIN') return;
  if (actor.id !== comment.authorId)
    throw new RpcException({
      statusCode: 403,
      message: 'Yalnızca kendi yorumunuzu düzenleyebilirsiniz',
    });
  if (now.getTime() - comment.createdAt.getTime() > COMMENT_WINDOW_MS)
    throw new RpcException({
      statusCode: 409,
      message:
        'Yorumlar yalnızca ilk 15 dakika içinde düzenlenebilir veya silinebilir',
    });
}
