import { PrismaClient } from '@prisma/client';
import { env } from '../config/env';

// 单例 PrismaClient：避免开发态 tsx watch 热重载造成的连接泄漏。
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.isProd ? ['error'] : ['warn', 'error'],
  });

if (!env.isProd) {
  globalForPrisma.prisma = prisma;
}
