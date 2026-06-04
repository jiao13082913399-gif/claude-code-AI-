import express, { type Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { requestId } from './middlewares/requestId';
import { notFound } from './middlewares/notFound';
import { errorHandler } from './middlewares/errorHandler';
import apiRouter from './routes';

export function createApp(): Application {
  const app = express();

  // 安全头
  app.use(helmet());

  // CORS
  app.use(
    cors({
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((o) => o.trim()),
      credentials: true,
      exposedHeaders: ['X-Request-Id'],
    }),
  );

  // body 解析
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // requestId + 访问日志
  app.use(requestId);
  if (!env.isProd) {
    app.use(morgan('dev'));
  } else {
    app.use(morgan('combined'));
  }

  // 业务路由
  app.use(env.apiPrefix, apiRouter);

  // 404 + 全局错误处理 (顺序不可调换)
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
