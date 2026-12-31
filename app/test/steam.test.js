import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../scripts/steam.mjs';

test('상점 페이지에서 태그 전부', () => {
  const html = `InitAppTagModal( 3241660,\n [{"tagid":1667,"name":"공포","count":10,"browseable":true},{"tagid":3843,"name":"온라인 협동","count":9}],\n [], "x"`;
  assert.deepEqual(S.pageTags(html), [1667, 3843]);
  assert.equal(S.pageTags('<html></html>'), null);
});
test('할인 끝나는 시각', () => {
  assert.equal(S.pageSaleEnd('InitDailyDealTimer( $DiscountCountdown, 1799085600 );'), new Date(1799085600000).toISOString());
  assert.equal(S.pageSaleEnd('<p class="game_purchase_discount_countdown">특별 할인! 종료일: 2027년 1월 4일</p>'), '2027-01-04T17:00:00.000Z');
  assert.equal(S.pageSaleEnd(''), null);
});
test('소개 글에서 최대 인원', () => {
  const cases = { '최대 6명의 친구와': 6, '1~4명이 함께': 4, '4인 협동 게임': 4, 'online co-op for up to 8 players': 8, '4-player co-op': 4, 'co-op for up to four players': 4, 'co-op with two other friends': 3, 'solo or with up to three friends': 4, '64 players clash': null, '100명 이상이 만든': null, '': null };
  for (const [text, max] of Object.entries(cases)) assert.equal(S.estimateMaxPlayers(text), max, text);
});
test('가격', () => {
  assert.deepEqual(S.priceFrom({ currency: 'KRW', initial: 1070000, final: 695000, discount_percent: 35 }), { base: 10700, sale: 6950, percent: 35, saleEnd: null });
  assert.equal(S.priceFrom({ currency: 'USD', initial: 999, final: 999, discount_percent: 0 }), null);
  assert.equal(S.priceFrom(undefined), null);
});
test('공식 사이트 대표 이미지', () => {
  assert.equal(S.ogImage('<meta content="/a.png?x=1&amp;y=2" property="og:image">', 'https://e.com/ko/'), 'https://e.com/a.png?x=1&y=2');
  assert.equal(S.ogImage(`<meta property='og:image' content="//cdn.e.com/a.png">`, 'https://e.com/'), 'https://cdn.e.com/a.png');
  assert.equal(S.ogImage('<title>x</title>', 'https://e.com/'), null);
});

test('한국어 평가의 수와 긍정 비율을 읽는다', () => {
  const recent = '<a data-tooltip-html="지난 30일 동안의 사용자 평가 4,441개 중 92%가 긍정적입니다.">';
  assert.deepEqual(S.pageReview(`${recent}<a data-tooltip-html="사용자의 언어로 작성된 평가 4,592개 중 96%가 긍정적입니다.">`), { count: 4592, percent: 96 });
  assert.deepEqual(S.pageReview('이 게임에 대한 사용자 평가 17개 중 52%가 긍정적입니다.'), { count: 17, percent: 52 });
  assert.equal(S.pageReview(recent), null);
});
