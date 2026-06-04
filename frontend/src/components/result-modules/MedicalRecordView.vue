<template>
  <view>
    <view class="rm-toolbar">
      <button class="btn small" @click="onExportPdf">导出 PDF</button>
      <button
        class="btn small primary"
        :disabled="busy || confirmed"
        @click="emit('confirm')"
      >
        {{ confirmed ? '已人工确认' : '人工确认' }}
      </button>
    </view>

    <view v-if="has(c.chiefComplaint)" class="rm-section">
      <text class="rm-section-title">主诉</text>
      <text class="paragraph">{{ txt(c.chiefComplaint) }}</text>
    </view>
    <view v-if="has(c.presentIllness)" class="rm-section">
      <text class="rm-section-title">现病史</text>
      <text class="paragraph">{{ txt(c.presentIllness) }}</text>
    </view>
    <view v-if="has(c.pastHistory)" class="rm-section">
      <text class="rm-section-title">既往史</text>
      <text class="paragraph">{{ txt(c.pastHistory) }}</text>
    </view>
    <view v-if="has(c.physicalExam)" class="rm-section">
      <text class="rm-section-title">体格检查</text>
      <view class="rm-grid">
        <view v-for="r in rows(c.physicalExam)" :key="r.label" class="rm-cell">
          <text class="rm-cell-k">{{ r.label }}</text>
          <text class="rm-cell-v">{{ r.value }}</text>
        </view>
      </view>
    </view>
    <view v-if="has(c.preliminaryDiagnosis)" class="rm-section">
      <text class="rm-section-title">初步判断</text>
      <text class="paragraph">{{ txt(c.preliminaryDiagnosis) }}</text>
    </view>
    <view v-if="has(c.examinationSuggestions)" class="rm-section">
      <text class="rm-section-title">检查建议</text>
      <view class="rm-list">
        <text v-for="(x, i) in list(c.examinationSuggestions)" :key="i" class="rm-list-item">{{ x }}</text>
      </view>
    </view>
    <view v-if="has(c.treatmentSuggestions)" class="rm-section">
      <text class="rm-section-title">治疗建议</text>
      <view class="rm-list">
        <text v-for="(x, i) in list(c.treatmentSuggestions)" :key="i" class="rm-list-item">{{ x }}</text>
      </view>
    </view>
    <view v-if="has(c.doctorOrders)" class="rm-section">
      <text class="rm-section-title">医嘱</text>
      <view class="rm-list">
        <text v-for="(x, i) in list(c.doctorOrders)" :key="i" class="rm-list-item">{{ x }}</text>
      </view>
    </view>
    <view v-if="has(c.followUpAdvice)" class="rm-section">
      <text class="rm-section-title">复诊建议</text>
      <text class="paragraph">{{ txt(c.followUpAdvice) }}</text>
    </view>
    <view v-if="has(c.pendingDoctorConfirmation)" class="rm-section">
      <text class="rm-section-title">待医生确认事项</text>
      <view class="rm-highlight">
        <text v-for="(x, i) in list(c.pendingDoctorConfirmation)" :key="i" class="rm-highlight-item">{{ x }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  asContent,
  primToStr,
  rowsOf,
  contentToSections,
  exportAsPdf,
  type ExportMeta,
} from '../../utils/result-display';
import { AI_GENERIC_NOTICE, MEDICAL_STRONG_NOTICE } from '../../constants/notices';

const props = defineProps<{
  content: unknown;
  docTitle: string;
  meta?: ExportMeta[];
  confirmed?: boolean;
  busy?: boolean;
}>();
const emit = defineEmits<{ (e: 'confirm'): void }>();

const c = computed(() => asContent(props.content));

function txt(v: unknown): string {
  return primToStr(v) ?? '';
}
function list(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => primToStr(x) ?? JSON.stringify(x));
  const s = primToStr(v);
  return s ? [s] : [];
}
function rows(v: unknown) {
  return rowsOf(v);
}
function has(v: unknown): boolean {
  if (v === undefined || v === null || v === '') return false;
  if (Array.isArray(v) && !v.length) return false;
  return true;
}

function onExportPdf() {
  try {
    exportAsPdf({
      title: props.docTitle,
      meta: props.meta ?? [],
      notices: [AI_GENERIC_NOTICE, MEDICAL_STRONG_NOTICE],
      sections: contentToSections(props.content),
    });
  } catch (e) {
    uni.showToast({ title: e instanceof Error ? e.message : '导出失败', icon: 'none' });
  }
}
</script>
