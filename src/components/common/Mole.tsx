// 땅굴 탐험대 mascot (DESIGN §6.1). The SVG shapes live in one hidden sprite; each Mole reuses them.
import { MOLE_DEFS } from './moleSprite';
import { glassMole } from './moleGlass';

const use = (id: string) => <use width="200" height="200" href={`#fa-${id}`} />;

/** Render once near the root. Holds the gradients and shapes every Mole refers to. */
export function MoleSprite() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      {/* Static markup copied from the approved sample; contains no user data. */}
      <defs dangerouslySetInnerHTML={{ __html: glassMole(MOLE_DEFS) }} />
    </svg>
  );
}

interface MoleProps {
  size: number;
  mood?: 'happy' | 'sad';
  /** Accessible name. Without it the mole is decorative and hidden from screen readers. */
  label?: string;
  className?: string;
}

export function Mole({ size, mood = 'happy', label, className }: MoleProps) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };
  return (
    <svg className={['fa-mole', className].filter(Boolean).join(' ')} viewBox="36 34 128 152" width={size} height={size} {...a11y}>
      {use('moleBody')}
      {use('cheeks')}
      {use(mood === 'sad' ? 'sad' : 'eyes')}
      {use('helmet')}
    </svg>
  );
}

/** Empty or locked scene: a tunnel with empty gem slots and a mole peeking from a hole (DESIGN §6.1). */
export function EmptyTunnel() {
  const gem = 'M-12 -4l5-7h14l5 7-12 15z';
  return (
    <svg className="fa-empty" viewBox="0 24 360 128" aria-hidden="true">
      <rect x="0" y="62" width="360" height="82" rx="41" fill="#f7f7f6" />
      <rect x="18" y="82" width="262" height="40" rx="20" fill="#e3dfdc" />
      {[58, 120, 182].map((x) => (
        <g key={x} transform={`translate(${x} 102)`}>
          <path d={gem} fill="#efedeb" stroke="#cfc8c3" strokeWidth="1.6" strokeDasharray="3 3" strokeLinejoin="round" />
        </g>
      ))}
      <circle cx="330" cy="123" r="2.6" fill="#c6bdb8" />
      <circle cx="337" cy="117" r="2" fill="#d4cdc8" />
      <circle cx="216" cy="124" r="2.2" fill="#bcb1ab" />
      <clipPath id="fa-peekClip">
        <path d="M200 0h160v119h-38a48 9 0 0 1-96 0h-26z" />
      </clipPath>
      <ellipse cx="274" cy="119" rx="48" ry="9" fill="#9d918b" />
      <ellipse cx="274" cy="120.5" rx="40" ry="6" fill="#857973" />
      <g clipPath="url(#fa-peekClip)">
        <g transform="translate(214 38) scale(.6)">
          {use('moleBody')}
          {use('cheeks')}
          {use('sad')}
          {use('helmet')}
        </g>
      </g>
      <path d="M224 119a50 11 0 0 0 100 0a48 9 0 0 1-96 0z" fill="#d4cdc8" />
    </svg>
  );
}
