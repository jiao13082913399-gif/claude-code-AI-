<template>
  <view>
    <view v-if="aiRole" class="rm-airole">
      <text class="rm-airole-text">{{ aiRole }}</text>
    </view>

    <text class="rm-section-title">风险点</text>
    <view class="rm-risk-list">
      <view v-for="r in risks" :key="r.key" class="rm-risk" :class="{ flag: r.identified }">
        <view class="rm-risk-head">
          <text class="rm-risk-name">{{ r.label }}</text>
          <text class="rm-chip" :class="r.identified ? 'danger' : 'mute'">
            {{ r.identified ? '已识别' : '本次未涉及' }}
          </text>
        </view>
        <text class="rm-risk-text">{{ r.reminder }}</text>
      </view>
    </view>

    <!-- 风险告知完整度 -->
    <view v-if="completeness" class="rm-section">
      <text class="rm-section-title">风险告知完整度</text>
      <text class="disp-value">{{ completeness.complete ? '已完整' : '可能存在遗漏' }}</text>
      <view v-if="completeness.missing.length" class="rm-highlight">
        <text class="rm-highlight-title">可能遗漏项</text>
        <text v-for="(m, i) in completeness.missing" :key="i" class="rm-highlight-item">{{ m }}</text>
      </view>
      <text v-if="completeness.note" class="muted">{{ completeness.note }}</text>
    </view>

    <!-- 待补充确认内容：突出显示 -->
    <view v-if="pendingConfirmations.length" class="rm-section">
      <text class="rm-section-title">待补充确认内容</text>
      <view class="rm-highlight">
        <text v-for="(p, i) in pendingConfirmations" :key="i" class="rm-highlight-item">{{ p }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { asContent, primToStr, fieldLabel } from '../../utils/result-display';

const props = defineProps<{ content: unknown }>();
const c = computed(() => asContent(props.content));

const RISK_KEYS = [
  'anesthesiaRisk',
  'surgeryRisk',
  'criticalIllnessRisk',
  'transfusionRisk',
  'invasiveExamRisk',
  'costDisputeRisk',
  'ownerMisunderstandingRisk',
] as const;

const aiRole = computed(() => primToStr(c.value.aiRole) ?? '');

const risks = computed(() =>
  RISK_KEYS.filter((k) => c.value[k] && typeof c.value[k] === 'object').map((k) => {
    const obj = asContent(c.value[k]);
    return {
      key: k,
      label: fieldLabel(k),
      identified: obj.identified === true,
      reminder: primToStr(obj.reminder) ?? '',
    };
  }),
);

const completeness = computed(() => {
  const v = c.value.riskDisclosureCompleteness;
  if (!v || typeof v !== 'object') return null;
  const obj = asContent(v);
  return {
    complete: obj.complete === true,
    missing: Array.isArray(obj.missing) ? obj.missing.map((x) => primToStr(x) ?? '').filter(Boolean) : [],
    note: primToStr(obj.note) ?? '',
  };
});

const pendingConfirmations = computed(() => {
  const v = c.value.pendingConfirmations;
  return Array.isArray(v) ? v.map((x) => primToStr(x) ?? '').filter(Boolean) : [];
});
</script>
