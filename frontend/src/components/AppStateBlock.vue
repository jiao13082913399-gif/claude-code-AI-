<template>
  <!-- 全站统一的 loading / empty / error 占位。status=ready 时不渲染，交回内容插槽。 -->
  <view v-if="status !== 'ready'" class="state-block">
    <view v-if="status === 'loading'" class="sb sb-loading">
      <view class="spinner"></view>
      <text class="sb-msg">{{ loadingText }}</text>
    </view>

    <view v-else-if="status === 'error'" class="sb sb-error">
      <text class="sb-icon">!</text>
      <text class="sb-msg">{{ errorText || '加载失败，请稍后重试' }}</text>
      <button class="sb-btn" @click="$emit('retry')">重试</button>
    </view>

    <view v-else-if="status === 'empty'" class="sb sb-empty">
      <text class="sb-icon empty">∅</text>
      <text class="sb-msg">{{ emptyText || '暂无数据' }}</text>
      <slot name="action"></slot>
    </view>
  </view>
</template>

<script setup lang="ts">
defineProps<{
  status: 'loading' | 'empty' | 'error' | 'ready';
  loadingText?: string;
  emptyText?: string;
  errorText?: string;
}>();

defineEmits<{ (e: 'retry'): void }>();
</script>

<style>
.state-block {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 16px;
}
.sb {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}
.sb-msg {
  font-size: 14px;
  color: var(--text-muted);
  text-align: center;
  max-width: 420px;
  line-height: 1.6;
}
.sb-icon {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  font-weight: 700;
  background: var(--danger-bg);
  color: var(--danger);
}
.sb-icon.empty {
  background: var(--surface-2);
  color: var(--text-faint);
}
.sb-btn {
  border: 1px solid var(--border-strong);
  background: var(--surface);
  border-radius: 8px;
  padding: 6px 18px;
  font-size: 13px;
  color: var(--text);
  line-height: 1.4;
}
.spinner {
  width: 28px;
  height: 28px;
  border: 3px solid var(--border);
  border-top-color: var(--brand);
  border-radius: 50%;
  animation: sb-spin 0.8s linear infinite;
}
@keyframes sb-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
