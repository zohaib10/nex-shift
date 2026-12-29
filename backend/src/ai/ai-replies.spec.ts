import { replyTo } from './ai-replies';

describe('replyTo', () => {
  it.each(['Yes', 'yes.', 'YES!', 'Go ahead', 'ok', 'yes please', 'Confirm'])(
    'confirms on %p',
    (t) => expect(replyTo(t)).toBe('confirm'),
  );
  it.each(['no', 'Cancel.', 'never mind', 'Don’t do it'])(
    'cancels on %p',
    (t) => expect(replyTo(t)).toBe('cancel'),
  );
  it.each([
    'yes but make it 10am',
    'yes and also publish it',
    'what will it change?',
    'no, make it Tuesday',
    '',
  ])('leaves %p to the model', (t) => expect(replyTo(t)).toBeNull());
});
