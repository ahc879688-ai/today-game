import { useState } from 'react';

/** 대표 이미지 → 예비 주소 → 게임 이름 카드 */
export default function GameImage({ game }) {
  const sources = [game.image, game.imageAlt].filter(Boolean);
  const [failed, setFailed] = useState(0);
  const src = sources[failed];
  return (
    <div className="img">
      <span>{game.name}</span>
      {src && <img key={src} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(failed + 1)} />}
    </div>
  );
}
