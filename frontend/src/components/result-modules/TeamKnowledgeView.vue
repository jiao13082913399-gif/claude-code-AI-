<template>
  <view>
    <view v-if="has(c.typicalCaseSummary)" class="rm-section">
      <text class="rm-section-title">典型病例摘要</text>
      <text class="paragraph">{{ txt(c.typicalCaseSummary) }}</text>
    </view>

    <view v-if="has(c.excellentScripts)" class="rm-section">
      <text class="rm-section-title">优秀话术</text>
      <view v-for="(s, i) in list(c.excellentScripts)" :key="i" class="rm-script">
        <text class="rm-script-text">{{ s }}</text>
        <view class="rm-script-actions">
          <button class="btn small" @click="copyText(s)">复制</button>
        </view>
      </view>
    </view>

    <view v-if="has(c.treatmentPathway)" class="rm-section">
      <text class="rm-section-title">处置路径</text>
      <view class="rm-steps">
        <view v-for="(x, i) in list(c.treatmentPathway)" :key="i" class="rm-step">
          <text class="rm-step-no">{{ i + 1 }}</text>
          <text class="rm-step-text">{{ x }}</text>
        </view>
      </view>
    </view>

    <view v-if="has(c.communicationSkills)" class="rm-section">
      <text class="rm-section-title">沟通技巧</text>
      <view class="rm-list">
        <text v-for="(x, i) in list(c.communicationSkills)" :key="i" class="rm-list-item">{{ x }}</text>
      </view>
    </view>

    <view v-if="has(c.reusableExperience)" class="rm-section">
      <text class="rm-section-title">可沉淀经验</text>
      <view class="rm-list">
        <text v-for="(x, i) in list(c.reusableExperience)" :key="i" class="rm-list-item">{{ x }}</text>
      </view>
    </view>

    <view v-if="has(c.desensitizationSuggestions)" class="rm-section">
      <text class="rm-section-title">脱敏建议</text>
      <view class="rm-highlight">
        <text class="rm-highlight-item">{{ txt(c.desensitizationSuggestions) }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { asContent, primToStr, copyText } from '../../utils/result-display';

const props = defineProps<{ content: unknown }>();
const c = computed(() => asContent(props.content));

function txt(v: unknown): string {
  return primToStr(v) ?? '';
}
function list(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => primToStr(x) ?? JSON.stringify(x));
  const s = primToStr(v);
  return s ? [s] : [];
}
function has(v: unknown): boolean {
  if (v === undefined || v === null || v === '') return false;
  if (Array.isArray(v) && !v.length) return false;
  return true;
}
</script>
