<template>
  <view class="panel">
    <view class="panel-head">
      <text class="panel-title">院长看板</text>
      <text class="badge">即将上线</text>
    </view>

    <view class="notice">
      <text class="notice-text">数据统计能力即将上线，以下为指标卡片占位，暂不展示真实统计数据。</text>
    </view>

    <view class="metric-grid">
      <view v-for="m in metrics" :key="m.key" class="metric-card">
        <text class="metric-value">—</text>
        <text class="metric-label">{{ m.label }}</text>
      </view>
    </view>

    <view class="foot-note">
      <text>看板将面向院长 / 管理者汇总团队运营关键指标，统计口径与数据接入将在后续任务卡中完成。</text>
    </view>
  </view>
</template>

<script setup lang="ts">
// 院长看板指标卡片（占位，不展示真实数据）。
const metrics = [
  { key: 'recordings', label: '录音次数' },
  { key: 'medical_records', label: '病历生成次数' },
  { key: 'followups', label: '回访建议数' },
  { key: 'upsells', label: '升单机会数' },
  { key: 'todos', label: '待办事项数' },
  { key: 'pending_followup_customers', label: '待回访客户数' },
] as const;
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
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}
.panel-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text);
}
.badge {
  font-size: 11px;
  color: var(--warn);
  background: var(--warn-bg);
  border: 1px solid var(--warn-bg);
  border-radius: 10px;
  padding: 2px 8px;
}
.notice {
  background: var(--brand-weak);
  border: 1px solid var(--brand-weak);
  border-radius: 8px;
  padding: 14px 16px;
}
.notice-text {
  font-size: 14px;
  color: var(--brand-strong);
  line-height: 1.6;
}
.metric-grid {
  margin-top: 18px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
}
.metric-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 18px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--surface-2);
}
.metric-value {
  font-size: 26px;
  font-weight: 700;
  color: var(--border-strong);
  line-height: 1.1;
}
.metric-label {
  font-size: 13px;
  color: var(--text-muted);
}
.foot-note {
  margin-top: 16px;
  font-size: 12px;
  color: var(--text-faint);
  line-height: 1.6;
}
</style>
