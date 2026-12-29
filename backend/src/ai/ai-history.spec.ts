import { boundHistory, type HistoryMessage } from './ai-history';

const msg = (role: HistoryMessage['role'], content: string) => ({
  role,
  content,
});

describe('boundHistory', () => {
  it('returns history oldest first', () => {
    const newestFirst = [
      msg('assistant', 'a2'),
      msg('user', 'q2'),
      msg('assistant', 'a1'),
      msg('user', 'q1'),
    ];
    expect(boundHistory(newestFirst).map((m) => m.content)).toEqual([
      'q1',
      'a1',
      'q2',
      'a2',
    ]);
  });

  it('keeps whole messages from the newest back within the budget', () => {
    const newestFirst = [
      msg('assistant', 'x'.repeat(40)),
      msg('user', 'y'.repeat(40)),
      msg('assistant', 'z'.repeat(40)),
      msg('user', 'w'.repeat(40)),
    ];
    const kept = boundHistory(newestFirst, 100);
    expect(kept.map((m) => m.content[0])).toEqual(['y', 'x']);
  });

  it('never starts on an answer without its question', () => {
    const newestFirst = [
      msg('assistant', 'a2'),
      msg('user', 'q2'),
      msg('assistant', 'a1'.repeat(10)),
    ];
    expect(boundHistory(newestFirst, 10).map((m) => m.content)).toEqual([
      'q2',
      'a2',
    ]);
  });

  it('sends nothing when even the newest message is over the budget', () => {
    expect(boundHistory([msg('user', 'x'.repeat(50))], 10)).toEqual([]);
  });
});
