// 로그인 화면 (캔버스 시안 Ask `isLogin`). 로그인은 be `POST /v1/auth/login`(be #44)에 붙어요: 아이디는 `demo` 같은 영어 아이디예요.
// 가입: 가입 API를 만들자고 #202에 제안했어요(12/31 혜인, 닉네임·이메일, 인증 없음). 서버가 생기기 전까지 가입 화면은 계정을 만들지 않아요.
import { useState } from 'react';
import { BrandHelmet } from '../layouts/BrandHelmet';
import { backFromLogin, logIn } from '../features/auth/login';
import { ApiError } from '../services/api/client';

/** 가입 API(#202 12/31 제안, 한승님 답 대기)가 들어오면 true로: 그전에는 가입 화면이 계정을 만들지 못해서 링크를 숨겨요(fe #94 선진 리뷰 12/31 5번). */
const SIGNUP_READY = false;
/** 12/31 혜인: 팀 확인·시연용 간편 로그인. 각자 `.env.local`에 넣은 값이 있을 때만, 개발 서버·시연 모드에서만 보여요.
 *  배포 빌드(PROD)에서는 이 식이 false로 정해져 값과 버튼이 빌드 결과물에 들어가지 않아요. 비밀번호는 레포에 두지 않아요. */
const QUICK = import.meta.env.DEV && import.meta.env.VITE_DEMO_LOGIN_ID && import.meta.env.VITE_DEMO_PASSWORD
  ? { id: import.meta.env.VITE_DEMO_LOGIN_ID, pw: import.meta.env.VITE_DEMO_PASSWORD }
  : null;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [loginId, setLoginId] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [name, setName] = useState('');
  const [org, setOrg] = useState('');
  const [pw2, setPw2] = useState('');
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState('');
  // 이메일 인증 (시연용): 실제 메일은 보내지 않고, 숫자 6자리면 통과해요.
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState(false);
  const sendCode = () => {
    if (!EMAIL_RE.test(email.trim())) return setErr('이메일 형식을 확인해 주세요.');
    setSent(true);
    setCode('');
    setErr('');
  };
  const checkCode = () => {
    if (!/^\d{6}$/.test(code)) return setErr('메일로 받은 6자리 숫자를 넣어 주세요.');
    setVerified(true);
    setErr('');
  };
  const clear = () => setErr('');
  const login = async (quick?: { id: string; pw: string }) => {
    if (busy) return;
    if (!quick && (!loginId.trim() || !pw)) return setErr('아이디와 비밀번호를 넣어 주세요.');
    setBusy(true);
    try {
      await logIn(quick?.id ?? loginId, quick?.pw ?? pw);
      setPw('');
      backFromLogin();
    } catch (e) {
      // 401·429는 서버 문구 그대로("아이디나 비밀번호가 맞지 않아요." 등). 그 밖에는 서버에 닿지 못한 거예요.
      setErr(e instanceof ApiError && (e.status === 401 || e.status === 429) ? e.message : '서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.');
    } finally {
      setBusy(false);
    }
  };
  const signup = () => {
    if (!email.trim() || !name.trim() || !pw || !pw2) return setErr('모든 칸을 채워 주세요.');
    if (!EMAIL_RE.test(email.trim())) return setErr('이메일 형식을 확인해 주세요.');
    if (pw.length < 8) return setErr('비밀번호는 8자 이상이에요.');
    if (pw !== pw2) return setErr('비밀번호가 서로 달라요.');
    if (!verified) return setErr('이메일 인증을 마쳐 주세요.');
    if (!agree) return setErr('개인정보 수집·이용에 동의해 주세요.');
    setErr('가입은 서버가 준비되면 열려요. 지금은 팀이 만든 계정으로 로그인해 주세요.');
  };
  const switchTo = (m: 'login' | 'signup') => {
    setMode(m);
    setSent(false);
    setVerified(false);
    setCode('');
    setPw('');
    setPw2('');
    setErr('');
  };

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-brand">
          {/* 사이드바와 같은 로고 (시안 E-1, 헬멧이 '시'와 '처'에 걸쳐요) */}
          <b className="login-logo" aria-label="프레시 어드벤처">
            프레시
            <br />
            어드벤처
            <BrandHelmet />
          </b>
        </div>
            {mode === 'signup' && <h1 className="login-title">회원가입</h1>}
            {mode === 'login' && (
              <label>
                아이디
                <input
                  value={loginId}
                  onChange={(e) => (setLoginId(e.target.value), clear())}
                  onKeyDown={(e) => e.key === 'Enter' && void login()}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="demo"
                />
              </label>
            )}
            {mode === 'signup' && (
            <label>
              이메일
              <span className="login-row">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => (setEmail(e.target.value), setSent(false), setVerified(false), clear())}
                  autoComplete="email"
                  placeholder="name@company.com"
                  readOnly={verified}
                />
                {mode === 'signup' && (
                  <button type="button" className="btn" onClick={sendCode} disabled={verified}>
                    {verified ? '인증 완료' : sent ? '다시 보내기' : '인증하기'}
                  </button>
                )}
              </span>
            </label>
            )}
            {mode === 'signup' && sent && !verified && (
              <label>
                인증 코드
                <span className="login-row">
                  <input
                    className="login-code"
                    value={code}
                    onChange={(e) => (setCode(e.target.value.replace(/\D/g, '').slice(0, 6)), clear())}
                    onKeyDown={(e) => e.key === 'Enter' && checkCode()}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="6자리 숫자"
                    autoFocus
                  />
                  <button type="button" className="btn" onClick={checkCode}>
                    확인
                  </button>
                </span>
                <span className="login-hint">메일로 보낸 6자리 코드를 넣어 주세요. 시연용이라 실제 메일은 가지 않고, 숫자 6자리면 돼요.</span>
              </label>
            )}
            {mode === 'signup' && verified && (
              <p className="login-ok" role="status">
                ✓ 이메일 인증을 마쳤어요.
              </p>
            )}
            {mode === 'signup' && (
              <>
                <label>
                  이름
                  <input value={name} onChange={(e) => (setName(e.target.value), clear())} autoComplete="name" />
                </label>
                <label>
                  <span>
                    소속 <span className="login-opt">선택</span>
                  </span>
                  <input value={org} onChange={(e) => (setOrg(e.target.value), clear())} autoComplete="organization" placeholder="회사·팀" />
                </label>
              </>
            )}
            <label>
              비밀번호
              <input
                type="password"
                value={pw}
                onChange={(e) => (setPw(e.target.value), clear())}
                onKeyDown={(e) => mode === 'login' && e.key === 'Enter' && void login()}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder={mode === 'signup' ? '8자 이상' : undefined}
              />
            </label>
            {mode === 'signup' && (
              <>
                <label>
                  비밀번호 확인
                  <input type="password" value={pw2} onChange={(e) => (setPw2(e.target.value), clear())} autoComplete="new-password" />
                </label>
                <label className="login-agree">
                  <input type="checkbox" checked={agree} onChange={(e) => (setAgree(e.target.checked), clear())} />
                  <span>개인정보 수집·이용 동의 (이메일·이름·소속, 계정 관리 목적, 탈퇴 시 삭제)</span>
                </label>
              </>
            )}
            {err && (
              <p className="login-err" role="alert">
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3.2 1.8 20.8h20.4z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                  <path d="M12 9.5v5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
                  <circle cx="12" cy="17.6" r="1.25" fill="#fff" />
                </svg>
                {err}
              </p>
            )}
            {mode === 'login' ? (
              <>
                <button type="button" className="btn primary" onClick={() => void login()} disabled={busy}>
                  {busy ? '로그인하는 중…' : '로그인'}
                </button>
                {QUICK && (
                  <button type="button" className="btn" onClick={() => void login(QUICK)} disabled={busy}>
                    시연 계정으로 들어가기
                  </button>
                )}
                {SIGNUP_READY && (
                <p className="login-switch">
                  계정이 없나요?{' '}
                  <button type="button" className="as-link" onClick={() => switchTo('signup')}>
                    회원가입
                  </button>
                </p>
                )}
              </>
            ) : (
              <>
                <button type="button" className="btn primary" onClick={signup}>
                  가입하기
                </button>
                <p className="login-switch">
                  이미 계정이 있나요?{' '}
                  <button type="button" className="as-link" onClick={() => switchTo('login')}>
                    로그인
                  </button>
                </p>
              </>
            )}
        <button type="button" className="as-link login-back" onClick={backFromLogin}>
          돌아가기
        </button>
      </div>
    </div>
  );
}

