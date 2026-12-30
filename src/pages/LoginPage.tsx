// 로그인 화면 (캔버스 시안 Ask `isLogin`). 발표용 시연 계정을 하나 둬요(#202 §5).
// 12/31 혜인: 아이디 → 이메일, 가입 화면은 시연용으로만 (#202 §5 '가입 화면 없음'과 달라 팀 공유 필요).
// 목업: 이메일·비밀번호를 서버에 보내지도, 저장하지도 않고 칸이 채워졌는지만 봐요.
import { useState } from 'react';
import { BrandHelmet } from '../layouts/BrandHelmet';
import { backFromLogin, setLogin } from '../features/auth/mockLogin';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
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
  const enter = () => {
    setLogin(true);
    backFromLogin();
  };
  const login = (demo: boolean) => {
    if (demo) return enter();
    if (!email.trim() || !pw) return setErr('이메일과 비밀번호를 넣어 주세요.');
    if (!EMAIL_RE.test(email.trim())) return setErr('이메일 형식을 확인해 주세요.');
    enter();
  };
  const signup = () => {
    if (!email.trim() || !name.trim() || !pw || !pw2) return setErr('모든 칸을 채워 주세요.');
    if (!EMAIL_RE.test(email.trim())) return setErr('이메일 형식을 확인해 주세요.');
    if (pw.length < 8) return setErr('비밀번호는 8자 이상이에요.');
    if (pw !== pw2) return setErr('비밀번호가 서로 달라요.');
    if (!verified) return setErr('이메일 인증을 마쳐 주세요.');
    if (!agree) return setErr('개인정보 수집·이용에 동의해 주세요.');
    enter();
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
            <label>
              이메일
              <span className="login-row">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => (setEmail(e.target.value), setSent(false), setVerified(false), clear())}
                  autoComplete={mode === 'login' ? 'username' : 'email'}
                  placeholder="name@company.com"
                  readOnly={mode === 'signup' && verified}
                />
                {mode === 'signup' && (
                  <button type="button" className="btn" onClick={sendCode} disabled={verified}>
                    {verified ? '인증 완료' : sent ? '다시 보내기' : '인증하기'}
                  </button>
                )}
              </span>
            </label>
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
                onKeyDown={(e) => mode === 'login' && e.key === 'Enter' && login(false)}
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
                <button type="button" className="btn primary" onClick={() => login(false)}>
                  로그인
                </button>
                <button type="button" className="btn" onClick={() => login(true)}>
                  시연용 계정으로 들어가기
                </button>
                <p className="login-switch">
                  계정이 없나요?{' '}
                  <button type="button" className="as-link" onClick={() => switchTo('signup')}>
                    회원가입
                  </button>
                </p>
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

