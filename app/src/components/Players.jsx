import { playersStatus } from '../../shared/recommend.js';
import { playersNotice } from '../format.js';

/** 이 인원이 할 수 있는지, 확인된 정보인지 카드 맨 위에서 바로 보이게 한다. */
export default function Players({ game, people }) {
  const status = playersStatus(game, people);
  const { icon, title, detail } = playersNotice(status, game, people);
  return (
    <div className={`players ${status}`}>
      <i aria-hidden="true">{icon}</i>
      <div><b>{title}</b><span>{detail}</span></div>
    </div>
  );
}
