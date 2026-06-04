import { createApp } from './app';
import { env } from './config/env';

const app = createApp();

const server = app.listen(env.port, () => {
  // eslint-disable-next-line no-console
  console.log(
    `[pet-ai-backend] 服务已启动: http://localhost:${env.port}${env.apiPrefix}/health (env=${env.nodeEnv})`,
  );
});

// 优雅退出
function shutdown(signal: string) {
  // eslint-disable-next-line no-console
  console.log(`\n[pet-ai-backend] 收到 ${signal}，正在关闭...`);
  server.close(() => {
    // eslint-disable-next-line no-console
    console.log('[pet-ai-backend] 已关闭');
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
