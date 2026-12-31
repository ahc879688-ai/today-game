// 추천 계산 (design.md 4절). 브라우저와 Lambda가 같은 코드를 쓴다.
// 화면이나 저장소에 기대지 않는 순수 함수만 둔다.

import { MOD_FROM } from './mods.js';
import { PLAIN_TAGS } from './tags.js';

export const MIN_PEOPLE = 2;
export const MAX_PEOPLE = 20;
export const PAGE_SIZE = 5;
const DAY = 24 * 60 * 60 * 1000;
const SALE_MAX_AGE = 7 * DAY;

/** 이 인원이 하려면 모드를 깔아야 하는가 */
export const needsMod = (game, people) => people >= (MOD_FROM[game.id] ?? Infinity);

/** 최대 인원을 사람이 확인하지 않았는가. 소개 글에서 찾은 인원(estimated)도 확인 안 된 것으로 본다. */
export const playersUnconfirmed = (game) => game.maxPlayers == null || game.playersSource === 'estimated';

/** 이 인원에게 보여줄 게임인가. 모드로 되는 게임과 최대 인원을 확인 못 한 게임은 빼지 않고 카드에 알린다. */
export function fitsPeople(game, people) {
  if (game.splitModes?.includes(people)) return true;
  if (people < (game.minPlayers ?? 1)) return false;
  return playersUnconfirmed(game) || needsMod(game, people) || people <= game.maxPlayers;
}

/**
 * 이 인원이 할 수 있는지에 대해 아는 것. 카드의 인원 띠와 추천 순서가 함께 쓴다.
 * ok 확인됨 / mod 모드가 있어야 됨 / likely 스팀 글로는 되지만 확인 안 됨 / unknown 모름 / over 스팀 글의 인원보다 많음 / no 안 됨
 */
export function playersStatus(game, people) {
  if (!fitsPeople(game, people)) return 'no';
  if (game.splitModes?.includes(people)) return 'ok';
  if (needsMod(game, people)) return 'mod';
  if (game.maxPlayers == null) return 'unknown';
  if (game.playersSource === 'estimated') return people <= game.maxPlayers ? 'likely' : 'over';
  return 'ok';
}

/**
 * 스팀 한국어 평가로 본 등급. 0 좋음, 1 보통이거나 모름, 2 나쁨.
 * 평가가 적으면 긍정 비율을 50% 쪽으로 당겨서, 5명 중 5명이 좋다고 한 게임이 앞서지 않게 한다.
 * 스팀 밖 게임은 스팀 평가가 없지만 널리 알려진 것만 직접 골라 넣은 목록이라 좋음으로 본다.
 */
export function quality(game) {
  if (game.nonSteam) return 0;
  if (!game.review?.count) return 1;
  const rate = game.review.percent / 100;
  const score = rate - (rate - 0.5) * 2 ** -Math.log10(game.review.count + 1);
  return score >= 0.75 ? 0 : score >= 0.55 ? 1 : 2;
}

/**
 * 지금 보여줄 가격. 할인이 끝났거나 가격을 받은 지 7일이 지나면 정가로 돌아간다.
 * @returns {{free: boolean, amount: number|null, base: number|null, percent: number, at: string|null}}
 */
export function priceNow(game, now = Date.now()) {
  if (game.free) return { free: true, amount: 0, base: 0, percent: 0, at: null };
  const price = game.price;
  if (!price) return { free: false, amount: null, base: null, percent: 0, at: null };
  const at = game.priceAt ?? null;
  const fresh = at !== null && now - Date.parse(at) <= SALE_MAX_AGE;
  const running = price.sale != null && (!price.saleEnd || now < Date.parse(price.saleEnd));
  return fresh && running
    ? { free: false, amount: price.sale, base: price.base, percent: price.percent, at }
    : { free: false, amount: price.base, base: price.base, percent: 0, at };
}

/** 취향 점수: 맞는 친구 수, 맞는 태그의 총 개수, 태그별 인원 */
export function matchTaste(game, friends) {
  const gameTags = new Set(game.tags);
  const counts = new Map();
  let matched = 0;
  let total = 0;
  for (const friend of friends) {
    const hits = [...new Set(friend.tags)].filter((tag) => gameTags.has(tag));
    if (hits.length) matched += 1;
    total += hits.length;
    for (const tag of hits) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  const reasons = [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
  return { matched, total, reasons };
}

/**
 * 보유 계산. friend.owned는 가졌다고 확인된 게임, friend.ownedKnown은 보유 목록을 다 아는지(3단계부터).
 * 보유를 모르는 친구는 unknown으로 따로 센다.
 */
export function countOwners(game, friends) {
  let have = 0;
  let unknown = 0;
  for (const friend of friends) {
    if (friend.owned?.includes(game.id)) have += 1;
    else if (!friend.ownedKnown) unknown += 1;
  }
  const toBuy = game.free ? 0 : friends.length - have;
  return { have, unknown, toBuy };
}

function inMode(game, mode, owners, now) {
  if (mode === 'free') return Boolean(game.free);
  if (mode === 'sale') return priceNow(game, now).percent > 0;
  if (mode === 'owned') return owners.have > 0;
  return true;
}

// 같은 seed에서는 순서가 흔들리지 않는 무작위 값
function shuffleKey(seed, id) {
  let h = 2166136261 ^ seed;
  for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

/**
 * 조건에 맞는 게임 전부를 추천 순서로 돌려준다.
 * @param {object} input
 * @param {object[]} input.games 게임 목록
 * @param {{tags: number[], owned?: string[], ownedKnown?: boolean}[]} input.friends 방에 있는 친구 전원. 길이가 곧 인원이다.
 * @param {'mix'|'free'|'sale'|'owned'} [input.mode]
 * @param {Iterable<string>} [input.seen] 예전에 본 게임
 * @param {Iterable<string>} [input.recent] 최근에 결정한 게임 (4단계)
 * @param {boolean} [input.adultVerified] 모두 성인 인증을 마쳤는가
 */
export function recommend({ games, friends, mode = 'mix', seen = [], recent = [], adultVerified = false, seed = 1, now = Date.now() }) {
  const people = friends.length;
  const seenIds = new Set(seen);
  const recentIds = new Set(recent);
  let hiddenAdult = 0;
  const rows = [];
  for (const game of games) {
    if (!fitsPeople(game, people)) continue;
    const owners = countOwners(game, friends);
    if (!inMode(game, mode, owners, now)) continue;
    if (game.adult && !adultVerified) {
      hiddenAdult += 1;
      continue;
    }
    rows.push({
      game,
      status: playersStatus(game, people),
      quality: quality(game),
      ...matchTaste(game, friends),
      ...owners,
      isSeen: seenIds.has(game.id) ? 1 : 0,
      isRecent: recentIds.has(game.id) ? 1 : 0,
      shuffle: shuffleKey(seed, game.id),
    });
  }
  // 못 할 것 같은 게임은 맨 뒤. 그다음 취향, 인원이 확인됐는지, 평이 나쁜지, 맞는 태그 수, 돈, 평가 순서로 본다.
  const over = (row) => Number(row.status === 'over');
  const unsure = (row) => Number(row.status !== 'ok');
  const bad = (row) => Number(row.quality === 2);
  rows.sort(
    (a, b) =>
      over(a) - over(b) ||
      b.matched - a.matched ||
      unsure(a) - unsure(b) ||
      bad(a) - bad(b) ||
      b.total - a.total ||
      a.toBuy - b.toBuy ||
      a.quality - b.quality ||
      a.isSeen - b.isSeen ||
      a.isRecent - b.isRecent ||
      a.shuffle - b.shuffle,
  );
  return { rows, hiddenAdult };
}

/** k번째 묶음. 끝까지 보여줬으면 처음부터 다시 돌고 restarted로 알린다. */
export function pageOf(rows, index) {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const at = (index % pages) * PAGE_SIZE;
  return { rows: rows.slice(at, at + PAGE_SIZE), start: at, restarted: index > 0 && index % pages === 0 };
}

/** 이 인원이 할 수 있는 게임에 많이 붙은 태그부터. 취향을 고르는 데 도움이 안 되는 태그는 뒤로 */
export function popularTags(games, people) {
  const counts = new Map();
  for (const game of games) {
    if (game.adult || !fitsPeople(game, people)) continue;
    for (const tag of game.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => PLAIN_TAGS.has(a[0]) - PLAIN_TAGS.has(b[0]) || b[1] - a[1]).map(([tag]) => tag);
}
