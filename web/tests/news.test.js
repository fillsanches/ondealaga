import assert from 'node:assert/strict';
import test from 'node:test';

import { articles, selectNews, visibleNews } from '../src/news.js';

test('news fills six slots with city, state and country in date order', () => {
  const result = selectNews(articles, {
    name: 'São Paulo', country_code: 'BR', subdivision_code: 'BR-SP',
  });
  assert.equal(result.length, 6);
  assert.deepEqual(result.map(item => item.city ?? item.state ?? item.country), [
    'São Paulo', 'São Paulo', 'SP', 'SP', 'BR', 'BR',
  ]);
  assert.ok(result[0].date > result[1].date);
  assert.ok(result[2].date > result[3].date);
  assert.ok(result[4].date > result[5].date);
});

test('the national feed excludes news tagged to another locality', () => {
  assert.equal(selectNews(articles).length, 6);
  assert.ok(selectNews(articles).every(item => !item.state && !item.city));
  const result = selectNews(articles, {
    name: 'Maricá', country_code: 'BR', subdivision_code: 'RJ',
  });
  assert.ok(result.every(item => !item.state && !item.city));
});
test('visible cards use a credited illustrative photo when no image is confirmed', () => {
  const news = visibleNews([], null);
  assert.ok(news.length > 0);
  assert.ok(news.every(({ image }) => image.illustrative && image.url && image.credit));
});
