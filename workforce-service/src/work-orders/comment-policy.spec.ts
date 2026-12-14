import { describe, it, expect } from 'vitest';
import { assertCommentAccess, commentBody } from './comment-policy.js';
import { AccountRole } from '../accounts/account-role.js';
const comment = { authorId: 1, createdAt: new Date('2026-12-14T10:00:00Z') };
const actor = { id: 1, username: 'planner', role: AccountRole.PLANNER };
describe('MWFM-61 yorum kuralları', () => {
  it.each(['10:10:00', '10:15:00'])('%s sınır dahil düzenleme', (time) =>
    expect(() =>
      assertCommentAccess(
        actor,
        comment,
        'update',
        new Date(`2026-12-14T${time}Z`),
      ),
    ).not.toThrow(),
  );
  it('15:01 silme 409', () =>
    expect(() =>
      assertCommentAccess(
        actor,
        comment,
        'delete',
        new Date('2026-12-14T10:15:01Z'),
      ),
    ).toThrow(
      expect.objectContaining({
        error: expect.objectContaining({ statusCode: 409 }),
      }),
    ));
  it('başka planner 403', () =>
    expect(() =>
      assertCommentAccess(
        { ...actor, id: 2 },
        comment,
        'update',
        comment.createdAt,
      ),
    ).toThrow(
      expect.objectContaining({
        error: expect.objectContaining({ statusCode: 403 }),
      }),
    ));
  it('admin iki gün sonra silebilir', () =>
    expect(() =>
      assertCommentAccess(
        { ...actor, id: 2, role: AccountRole.ADMIN },
        comment,
        'delete',
        new Date('2026-12-16'),
      ),
    ).not.toThrow());
  it('admin başkasının yorumunu düzenleyemez', () =>
    expect(() =>
      assertCommentAccess(
        { ...actor, id: 2, role: AccountRole.ADMIN },
        comment,
        'update',
        new Date('2026-12-16'),
      ),
    ).toThrow(
      expect.objectContaining({
        error: expect.objectContaining({ statusCode: 403 }),
      }),
    ));
  it('viewer yazamaz', () =>
    expect(() =>
      assertCommentAccess(
        { ...actor, role: AccountRole.VIEWER },
        comment,
        'update',
        comment.createdAt,
      ),
    ).toThrow());
  it.each(['', '   ', 'a'.repeat(2001), null])(
    'geçersiz gövde reddedilir',
    (body) => expect(() => commentBody(body)).toThrow(),
  );
  it('kırpılmış gövde sınırları', () => {
    expect(commentBody(' a ')).toBe('a');
    expect(commentBody('a'.repeat(2000))).toHaveLength(2000);
  });
});
