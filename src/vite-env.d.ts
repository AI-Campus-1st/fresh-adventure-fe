/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional API origin. Empty (default): relative /v1 through the dev proxy or Nginx (ARCHITECTURE §3.4). Public value only. */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
