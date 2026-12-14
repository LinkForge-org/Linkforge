import { randomInt } from 'node:crypto';

const BASE62_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export const DEFAULT_SHORT_CODE_LENGTH = 7;

export function generateShortCode(length = DEFAULT_SHORT_CODE_LENGTH): string {
  if (!Number.isInteger(length) || length < 3 || length > 64) {
    throw new RangeError('Short code length must be an integer between 3 and 64');
  }

  let code = '';

  for (let index = 0; index < length; index += 1) {
    code += BASE62_ALPHABET[randomInt(BASE62_ALPHABET.length)];
  }

  return code;
}
