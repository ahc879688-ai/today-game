// 게임 목록 수집. 매일 한 번 예약 작업이 돌린다. (design.md 3.2 ~ 3.4)
//   1. 스팀 태그 목록을 새로 받아 tags.json을 만든다
//   2. 목록에 있는 게임의 가격을 모두 새로 받는다
//   3. 스팀 평가를 아직 안 받은 게임의 평가를 받는다
//   4. 태그나 할인 끝나는 시각이 없는 게임의 정보를 채운다
//   5. 새 멀티플레이 게임을 어제 멈춘 곳부터 이어서 모은다
// 스팀이 막거나 응답하지 않으면 거기서 멈추고, 받은 데까지만 저장한다. 가격을 하나도 못 받으면 파일을 건드리지 않는다.
// 실행: npm run collect        하루에 정보를 채울 게임 수: COLLECT_LIMIT=200, 그중 새 게임: COLLECT_NEW=30
import { readFile, rename, writeFile } from 'node:fs/promises';
import { estimateMaxPlayers, multiplayerOf, ogImage, pageReview, pageSaleEnd, pageTags, plain, priceFrom, searchAppIds, shorten } from './steam.mjs';

const STORE = 'https://store.steampowered.com';
const CDN = 'https://cdn.cloudflare.steamstatic.com/steam/apps/';
const LIMIT = Number(process.env.COLLECT_LIMIT ?? 200);
const NEW_LIMIT = Number(process.env.COLLECT_NEW ?? 30); // 인원을 확인하는 속도보다 빨리 늘지 않게 한다
const PAUSE = 1600; // 스팀 상점은 5분에 200번쯤까지 받아준다
const REFRESH_DAYS = 30;
const FOUR_LOCAL = 4840; // 스팀 태그 "4인 로컬 플레이"
const file = (path) => new URL(`../${path}`, import.meta.url);
const GAMES = file('public/games.json');
const TAGS = file('public/tags.json');
const STATE = file('data/collect-state.json');
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

const readJson = async (url, fallback) => {
  try {
    return JSON.parse(await readFile(url, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw error;
  }
};
// 쓰다가 멈춰도 반쯤 쓴 파일이 남지 않게 한다
const writeJson = async (url, text) => {
  const temp = new URL(`${url.href}.tmp`);
  await writeFile(temp, text);
  await rename(temp, url);
};
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

class SteamBusy extends Error {}

async function get(url, type = 'json') {
  let last = '';
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt) await wait(5000 * attempt);
    try {
      const response = await fetch(url, {
        // 나이 확인 화면 대신 게임 정보를 받는다
        headers: { 'Accept-Language': 'ko', Cookie: 'birthtime=0; lastagecheckage=1-0-1990; wants_mature_content=1; mature_content=1' },
        signal: AbortSignal.timeout(20000),
      });
      if (response.ok) return await response[type]();
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = error.cause?.code || error.message;
    }
  }
  throw new SteamBusy(`${url} — ${last}`);
}

async function updateTags(config) {
  const list = await get(`${STORE}/tagdata/populartags/koreana`);
  if (!Array.isArray(list) || list.length < 300) throw new Error('태그 목록이 너무 짧아요. 스팀이 형식을 바꿨을 수 있어요.');
  const software = new Set(config.software);
  const adult = new Set(config.adult);
  const tags = list.filter((t) => !software.has(t.tagid)).map((t) => ({ id: t.tagid, name: t.name, ...(adult.has(t.tagid) && { adult: true }) }));
  await writeJson(TAGS, `{"updatedAt":"${today}","tags":[\n${tags.map((t) => JSON.stringify(t)).join(',\n')}\n]}\n`);
  console.log(`태그 ${tags.length}개`);
}

/** 가격은 한 번에 100개씩 물어볼 수 있다. */
async function updatePrices(games) {
  const steam = games.filter((g) => !g.nonSteam);
  let updated = 0;
  for (let i = 0; i < steam.length; i += 100) {
    const group = steam.slice(i, i + 100);
    const data = await get(`${STORE}/api/appdetails?appids=${group.map((g) => g.id).join(',')}&cc=kr&l=koreana&filters=price_overview`);
    for (const game of group) {
      const price = priceFrom(data?.[game.id]?.data?.price_overview);
      if (!price) continue; // 무료이거나 지금 팔지 않는 게임
      const same = game.price?.percent === price.percent && game.price?.sale === price.sale;
      if (same && price.sale) price.saleEnd = game.price.saleEnd ?? null;
      game.price = price;
      game.priceAt = today;
      game.free = false;
      updated += 1;
    }
    await wait(PAUSE);
  }
  console.log(`가격 ${updated}개`);
  return updated;
}

/**
 * 게임 하나의 정보를 스팀 상점에서 받는다. 추천에 넣지 않을 게임이면 까닭을 적은 글자를 돌려준다.
 * 사람이 확인한 게임(checked)은 모드로 멀티를 하거나 초대제여도 그대로 둔다.
 */
async function fetchGame(id, config, checked) {
  const [details, html] = await Promise.all([
    get(`${STORE}/api/appdetails?appids=${id}&cc=kr&l=koreana`),
    get(`${STORE}/app/${id}/?cc=kr&l=koreana`, 'text'),
    wait(PAUSE),
  ]);
  const reply = details?.[id];
  const data = reply?.data;
  if (!reply?.success || !data) return '상점 정보 없음';
  if (data.type !== 'game') return '게임 아님';
  const multiplayer = multiplayerOf(data.categories);
  if (!checked && !multiplayer.length) return '멀티플레이 아님';
  if (!checked && !data.is_free && !data.price_overview) return '지금 팔지 않음';
  const tags = pageTags(html);
  if (!tags) return '태그를 못 읽음';
  const price = data.is_free ? null : priceFrom(data.price_overview);
  const intro = (d) => plain(`${d.short_description} ${d.about_the_game}`);
  let max = estimateMaxPlayers(intro(data));
  if (!max && !checked) {
    // 한국어 소개 글에 인원이 없으면 영어 소개 글에서 한 번 더 찾는다
    const [english] = await Promise.all([get(`${STORE}/api/appdetails?appids=${id}&cc=kr&l=english`), wait(PAUSE)]);
    if (english?.[id]?.data) max = estimateMaxPlayers(intro(english[id].data));
    max ??= tags.includes(FOUR_LOCAL) ? 4 : null;
  }
  if (price?.sale) price.saleEnd = pageSaleEnd(html);
  return {
    name: plain(data.name),
    desc: shorten(plain(data.short_description), 120),
    max,
    multiplayer,
    review: pageReview(html),
    tags: tags.filter((t) => !config.software.includes(t)),
    adult: tags.some((t) => config.adult.includes(t)) || Number.parseInt(data.required_age, 10) >= 18,
    free: Boolean(data.is_free),
    sold: Boolean(data.is_free || data.price_overview),
    price,
    image: data.header_image?.split('?')[0] ?? null,
  };
}

/** 받은 정보를 목록에 합친다. 사람이 확인한 인원, 이름, 설명은 건드리지 않는다. */
function merge(game, info) {
  const checked = game.playersSource === 'checked';
  if (!checked) {
    game.name = info.name;
    game.desc = info.desc;
    game.maxPlayers = info.max;
    game.playersSource = info.max ? 'estimated' : 'unknown';
  }
  Object.assign(game, { multiplayer: info.multiplayer, review: info.review, tags: info.tags, tagsSource: 'steam', adult: info.adult, infoAt: today });
  // 초대제처럼 스팀에 가격 정보가 없는 게임은 직접 적어둔 무료 여부를 그대로 둔다
  if (info.sold) {
    game.free = info.free;
    game.price = info.price;
    game.priceAt = info.price ? today : null;
  }
  if (info.image) game.image = info.image;
  return game;
}

/** 평가를 받은 적이 없는 게임만 상점 페이지에서 읽는다. 그 뒤로는 정보를 새로 받을 때 같이 바뀐다. */
async function fillReviews(games) {
  const missing = games.filter((g) => !g.nonSteam && g.infoAt && g.review === undefined);
  for (const game of missing) {
    const [html] = await Promise.all([get(`${STORE}/app/${game.id}/?cc=kr&l=koreana`, 'text'), wait(PAUSE)]);
    game.review = pageReview(html);
  }
  console.log(`평가 ${missing.length}개`);
}

/** 인터넷에서 검색해 확인한 인원(data/players.json)을 넣는다. 스팀에는 최대 인원 칸이 없다. */
function applyPlayers(games, players) {
  for (const game of games) {
    const found = players[game.id];
    if (!found || game.playersSource === 'checked') continue;
    game.maxPlayers = found.max;
    game.playersSource = 'searched';
    if (found.split) game.splitModes = found.split;
    if (found.note) game.playersNote = found.note;
  }
}

const newGame = (id) => ({ id, minPlayers: 1, maxPlayers: null, playersSource: 'unknown', imageAlt: `${CDN}${id}/header.jpg`, url: `${STORE}/app/${id}` });

/** 스팀 밖 게임은 공식 사이트의 대표 이미지 주소만 받는다. 이미지 파일은 저장하지 않는다. */
async function updateOfficialImages(games) {
  for (const game of games.filter((g) => g.nonSteam && !g.image)) {
    try {
      const response = await fetch(game.url, { headers: { 'Accept-Language': 'ko' }, signal: AbortSignal.timeout(20000) });
      const image = response.ok ? ogImage(await response.text(), response.url) : null;
      if (image) game.image = image;
      console.log(`${game.name}: ${image ?? `대표 이미지를 못 찾음 (HTTP ${response.status})`}`);
    } catch (error) {
      console.log(`${game.name}: ${error.cause?.code || error.message}`);
    }
  }
}

/** 온라인 협동(38)과 온라인 대전(36) 게임을 어제 멈춘 곳부터 찾는다. */
async function findNewIds(state, known, wanted) {
  const found = new Set(state.pending);
  for (let turn = 0; found.size < wanted && turn < 40; turn += 1) {
    const category = turn % 2 ? '36' : '38';
    const start = state.next[category] ?? 0;
    const page = await get(`${STORE}/search/results/?query&start=${start}&count=50&category1=998&category3=${category}&cc=kr&l=koreana&infinite=1`);
    const ids = searchAppIds(page.results_html ?? '');
    for (const id of ids) if (!known.has(id) && !state.skipped[id]) found.add(id);
    state.next[category] = ids.length && start + 50 < page.total_count ? start + 50 : 0;
    await wait(PAUSE);
  }
  state.pending = [...found];
}

async function main() {
  const config = await readJson(file('data/tag-config.json'));
  const list = await readJson(GAMES);
  const state = await readJson(STATE, { next: {}, pending: [], skipped: {} });
  for (const id of config.notGames) state.skipped[id] = '게임 아님';
  const games = list.games.filter((g) => !config.notGames.includes(g.id));
  const known = new Map(games.map((g) => [g.id, g]));
  let left = LIMIT;

  try {
    await updateTags(config);
  } catch (error) {
    console.warn('태그 목록은 예전 것을 그대로 써요:', error.message);
  }
  if (!(await updatePrices(games))) throw new Error('가격을 하나도 못 받아서 기존 파일을 그대로 둬요.');
  await updateOfficialImages(games);

  const fill = async (id) => {
    left -= 1;
    const info = await fetchGame(id, config, known.get(id)?.playersSource === 'checked');
    if (typeof info === 'string') return info;
    const game = known.get(id) ?? newGame(id);
    merge(game, info);
    if (!known.has(id)) {
      known.set(id, game);
      games.push(game);
    }
    return null;
  };

  try {
    await fillReviews(games);
    const old = new Date(Date.now() - REFRESH_DAYS * 86400e3).toISOString().slice(0, 10);
    const needs = games
      .filter((g) => !g.nonSteam && (!g.infoAt || (g.price?.sale && !g.price.saleEnd && g.infoAt < today) || g.infoAt < old))
      .sort((a, b) => (a.infoAt ?? '').localeCompare(b.infoAt ?? ''));
    // 새 게임이 들어올 자리를 남긴다. 다만 정보가 아예 없는 게임은 먼저 다 채운다.
    const empty = needs.filter((g) => !g.infoAt).length;
    for (const game of needs.slice(0, Math.max(empty, Math.floor(LIMIT / 2)))) {
      if (left <= 0) break;
      const problem = await fill(game.id);
      if (problem) console.warn(`${game.name}: ${problem}`);
    }
    if (left > 0) {
      await findNewIds(state, known, Math.min(left, NEW_LIMIT));
      let added = 0;
      while (left > 0 && added < NEW_LIMIT && state.pending.length) {
        const id = state.pending[0];
        const problem = await fill(id);
        if (problem) state.skipped[id] = problem;
        else added += 1;
        state.pending.shift();
      }
    }
  } catch (error) {
    if (!(error instanceof SteamBusy)) throw error;
    console.warn('스팀이 응답하지 않아서 여기까지만 저장해요:', error.message);
  }

  applyPlayers(games, await readJson(file('data/players.json'), {}));
  await writeJson(GAMES, `{"updatedAt":"${today}","games":[\n${games.map((g) => JSON.stringify(g)).join(',\n')}\n]}\n`);
  await writeJson(STATE, `${JSON.stringify(state)}\n`);
  console.log(`${today} 게임 ${games.length}개 저장`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
