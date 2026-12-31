export const won = (amount) => `₩${amount.toLocaleString('ko-KR')}`;
export const day = (date) => {
  const [, month, dayOfMonth] = date.split('-').map(Number);
  return `${month}월 ${dayOfMonth}일`;
};
export function playersText(game) {
  if (game.maxPlayers == null) return '정확한 멀티플레이 인원을 확인할 수 없어요';
  if (game.playersSource === 'estimated') return `스팀에는 최대 ${game.maxPlayers}명`;
  if (game.splitModes?.length) return `${game.maxPlayers}명까지, ${game.splitModes.join('·')}명은 내전`;
  if (game.maxPlayers >= 64) return game.playersNote ?? '인원 넉넉';
  const range = game.minPlayers > 1 ? `${game.minPlayers}~${game.maxPlayers}명` : `최대 ${game.maxPlayers}명`;
  return game.playersNote ? `${range} · ${game.playersNote}` : range;
}
