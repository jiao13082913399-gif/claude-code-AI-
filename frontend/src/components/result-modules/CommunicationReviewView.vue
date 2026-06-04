<template>
  <view>
    <view v-if="has(c.score)" class="rm-section">
      <text class="rm-section-title">综合评分</text>
      <text class="rm-score">{{ txt(c.score) }}</text>
    </view>

    <view class="rm-grid wide">
      <view v-if="has(c.completeness)" class="rm-section">
        <text class="rm-section-title">沟通完整度</text>
        <text class="disp-value">{{ txt(c.completeness) }}</text>
      </view>
      <view v-if="has(c.sufficientProbing)" class="rm-section">
        <text class="rm-section-title">是否充分追问</text>
        <text class="disp-value">{{ txt(c.sufficientProbing) }}</text>
      </view>
      <view v-if="has(c.clarity)" class="rm-section">
        <text class="rm-section-title">表达清晰度</text>
        <text class="disp-value">{{ txt(c.clarity) }}</text>
      </view>
      <view v-if="has(c.riskDisclosure)" class="rm-section">
        <text class="rm-section-title">风险告知是否充分</text>
        <text class="disp-value">{{ txt(c.riskDisclosure) }}</text>
      </view>
      <view v-if="has(c.objectionHandling)" class="rm-section">
        <text class="rm-section-title">异议处理</text>
        <text class="disp-value">{{ txt(c.objectionHandling) }}</text>
      </view>
    </view>

    <view v-if="has(c.ownerConcerns)" class="rm-section">
      <text class="rm-section-title">宠主疑虑点</text>
      <view class="rm-list">
        <text v-for="(x, i) in list(c.ownerConcerns)" :key="i" class="rm-list-item">{{ x }}</text>
      </view>
    </view>
    <view v-if="has(c.priceSensitivityPoints)" class="rm-section">
      <text class="rm-section-title">价格敏感点</text>
      <view class="rm-list">
        <text v-for="(x, i) in list(c.priceSensitivityPoints)" :key="i" class="rm-list-item">{{ x }}</text>
      </view>
    </view>

    <!-- 可改进话术：突出显示 + 可复制 -->
    <view v-if="has(c.improvedScripts)" class="rm-section">
      <text class="rm-section-title">可改进话术</text>
      <view v-for="(s, i) in list(c.improvedScripts)" :key="i" class="rm-script highlight">
        <text class="rm-script-text">{{ s }}</text>
        <view class="rm-script-actions">
          <button class="btn small" @click="copyText(s)">复制</button>
        </view>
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
