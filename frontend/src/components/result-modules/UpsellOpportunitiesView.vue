<template>
  <view>
    <view v-for="(op, i) in opportunities" :key="i" class="rm-op-card">
      <view class="rm-card-head">
        <text class="rm-card-title">{{ op.item || `机会 ${i + 1}` }}</text>
        <text v-if="op.needsDoctorConfirmation" class="rm-chip danger">需医生确认</text>
      </view>
      <view v-if="op.trigger" class="rm-card-row">
        <text class="rm-card-k">触发依据</text><text class="rm-card-v">{{ op.trigger }}</text>
      </view>
      <view v-if="op.reason" class="rm-card-row">
        <text class="rm-card-k">推荐理由</text><text class="rm-card-v">{{ op.reason }}</text>
      </view>
      <view v-if="op.notes" class="rm-card-row">
        <text class="rm-card-k">注意事项</text><text class="rm-card-v">{{ op.notes }}</text>
      </view>
      <view v-if="op.script" class="rm-script">
        <text class="rm-script-label">推荐话术</text>
        <text class="rm-script-text">{{ op.script }}</text>
        <view class="rm-script-actions">
          <button class="btn small" @click="copyText(op.script)">复制话术</button>
        </view>
      </view>
    </view>
    <text v-if="!opportunities.length" class="muted">暂无升单机会。</text>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { asContent, primToStr, copyText } from '../../utils/result-display';

const props = defineProps<{ content: unknown }>();
const c = computed(() => asContent(props.content));

interface Opportunity {
  item: string;
  trigger: string;
  reason: string;
  script: string;
  notes: string;
  needsDoctorConfirmation: boolean;
}

const opportunities = computed<Opportunity[]>(() => {
  const raw = c.value.opportunities;
  if (!Array.isArray(raw)) return [];
  return raw.map((o) => {
    const obj = asContent(o);
    return {
      item: primToStr(obj.item) ?? '',
      trigger: primToStr(obj.trigger) ?? '',
      reason: primToStr(obj.reason) ?? '',
      script: primToStr(obj.script) ?? '',
      notes: primToStr(obj.notes) ?? '',
      needsDoctorConfirmation: obj.needsDoctorConfirmation === true,
    };
  });
});
</script>
