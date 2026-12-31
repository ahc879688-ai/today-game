import { useEffect, useState } from 'react';

const CACHE = 'today-game-list';

/** 새로 받고, 안 되면 마지막으로 받아둔 것을 쓴다. */
async function load(path) {
  const cache = await globalThis.caches?.open(CACHE).catch(() => null);
  try {
    const response = await fetch(path, { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const copy = response.clone();
    const data = await response.json();
    await cache?.put(path, copy).catch(() => {});
    return { data, stale: false };
  } catch (error) {
    const saved = await cache?.match(path);
    if (!saved) throw error;
    return { data: await saved.json(), stale: true };
  }
}

export function useGameData() {
  const [state, setState] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([load('./games.json'), load('./tags.json')]).then(
      ([games, tags]) => {
        if (!live) return;
        // 1단계에서는 성인 인증을 할 수 없어서 성인용 태그를 항상 숨긴다
        const visible = tags.data.tags.filter((t) => !t.adult);
        setState({
          status: 'ready',
          stale: games.stale || tags.stale,
          games: games.data.games,
          byId: new Map(games.data.games.filter((g) => !g.adult).map((g) => [g.id, g])), // 담고 투표할 수 있는 게임
          tags: visible,
          tagName: new Map(visible.map((t) => [t.id, t.name])),
        });
      },
      () => live && setState({ status: 'failed' }),
    );
    return () => {
      live = false;
    };
  }, [attempt]);
  return {
    ...state,
    retry: () => {
      setState({ status: 'loading' });
      setAttempt((n) => n + 1);
    },
  };
}
