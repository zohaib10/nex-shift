import { BadRequestException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of, throwError } from 'rxjs';
import { RequestTrackingInterceptor } from './request-tracking.interceptor';
import type { TransactionsService } from './transactions.service';
import type { CreateTransactionEvent } from './transaction-event';

function setup() {
  const events = {
    collecting: () => true,
    record: jest.fn<void, [CreateTransactionEvent]>(),
  };
  const interceptor = new RequestTrackingInterceptor(
    events as unknown as TransactionsService,
    new Reflector(),
  );
  const call = (method: string, path: string, result = of({ ok: true })) => {
    const req = {
      method,
      baseUrl: '/organizations',
      route: { path },
      params: { orgId: 'o1' },
    };
    const ctx = {
      getType: () => 'http',
      getHandler: () => () => undefined,
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext;
    return lastValueFrom(interceptor.intercept(ctx, { handle: () => result }));
  };
  return { events, call };
}

describe('RequestTrackingInterceptor', () => {
  it('records nothing for reads', async () => {
    const { events, call } = setup();
    await call('GET', '/:orgId/shifts');
    await call('HEAD', '/:orgId/shifts');
    expect(events.record).not.toHaveBeenCalled();
  });

  it('records a change, and a failed change with its status, without changing the response', async () => {
    const { events, call } = setup();
    await expect(call('POST', '/:orgId/shifts')).resolves.toEqual({ ok: true });
    await expect(
      call(
        'PATCH',
        '/:orgId/shifts/:shiftId',
        throwError(() => new BadRequestException('no')),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(
      events.record.mock.calls.map(([e]) => [e.status, e.metadata]),
    ).toEqual([
      [
        'SUCCESS',
        {
          method: 'POST',
          route: '/organizations/:orgId/shifts',
          httpStatus: 201,
        },
      ],
      [
        'FAILURE',
        {
          method: 'PATCH',
          route: '/organizations/:orgId/shifts/:shiftId',
          httpStatus: 400,
        },
      ],
    ]);
  });
});
