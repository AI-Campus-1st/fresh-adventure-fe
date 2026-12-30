// 땅굴 로딩 (DESIGN §6.1, prototype-v2 `FAMascot.dig`): the mole digs a straight tunnel and eats one gem per step;
// the step names sit under their gems. The prototype moved on a timer; here `at` is the step the backend reports
// (research trace), so a gem turns dark only when that step is really done. Inside a step the mole creeps on slowly,
// never past the next gem, so a long step still looks alive. Needs <MoleSprite/> on the page (App.tsx).
import { useEffect, useRef, useState } from 'react';
import './digLoader.css';

// 12/31 혜인: 보석 색도 차트 공통 색(theme.ts PALETTE)과 같은 네 가지로 — 옅은 = 아직, 진한 = 먹은 보석
const GC = ['#bdeedd', '#c7dcfd', '#ffd2b0', '#e0cdfb'];
const GD = ['#0ca678', '#4c8df6', '#f76707', '#a66cf2'];
const W = 600;
const START = 30;
const gemX = (i: number, n: number) => (W * (i + 0.5)) / n;
const SPARK = 'M0-12v6M0 6v6M-12 0h6M6 0h6M-8-8l4 4M4 4l4 4M8-8l-4 4M-4 4l-4 4';

const use = (id: string) => <use width="200" height="200" href={`#fa-${id}`} />;

/** Share of the tunnel dug: `at` steps finished, plus a slow creep (up to 85 %) into the current one. */
export function digTarget(at: number, n: number, msInStep: number): number {
  if (at >= n) return 1;
  return (at + 0.85 * (1 - Math.exp(-msInStep / 5000))) / n;
}

const raf = (f: () => void) =>
  typeof window.requestAnimationFrame === 'function' ? window.requestAnimationFrame(f) : window.setTimeout(f, 16);
const caf = (id: number) =>
  typeof window.cancelAnimationFrame === 'function' ? window.cancelAnimationFrame(id) : window.clearTimeout(id);

interface DigLoaderProps {
  /** Step names, one gem each. */
  steps: string[];
  /** Steps finished so far (0 … steps.length). */
  at: number;
}

export function DigLoader({ steps, at }: DigLoaderProps) {
  const n = steps.length;
  const [p, setP] = useState(0);
  const stepStart = useRef(Date.now());
  const pRef = useRef(0);

  useEffect(() => {
    stepStart.current = Date.now();
  }, [at]);

  useEffect(() => {
    let id = 0;
    const tick = () => {
      const target = digTarget(at, n, Date.now() - stepStart.current);
      const next = pRef.current + (target - pRef.current) * 0.08;
      pRef.current = Math.abs(target - next) < 0.0005 ? target : next;
      setP(pRef.current);
      id = raf(tick);
    };
    id = raf(tick);
    return () => caf(id);
  }, [at, n]);

  const x = Math.max(START, W * p - W / (2 * n));
  return (
    <div className="dig">
      <svg className="fa-dig" viewBox={`0 0 ${W} 110`} aria-hidden="true">
        <path d={`M0 30h${W}`} stroke="#dad5d1" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
        <rect x="0" y="40" width={W} height="56" rx="28" fill="#f7f7f6" />
        <rect x="8" y="51" width={Math.max(34, x - 8 + 14)} height="34" rx="17" fill="url(#fa-tunG)" />
        {steps.map((s, i) => {
          const eaten = x >= gemX(i, n) - 0.5;
          return (
            <g key={s}>
              <g
                className={eaten ? 'fa-gem eaten' : 'fa-gem'}
                style={{ ['--gl' as string]: GC[i % 4], ['--gd' as string]: GD[i % 4] }}
                transform={`translate(${gemX(i, n) - 14} 54)`}
              >
                <use width="28" height="28" href="#fa-gem" />
              </g>
              <g className={eaten ? 'fa-spark pop' : 'fa-spark'} transform={`translate(${gemX(i, n)} 68)`}>
                <g>
                  <path d={SPARK} stroke="#d3c47c" strokeWidth="2" strokeLinecap="round" />
                </g>
              </g>
            </g>
          );
        })}
        <g className="fa-crumbs" transform={`translate(${x - 14} 64)`}>
          <circle r="2.6" fill="#c6bdb8" />
          <circle r="2" fill="#d4cdc8" />
          <circle r="2.4" fill="#bcb1ab" />
        </g>
        <g transform={`translate(${x} 68)`}>
          <g className="fa-bob">
            <g transform="translate(-27 -31) scale(.27)">
              {use('moleBody')}
              {use('cheeks')}
              {use('eyes')}
              {use('helmet')}
            </g>
          </g>
        </g>
      </svg>
      <ol className="dig-steps" style={{ ['--n' as string]: n }}>
        {steps.map((s, i) => (
          <li key={s} className={i < at ? 'done' : i === at ? 'run' : ''} aria-current={i === at ? 'step' : undefined}>
            <span className="dot" aria-hidden="true" />
            {s}
            {i < at ? <span className="dig-check"> ✓</span> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
