import { MOD_FROM } from '../shared/mods.js';

export const won = (amount) => `₩${amount.toLocaleString('ko-KR')}`;
export const day = (date) => {
  const [, month, dayOfMonth] = date.split('-').map(Number);
  return `${month}월 ${dayOfMonth}일`;
};
/** 최대 인원을 짧게. 확인된 게임에만 쓴다. */
function maxText(game) {
  const text = game.splitModes?.length
    ? `${game.maxPlayers}명까지, ${game.splitModes.join('·')}명은 내전`
    : game.maxPlayers >= 64 ? '인원 넉넉' : game.minPlayers > 1 ? `${game.minPlayers}~${game.maxPlayers}명` : `최대 ${game.maxPlayers}명`;
  return game.playersNote ? `${text} · ${game.playersNote}` : text;
}

/** 카드 맨 위의 인원 띠에 쓸 말. 색을 못 봐도 알 수 있게 기호와 글을 함께 쓴다. */
export function playersNotice(status, game, people) {
  switch (status) {
    case 'ok':
      return { icon: '✓', title: `${people}명 가능 · 확인됨`, detail: maxText(game) };
    case 'mod':
      return { icon: '!', title: `${people}명은 모드 필요`, detail: MOD_FROM[game.id] > 2 ? `모드가 없으면 최대 ${MOD_FROM[game.id] - 1}명` : '모드가 없으면 혼자 하는 게임' };
    case 'likely':
      return { icon: '?', title: '인원 확인 안 됨', detail: `스팀 글에는 최대 ${game.maxPlayers}명` };
    case 'over':
      return { icon: '✕', title: `${people}명은 안 될 수 있어요`, detail: `스팀 글에는 최대 ${game.maxPlayers}명` };
    case 'no':
      return { icon: '✕', title: `${people}명은 안 돼요`, detail: maxText(game) };
    default:
      return { icon: '?', title: '인원 확인 안 됨', detail: `${people}명이 되는지 몰라요` };
  }
}

export const reviewText = ({ review }) => review?.count ? `한국어 평가 ${review.count.toLocaleString('ko-KR')}개 중 ${review.percent}% 긍정` : '';
