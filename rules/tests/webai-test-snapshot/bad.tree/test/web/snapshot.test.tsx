import { expect, test } from 'vitest';

declare function render(page: string): string;

test('UC-2: the overview renders', () => {
  expect(render('overview')).toMatchSnapshot();
  expect(render('plugins')).toMatchInlineSnapshot('"<main />"');
});
