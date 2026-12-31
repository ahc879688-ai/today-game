const clock = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' });

/** 뭐하지봇이 말하는 메시지 하나 */
export default function Bot({ at, children, ref }) {
  return (
    <article className="msg" ref={ref}>
      <div className="avatar" aria-hidden="true">뭐</div>
      <div>
        <div className="who">
          뭐하지봇<span className="bot">봇</span>
          {at && <time>{clock.format(at)}</time>}
        </div>
        {children}
      </div>
    </article>
  );
}
