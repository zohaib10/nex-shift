import { normalizeUsPhone } from './phone';

describe('normalizeUsPhone', () => {
  it.each([
    '(555) 234-5678',
    '555-234-5678',
    '555.234.5678',
    '5552345678',
    '+1 (555) 234-5678',
    '1 555 234 5678',
    '+15552345678',
  ])('stores %s as +15552345678', (raw) => {
    expect(normalizeUsPhone(raw)).toBe('+15552345678');
  });

  it.each([
    '555-2345',
    '055 234 5678',
    '555 134 5678',
    '+44 20 7946 0958',
    '',
    'call me',
  ])('refuses %p', (raw) => {
    expect(normalizeUsPhone(raw)).toBeNull();
  });
});
