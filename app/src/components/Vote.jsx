import { useEffect, useRef, useState } from 'react';
import { priceNow } from '../../shared/recommend.js';
import * as V from '../../shared/votes.js';
import { won } from '../format.js';
import Bot from './Bot.jsx';
import GameImage from './GameImage.jsx';
import Players from './Players.jsx';

const priceText = (game) => {
  const price = priceNow(game);
  if (price.free) return '무료';
  return price.amount === null ? '유료' : `1인 ${won(price.amount)}`;
};

/** 복사가 막힌 브라우저에서는 직접 고를 수 있게 글을 그대로 보여준다. */
function CopyButton({ text, children, className }) {
  const [state, setState] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('done');
    } catch {
      setState('blocked');
    }
  };
  return (
    <div className="copy">
      <button className={className} onClick={copy}>{children}</button>
      <p className="meta" role="status">{state === 'done' && '복사했어요. 채팅방에 붙여넣으세요.'}{state === 'blocked' && '자동 복사가 막혔어요. 아래 글을 직접 복사해 주세요.'}</p>
      {state === 'blocked' && <textarea readOnly rows={4} value={text} aria-label="복사할 글" onFocus={(e) => e.target.select()} />}
    </div>
  );
}

function CodeInput({ onCode }) {
  const [wrong, setWrong] = useState(false);
  return (
    <>
      <label htmlFor="code-in">받은 투표 링크나 코드</label>
      <input
        id="code-in" className="search" autoComplete="off" placeholder="v-로 시작하는 코드"
        onChange={(e) => {
          const text = e.target.value;
          const ok = text.trim() !== '' && onCode(text);
          setWrong(text.trim() !== '' && !ok);
        }}
      />
      <p className="error" role="alert">{wrong && '코드를 못 읽었어요. 받은 글을 그대로 붙여넣어 주세요.'}</p>
    </>
  );
}

function Ballot({ games, people, name, onDone, onCancel }) {
  const seconds = V.voteSeconds(games.length);
  const [order] = useState(() => {
    const list = games.map((_, i) => i);
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  });
  const [endsAt] = useState(() => Date.now() + seconds * 1000);
  const [left, setLeft] = useState(seconds);
  const [step, setStep] = useState(0);
  const [vote, setVote] = useState({ name, choices: games.map(() => V.ANY), veto: -1, lacks: games.map(() => false) });
  const done = useRef(false);
  const finish = (result) => {
    if (done.current) return;
    done.current = true;
    onDone(result);
  };
  useEffect(() => {
    const timer = setInterval(() => setLeft(Math.max(0, (endsAt - Date.now()) / 1000)), 200);
    return () => clearInterval(timer);
  }, [endsAt]);
  useEffect(() => {
    if (left === 0) finish(vote); // 시간이 끝나면 못 고른 게임은 "상관없음"
  });

  const index = order[step];
  const game = games[index];
  const choose = (choice, veto = vote.veto) => {
    const next = { ...vote, veto, choices: vote.choices.with(index, choice) };
    setVote(next);
    if (step + 1 === games.length) finish(next);
    else setStep(step + 1);
  };
  const vetoedHere = vote.veto === index;
  return (
    <div className="ballot">
      <div className="ballot-top"><b>{step + 1} / {games.length}</b><span className="clock" role="timer">{Math.ceil(left)}초</span></div>
      <div className="bar"><i style={{ width: `${(left / seconds) * 100}%` }} /></div>
      <div className="card" key={game.id}>
        <Players game={game} people={people} />
        <GameImage game={game} />
        <div className="in" aria-live="polite">
          <h3>{game.name}</h3>
          <div className="meta">{[priceText(game), game.genre].filter(Boolean).join(' · ')}</div>
          <p>{game.desc}</p>
        </div>
      </div>
      <div className="choices">
        <button className="no" onClick={() => choose(V.NO)}>싫어</button>
        <button onClick={() => choose(V.ANY)}>상관없음</button>
        <button className="go" onClick={() => choose(V.YES)}>하자</button>
      </div>
      <div className="choices two">
        {!game.free && (
          <button aria-pressed={vote.lacks[index]} className={vote.lacks[index] ? 'picked' : undefined} onClick={() => setVote({ ...vote, lacks: vote.lacks.with(index, !vote.lacks[index]) })}>
            {vote.lacks[index] && '✓ '}이 게임 없어요
          </button>
        )}
        <button disabled={vote.veto >= 0 && !vetoedHere} onClick={() => (vetoedHere ? setVote({ ...vote, veto: -1 }) : choose(V.NO, index))}>
          {vetoedHere ? '거부권 취소' : vote.veto >= 0 ? '거부권 이미 씀' : '거부권 쓰기 (1번)'}
        </button>
      </div>
      <div className="row">
        <button className="quiet" disabled={!step} onClick={() => setStep(step - 1)}>이전 카드</button>
        <button className="quiet" onClick={onCancel}>그만두기</button>
      </div>
    </div>
  );
}

function Result({ people, winner, rows, rerolled, missing, onReroll, onBack, onReset }) {
  const others = rows.filter((r) => !r.out).length;
  return (
    <>
      <Bot>
        {winner ? <p className="big">오늘은 이거예요: {winner.game.name}</p> : <p className="big">남은 게임이 없어요</p>}
        {winner ? (
          <>
            <div className="card solo"><Players game={winner.game} people={people} /><GameImage key={winner.game.id} game={winner.game} /></div>
            <p>
              하자 {winner.yes}표, 싫어 {winner.no}표.
              {winner.saved && ' 모든 후보가 거부권을 받아서, 가장 적게 받은 게임 중에서 골랐어요.'}
              {winner.ties > 1 && ` 동점 ${winner.ties}개 중에서 뽑았어요.`}
              {winner.toBuy > 0 && ` ${winner.toBuy}명은 사야 해요 (${priceText(winner.game)}).`}
              {missing > 0 && ` 투표 안 한 ${missing}명은 "상관없음"으로 봤어요.`}
            </p>
            <a className="link" href={winner.game.url} target="_blank" rel="noopener noreferrer">{winner.game.nonSteam ? '공식 사이트' : '스팀에서 보기'}</a>
          </>
        ) : <p>인원을 바꾸거나, 없는 사람이 있는 게임도 결과에 넣어보세요.</p>}
      </Bot>
      <Bot>
        <ol className="rank">
          {rows.map((r) => <li key={r.game.id} className={r.out ? 'out' : undefined}><b>{r.game.name}</b><span>{r.out || `하자 ${r.yes} · 싫어 ${r.no}`}</span></li>)}
        </ol>
        <div className="row">
          {winner && <CopyButton className="go" text={`오늘 할 게임: ${winner.game.name}`}>결과 복사</CopyButton>}
          <button disabled={rerolled || others < 2} onClick={onReroll}>{rerolled ? '다시 뽑기 끝' : '다시 뽑기 (1번)'}</button>
          <button onClick={onBack}>투표 모으기로</button>
          <button onClick={onReset}>새로 시작</button>
        </div>
      </Bot>
    </>
  );
}

/** 비밀 투표 화면 전체. games는 코드 순서로 정렬된 후보다. */
export default function Vote({ games, room, onRoom, onCode, notice, onReset, onFind }) {
  const [stage, setStage] = useState('home');
  const [fromHost, setFromHost] = useState(false);
  const [mine, setMine] = useState(null);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState(null);
  const top = useRef(null);
  useEffect(() => { top.current?.scrollIntoView({ block: 'start' }); }, [stage]);

  if (games.length < V.MIN_CANDIDATES) {
    return (
      <Bot>
        {notice && <p className="notice" role="status">{notice}</p>}
        <p>게임을 2개부터 8개까지 담으면 투표를 열 수 있어요. {games.length === 1 && '하나만 더 담아주세요.'}</p>
        <button className="go" onClick={onFind}>게임 담으러 가기</button>
        <CodeInput onCode={onCode} />
      </Bot>
    );
  }

  const { people, votes, nick, includeLacking } = room;
  const seconds = V.voteSeconds(games.length);
  const code = V.encodeCandidates(people, games);
  const link = `${new URL('./vote.html', window.location.href).href.split('#')[0]}#${code}`;
  const missing = Math.max(0, people - votes.length);

  const put = (list) => {
    const names = new Set(list.map((v) => v.name));
    const merged = [...votes.filter((v) => !names.has(v.name)), ...new Map(list.map((v) => [v.name, v])).values()];
    onRoom({ votes: merged, people: Math.min(20, Math.max(people, merged.length)) });
    return list.length + votes.length - merged.length; // 같은 닉네임이라 바뀐 수
  };
  const start = () => {
    const name = V.cleanNick(nick);
    if (!name) {
      setMessage('닉네임을 적어주세요.');
      return;
    }
    setMessage('');
    onRoom({ nick: name });
    setStage('ballot');
  };
  const finished = (vote) => {
    if (fromHost) {
      put([vote]);
      setFromHost(false);
      onRoom({ nick: '' });
      setMessage(`${vote.name}의 투표를 넣었어요.`);
      setStage('host');
    } else {
      setMine(vote);
      setStage('done');
    }
  };
  const paste = (text) => {
    if (!text.trim()) return setMessage('');
    const found = V.parseChat(text, games);
    const replaced = found.votes.length ? put(found.votes) : 0;
    const parts = [
      found.votes.length ? `${found.votes.length}명 투표를 넣었어요.` : '',
      replaced ? `닉네임이 같은 ${replaced}개는 나중 것으로 바꿨어요.` : '',
      found.other ? `${found.other}개는 다른 후보로 한 투표라서 뺐어요.` : '',
      found.broken ? `${found.broken}개는 글자가 틀려서 못 읽었어요.` : '',
    ].filter(Boolean);
    return setMessage(parts.join(' ') || '투표 코드가 안 보여요. [닉네임:코드] 모양 그대로 붙여넣어 주세요.');
  };
  const decide = (skip = -1) => {
    const rows = V.tally(votes, people, games, includeLacking);
    setResult({ rows, winner: V.pickWinner(rows, skip), rerolled: skip >= 0 });
    setStage('result');
  };

  return (
    <div ref={top} className="vote">
      {stage === 'home' && (
        <>
          <Bot>
            {notice && <p className="notice" role="status">{notice}</p>}
            <p className="big">오늘 할 게임 투표</p>
            <p>후보 {games.length}개예요. 각자 몰래 투표하고, 싫어하는 사람이 가장 적은 게임을 뽑아요.</p>
            <ul className="cards tiny">
              {games.map((g) => (
                <li className="card" key={g.id}>
                  <Players game={g} people={people} />
                  <GameImage game={g} />
                  <div className="in"><b>{g.name}</b><span className="meta">{priceText(g)}</span></div>
                </li>
              ))}
            </ul>
          </Bot>
          {!room.guest && (
            <Bot>
              <p>친구들에게 이 글을 보내주세요. 같은 후보로 투표할 수 있어요.</p>
              <CopyButton text={`오늘 할 게임 투표해줘! (${games.length}개, ${seconds}초)\n${games.map((g) => `- ${g.name}`).join('\n')}\n${link}\n링크가 안 열리면 투표 칸에 이 코드를 넣어줘: ${code}`}>친구들에게 보낼 글 복사</CopyButton>
              <code className="code small">{code}</code>
            </Bot>
          )}
          <Bot>
            <label htmlFor="nick">닉네임</label>
            <input id="nick" className="search" maxLength={V.NICK_MAX} autoComplete="off" placeholder="친구들이 아는 이름" value={nick} onChange={(e) => onRoom({ nick: e.target.value })} />
            <p className="error" role="alert">{message}</p>
            <div className="row">
              <button className="go" onClick={start}>{seconds}초 투표 시작</button>
              <button onClick={() => { setMessage(''); setFromHost(false); setStage('host'); }}>투표 모아서 결과 보기</button>
            </div>
            <details><summary>다른 투표 코드 넣기</summary><CodeInput onCode={onCode} /></details>
          </Bot>
        </>
      )}

      {stage === 'ballot' && <Ballot games={games} people={people} name={V.cleanNick(nick)} onDone={finished} onCancel={() => setStage(fromHost ? 'host' : 'home')} />}

      {stage === 'done' && (
        <Bot>
          <p className="big">투표 끝!</p>
          <p>아래 코드를 채팅방에 붙여주세요. 코드만 봐서는 뭘 골랐는지 알 수 없어요.</p>
          <code className="code">{V.encodeVote(mine, games)}</code>
          <CopyButton className="go" text={V.encodeVote(mine, games)}>코드 복사</CopyButton>
          <div className="row">
            <button onClick={() => { put([mine]); setMessage(`${mine.name}의 투표를 넣었어요.`); setStage('host'); }}>이 기기에서 모으기</button>
            <button onClick={() => setStage('home')}>다시 투표</button>
          </div>
        </Bot>
      )}

      {stage === 'host' && (
        <>
          <Bot>
            <p className="big">투표 모으기</p>
            <label htmlFor="paste">채팅 내용을 통째로 붙여넣으세요. 투표 코드만 골라내요.</label>
            <textarea id="paste" rows={4} onChange={(e) => paste(e.target.value)} />
            <p className="notice" role="status">{message}</p>
            <ul className="chips">
              {votes.map((v) => (
                <li key={v.name}><button className="chip" aria-label={`${v.name} 투표 빼기`} onClick={() => onRoom({ votes: votes.filter((o) => o !== v) })}>{v.name} ✕</button></li>
              ))}
            </ul>
            <button onClick={() => { onRoom({ nick: '' }); setMessage(''); setFromHost(true); setStage('pass'); }}>이 폰을 넘겨서 다음 사람 투표</button>
          </Bot>
          <Bot>
            <p>오늘 같이 할 인원</p>
            <div className="step">
              <button aria-label="한 명 줄이기" disabled={people <= Math.max(2, votes.length)} onClick={() => onRoom({ people: people - 1 })}>−</button>
              <b>{people}</b>
              <button aria-label="한 명 늘리기" disabled={people >= 20} onClick={() => onRoom({ people: people + 1 })}>+</button>
              <span>명</span>
            </div>
            <p className="meta">{missing ? `아직 ${missing}명이 투표 안 했어요. 지금 정하면 "상관없음"으로 봐요.` : '모두 투표했어요.'}</p>
            <label className="own"><input type="checkbox" checked={includeLacking} onChange={(e) => onRoom({ includeLacking: e.target.checked })} />없는 사람이 있는 유료 게임도 결과에 넣기</label>
            <div className="row">
              <button className="go" disabled={!votes.length} onClick={() => decide()}>결정하기</button>
              <button onClick={() => { setMessage(''); setStage('home'); }}>후보 보기</button>
            </div>
          </Bot>
        </>
      )}

      {stage === 'pass' && (
        <Bot>
          <p className="big">다음 사람 차례예요</p>
          <label htmlFor="nick2">닉네임</label>
          <input id="nick2" className="search" maxLength={V.NICK_MAX} autoComplete="off" value={nick} onChange={(e) => onRoom({ nick: e.target.value })} />
          <p className="error" role="alert">{message}</p>
          <div className="row">
            <button className="go" onClick={start}>{seconds}초 투표 시작</button>
            <button onClick={() => { setMessage(''); setFromHost(false); setStage('host'); }}>돌아가기</button>
          </div>
        </Bot>
      )}

      {stage === 'result' && (
        <Result {...result} people={people} missing={missing} onReroll={() => decide(result.winner.index)} onBack={() => { setMessage(''); setStage('host'); }} onReset={onReset} />
      )}
    </div>
  );
}
