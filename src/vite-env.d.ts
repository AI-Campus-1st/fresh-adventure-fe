/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional API origin. Empty (default): relative /v1 through the dev proxy or Nginx (ARCHITECTURE §3.4). Public value only. */
  readonly VITE_API_BASE_URL?: string;
  /** 간편 로그인(개발 서버·시연 모드만): 각자 `.env.local`에만. 배포 빌드에는 들어가지 않아요. */
  readonly VITE_DEMO_LOGIN_ID?: string;
  readonly VITE_DEMO_PASSWORD?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
