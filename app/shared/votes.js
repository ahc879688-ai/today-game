// 비밀 투표 (design.md 5절). 코드 만들기, 읽기, 결과 규칙.
import { fitsPeople, MAX_PEOPLE, MIN_PEOPLE } from './recommend.js';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // 헷갈리는 I, L, O, U를 뺀 32글자
const GAME_CHARS = 5;
const NON_STEAM_BASE = 32 ** GAME_CHARS - 1;
export const MIN_CANDIDATES = 2;
export const MAX_CANDIDATES = 8;
export const NICK_MAX = 10;

export const ANY = 0; // 상관없음
export const YES = 1; // 하자
export const NO = 2; // 싫어

export const voteSeconds = (count) => Math.max(30, count * 8);
export const cleanNick = (name) => name.replace(/[[\]:\n]/g, '').trim().slice(0, NICK_MAX).trim();

// 소수 1021로 나눈 나머지라서 한 글자만 바뀌어도 반드시 달라진다.
const check = (value) => {
  const c = Number(value % 1021n);
  return ALPHABET[c >> 5] + ALPHABET[c & 31];
};
const toNumber = (text, start = 1n) => [...text].reduce((x, ch) => x * 32n + BigInt(ALPHABET.indexOf(ch)), start);
const toText = (value, length) => {
  let text = '';
  for (let i = 0; i < length; i += 1) {
    text = ALPHABET[Number(value & 31n)] + text;
    value >>= 5n;
  }
  return text;
};

/** 후보 코드에 쓰는 게임 번호. 목록 순서가 바뀌어도 그대로다. 스팀 밖 게임은 voteNo를 맨 뒤 번호부터 쓴다. */
export const codeNumber = (game) => (game.nonSteam ? NON_STEAM_BASE - game.voteNo : Number(game.id));

const gamesText = (games) => games.map((g) => toText(BigInt(codeNumber(g)), GAME_CHARS)).join('');

/** 같은 후보면 담은 순서와 상관없이 같은 코드가 나오게 한다. */
export const sortCandidates = (games) => [...games].sort((a, b) => codeNumber(a) - codeNumber(b));

/** 후보 코드: v- + 인원 + 게임 번호들 + 검사 두 글자 */
export function encodeCandidates(people, games) {
  const body = ALPHABET[people] + gamesText(games);
  return `v-${body}${check(toNumber(body))}`;
}

/** @returns {null | {people: number, games: object[], missing: number}} 못 읽으면 null */
export function decodeCandidates(text, allGames) {
  const found = /(?:^|[^0-9A-Za-z])v-([0-9A-HJKMNP-TV-Z]+)(?![0-9A-Za-z])/i.exec(text);
  if (!found) return null;
  const code = found[1].toUpperCase();
  const body = code.slice(0, -2);
  const count = (body.length - 1) / GAME_CHARS;
  if (!Number.isInteger(count) || count < MIN_CANDIDATES || count > MAX_CANDIDATES) return null;
  if (check(toNumber(body)) !== code.slice(-2)) return null;
  const people = ALPHABET.indexOf(body[0]);
  if (people < MIN_PEOPLE || people > MAX_PEOPLE) return null;
  const byNumber = new Map(allGames.map((g) => [codeNumber(g), g]));
  const numbers = [];
  for (let i = 1; i < body.length; i += GAME_CHARS) numbers.push(Number(toNumber(body.slice(i, i + GAME_CHARS), 0n)));
  if (new Set(numbers).size !== numbers.length) return null;
  const games = numbers.map((n) => byNumber.get(n)).filter(Boolean);
  return { people, games, missing: numbers.length - games.length };
}

/** 투표 코드 앞에 붙는 후보 표시. 인원을 바꿔도 달라지지 않는다. */
export const ballotMark = (games) => check(toNumber(gamesText(games)));

// 닉네임과 후보로 만든 값을 섞어, 똑같이 투표한 두 사람의 코드도 서로 다르게 보이게 한다.
function mask(name, mark) {
  let h = 2166136261;
  for (const ch of `${mark}|${name}`) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return BigInt((h ^ (h >>> 16)) >>> 2); // 30비트 = 여섯 글자
}

/**
 * @param {{name: string, choices: number[], veto: number, lacks: boolean[]}} vote 배열 순서는 후보 순서, veto는 후보 위치(-1이면 안 씀)
 */
export function encodeVote(vote, games) {
  const mark = ballotMark(games);
  let value = BigInt(vote.veto + 1);
  vote.choices.forEach((choice, i) => {
    value = value * 6n + BigInt(choice * 2 + (vote.lacks[i] ? 1 : 0));
  });
  const hidden = value ^ mask(vote.name, mark);
  return `[${vote.name}:${mark}${toText(hidden, 6)}${check(hidden)}]`;
}

/** @returns {object | 'other' | null} 투표, 다른 후보로 한 투표, 글자가 틀린 코드 */
function decodeVote(name, code, games) {
  if (code.length !== 10 || [...code].some((ch) => !ALPHABET.includes(ch))) return null;
  const mark = code.slice(0, 2);
  const hidden = toNumber(code.slice(2, 8), 0n);
  if (check(hidden) !== code.slice(8)) return null;
  if (mark !== ballotMark(games)) return 'other';
  let value = hidden ^ mask(name, mark);
  const choices = [];
  const lacks = [];
  for (let i = games.length - 1; i >= 0; i -= 1) {
    const digit = Number(value % 6n);
    value /= 6n;
    lacks[i] = digit % 2 === 1;
    choices[i] = digit >> 1;
  }
  const veto = Number(value) - 1;
  return veto >= games.length ? null : { name, choices, veto, lacks };
}

/** 채팅을 통째로 받아 투표 코드만 골라낸다. */
export function parseChat(text, games) {
  const result = { votes: [], other: 0, broken: 0 };
  for (const [, name, code] of text.matchAll(/\[([^[\]:\n]{1,10}):([0-9A-Za-z]{9,11})\]/g)) {
    const vote = decodeVote(name, code.toUpperCase(), games);
    if (vote === null) result.broken += 1;
    else if (vote === 'other') result.other += 1;
    else result.votes.push(vote);
  }
  return result;
}

/**
 * 결과 순위 (요구사항 10.8 ~ 10.12). out이 있으면 빠진 까닭이다.
 * @param {boolean} includeLacking 없는 사람이 있는 유료 게임도 넣을지
 */
export function tally(votes, people, games, includeLacking) {
  const rows = games.map((game, index) => {
    const count = (test) => votes.filter(test).length;
    const marks = count((v) => v.lacks[index]);
    let toBuy = game.free ? 0 : marks;
    if (game.oneCopy) toBuy = votes.length > 0 && marks === votes.length ? 1 : 0; // 한 명만 있으면 되는 게임
    let out = '';
    if (!fitsPeople(game, people)) out = `${people}명은 안 돼요`;
    else if (toBuy && !includeLacking) out = `${toBuy}명이 없어요`;
    return {
      index,
      game,
      yes: count((v) => v.choices[index] === YES),
      no: count((v) => v.choices[index] === NO),
      vetoes: count((v) => v.veto === index),
      toBuy,
      out,
      saved: false,
    };
  });
  // 거부권을 가장 적게 받은 게임만 남긴다. 안 받은 게임이 있으면 그 게임들이 남는다.
  const live = rows.filter((r) => !r.out);
  const fewest = Math.min(...live.map((r) => r.vetoes));
  for (const row of live) {
    if (row.vetoes > fewest) row.out = '거부권';
    else row.saved = fewest > 0;
  }
  return rows.sort((a, b) => Boolean(a.out) - Boolean(b.out) || a.no - b.no || b.yes - a.yes || a.index - b.index);
}

/** 순위에서 하나를 뽑는다. skip은 다시 뽑기에서 뺄 후보 위치. */
export function pickWinner(rows, skip = -1, random = Math.random) {
  const live = rows.filter((r) => !r.out && r.index !== skip);
  if (!live.length) return null;
  const ties = live.filter((r) => r.no === live[0].no && r.yes === live[0].yes);
  return { ...ties[Math.floor(random() * ties.length)], ties: ties.length };
}
