import dotenv from 'dotenv';
import path from 'path';

// 优先加载 backend/.env
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function str(key: string, fallback: string): string {
  const v = process.env[key];
  return v === undefined || v === '' ? fallback : v;
}

function int(key: string, fallback: number): number {
  const v = process.env[key];
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isNaN(n) ? fallback : n;
}

export const env = {
  nodeEnv: str('NODE_ENV', 'development'),
  isProd: str('NODE_ENV', 'development') === 'production',
  port: int('PORT', 3000),
  apiPrefix: str('API_PREFIX', '/api'),

  // SQLite 相对路径由 Prisma 按 schema.prisma 所在目录(backend/prisma/)解析，
  // 故 file:./dev.db => backend/prisma/dev.db（单层，与 .gitignore 一致）。
  databaseUrl: str('DATABASE_URL', 'file:./dev.db'),

  jwtSecret: str('JWT_SECRET', 'dev_secret_change_me'),
  jwtExpiresIn: str('JWT_EXPIRES_IN', '7d'),

  storage: {
    provider: str('STORAGE_PROVIDER', 'local'),
    localDir: str('STORAGE_LOCAL_DIR', './storage'),
    signedUrlTtl: int('STORAGE_SIGNED_URL_TTL', 600),
  },

  audio: {
    // 单个音频文件最大体积（MB）。上传超限返回明确错误。
    maxSizeMb: int('MAX_AUDIO_SIZE_MB', 100),
    // 音频最长时长（秒）。超限拒绝（时长由客户端上报，后续可由转写探测校正）。
    maxDurationSeconds: int('MAX_AUDIO_DURATION_SECONDS', 3600),
  },

  transcriptionProvider: str('TRANSCRIPTION_PROVIDER', 'mock'),

  llm: {
    provider: str('LLM_PROVIDER', 'mock'),
    defaultModel: str('LLM_DEFAULT_MODEL', 'mock-model-v1'),
  },

  wechat: {
    appId: str('WECHAT_APP_ID', ''),
    appSecret: str('WECHAT_APP_SECRET', ''),
  },

  corsOrigin: str('CORS_ORIGIN', '*'),
} as const;

export type AppEnv = typeof env;
