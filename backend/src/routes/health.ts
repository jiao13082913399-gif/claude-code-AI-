import { Router } from 'express';
import { sendSuccess } from '../utils/response';
import { env } from '../config/env';

const router = Router();

/**
 * GET /api/health
 * 基础健康检查，返回服务状态与当前 provider 配置摘要（不含密钥）。
 */
router.get('/health', (_req, res) => {
  sendSuccess(res, {
    status: 'ok',
    service: 'pet-ai-assistant-backend',
    version: '0.1.0',
    env: env.nodeEnv,
    uptime: Math.floor(process.uptime()),
    providers: {
      storage: env.storage.provider,
      transcription: env.transcriptionProvider,
      llm: env.llm.provider,
    },
    time: new Date().toISOString(),
  });
});

export default router;
