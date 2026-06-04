<template>
  <!-- 首次登录的录音授权与隐私提示。须用户点击「确认」后才关闭并进入系统。 -->
  <view v-if="visible" class="pc-mask">
    <view class="pc-card">
      <text class="pc-title">录音授权与隐私提示</text>
      <text class="pc-sub">为使用 AI 医助的录音与生成能力，请先阅读并确认以下内容。</text>

      <view class="pc-body">
        <view class="pc-item">
          <text class="pc-dot">·</text>
          <text class="pc-text">本产品涉及录音与 AI 生成。</text>
        </view>
        <view class="pc-item">
          <text class="pc-dot">·</text>
          <text class="pc-text">用户应遵守所在门店和当地隐私要求。</text>
        </view>
        <view class="pc-item">
          <text class="pc-dot">·</text>
          <text class="pc-text">录音内容仅用于生成辅助结果和业务记录。</text>
        </view>
        <view class="pc-item">
          <text class="pc-dot">·</text>
          <text class="pc-text">医疗相关内容需人工确认。</text>
        </view>
      </view>

      <button class="pc-btn" :loading="confirming" @click="onConfirm">
        我已阅读并确认
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
defineProps<{
  visible: boolean;
  confirming?: boolean;
}>();

const emit = defineEmits<{ (e: 'confirm'): void }>();

function onConfirm() {
  emit('confirm');
}
</script>

<style>
.pc-mask {
  position: fixed;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  box-sizing: border-box;
  z-index: 1000;
}
.pc-card {
  width: 100%;
  max-width: 380px;
  background: var(--surface);
  border-radius: 14px;
  padding: 24px 22px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3);
}
.pc-title {
  font-size: 18px;
  font-weight: 700;
  color: var(--text);
}
.pc-sub {
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.5;
}
.pc-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px 14px;
  margin-top: 2px;
}
.pc-item {
  display: flex;
  flex-direction: row;
  gap: 8px;
  align-items: flex-start;
}
.pc-dot {
  color: var(--brand);
  font-weight: 700;
  line-height: 1.5;
}
.pc-text {
  flex: 1;
  font-size: 14px;
  color: var(--text-muted);
  line-height: 1.5;
}
.pc-btn {
  margin-top: 6px;
  background: var(--brand);
  color: var(--surface);
  border: 1px solid var(--brand);
  border-radius: 8px;
  padding: 11px 16px;
  font-size: 15px;
  line-height: 1.4;
}
</style>
