import { useEffect, useRef, useState } from 'react';
import { MAX_PEOPLE, MIN_PEOPLE, PAGE_SIZE, pageOf } from '../../shared/recommend.js';
import Bot from './Bot.jsx';
import GameCard from './GameCard.jsx';

const MODES = [['mix', '섞어서'], ['free', '무료'], ['sale', '할인']];
const ALL_STEP = 40;

function People({ people, onChange }) {
  const [draft, setDraft] = useState(null); // 적는 중인 글자
  const [wrong, setWrong] = useState(false);
  const change = (text) => {
    const n = Number(text);
    const ok = Number.isInteger(n) && n >= MIN_PEOPLE && n <= MAX_PEOPLE;
    setWrong(text !== '' && !ok);
    setDraft(ok ? null : text);
    if (ok) onChange(n);
  };
  return (
    <>
      <div className="step">
        <button aria-label="한 명 줄이기" disabled={people <= MIN_PEOPLE} onClick={() => change(people - 1)}>−</button>
        <input
          type="number" inputMode="numeric" min={MIN_PEOPLE} max={MAX_PEOPLE} aria-label="인원" aria-invalid={wrong}
          value={draft ?? people}
          onFocus={(e) => e.target.select()}
          onChange={(e) => change(e.target.value)}
          onBlur={() => setDraft(null)}
        />
        <button aria-label="한 명 늘리기" disabled={people >= MAX_PEOPLE} onClick={() => change(people + 1)}>+</button>
        <span>명</span>
      </div>
      <p className="error" role="alert">{wrong && '2명부터 20명까지 넣어주세요'}</p>
    </>
  );
}

/** 색이 무슨 뜻인지와 몇 개씩 있는지 */
function Legend({ rows }) {
  const count = (...list) => rows.filter((r) => list.includes(r.status)).length;
  const items = [['ok', '✓', '인원 확인됨', count('ok')], ['unknown', '?', '확인 안 됨', count('unknown', 'likely', 'mod')], ['over', '✕', '안 될 수 있음', count('over')]];
  return (
    <ul className="legend" aria-label="인원 표시">
      {items.filter(([, , , n]) => n > 0).map(([status, icon, text, n]) => <li key={status} className={status}><i aria-hidden="true">{icon}</i>{text} {n}개</li>)}
    </ul>
  );
}

function intro({ index, page, rows, people, tasted }) {
  if (!rows.length) return `${people}명이 할 게임이 여기엔 없어요. 보기 종류나 인원을 바꿔보세요.`;
  if (page.restarted) return '조건에 맞는 게임을 모두 보여줬어요. 처음부터 다시 보여줄게요.';
  if (tasted && !rows[0].matched) return '담은 태그에 맞는 게임이 아직 없어요. 대신 이런 게임은 어때요?';
  if (tasted && !page.rows[0].matched) return '취향에 맞는 게임은 다 보여줬어요. 이런 게임도 있어요.';
  if (index) return '이런 게임도 있어요.';
  return tasted
    ? `태그를 담은 ${tasted}명의 취향에 맞는 게임이에요.`
    : `${people}명이면 이런 게임 어때요? 땡기는 태그를 담으면 바로 바뀌어요.`;
}

export default function Recommend({ people, onPeople, mode, onMode, result, tasted, pages, onMore, resetKey, stale, cardProps }) {
  const { rows, hiddenAdult } = result;
  const [openedAt] = useState(() => new Date());
  const [allCount, setAllCount] = useState(0); // 전부 보기에서 펼친 개수. 0이면 접힘
  const last = useRef(null);
  const [shownPages, setShownPages] = useState(pages);
  const [shownKey, setShownKey] = useState(resetKey);
  if (shownKey !== resetKey) {
    setShownKey(resetKey);
    setAllCount(0);
  }
  useEffect(() => {
    if (pages > shownPages) last.current?.scrollIntoView({ block: 'start' });
    if (pages !== shownPages) setShownPages(pages);
  }, [pages, shownPages]);

  const card = (row) => <GameCard key={row.game.id} row={row} people={people} {...cardProps(row.game)} />;
  return (
    <>
      <Bot at={openedAt}>
        <p>몇 명이서 해요?</p>
        <People people={people} onChange={onPeople} />
        <div className="modes" role="group" aria-label="보기 종류">
          {MODES.map(([id, name]) => (
            <button key={id} aria-pressed={mode === id} onClick={() => onMode(id)}>{name}</button>
          ))}
        </div>
      </Bot>
      <p className="sr-only" role="status">
        {rows.length ? `조건에 맞는 게임 ${rows.length}개. 첫 번째 추천은 ${rows[0].game.name}` : '조건에 맞는 게임이 없어요'}
      </p>
      {Array.from({ length: pages }, (_, index) => {
        const page = pageOf(rows, index);
        return (
          <Bot key={index} at={openedAt} ref={index === pages - 1 ? last : undefined}>
            <p>
              {intro({ index, page, rows, people, tasted })}{' '}
              {rows.length > 0 && <span className="meta">{rows.length}개 중 {page.start + 1}~{page.start + page.rows.length}번째</span>}
            </p>
            {index === 0 && stale && <p className="notice">목록을 새로 받지 못했어요. 마지막으로 받은 목록으로 추천해요.</p>}
            {index === 0 && hiddenAdult > 0 && <p className="notice">성인용 게임 {hiddenAdult}개를 숨겼어요. 모두 성인 인증을 하면 보여요. 성인 인증은 아직 준비 중이에요.</p>}
            {index === 0 && <Legend rows={rows} />}
            <ul className="cards">{page.rows.map(card)}</ul>
          </Bot>
        );
      })}
      {rows.length > PAGE_SIZE && (
        <div className="more">
          <button className="go" onClick={onMore}>다른 게임 추천받기</button>
          <button aria-expanded={allCount > 0} onClick={() => setAllCount(allCount ? 0 : ALL_STEP)}>
            {allCount ? '전부 보기 닫기' : `전부 보기 (${rows.length}개)`}
          </button>
        </div>
      )}
      {allCount > 0 && (
        <Bot>
          <p>조건에 맞는 게임 {rows.length}개예요.</p>
          <ul className="cards even">{rows.slice(0, allCount).map(card)}</ul>
          {allCount < rows.length && <button className="wide" onClick={() => setAllCount(allCount + ALL_STEP)}>더 보기 ({rows.length - allCount}개 남음)</button>}
        </Bot>
      )}
    </>
  );
}
