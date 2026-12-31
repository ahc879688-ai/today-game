import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../shared/votes.js';

const game = (id, over = {}) => ({ id: String(id), minPlayers: 1, maxPlayers: 8, free: false, ...over });
const steam = [10, 440, 730, 3241660, 3527290, 1966720, 5335510, 477160].map((id) => game(id));
const lol = game('x-lol', { nonSteam: true, voteNo: 1, free: true });
const all = [...steam, lol];
const vote = (name, choices, veto = -1, lacks = choices.map(() => false)) => ({ name, choices, veto, lacks });
const int = (n) => Math.floor(Math.random() * n);

test('후보 코드를 만들고 링크에서 다시 읽는다', () => {
  const games = V.sortCandidates([lol, steam[3], steam[0]]);
  const code = V.encodeCandidates(6, games);
  assert.deepEqual(V.decodeCandidates(`https://a.b/vote.html#${code}\n후보`, all), { people: 6, games, missing: 0 });
  assert.equal(V.decodeCandidates(code, steam).missing, 1);
  for (let i = 2; i < code.length; i += 1) {
    const wrong = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1);
    assert.equal(V.decodeCandidates(wrong, all), null);
  }
});

test('무작위 투표 2만 번: 다시 읽으면 같고, 한 글자를 바꾸면 걸러진다', () => {
  const chars = '0123456789ABCDEFGHJKMNPQRSTVWXYZILOU';
  for (let n = 0; n < 20000; n += 1) {
    const k = 2 + int(7);
    const games = steam.slice(0, k);
    const v = vote(['재경', '민수!', 'a b', '😀하린', '1234567890'][int(5)], Array.from({ length: k }, () => int(3)), int(k + 1) - 1, Array.from({ length: k }, () => int(2) === 1));
    const code = V.encodeVote(v, games);
    assert.deepEqual(V.parseChat(`민수: ㅋㅋ ${code} 끝`, games), { votes: [v], other: 0, broken: 0 });
    const at = code.lastIndexOf(':') + 1 + int(10);
    let ch;
    do ch = chars[int(chars.length)]; while (ch === code[at]);
    assert.equal(V.parseChat(code.slice(0, at) + ch + code.slice(at + 1), games).votes.length, 0);
  }
});

test('똑같이 투표해도 코드가 서로 다르다', () => {
  const code = (name) => V.encodeVote(vote(name, [1, 1]), steam.slice(0, 2)).split(':')[1];
  assert.notEqual(code('재경'), code('민수'));
});

test('다른 후보로 한 투표와 글자가 틀린 코드를 따로 센다', () => {
  const a = steam.slice(0, 2);
  const good = V.encodeVote(vote('재경', [1, 2]), a);
  const other = V.encodeVote(vote('민수', [1, 2, 0]), steam.slice(0, 3));
  const r = V.parseChat(`${good}\n[공지] 안녕 ${other}\n${good.slice(0, -2)}]`, a);
  assert.deepEqual([r.votes.length, r.other, r.broken], [1, 1, 1]);
});

test('싫어가 적은 게임 → 하자가 많은 게임', () => {
  // 0번은 하자가 많지만 싫어가 있고, 1번은 모두 상관없음
  const r = V.tally([vote('a', [1, 0, 0]), vote('b', [1, 0, 1]), vote('c', [2, 0, 0])], 3, steam.slice(0, 3), false);
  assert.deepEqual(r.map((x) => x.index), [2, 1, 0]);
});

test('거부권: 받은 게임은 빼고, 모두 받았으면 가장 적게 받은 게임만 남긴다', () => {
  const g = steam.slice(0, 2);
  assert.equal(V.pickWinner(V.tally([vote('a', [1, 0], 0)], 2, g, false)).index, 1);
  const r = V.tally([vote('a', [2, 0], 0), vote('b', [0, 2], 1), vote('c', [0, 2], 1)], 3, g, false);
  assert.equal(V.pickWinner(r).index, 0);
  assert.equal(r[0].saved, true);
});

test('없는 사람이 있는 유료 게임과 인원이 안 되는 게임', () => {
  const g = [steam[0], lol, game(99, { maxPlayers: 2 }), game(341800, { oneCopy: true })];
  const votes = [vote('a', [1, 1, 1, 1], -1, [true, true, false, true]), vote('b', [1, 1, 1, 1])];
  const out = (include) => Object.fromEntries(V.tally(votes, 4, g, include).map((r) => [r.index, r.out]));
  assert.deepEqual(out(false), { 0: '1명이 없어요', 1: '', 2: '4명은 안 돼요', 3: '' });
  assert.deepEqual(out(true), { 0: '', 1: '', 2: '4명은 안 돼요', 3: '' });
});

test('다시 뽑기는 처음 결과를 빼고 뽑는다. 동점은 무작위', () => {
  const rows = V.tally([vote('a', [0, 0, 0])], 2, steam.slice(0, 3), false);
  assert.equal(V.pickWinner(rows, -1, () => 0.99).index, 2);
  assert.equal(V.pickWinner(rows, 2, () => 0.99).index, 1);
  assert.equal(V.pickWinner(rows).ties, 3);
});

test('투표 시간', () => assert.deepEqual([2, 3, 4, 8].map(V.voteSeconds), [30, 30, 32, 64]));
