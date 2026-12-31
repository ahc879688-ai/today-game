import { useMemo, useState } from 'react';

const FIRST = 12;

export default function TagPicker({ friendName, mine, onToggle, onClear, tags, tagName, popular, people, folded, onFold }) {
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const ordered = useMemo(() => {
    const first = popular.filter((id) => tagName.has(id));
    const used = new Set(first);
    return [...first, ...tags.map((t) => t.id).filter((id) => !used.has(id))];
  }, [popular, tags, tagName]);

  if (folded) {
    return (
      <div className="box folded">
        <span>{friendName}의 태그 {mine.length}개{mine.length > 0 && ` · ${mine.map((t) => tagName.get(t)).join(', ')}`}</span>
        <button className="chip" aria-expanded="false" onClick={() => onFold(false)}>펼치기</button>
      </div>
    );
  }
  const q = query.trim().toLowerCase().replace(/\s/g, '');
  const list = q
    ? ordered.filter((id) => tagName.get(id).toLowerCase().replace(/\s/g, '').includes(q))
    : showAll ? ordered : ordered.slice(0, FIRST);
  const label = q ? `검색 결과 ${list.length}개` : showAll ? `스팀 태그 전체 ${tags.length}개` : `${people}명이 할 수 있는 게임에 많이 붙은 태그`;
  return (
    <div className="box">
      <div className="box-head">
        <span>{friendName}의 태그 · 땡기는 걸 모두 담아요</span>
        <button className="chip small" aria-expanded="true" onClick={() => { setShowAll(false); setQuery(''); onFold(true); }}>접기</button>
      </div>
      <input className="search" type="search" placeholder="태그 검색 (예: 공포, 로그라이크)" aria-label="태그 검색" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="box-scroll">
        <div className="chips mine">
          {mine.length === 0 && <span className="meta">아직 담은 태그가 없어요</span>}
          {mine.map((id) => (
            <button key={id} className="chip on" aria-label={`${tagName.get(id)} 빼기`} onClick={() => onToggle(id)}>✓ {tagName.get(id)} ✕</button>
          ))}
          {mine.length > 0 && <button className="chip dashed" onClick={onClear}>비우기</button>}
        </div>
        <div className="meta" role="status">{label}</div>
        <div className="chips">
          {list.map((id) => {
            const on = mine.includes(id);
            return <button key={id} className={on ? 'chip on' : 'chip'} aria-pressed={on} onClick={() => onToggle(id)}>{on && '✓ '}{tagName.get(id)}</button>;
          })}
          {q && !list.length && <span className="meta">맞는 태그가 없어요</span>}
          {!q && <button className="chip dashed" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? '간략히' : '더보기'}</button>}
        </div>
      </div>
    </div>
  );
}
