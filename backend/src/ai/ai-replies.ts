/**
 * A plain yes or no to a change the assistant proposed, typed or spoken
 * ("Yes.", "go ahead", "cancel that"). Matched by the server, never the model,
 * so the person's own words are what confirm a change. Anything longer or
 * less certain ("yes but make it 10am") goes to the model as usual and the
 * change stays pending.
 */
const CONFIRM = [
  'yes',
  'yeah',
  'yep',
  'yup',
  'sure',
  'ok',
  'okay',
  'confirm',
  'confirmed',
  'i confirm',
  'do it',
  'go ahead',
  'go for it',
  'please do',
  'yes please',
  'yes do it',
  'yes go ahead',
  'yes confirm',
  'sounds good',
  'that is right',
  "that's right",
  'correct',
];

const CANCEL = [
  'no',
  'nope',
  'cancel',
  'cancel it',
  'cancel that',
  'no thanks',
  'no thank you',
  "don't",
  'do not',
  "don't do it",
  'never mind',
  'nevermind',
  'stop',
  'forget it',
];

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[.!,?\s]+/g, ' ')
    .trim();

export function replyTo(text: string): 'confirm' | 'cancel' | null {
  const t = normalize(text);
  if (CONFIRM.includes(t)) return 'confirm';
  if (CANCEL.includes(t)) return 'cancel';
  return null;
}
