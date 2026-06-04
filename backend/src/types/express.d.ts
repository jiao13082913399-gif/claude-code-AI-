import type { PublicUser } from './auth';

// 扩展 Express Request：authGuard 校验通过后挂载当前登录用户。
// 后续所有业务路由可经此读取 currentUser，并据 currentUser.id 做数据归属过滤。
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      currentUser?: PublicUser;
    }
  }
}

export {};
