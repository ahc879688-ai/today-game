import { useState } from 'react';
import { NICK_MAX } from '../../shared/votes.js';

export default function Friends({ friends, active, onSelect, onRename, tagName }) {
  const [editing, setEditing] = useState(false);
  return (
    <aside className="mem" aria-label="친구 목록">
      <h2>친구 {friends.length}명 · 누르면 그 친구의 태그를 담아요</h2>
      <ul>
        {friends.map((friend, i) => (
          <li key={i} className={i === active ? 'friend turn' : 'friend'}>
            <button className="friend-main" aria-pressed={i === active} onClick={() => { setEditing(false); onSelect(i); }}>
              <span className="pic" aria-hidden="true">{friend.custom ? [...friend.custom][0] : i + 1}</span>
              <span className="t">
                <b>{friend.name}{i === active && ' · 담는 중'}</b>
                <span>{friend.tags.length ? friend.tags.map((t) => tagName.get(t)).join(', ') : '아직 안 담음'}</span>
              </span>
            </button>
            {i === active && !editing && <button className="chip small" onClick={() => setEditing(true)}>이름 바꾸기</button>}
            {i === active && editing && (
              <form onSubmit={(e) => { e.preventDefault(); onRename(i, new FormData(e.currentTarget).get('name').trim()); setEditing(false); }}>
                <input name="name" className="search" aria-label="친구 이름" maxLength={NICK_MAX} defaultValue={friend.custom} placeholder={friend.name} autoFocus autoComplete="off" />
                <button className="go">저장</button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </aside>
  );
}
