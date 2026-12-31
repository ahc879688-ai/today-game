import { useEffect, useMemo, useState } from 'react';
import { popularTags, recommend } from '../shared/recommend.js';
import * as V from '../shared/votes.js';
import Friends from './components/Friends.jsx';
import Recommend from './components/Recommend.jsx';
import TagPicker from './components/TagPicker.jsx';
import Vote from './components/Vote.jsx';
import { useGameData } from './data.js';
import { useStored } from './storage.js';

const SEEN_MAX = 500;
const toggle = (list, item) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
const isVotePage = /vote\.html$/.test(window.location.pathname);
const TITLES = { recommend: ['추천', '모인 인원과 오늘의 취향으로 함께 할 게임 찾기'], vote: ['투표', '눈치 보지 않고 몰래 투표하기'] };

function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000); // 할인이 끝나면 화면도 바뀌게
    return () => clearInterval(timer);
  }, []);
  return now;
}

export default function App() {
  const data = useGameData();
  if (data.status === 'loading') return <p className="center" role="status">게임 목록을 불러오는 중이에요…</p>;
  if (data.status === 'failed') {
    return (
      <div className="center" role="alert">
        <p>게임 목록을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.</p>
        <button className="go" onClick={data.retry}>다시 시도</button>
      </div>
    );
  }
  return <Main data={data} />;
}

function Main({ data }) {
  const { games, byId, tags, tagName, stale } = data;
  const now = useNow();
  const [view, setView] = useState(isVotePage ? 'vote' : 'recommend');
  const [showFriends, setShowFriends] = useState(false); // 휴대폰에서만 쓴다
  const [table, setTable] = useStored('sessionStorage', 'today-table', { people: 6, active: 0, mode: 'mix', folded: false, tags: [] });
  const [profile, setProfile] = useStored('localStorage', 'today-friends', { names: [], owned: [] });
  const [picks, setPicks] = useStored('localStorage', 'today-picks', []);
  const [seen, setSeen] = useStored('localStorage', 'today-seen', []);
  const [room, setRoom] = useStored('localStorage', 'today-vote', { people: 6, votes: [], nick: '', includeLacking: false, guest: false });
  const [seenBefore] = useState(seen); // 이번에 본 게임 때문에 보는 도중 순서가 바뀌지 않게 한다
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [notice, setNotice] = useState('');
  const [trayMessage, setTrayMessage] = useState('');

  const { people, mode } = table;
  const active = Math.min(table.active, people - 1);
  const friends = useMemo(
    () => Array.from({ length: people }, (_, i) => ({
      name: profile.names[i] || `친구 ${i + 1}`,
      custom: profile.names[i] ?? '',
      tags: (table.tags[i] ?? []).filter((t) => tagName.has(t)),
      owned: profile.owned[i] ?? [],
    })),
    [people, profile, table.tags, tagName],
  );
  const result = useMemo(() => recommend({ games, friends, mode, seen: seenBefore, seed, now }), [games, friends, mode, seenBefore, seed, now]);
  const popular = useMemo(() => popularTags(games, people), [games, people]);
  const chosen = useMemo(() => new Set(friends.flatMap((f) => f.tags)), [friends]);

  // 조건이 바뀌면 첫 다섯 개부터 다시 보여준다
  const resetKey = JSON.stringify([people, mode, friends.map((f) => f.tags)]);
  const [paging, setPaging] = useState({ key: resetKey, pages: 1 });
  const pages = paging.key === resetKey ? paging.pages : 1;

  const shownIds = result.rows.slice(0, pages * 5).map((r) => r.game.id).join();
  useEffect(() => {
    if (view !== 'recommend' || !shownIds) return;
    const ids = shownIds.split(',');
    setSeen((old) => (ids.every((id) => old.includes(id)) ? old : [...old.filter((id) => !ids.includes(id)), ...ids].slice(-SEEN_MAX)));
  }, [shownIds, view, setSeen]);

  const candidates = V.sortCandidates(picks.map((id) => byId.get(id)).filter(Boolean));
  const setTags = (list) => setTable((t) => ({ ...t, tags: Array.from({ length: Math.max(t.tags.length, active + 1) }, (_, i) => (i === active ? list : t.tags[i] ?? [])) }));
  const updateRoom = (change) => setRoom((r) => ({ ...r, ...change }));
  const go = (next) => {
    setShowFriends(false);
    setView(next);
    window.scrollTo(0, 0);
  };

  /** 후보를 바꾼다. 모아둔 투표는 지우고, 지웠으면 알려줄 문장을 돌려준다. */
  const changePicks = (ids, change) => {
    const cleared = room.votes.length;
    setPicks(ids);
    updateRoom({ votes: [], ...change });
    return cleared ? `후보가 바뀌어서 모아둔 투표 ${cleared}개를 지웠어요.` : '';
  };
  const pick = (id) => {
    if (!picks.includes(id) && candidates.length >= V.MAX_CANDIDATES) {
      setTrayMessage(`${V.MAX_CANDIDATES}개까지만 담을 수 있어요. 하나를 빼고 담아주세요.`);
      return;
    }
    setTrayMessage(changePicks(toggle(candidates.map((g) => g.id), id), { guest: false }));
  };
  const openVote = () => {
    if (!room.guest) updateRoom({ people: Math.max(people, room.votes.length) });
    setNotice('');
    go('vote');
  };

  /** 받은 링크나 코드로 후보를 불러온다. 읽었으면 true */
  const receive = (text) => {
    const code = V.decodeCandidates(text, [...byId.values()]);
    if (!code) return false;
    go('vote');
    if (code.missing) {
      setNotice('이 기기의 게임 목록에 없는 후보가 있어요. 새로고침한 뒤 링크를 다시 열어주세요.');
      return true;
    }
    const same = V.ballotMark(code.games) === V.ballotMark(candidates) && code.games.length === candidates.length && code.games.every((g) => picks.includes(g.id));
    setNotice(same ? '' : changePicks(code.games.map((g) => g.id), { guest: true, people: code.people }));
    return true;
  };
  useEffect(() => {
    const read = () => {
      const { hash, pathname, search } = window.location;
      if (!hash.startsWith('#v-')) return;
      if (!receive(hash)) {
        go('vote');
        setNotice('투표 링크를 못 읽었어요. 받은 링크를 끝까지 복사했는지 확인해 주세요.');
      }
      window.history.replaceState(null, '', pathname + search);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  });

  const [title, subtitle] = TITLES[view];
  return (
    <div className={showFriends ? 'app show-mem' : 'app'}>
      <div className="rail" aria-hidden="true"><div className="logo">뭐</div></div>
      <aside className="chan">
        <h1 className="title">오늘 뭐 하지</h1>
        <nav aria-label="채널">
          <button aria-current={view === 'recommend'} onClick={() => go('recommend')}><span aria-hidden="true">#</span>추천</button>
          <button aria-current={view === 'vote'} onClick={openVote}><span aria-hidden="true">#</span>투표{candidates.length > 0 && <span className="count">{candidates.length}</span>}</button>
          <button disabled><span aria-hidden="true">#</span>기록<span className="later">준비 중</span></button>
        </nav>
      </aside>

      <main className="main">
        <header className="top"><b># {title}</b><span>{subtitle}</span></header>
        <div className="feed">
          {view === 'recommend' ? (
            <Recommend
              people={people}
              onPeople={(n) => setTable((t) => ({ ...t, people: n }))}
              mode={mode}
              onMode={(m) => setTable((t) => ({ ...t, mode: m }))}
              result={result}
              tasted={friends.filter((f) => f.tags.length).length}
              pages={pages}
              onMore={() => setPaging({ key: resetKey, pages: pages + 1 })}
              resetKey={resetKey}
              stale={stale}
              cardProps={(game) => ({
                friendName: friends[active].name,
                owns: friends[active].owned.includes(game.id),
                onOwn: (id) => setProfile((p) => ({ ...p, owned: Array.from({ length: Math.max(p.owned.length, active + 1) }, (_, i) => (i === active ? toggle(p.owned[i] ?? [], id) : p.owned[i] ?? [])) })),
                picked: picks.includes(game.id),
                onPick: pick,
                tagName,
                chosen,
                now,
              })}
            />
          ) : (
            <Vote
              key={candidates.map((g) => g.id).join()}
              games={candidates}
              room={room}
              onRoom={updateRoom}
              onCode={receive}
              notice={notice}
              onFind={() => go('recommend')}
              onReset={() => {
                setPicks([]);
                updateRoom({ votes: [], guest: false });
                go('recommend');
              }}
            />
          )}
        </div>
        {view === 'recommend' && (
          <div className="compose">
            {(candidates.length > 0 || trayMessage) && (
              <div className="tray">
                <span role="status">{trayMessage || `담은 게임 ${candidates.length}개${candidates.length < V.MIN_CANDIDATES ? ' · 하나 더 담으면 투표할 수 있어요' : ''}`}</span>
                {candidates.length >= V.MIN_CANDIDATES && <button className="go" onClick={openVote}>투표 열기</button>}
              </div>
            )}
            <TagPicker
              key={active}
              friendName={friends[active].name}
              mine={friends[active].tags}
              onToggle={(id) => setTags(toggle(friends[active].tags, id))}
              onClear={() => setTags([])}
              tags={tags}
              tagName={tagName}
              popular={popular}
              people={people}
              folded={table.folded}
              onFold={(folded) => setTable((t) => ({ ...t, folded }))}
            />
          </div>
        )}
      </main>

      <Friends
        friends={friends}
        active={active}
        tagName={tagName}
        onSelect={(i) => {
          setTable((t) => ({ ...t, active: i, folded: false }));
          go('recommend');
        }}
        onRename={(i, name) => setProfile((p) => ({ ...p, names: Array.from({ length: Math.max(p.names.length, i + 1) }, (_, k) => (k === i ? name : p.names[k] ?? '')) }))}
      />

      <nav className="tabs" aria-label="화면 바꾸기">
        <button aria-current={!showFriends && view === 'recommend'} onClick={() => go('recommend')}>추천</button>
        <button aria-current={showFriends} onClick={() => { setShowFriends(true); window.scrollTo(0, 0); }}>친구</button>
        <button aria-current={!showFriends && view === 'vote'} onClick={openVote}>투표{candidates.length > 0 && ` ${candidates.length}`}</button>
      </nav>
    </div>
  );
}
