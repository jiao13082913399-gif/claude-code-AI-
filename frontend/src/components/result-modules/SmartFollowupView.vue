<template>
  <view>
    <view v-for="(f, i) in followUps" :key="i" class="rm-followup-card">
      <view class="rm-card-head">
        <text class="rm-card-title">{{ f.followUpStage || `回访 ${i + 1}` }}</text>
        <text v-if="f.needsRevisitReminder" class="rm-chip warn">需复诊提醒</text>
      </view>
      <view v-if="f.targetOwner" class="rm-card-row">
        <text class="rm-card-k">回访对象</text><text class="rm-card-v">{{ f.targetOwner }}</text>
      </view>
      <view v-if="f.suggestedTime" class="rm-card-row">
        <text class="rm-card-k">建议时间</text><text class="rm-card-v">{{ f.suggestedTime }}</text>
      </view>
      <view v-if="f.reason" class="rm-card-row">
        <text class="rm-card-k">回访目的</text><text class="rm-card-v">{{ f.reason }}</text>
      </view>
      <view v-if="f.notes" class="rm-card-row">
        <text class="rm-card-k">注意事项</text><text class="rm-card-v">{{ f.notes }}</text>
      </view>
      <view v-if="f.script" class="rm-script">
        <text class="rm-script-label">回访话术</text>
        <text class="rm-script-text">{{ f.script }}</text>
      </view>
      <view class="rm-script-actions">
        <button class="btn small" :disabled="!f.script" @click="copyText(f.script)">复制话术</button>
        <button class="btn small primary" :disabled="busy" @click="emit('add-todo', i)">一键转待办</button>
      </view>
    </view>
    <text v-if="!followUps.length" class="muted">暂无回访计划。</text>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { asContent, primToStr, copyText } from '../../utils/result-display';

const props = defineProps<{ content: unknown; busy?: boolean }>();
const emit = defineEmits<{ (e: 'add-todo', index: number): void }>();
const c = computed(() => asContent(props.content));

interface FollowUp {
  followUpStage: string;
  targetOwner: string;
  suggestedTime: string;
  reason: string;
  notes: string;
  script: string;
  needsRevisitReminder: boolean;
}

const followUps = computed<FollowUp[]>(() => {
  const raw = c.value.followUps;
  if (!Array.isArray(raw)) return [];
  return raw.map((o) => {
    const obj = asContent(o);
    return {
      followUpStage: primToStr(obj.followUpStage) ?? '',
      targetOwner: primToStr(obj.targetOwner) ?? '',
      suggestedTime: primToStr(obj.suggestedTime) ?? '',
      reason: primToStr(obj.reason) ?? '',
      notes: primToStr(obj.notes) ?? '',
      script: primToStr(obj.script) ?? '',
      needsRevisitReminder: obj.needsRevisitReminder === true,
    };
  });
});
</script>
