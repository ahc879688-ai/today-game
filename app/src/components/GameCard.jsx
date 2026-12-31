import { needsMod, playersUnconfirmed, priceNow } from '../../shared/recommend.js';
import { day, playersText, won } from '../format.js';
import GameImage from './GameImage.jsx';

export function PriceTag({ game, now }) {
  const price = priceNow(game, now);
  if (price.free) return <span className="tag ok">무료</span>;
  if (price.amount === null) return <span className="tag">유료 · 가격은 {game.nonSteam ? '공식 사이트' : '스팀'}에서 확인</span>;
  return (
    <>
      <span className={price.percent ? 'tag sale' : 'tag'}>
        {price.percent > 0 && `-${price.percent}% `}1인 {won(price.amount)}
      </span>
      {price.at && <span className="tag plain">{day(price.at)} 기준</span>}
    </>
  );
}

export default function GameCard({ row, people, friendName, owns, onOwn, picked, onPick, tagName, chosen, now }) {
  const { game } = row;
  const askOwner = game.nonSteam && !game.free; // 스팀 밖 유료 게임은 직접 체크한다
  return (
    <li className="card">
      <GameImage key={game.id} game={game} />
      <div className="in">
        <div className="tags">
          <PriceTag game={game} now={now} />
          {row.have > 0 && <span className="tag ok">보유 {row.have}/{people}</span>}
          {needsMod(game, people) && <span className="tag warn">{people}명은 모드 필요</span>}
          {playersUnconfirmed(game) && <span className="tag warn">인원 확인 안 됨</span>}
        </div>
        <h3>{game.name}</h3>
        <div className="meta">{[game.genre, playersText(game)].filter(Boolean).join(' · ')}</div>
        {game.desc && <p>{game.desc}</p>}
        {row.matched > 0 && (
          <p className="why">
            {people}명 중 {row.matched}명 취향: {row.reasons.map((r) => `${tagName.get(r.tag)} ${r.count}명`).join(', ')}
          </p>
        )}
        {row.have > 0 && row.toBuy > 0 && <p className="meta">{row.toBuy}명은 사야 해요</p>}
        <ul className="game-tags" aria-label="게임 태그">
          {game.tags.filter((t) => tagName.has(t)).map((t) => (
            <li key={t} className={chosen.has(t) ? 'on' : undefined}>{tagName.get(t)}</li>
          ))}
        </ul>
        {askOwner && (
          <label className="own">
            <input type="checkbox" checked={owns} onChange={() => onOwn(game.id)} />
            {friendName}: 가지고 있어요
          </label>
        )}
        <div className="act">
          <button className={picked ? 'picked' : undefined} aria-pressed={picked} aria-label={`${game.name} 투표에 담기`} onClick={() => onPick(game.id)}>
            {picked ? '✓ 담음' : '담기'}
          </button>
          <a href={game.url} target="_blank" rel="noopener noreferrer">{game.nonSteam ? '공식 사이트' : '스팀에서 보기'}</a>
        </div>
      </div>
    </li>
  );
}
