import test from 'node:test';
import assert from 'node:assert/strict';
import { fitsPeople, matchTaste, needsMod, pageOf, playersStatus, playersUnconfirmed, popularTags, priceNow, quality, recommend } from '../shared/recommend.js';

const [공포, 협동, 코미디, PvP, 생존] = [1, 2, 3, 4, 5];
const game = (id, over = {}) => ({ id, name: id, minPlayers: 1, maxPlayers: 8, tags: [], free: false, ...over });
const friends = (...tags) => tags.map((t) => ({ tags: t }));
const six = friends([공포, 협동], [공포], [협동, 코미디], [협동], [코미디], [PvP]);
const ids = (input) => recommend(input).rows.map((r) => r.game.id);

test('6명 예시: R.E.P.O.가 6명 중 5명 취향으로 1등', () => {
  const games = [
    game('생존게임', { tags: [생존, 협동, 공포], free: true }),
    game('repo', { maxPlayers: 6, tags: [공포, 협동, 코미디] }),
    game('리썰', { maxPlayers: 4, tags: [공포, 협동, 코미디, PvP] }),
    game('롤', { maxPlayers: 5, splitModes: [10], tags: [PvP], free: true }),
  ];
  const { rows } = recommend({ games, friends: six });
  assert.deepEqual(rows.map((r) => r.game.id), ['repo', '생존게임']);
  assert.equal(rows[0].matched, 5);
  assert.deepEqual(rows[0].reasons, [{ tag: 협동, count: 3 }, { tag: 공포, count: 2 }, { tag: 코미디, count: 2 }]);
});

test('인원: 범위, 정해진 인원, 모르는 인원', () => {
  const lol = game('lol', { maxPlayers: 5, splitModes: [10] });
  assert.deepEqual([5, 6, 9, 10, 11].map((p) => fitsPeople(lol, p)), [true, false, false, true, false]);
  assert.equal(fitsPeople(game('x', { maxPlayers: null }), 20), true);
  assert.equal(fitsPeople(game('x', { minPlayers: 4 }), 3), false);
});

test('인원: 모드로 되는 게임과 확인 안 된 게임은 빼지 않는다', () => {
  const lethal = game('1966720', { maxPlayers: 4, playersSource: 'checked' });
  assert.deepEqual([4, 5, 6].map((p) => [fitsPeople(lethal, p), needsMod(lethal, p)]), [[true, false], [true, true], [true, true]]);
  assert.equal(playersUnconfirmed(lethal), false);
  const guess = game('x', { maxPlayers: 4, playersSource: 'estimated' });
  assert.deepEqual([fitsPeople(guess, 6), playersUnconfirmed(guess)], [true, true]);
  assert.equal(fitsPeople(game('y', { maxPlayers: 4, playersSource: 'checked' }), 6), false);
});

test('인원 상태: 확인된 것, 모르는 것, 못 할 것 같은 것을 나눈다', () => {
  const of = (over, people) => playersStatus(game('x', over), people);
  assert.equal(of({ maxPlayers: 8, playersSource: 'searched' }, 6), 'ok');
  assert.equal(of({ maxPlayers: 5, splitModes: [10], playersSource: 'checked' }, 10), 'ok');
  assert.equal(of({ maxPlayers: 8, playersSource: 'estimated' }, 6), 'likely');
  assert.equal(of({ maxPlayers: 4, playersSource: 'estimated' }, 6), 'over');
  assert.equal(of({ maxPlayers: null, playersSource: 'unknown' }, 6), 'unknown');
  assert.equal(of({ maxPlayers: 4, playersSource: 'checked' }, 6), 'no');
  assert.equal(playersStatus(game('1966720', { maxPlayers: 4, playersSource: 'checked' }), 6), 'mod');
});

test('순서: 취향이 같으면 인원이 확인된 게임 먼저, 못 할 것 같은 게임은 취향이 맞아도 맨 뒤. 빼지는 않는다', () => {
  const games = [
    game('초과', { tags: [공포, 협동], maxPlayers: 3, playersSource: 'estimated', free: true }),
    game('모름', { tags: [공포, 협동], maxPlayers: null, playersSource: 'unknown', free: true }),
    game('확인', { tags: [공포], playersSource: 'checked' }),
    game('취향아님', { playersSource: 'checked', free: true }),
  ];
  for (let seed = 0; seed < 20; seed += 1) assert.deepEqual(ids({ games, friends: friends([공포, 협동], [], [], []), seed }), ['확인', '모름', '취향아님', '초과']);
});

test('평가: 평이 나쁜 게임은 뒤로, 평가가 적으면 믿지 않는다', () => {
  const review = (count, percent) => ({ review: { count, percent } });
  assert.deepEqual([review(5000, 95), review(5, 100), review(5000, 60), review(5000, 40), {}, { nonSteam: true }].map((o) => quality(game('x', o))), [0, 1, 1, 2, 1, 0]);
  const games = [game('나쁨', { tags: [공포, 협동], free: true, ...review(5000, 30) }), game('모름', { tags: [공포] }), game('좋음', { tags: [공포], ...review(5000, 95) })];
  for (let seed = 0; seed < 20; seed += 1) assert.deepEqual(ids({ games, friends: friends([공포, 협동], []), seed }), ['좋음', '모름', '나쁨']);
});

test('취향이 같으면 돈이 덜 드는 게임, 그다음 안 본 게임, 최근 게임은 뒤로', () => {
  const games = [game('유료', { tags: [공포] }), game('무료', { tags: [공포], free: true }), game('가짐', { tags: [공포] })];
  const all = [{ tags: [공포], owned: ['가짐'] }, { tags: [], owned: [] }];
  for (let seed = 0; seed < 20; seed += 1) assert.deepEqual(ids({ games, friends: all, seed }), ['무료', '가짐', '유료']);
  const same = ['a', 'b', 'c'].map((id) => game(id));
  for (let seed = 0; seed < 20; seed += 1) {
    assert.deepEqual(ids({ games: same, friends: friends([], []), seen: ['a'], recent: ['b'], seed }), ['c', 'b', 'a']);
  }
});

test('태그를 안 담은 친구는 점수에 들어가지 않고, 게임 태그는 개수 제한이 없다', () => {
  const tags = Array.from({ length: 60 }, (_, i) => i);
  assert.deepEqual(matchTaste(game('g', { tags }), friends([], [59])), { matched: 1, total: 1, reasons: [{ tag: 59, count: 1 }] });
});

test('성인용 게임은 모두 인증했을 때만 나오고 숨긴 개수를 센다', () => {
  const games = [game('a'), game('b', { adult: true }), game('c', { adult: true, maxPlayers: 1 })];
  const hidden = recommend({ games, friends: friends([], []) });
  assert.deepEqual([hidden.rows.length, hidden.hiddenAdult], [1, 1]);
  assert.equal(recommend({ games, friends: friends([], []), adultVerified: true }).rows.length, 2);
});

test('할인은 끝나거나 7일이 지나면 정가로 보이고 할인 보기에서 빠진다', () => {
  const g = game('g', { price: { base: 10000, sale: 5000, percent: 50, saleEnd: '2027-01-05T03:00:00+09:00' }, priceAt: '2027-01-01' });
  const at = (s) => Date.parse(s);
  assert.equal(priceNow(g, at('2027-01-02')).amount, 5000);
  assert.equal(priceNow(g, at('2027-01-06')).amount, 10000);
  const endless = { ...g, price: { ...g.price, saleEnd: null } };
  assert.equal(priceNow(endless, at('2027-01-07')).percent, 50);
  assert.equal(priceNow(endless, at('2027-01-09')).percent, 0);
  assert.equal(ids({ games: [g], friends: friends([], []), mode: 'sale', now: at('2027-01-06') }).length, 0);
});

test('다섯 개씩, 다 보면 처음부터', () => {
  const rows = Array.from({ length: 7 }, (_, i) => i);
  assert.deepEqual(pageOf(rows, 1), { rows: [5, 6], start: 5, restarted: false });
  assert.deepEqual(pageOf(rows, 2), { rows: [0, 1, 2, 3, 4], start: 0, restarted: true });
});

test('많이 붙은 태그는 지금 인원이 할 수 있는 게임만 센다', () => {
  const games = [game('a', { tags: [1, 2] }), game('b', { tags: [2] }), game('c', { tags: [3, 3, 3], maxPlayers: 2 })];
  assert.deepEqual(popularTags(games, 4), [2, 1]);
  // 3859 멀티플레이어: 가장 많이 붙어도 뒤로 간다
  assert.deepEqual(popularTags([game('a', { tags: [3859, 1] }), game('b', { tags: [3859] })], 4), [1, 3859]);
});
