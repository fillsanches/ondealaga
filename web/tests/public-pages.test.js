import assert from 'node:assert/strict';
import test from 'node:test';

import { articles, newsEdition, newsEditionGroups } from '../src/news.js';
import { campaignFeed } from '../src/public-guidance.js';

test('the edition includes local news, sorts publications, and prefers reviewed items', () => {
  const reviewed = { ...articles[0], title: 'Reviewed title', slug: 'reviewed-title' };
  const newest = { ...articles[1], date: '2026-11-29', title: 'Recent story' };
  const foreign = { ...articles[2], date: '2026-11-30', country: 'US' };
  const edition = newsEdition([reviewed, newest, foreign]);
  assert.equal(edition[0].title, newest.title);
  assert.equal(edition.filter(article => article.url === reviewed.url).length, 1);
  assert.equal(edition.find(article => article.url === reviewed.url).slug, reviewed.slug);
  assert.ok(edition.every(article => article.country === 'BR'));
  assert.ok(edition.some(article => article.city === 'São Paulo'));
});

test('campaigns are newest first and stay open through the last local day', () => {
  const before = campaignFeed(new Date('2026-12-08T02:59:59Z'));
  const after = campaignFeed(new Date('2026-12-08T03:00:00Z'));
  assert.deepEqual(before.map(campaign => campaign.date), ['2026-11-27', '2026-02-25', '2026-02-24']);
  assert.deepEqual(before.map(campaign => campaign.closed), [false, true, true]);
  assert.ok(after.every(campaign => campaign.closed));
});

test('edition groups repeat four stories in two columns and three in three columns', () => {
  const stories = Array.from({ length: 13 }, (_, index) => ({ id: index }));
  const groups = newsEditionGroups(stories);
  assert.deepEqual(groups.map(group => [group.columns, group.stories.length]),
    [[2, 4], [3, 3], [2, 4], [3, 2]]);
  assert.deepEqual(groups.flatMap(group => group.stories), stories);
  assert.deepEqual(newsEditionGroups([]), []);
});
