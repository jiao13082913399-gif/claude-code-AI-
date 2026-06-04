<template>
  <view class="login-page">
    <view class="login-card">
      <view class="brand">
        <text class="brand-title">宠物医生 AI 医助</text>
        <text class="brand-sub">登录后进入工作台</text>
      </view>

      <view class="field">
        <text class="lab">用户名</text>
        <input v-model="loginForm.username" class="input" placeholder="用户名" @confirm="onLogin" />
      </view>
      <view class="field">
        <text class="lab">密码</text>
        <input v-model="loginForm.password" class="input" placeholder="密码" password @confirm="onLogin" />
      </view>

      <text v-if="loginError" class="err">{{ loginError }}</text>
      <button class="btn primary" :loading="loggingIn" @click="onLogin">登 录</button>

      <!-- #ifdef MP-WEIXIN -->
      <view class="divider"><text class="divider-text">或</text></view>
      <button class="btn wechat" :loading="wechatLoggingIn" @click="onWechatLogin">
        微信授权登录
      </button>
      <!-- #endif -->

      <text class="hint">测试账号：demo_doctor / demo123456</text>
    </view>

    <PrivacyConsentModal
      :visible="showConsent"
      :confirming="confirming"
      @confirm="onConfirmConsent"
    />
  </view>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import { useAuthStore } from '../../stores/auth';
import { RequestError } from '../../utils/request';
import PrivacyConsentModal from '../../components/PrivacyConsentModal.vue';

const auth = useAuthStore();

const loginForm = reactive({ username: '', password: '' });
const loginError = ref('');
const loggingIn = ref(false);
const wechatLoggingIn = ref(false);
const showConsent = ref(false);
const confirming = ref(false);

function msgOf(e: unknown): string {
  if (e instanceof RequestError) return e.message;
  if (e instanceof Error) return e.message;
  return '登录失败';
}

// 登录成功后的落地页：小程序端进入三 Tab 首页（switchTab），H5 端进入侧边栏工作台。
function gotoFramework() {
  // #ifdef MP-WEIXIN
  uni.switchTab({ url: '/pages/home/index' });
  return;
  // #endif
  // #ifndef MP-WEIXIN
  uni.reLaunch({ url: '/pages/index/index' });
  // #endif
}

// 已登录用户直接进入主框架，避免回到登录页
onShow(() => {
  if (auth.token) gotoFramework();
});

async function onLogin() {
  loginError.value = '';
  if (!loginForm.username || !loginForm.password) {
    loginError.value = '请输入用户名和密码';
    return;
  }
  loggingIn.value = true;
  try {
    await auth.login(loginForm.username.trim(), loginForm.password);
    // 首次登录（后端 privacyConsentAt 为空且本地无缓存）弹出录音/隐私授权，确认后再进入系统
    if (auth.needsPrivacyConsent()) {
      showConsent.value = true;
    } else {
      gotoFramework();
    }
  } catch (e) {
    loginError.value = msgOf(e);
  } finally {
    loggingIn.value = false;
  }
}

// 微信授权登录（仅小程序端）。先 uni.login 取 code，再交后端换 openid 登录。
// #ifdef MP-WEIXIN
function wxLogin(): Promise<string> {
  return new Promise((resolve, reject) => {
    uni.login({
      provider: 'weixin',
      success: (res) => resolve(res.code || ''),
      fail: (err) => reject(new Error(err.errMsg || '微信登录失败')),
    });
  });
}

async function onWechatLogin() {
  loginError.value = '';
  wechatLoggingIn.value = true;
  try {
    const code = await wxLogin();
    if (!code) throw new Error('未获取到微信登录凭证');
    // 第一版后端为 mock：直接以 code 作为 openid 建立绑定/自动注册。
    // 真实环境应改为把 code 传给后端，由后端 jscode2session 换取 openid/unionid。
    await auth.wechatLogin({ openid: code });
    if (auth.needsPrivacyConsent()) {
      showConsent.value = true;
    } else {
      gotoFramework();
    }
  } catch (e) {
    loginError.value = msgOf(e);
  } finally {
    wechatLoggingIn.value = false;
  }
}
// #endif

async function onConfirmConsent() {
  confirming.value = true;
  try {
    await auth.recordPrivacyConsent();
    showConsent.value = false;
    gotoFramework();
  } finally {
    confirming.value = false;
  }
}
</script>

<style>
/* T25：色值/圆角/阴影统一引用设计令牌（var(--*)），见 src/styles/tokens.css。 */
.login-page {
  min-height: 100vh;
  background: var(--login-bg);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--sp-6);
  box-sizing: border-box;
}
.login-card {
  width: 100%;
  max-width: 360px;
  background: var(--surface);
  border-radius: var(--radius-lg);
  padding: 28px var(--sp-6);
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  box-shadow: var(--shadow-pop);
}
.brand {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  margin-bottom: 6px;
}
.brand-title {
  font-size: var(--fs-xl);
  font-weight: 700;
  color: var(--text);
}
.brand-sub {
  font-size: 13px;
  color: var(--text-faint);
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.lab {
  font-size: 13px;
  color: var(--text-muted);
  font-weight: 500;
}
.input {
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  padding: 11px 12px;
  font-size: var(--fs-base);
  background: var(--surface);
  color: var(--text);
}
.err {
  color: var(--danger);
  font-size: 13px;
}
.btn {
  border: 1px solid var(--border-strong);
  background: var(--surface);
  border-radius: var(--radius);
  padding: 11px 16px;
  font-size: var(--fs-md);
  color: var(--text);
  line-height: 1.4;
  margin-top: var(--sp-1);
}
.btn::after { border: none; }
.btn.primary {
  background: var(--brand);
  color: var(--text-inverse);
  border-color: var(--brand);
}
.btn.wechat {
  background: var(--wechat);
  color: var(--text-inverse);
  border-color: var(--wechat);
}
.divider {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 2px 0;
}
.divider-text {
  font-size: var(--fs-sm);
  color: var(--text-faint);
}
.hint {
  font-size: var(--fs-sm);
  color: var(--text-faint);
  text-align: center;
}
</style>
