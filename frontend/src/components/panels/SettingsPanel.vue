<template>
  <view class="panel">
    <view class="panel-head">
      <text class="panel-title">设置 / 个人中心</text>
    </view>

    <view class="profile">
      <view class="avatar">{{ avatarText }}</view>
      <view class="profile-info">
        <text class="nick">{{ auth.user?.nickname || auth.user?.username || '已登录' }}</text>
        <text class="sub">{{ roleLabel }}</text>
      </view>
    </view>

    <view class="info-list">
      <view class="info-row">
        <text class="info-lab">用户名</text>
        <text class="info-val">{{ auth.user?.username || '—' }}</text>
      </view>
      <view class="info-row">
        <text class="info-lab">昵称</text>
        <text class="info-val">{{ auth.user?.nickname || '—' }}</text>
      </view>
      <view class="info-row">
        <text class="info-lab">角色</text>
        <text class="info-val">{{ roleLabel }}</text>
      </view>
      <view class="info-row">
        <text class="info-lab">账号 ID</text>
        <text class="info-val mono">{{ auth.user?.id || '—' }}</text>
      </view>
    </view>

    <view class="section">
      <text class="section-title">偏好设置</text>
      <text class="section-note">主题、通知、导出等偏好项将在后续任务卡接入。</text>
    </view>

    <button class="btn danger-btn" @click="$emit('logout')">退出登录</button>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useAuthStore } from '../../stores/auth';

const auth = useAuthStore();

defineEmits<{ (e: 'logout'): void }>();

const avatarText = computed(() => {
  const n = auth.user?.nickname || auth.user?.username || '宠';
  return n.slice(0, 1);
});

const roleLabel = computed(() => {
  const r = auth.user?.role;
  if (r === 'doctor') return '宠物医生';
  if (r === 'admin') return '管理员';
  if (r === 'director') return '院长';
  return r || '宠物医生 AI 医助';
});
</script>

<style>
.panel {
  background: var(--surface);
  border-radius: 12px;
  padding: 22px;
  max-width: 820px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
}
.panel-head {
  margin-bottom: 16px;
}
.panel-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text);
}
.profile {
  display: flex;
  align-items: center;
  gap: 14px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--border);
}
.avatar {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--brand);
  color: var(--surface);
  font-size: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.profile-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.nick {
  font-size: 16px;
  font-weight: 600;
  color: var(--text);
}
.sub {
  font-size: 12px;
  color: var(--text-faint);
}
.info-list {
  margin-top: 8px;
}
.info-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 0;
  border-bottom: 1px solid var(--surface-2);
}
.info-lab {
  font-size: 13px;
  color: var(--text-muted);
}
.info-val {
  font-size: 13px;
  color: var(--text);
}
.info-val.mono {
  font-family: monospace;
  font-size: 12px;
  color: var(--text-muted);
}
.section {
  margin-top: 20px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.section-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-muted);
}
.section-note {
  font-size: 12px;
  color: var(--text-faint);
  line-height: 1.6;
}
.btn {
  border: 1px solid var(--border-strong);
  background: var(--surface);
  border-radius: 8px;
  padding: 9px 16px;
  font-size: 14px;
  line-height: 1.4;
}
.danger-btn {
  margin-top: 22px;
  color: var(--danger);
  border-color: var(--danger-bg);
}
</style>
