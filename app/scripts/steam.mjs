// 스팀 상점이 주는 글을 읽는 순수 함수들. 스팀이 형식을 바꾸면 여기만 고친다.

const ENTITIES = { quot: '"', amp: '&', lt: '<', gt: '>', '#39': "'", '#x27': "'", nbsp: ' ' };
export const plain = (html) =>
  String(html ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(quot|amp|lt|gt|#39|#x27|nbsp);/g, (_, name) => ENTITIES[name])
    .replace(/\s+/g, ' ')
    .trim();

/** 길면 낱말 사이에서 자르고 …를 붙인다. */
export function shorten(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max / 2))}…`;
}

/** 검색 결과에서 앱 번호만. 묶음 상품은 번호가 여러 개라 빠진다. */
export const searchAppIds = (html) => [...html.matchAll(/data-ds-appid="(\d+)"/g)].map((m) => m[1]);

/** 상점 페이지에 들어 있는 사용자 태그 전부. 표를 많이 받은 순서다. 못 찾으면 null */
export function pageTags(html) {
  const found = /InitAppTagModal\(\s*\d+,\s*(\[[\s\S]*?\])\s*,/.exec(html);
  if (!found) return null;
  try {
    return JSON.parse(found[1]).map((t) => t.tagid);
  } catch {
    return null;
  }
}

/** 한국어로 쓴 평가의 수와 긍정 비율. 평가가 적어 비율이 없으면 null */
export function pageReview(html) {
  const found = /(?:사용자의 언어로 작성된 평가|이 게임에 대한 사용자 평가)\s*([\d,]+)개 중 (\d+)%가 긍정적/.exec(html);
  return found && { count: Number(found[1].replace(/,/g, '')), percent: Number(found[2]) };
}

/** 할인이 끝나는 시각. 남은 시간 표시(초 단위)나 "종료일: 2027년 1월 4일" 글에서 읽는다. */
export function pageSaleEnd(html) {
  const timer = /InitDailyDealTimer\([^,]+,\s*(\d{10})/.exec(html);
  if (timer) return new Date(Number(timer[1]) * 1000).toISOString();
  const text = /class="game_purchase_discount_countdown">([^<]*)/.exec(html)?.[1];
  const day = text && /(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/.exec(text);
  if (!day) return null;
  // 스팀 할인은 미국 서부 시각 오전 10시에 끝난다. 서머타임이어도 늦지 않게 세계 표준시 17시로 둔다.
  return new Date(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]), 17)).toISOString();
}

const WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10, twelve: 12, sixteen: 16 };

/** 소개 글(한국어나 영어)에서 찾은 최대 인원. 확실한 표현만 믿고, 없으면 null */
export function estimateMaxPlayers(original) {
  const text = original
    .replace(/\b(two|three|four|five|six|seven|eight|ten|twelve|sixteen)\b/gi, (word) => WORDS[word.toLowerCase()])
    // "3 other players", "with up to 3 friends"는 나까지 4명
    .replace(/(\d{1,2})\s+other\s+(players?|friends?)|\bwith\s+(?:up\s+to\s+)?(\d{1,2})\s+friends/gi, (_, a, _who, b) => `up to ${Number(a ?? b) + 1} players`);
  const patterns = [
    /(?:최대|up to)\s*(\d{1,2})\s*(?:명|인|players?|friends)/gi,
    /\d{1,2}\s*[~\-–]\s*(\d{1,2})\s*(?:명|인용|인\b|players?)/gi,
    /(\d{1,2})\s*인\s*(?:협동|멀티|코옵)/gi,
    /(\d{1,2})[\s-]*players?\s*(?:online\s*)?co-?op/gi,
  ];
  const found = patterns.flatMap((p) => [...text.matchAll(p)].map((m) => Number(m[1]))).filter((n) => n >= 2 && n <= 64);
  return found.length ? Math.max(...found) : null;
}

// 스팀 상점 카테고리 번호
const MULTIPLAYER = { 38: '온라인 협동', 36: '온라인 대전', 20: 'MMO', 48: 'LAN 협동', 47: 'LAN 대전', 39: '로컬 협동', 37: '로컬 대전', 9: '협동', 49: '대전', 1: '멀티플레이어' };
export const multiplayerOf = (categories = []) => categories.map((c) => MULTIPLAYER[c.id]).filter(Boolean);

/** 스팀 가격은 원 단위에 100이 곱해져 온다. 한국 가격이 아니면 null */
export function priceFrom(overview) {
  if (!overview || overview.currency !== 'KRW') return null;
  const base = Math.round(overview.initial / 100);
  const final = Math.round(overview.final / 100);
  return overview.discount_percent > 0 && final < base
    ? { base, sale: final, percent: overview.discount_percent, saleEnd: null }
    : { base, sale: null, percent: 0, saleEnd: null };
}

/** 공식 사이트가 링크 미리보기용으로 걸어둔 대표 이미지 주소 */
export function ogImage(html, pageUrl) {
  const tag = [...html.matchAll(/<meta\s[^>]*>/gi)].map((m) => m[0]).find((t) => /(?:property|name)\s*=\s*["']og:image(?::secure_url|:url)?["']/i.test(t));
  const content = tag && /content\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(tag);
  if (!content) return null;
  try {
    const url = new URL((content[1] ?? content[2]).replace(/&amp;/g, '&'), pageUrl);
    if (url.protocol === 'http:') url.protocol = 'https:';
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}
