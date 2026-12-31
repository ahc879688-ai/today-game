import { useMemo, useState } from 'react';

const FIRST = 24; // 한 줄로 옆으로 넘겨 본다

export default function TagPicker({ friendName, mine, onToggle, onClear, tags, tagName, popular, folded, onFold }) {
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
  const open = Boolean(q) || showAll;
  const rest = open ? list : list.filter((id) => !mine.includes(id)); // 한 줄일 때는 담은 태그가 앞에 이미 있다
  return (
    <div className={open ? 'box' : 'box line'}>
      <div className="box-head">
        <b>{friendName}</b>
        <input className="search" type="search" placeholder="태그 검색 (예: 공포)" aria-label={`${friendName}의 태그 검색`} autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
        {!q && <button className="chip small" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? '간략히' : '전체'}</button>}
        <button className="chip small" aria-expanded="true" onClick={() => { setShowAll(false); setQuery(''); onFold(true); }}>접기</button>
      </div>
      <div className="box-scroll">
        {open && <div className="meta" role="status">{q ? `검색 결과 ${list.length}개` : `스팀 태그 전체 ${tags.length}개`}</div>}
        <div className="chips">
          {mine.map((id) => (
            <button key={`mine-${id}`} className="chip on" aria-label={`${tagName.get(id)} 빼기`} onClick={() => onToggle(id)}>✓ {tagName.get(id)} ✕</button>
          ))}
          {mine.length > 0 && <button className="chip dashed" onClick={onClear}>비우기</button>}
          {rest.map((id) => {
            const on = mine.includes(id);
            return <button key={id} className={on ? 'chip on' : 'chip'} aria-pressed={on} onClick={() => onToggle(id)}>{on && '✓ '}{tagName.get(id)}</button>;
          })}
          {q && !list.length && <span className="meta">맞는 태그가 없어요</span>}
        </div>
      </div>
    </div>
  );
}
