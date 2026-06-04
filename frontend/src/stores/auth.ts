import { defineStore } from 'pinia';
import { ref } from 'vue';
import { request, TOKEN_STORAGE_KEY } from '../utils/request';

export interface PublicUser {
  id: string;
  username: string;
  nickname: string | null;
  role: string;
  // 录音/隐私授权确认时间（后端字段，T12）；null 表示首次登录尚未确认。
  privacyConsentAt?: string | null;
  [key: string]: unknown;
}

/** 本地隐私授权缓存键（按用户隔离）。后端字段为权威来源，此处仅作离线/兜底缓存。 */
function privacyConsentKey(userId: string): string {
  return `petai_privacy_consent_${userId}`;
}

interface AuthResult {
  token: string;
  user: PublicUser;
}

/**
 * 登录态。token 持久化到本地存储，request.ts 会自动注入 Authorization。
 * 第一版仅支持账号密码登录（Web）；小程序登录后续接入 wechat-login。
 */
export const useAuthStore = defineStore('auth', () => {
  const token = ref<string>(safeGet(TOKEN_STORAGE_KEY));
  const user = ref<PublicUser | null>(null);

  function safeGet(key: string): string {
    try {
      return (uni.getStorageSync(key) as string) || '';
    } catch {
      return '';
    }
  }

  function persist(t: string) {
    token.value = t;
    try {
      if (t) uni.setStorageSync(TOKEN_STORAGE_KEY, t);
      else uni.removeStorageSync(TOKEN_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  async function login(username: string, password: string) {
    const data = await request<AuthResult>({
      url: '/auth/login',
      method: 'POST',
      data: { username, password },
    });
    persist(data.token);
    user.value = data.user;
    return data.user;
  }

  async function fetchMe() {
    const data = await request<{ user: PublicUser }>({ url: '/auth/me' });
    user.value = data.user;
    return data.user;
  }

  /**
   * 微信授权登录（小程序端）。对接后端 mock `POST /auth/wechat-login`。
   * 入参 openid 第一版为占位：真实环境应先 `uni.login` 取 code，
   * 由后端用微信 jscode2session（code → openid/unionid）换取后再登录；
   * 当前后端为 mock，直接以 code 派生的 openid 建立 openid → user_id 绑定/自动注册。
   * 与 Web 账号密码登录共用同一 token / 用户体系（同一用户 ID、同一套后端 API）。
   */
  async function wechatLogin(payload: {
    openid: string;
    unionid?: string;
    nickname?: string;
    avatar?: string;
  }) {
    const data = await request<AuthResult>({
      url: '/auth/wechat-login',
      method: 'POST',
      data: payload,
    });
    persist(data.token);
    user.value = data.user;
    return data.user;
  }

  function logout() {
    persist('');
    user.value = null;
  }

  /**
   * 是否需要弹出首次登录的录音/隐私授权弹窗。
   * 权威依据为后端 `privacyConsentAt`；本地缓存仅作兜底（后端字段缺失或离线时）。
   */
  function needsPrivacyConsent(): boolean {
    const u = user.value;
    if (!u) return false;
    if (u.privacyConsentAt) return false;
    try {
      if (uni.getStorageSync(privacyConsentKey(u.id))) return false;
    } catch {
      /* ignore */
    }
    return true;
  }

  /**
   * 记录「录音/隐私授权」已确认：写后端用户字段 + 本地缓存。
   * 后端接口失败时仍写本地缓存兜底，保证弹窗确认后不再重复打扰。
   */
  async function recordPrivacyConsent(): Promise<void> {
    const u = user.value;
    if (!u) return;
    try {
      const data = await request<{ user: PublicUser }>({
        url: '/auth/privacy-consent',
        method: 'POST',
      });
      user.value = data.user;
    } catch {
      // 后端写入失败不阻断进入系统，标记本地已确认作兜底。
      if (user.value) user.value.privacyConsentAt = new Date().toISOString();
    }
    try {
      uni.setStorageSync(privacyConsentKey(u.id), '1');
    } catch {
      /* ignore */
    }
  }

  return {
    token,
    user,
    login,
    wechatLogin,
    fetchMe,
    logout,
    needsPrivacyConsent,
    recordPrivacyConsent,
  };
});
