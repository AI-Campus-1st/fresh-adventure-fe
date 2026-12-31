// 도입 검토 두더지 (DESIGN §6.1, §14.5).
// - ReviewMole: 대기 두더지, shown with "… 값을 넣으면 계산해요" before the first calculation.
// - ResultMole: 결과 카드 오른쪽 — 남을 때 만세(반짝 눈·반짝이, 콩콩), 손해일 때 축 처짐(비구름, 흔들림).
// Shared mole parts come from the hidden sprite (MoleSprite); the extra parts here are static markup, no user data.
// Motion stops under prefers-reduced-motion (base.css).
import { RESULT_MOLE_SYMBOLS, REVIEW_MOLE_BG, REVIEW_MOLE_FRONT } from './reviewMoleArt';
import { glassMole } from '../../components/common/moleGlass';

const use = (id: string) => <use width="200" height="200" href={`#fa-${id}`} />;

export function ReviewMole({ size = 140 }: { size?: number }) {
  return (
    <svg className="fa-mole sim-wait__mole" viewBox="10 24 180 180" width={size} height={size} aria-hidden="true">
      <g dangerouslySetInnerHTML={{ __html: glassMole(REVIEW_MOLE_BG) }} />
      {use('moleBody')}
      {use('cheeks')}
      {use('eyes')}
      {use('helmet')}
      <g dangerouslySetInnerHTML={{ __html: glassMole(REVIEW_MOLE_FRONT) }} />
    </svg>
  );
}

/** One per page (the result card), so the extra symbols live in its own <defs>. */
export function ResultMole({ loss }: { loss: boolean }) {
  return (
    <svg
      className={`fa-mole sim-hero__mole ${loss ? 'loss' : 'gain'}`}
      viewBox={loss ? '4 2 192 186' : '4 22 192 166'}
      aria-hidden="true"
    >
      <defs dangerouslySetInnerHTML={{ __html: glassMole(RESULT_MOLE_SYMBOLS) }} />
      {loss ? (
        <g className="sim-shiver">
          {use('moleBody')}
          {use('lossDroop')}
          {use('cheeks')}
          {use('sad')}
          {use('helmet')}
          {use('cloud')}
        </g>
      ) : (
        <>
          <g className="sim-hop">
            {use('arms')}
            {use('moleBody')}
            {use('cheeks')}
            {use('brightEyes')}
            {use('mouth')}
            {use('helmet')}
          </g>
          <g className="sim-twinkle">{use('sparkles')}</g>
        </>
      )}
    </svg>
  );
}
