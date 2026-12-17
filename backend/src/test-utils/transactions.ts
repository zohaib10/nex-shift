import type { TransactionsService } from '../transactions/transactions.service';

/** A TransactionsService for unit tests: records nothing, and outbox() is a no-op batch entry. */
export function fakeTransactions() {
  return {
    outbox: jest.fn(() => Promise.resolve({ count: 1 })),
    recordWithinTransaction: jest.fn(() => Promise.resolve()),
    recordDurable: jest.fn(() => Promise.resolve()),
    record: jest.fn(),
    enqueue: jest.fn(() => 0),
    collecting: jest.fn(() => false),
  } as unknown as jest.Mocked<TransactionsService>;
}
