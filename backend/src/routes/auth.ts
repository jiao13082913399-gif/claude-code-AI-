import { Router, type Request, type Response, type NextFunction } from 'express';
import { sendSuccess } from '../utils/response';
import { AppError } from '../utils/AppError';
import { authGuard } from '../middlewares/auth';
import {
  loginWithPassword,
  wechatLoginMock,
  bindWechat,
  recordPrivacyConsent,
} from '../services/auth.service';

const router = Router();

/** 取请求体中的字符串字段（trim 后非空才有效）。 */
function reqStr(body: unknown, key: string): string | undefined {
  if (body && typeof body === 'object' && key in body) {
    const v = (body as Record<string, unknown>)[key];
    if (typeof v === 'string' && v.trim() !== '') return v.trim();
  }
  return undefined;
}

/** 包装 async 路由，统一把异常透传给 errorHandler。 */
function asyncHandler(
  fn: (req: Request, res: Response) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

/**
 * POST /api/auth/login
 * Web 端账号密码登录。body: { username, password }
 */
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const username = reqStr(req.body, 'username');
    const password = reqStr(req.body, 'password');
    if (!username || !password) {
      throw AppError.badRequest('用户名和密码不能为空');
    }
    const result = await loginWithPassword(username, password);
    sendSuccess(res, result, '登录成功');
  }),
);

/**
 * POST /api/auth/logout
 * JWT 无状态，登出由前端丢弃 token 即可；此处返回成功以统一交互。
 */
router.post(
  '/logout',
  authGuard,
  (_req, res) => {
    sendSuccess(res, { loggedOut: true }, '已退出登录');
  },
);

/**
 * GET /api/auth/me
 * 返回当前登录用户信息。
 */
router.get('/me', authGuard, (req, res) => {
  sendSuccess(res, { user: req.currentUser }, 'ok');
});

/**
 * POST /api/auth/privacy-consent
 * 记录当前用户已确认「录音/隐私授权」。幂等（重复确认保留首次时间）。
 * 首次登录隐私弹窗点击确认后调用。
 */
router.post(
  '/privacy-consent',
  authGuard,
  asyncHandler(async (req, res) => {
    const user = await recordPrivacyConsent(req.currentUser!.id);
    sendSuccess(res, { user }, '已确认隐私与录音授权');
  }),
);

/**
 * POST /api/auth/wechat-login  (第一版 mock)
 * 小程序微信登录。body: { openid, unionid?, nickname?, avatar? }
 * 已绑定则登录，未绑定则自动注册并建立 openid → user_id 绑定。
 */
router.post(
  '/wechat-login',
  asyncHandler(async (req, res) => {
    const openid = reqStr(req.body, 'openid');
    if (!openid) {
      throw AppError.badRequest('openid 不能为空');
    }
    const result = await wechatLoginMock({
      openid,
      unionid: reqStr(req.body, 'unionid'),
      nickname: reqStr(req.body, 'nickname'),
      avatar: reqStr(req.body, 'avatar'),
    });
    sendSuccess(res, result, result.isNewUser ? '微信注册并登录成功' : '微信登录成功');
  }),
);

/**
 * POST /api/auth/bind-wechat
 * 将微信 openid/unionid 绑定到当前已登录用户。body: { openid, unionid? }
 */
router.post(
  '/bind-wechat',
  authGuard,
  asyncHandler(async (req, res) => {
    const openid = reqStr(req.body, 'openid');
    if (!openid) {
      throw AppError.badRequest('openid 不能为空');
    }
    const user = await bindWechat(req.currentUser!.id, {
      openid,
      unionid: reqStr(req.body, 'unionid'),
    });
    sendSuccess(res, { user }, '微信绑定成功');
  }),
);

export default router;
