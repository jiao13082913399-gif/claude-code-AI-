<template>
  <!--
    小程序「我的」（与 Web 同一套后端 API、同一用户）。
    默认展示个人信息 + 入口列表；点击进入对应子视图（复用 Web 面板组件）：
      · Memory Markdown 文件   → MemoryPanel
      · 口述 AI 生成助手入口    → CustomToolBuilderPanel（对话式需求澄清，与工具广场自建工具同源）
      · 看板模块占位           → DashboardPanel
      · 账号设置               → SettingsPanel（含退出登录）
  -->
  <view class="mine">
    <!-- 个人信息 -->
    <view class="profile">
      <view class="avatar">{{ avatarText }}</view>
      <view class="profile-info">
        <text class="nick">{{ auth.user?.nickname || auth.user?.username || '未登录' }}</text>
        <text class="sub">{{ roleLabel || '宠物医生 AI 医助' }}</text>
      </view>
    </view>

    <!-- 默认：入口列表 -->
    <template v-if="view === ''">
      <view class="cell-group">
        <view class="cell" @click="view = 'memory'">
          <text class="cell-label">Memory（AI 搭档记忆）</text>
          <text class="cell-arrow">›</text>
        </view>
        <view class="cell" @click="view = 'builder'">
          <text class="cell-label">口述 AI 生成助手</text>
          <text class="cell-arrow">›</text>
        </view>
        <view class="cell" @click="view = 'dashboard'">
          <text class="cell-label">院长看板</text>
          <text class="cell-arrow">›</text>
        </view>
        <view class="cell" @click="view = 'settings'">
          <text class="cell-label">账号设置</text>
          <text class="cell-arrow">›</text>
        </view>
      </view>
    </template>

    <!-- 子视图：带返回 -->
    <template v-else>
      <view class="sub-head">
        <text class="back" @click="view = ''">← 返回我的</text>
        <text class="sub-title">{{ subTitle }}</text>
      </view>
      <view class="sub-body">
        <MemoryPanel v-if="view === 'memory'" @unauthorized="onUnauthorized" />
        <CustomToolBuilderPanel
          v-else-if="view === 'builder'"
          @back="view = ''"
          @generated="onGenerated"
          @unauthorized="onUnauthorized"
        />
        <DashboardPanel v-else-if="view === 'dashboard'" />
        <SettingsPanel v-else-if="view === 'settings'" @logout="onLogout" />
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import { useAuthStore } from '../../stores/auth';
import { RequestError } from '../../utils/request';
import MemoryPanel from '../../components/panels/MemoryPanel.vue';
import CustomToolBuilderPanel from '../../components/panels/CustomToolBuilderPanel.vue';
import DashboardPanel from '../../components/panels/DashboardPanel.vue';
import SettingsPanel from '../../components/panels/SettingsPanel.vue';

const auth = useAuthStore();

type View = '' | 'memory' | 'builder' | 'dashboard' | 'settings';
const view = ref<View>('');

const avatarText = computed(() => {
  const n = auth.user?.nickname || auth.user?.username || '宠';
  return n.slice(0, 1);
});

const roleLabel = computed(() => {
  const r = auth.user?.role;
  if (r === 'doctor') return '宠物医生';
  if (r === 'admin') return '管理员';
  if (r === 'director') return '院长';
  return r || '';
});

const subTitle = computed(() => {
  const map: Record<string, string> = {
    memory: 'Memory（AI 搭档记忆）',
    builder: '口述 AI 生成助手',
    dashboard: '院长看板',
    settings: '账号设置',
  };
  return map[view.value] || '我的';
});

function gotoLogin() {
  uni.reLaunch({ url: '/pages/login/index' });
}

function onLogout() {
  auth.logout();
  gotoLogin();
}

function onUnauthorized() {
  auth.logout();
  uni.showToast({ title: '登录已失效，请重新登录', icon: 'none' });
  gotoLogin();
}

function onGenerated() {
  uni.showToast({ title: '需求文档已生成', icon: 'success' });
  view.value = '';
}

onShow(async () => {
  if (!auth.token) {
    gotoLogin();
    return;
  }
  if (!auth.user) {
    try {
      await auth.fetchMe();
    } catch (e) {
      if (e instanceof RequestError && e.code === 40100) onUnauthorized();
    }
  }
});
</script>

<style>
.mine {
  min-height: 100vh;
  background: var(--bg);
}
.profile {
  display: flex;
  align-items: center;
  gap: 24rpx;
  padding: 48rpx 32rpx;
  background: var(--text);
}
.avatar {
  width: 96rpx;
  height: 96rpx;
  border-radius: 50%;
  background: var(--brand);
  color: var(--surface);
  font-size: 40rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}
.profile-info {
  display: flex;
  flex-direction: column;
}
.nick {
  color: var(--surface);
  font-size: 32rpx;
  font-weight: 600;
}
.sub {
  color: var(--text-faint);
  font-size: 24rpx;
  margin-top: 6rpx;
}

.cell-group {
  margin-top: 24rpx;
  background: var(--surface);
}
.cell {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 32rpx;
  border-bottom: 1rpx solid var(--border);
}
.cell-label {
  font-size: 30rpx;
  color: var(--text);
}
.cell-arrow {
  font-size: 36rpx;
  color: var(--text-faint);
}

.sub-head {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 24rpx 32rpx;
  background: var(--surface);
  border-bottom: 1rpx solid var(--border);
}
.back {
  font-size: 26rpx;
  color: var(--brand);
}
.sub-title {
  font-size: 30rpx;
  font-weight: 600;
  color: var(--text);
}
.sub-body {
  padding: 24rpx;
  box-sizing: border-box;
}
</style>
