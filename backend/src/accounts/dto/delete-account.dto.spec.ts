import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { DeleteAccountDto } from './delete-account.dto';

// The same options as main.ts.
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
const validate = (body: unknown) =>
  pipe.transform(body, { type: 'body', metatype: DeleteAccountDto });

describe('DELETE /auth/me body', () => {
  it('accepts exactly DELETE', async () => {
    await expect(validate({ confirm: 'DELETE' })).resolves.toMatchObject({
      confirm: 'DELETE',
    });
  });

  it('rejects other confirmation text', async () => {
    await expect(validate({ confirm: 'delete' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(validate({})).rejects.toBeInstanceOf(BadRequestException);
  });

  it("can't target another account: a userId in the body is refused", async () => {
    await expect(
      validate({ confirm: 'DELETE', userId: 'someone-else' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
