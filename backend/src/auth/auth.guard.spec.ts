import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PrismaService } from '../prisma/prisma.service';
import type { SupabaseService } from '../supabase/supabase.service';
import { AuthGuard } from './auth.guard';
import {
  ALLOW_DELETION_PENDING_KEY,
  ALLOW_UNSYNCED_KEY,
} from './auth.decorators';
import type { AuthedRequest } from './authed-request';

function setup({
  user,
  tokenValid = true,
  flags = {},
}: {
  user: object | null;
  tokenValid?: boolean;
  flags?: Record<string, boolean>;
}) {
  const supabase = {
    getClient: () => ({
      auth: {
        getUser: jest
          .fn()
          .mockResolvedValue(
            tokenValid
              ? { data: { user: { id: 'sb1' } }, error: null }
              : { data: { user: null }, error: new Error('invalid') },
          ),
      },
    }),
  };
  const prisma = { user: { findUnique: jest.fn().mockResolvedValue(user) } };
  const reflector = {
    getAllAndOverride: (key: string) => flags[key] ?? false,
  } as unknown as Reflector;
  const guard = new AuthGuard(
    reflector,
    supabase as unknown as SupabaseService,
    prisma as unknown as PrismaService,
  );
  const req = {
    headers: { authorization: 'Bearer token' },
  } as unknown as AuthedRequest;
  const ctx = {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { guard, ctx, req };
}

const active = { id: 'u1', deletedAt: null, emailVerified: true };
const deleting = { id: 'u1', deletedAt: new Date(), emailVerified: false };

describe('AuthGuard and deleted accounts', () => {
  it('lets an active user through and keeps the token for claim checks', async () => {
    const { guard, ctx, req } = setup({ user: active });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.accessToken).toBe('token');
  });

  it('refuses a deletion-pending user on every route, though the token is still valid', async () => {
    const { guard, ctx } = setup({ user: deleting });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('refuses a deleted user even on @AllowUnsynced routes (no revival through /auth/sync)', async () => {
    const { guard, ctx } = setup({
      user: deleting,
      flags: { [ALLOW_UNSYNCED_KEY]: true },
    });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('allows only the deletion route for a pending user, to finish it', async () => {
    const { guard, ctx, req } = setup({
      user: deleting,
      flags: { [ALLOW_DELETION_PENDING_KEY]: true },
    });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user).toBe(deleting);
  });

  it('refuses a previously issued token once the Supabase user is deleted', async () => {
    const { guard, ctx } = setup({ user: active, tokenValid: false });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('refuses requests without a token', async () => {
    const { guard, ctx, req } = setup({ user: active });
    req.headers.authorization = undefined;
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
