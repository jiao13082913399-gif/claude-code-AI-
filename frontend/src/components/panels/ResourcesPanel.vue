<template>
  <view class="panel">
    <view class="panel-head">
      <text class="panel-title">资源库</text>
      <text class="badge">未开放</text>
    </view>

    <view class="notice">
      <text class="notice-text">资源库暂未开放，未来用于存放工具生成内容。</text>
    </view>

    <view class="section-title">未来可存放的资源类型</view>
    <view class="res-grid">
      <view v-for="r in futureTypes" :key="r.type" class="res-card">
        <text class="res-name">{{ r.label }}</text>
        <text class="res-desc">{{ r.desc }}</text>
      </view>
    </view>

    <view class="foot-note">
      <text>资源数据结构已预留，相关存储与检索能力将在后续任务卡中接入。</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { FUTURE_RESOURCE_TYPES } from '../../api/resource';

const futureTypes = FUTURE_RESOURCE_TYPES;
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
.section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-muted);
  margin: 20px 0 10px;
}
.res-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}
.res-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--surface-2);
}
.res-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}
.res-desc {
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.5;
}
.foot-note {
  margin-top: 16px;
  font-size: 12px;
  color: var(--text-faint);
  line-height: 1.6;
}
</style>
