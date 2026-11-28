import { expect, it } from 'vitest';

import { greeting } from './greeting';

it('greets by the hour and uses the name only when there is one', () => {
  expect(greeting('Lucas', 9)).toBe('Bom dia, Lucas');
  expect(greeting('  ', 15)).toBe('Boa tarde');
  expect(greeting('', 21)).toBe('Boa noite');
});
