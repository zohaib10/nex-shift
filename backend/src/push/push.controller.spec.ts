import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ALLOW_UNVERIFIED_KEY, IS_PUBLIC_KEY } from '../auth/auth.decorators';
import { UnregisterPushDeviceDto } from './dto/push-device.dto';
import { PushController } from './push.controller';
import type { PushService } from './push.service';

// The same options as main.ts.
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
const validate = (body: unknown) =>
  pipe.transform(body, { type: 'body', metatype: UnregisterPushDeviceDto });

describe('DELETE /auth/me/push-devices', () => {
  const reflector = new Reflector();
  // The route handler itself, as Nest reads its decorators.
  const route = Object.getOwnPropertyDescriptor(
    PushController.prototype,
    'unregister',
  )!.value as () => void;
  const meta = (key: string) => reflector.get<boolean>(key, route);

  it('needs a signed-in user (not public), but works before email verification', () => {
    expect(meta(IS_PUBLIC_KEY)).toBeUndefined();
    expect(meta(ALLOW_UNVERIFIED_KEY)).toBe(true);
  });

  it("takes this phone's token, or everywhere", async () => {
    await expect(
      validate({ token: 'ExponentPushToken[abc123]' }),
    ).resolves.toMatchObject({ token: 'ExponentPushToken[abc123]' });
    await expect(validate({ everywhere: true })).resolves.toMatchObject({
      everywhere: true,
    });
  });

  it("refuses an empty request, a non-token, or someone else's user id", async () => {
    await expect(validate({})).rejects.toBeInstanceOf(BadRequestException);
    await expect(validate({ token: 'not-a-token' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      validate({ everywhere: true, userId: 'someone-else' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("routes everywhere to all of the caller's devices, otherwise to the one token", async () => {
    const push = { unregister: jest.fn(), unregisterAll: jest.fn() };
    const controller = new PushController(push as unknown as PushService);
    const user = { id: 'u1' } as Parameters<PushController['unregister']>[0];
    await controller.unregister(user, { everywhere: true });
    expect(push.unregisterAll).toHaveBeenCalledWith('u1');
    await controller.unregister(user, { token: 'ExponentPushToken[abc123]' });
    expect(push.unregister).toHaveBeenCalledWith(
      'u1',
      'ExponentPushToken[abc123]',
    );
  });
});
