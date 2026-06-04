<template>
  <view>
    <view class="rm-toolbar">
      <button class="btn small" @click="onExportPdf">导出 PDF</button>
      <button class="btn small" :disabled="imgBusy" @click="onExportImage">导出图片</button>
    </view>

    <view v-for="card in cards" :key="card.title" class="rm-profile-card">
      <view class="rm-card-head">
        <text class="rm-card-title">{{ card.title }}</text>
        <button class="btn small" @click="emit('request-edit')">修改</button>
      </view>
      <view class="rm-card-body">
        <view v-for="row in card.rows" :key="row.label" class="rm-cell">
          <text class="rm-cell-k">{{ row.label }}</text>
          <text class="rm-cell-v">{{ row.value }}</text>
        </view>
      </view>
    </view>
    <text v-if="!cards.length" class="muted">暂无客户画像内容。</text>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  asContent,
  primToStr,
  exportAsPdf,
  exportAsImage,
  type ExportMeta,
  type ExportSection,
} from '../../utils/result-display';
import { STORE_INTERNAL_EXPORT_NOTICE } from '../../constants/notices';

const props = defineProps<{ content: unknown; docTitle: string; meta?: ExportMeta[] }>();
const emit = defineEmits<{ (e: 'request-edit'): void }>();

// 门店内部导出不默认暴露的敏感卡片（病史 / 用药禁忌属医疗敏感信息）。
const EXPORT_EXCLUDED_CARDS = new Set(['病史与禁忌']);

const c = computed(() => asContent(props.content));
const imgBusy = ref(false);

// 模块化卡片分组（基础信息 / 病史与禁忌 / 沟通与偏好 / 需求与回访）。
const CARD_DEFS: { title: string; keys: string[] }[] = [
  { title: '基础信息', keys: ['ownerName', 'petName', 'breed', 'age'] },
  { title: '病史与禁忌', keys: ['majorHistory', 'medicationContraindications'] },
  {
    title: '沟通与偏好',
    keys: ['carePhilosophy', 'priceSensitivity', 'examAcceptance', 'communicationPreference'],
  },
  { title: '需求与回访', keys: ['potentialNeeds', 'followUpFocus'] },
];
const LABELS: Record<string, string> = {
  ownerName: '宠主姓名',
  petName: '宠物姓名',
  breed: '品种',
  age: '年龄',
  majorHistory: '主要病史',
  medicationContraindications: '用药禁忌',
  carePhilosophy: '养护理念',
  priceSensitivity: '价格敏感度',
  examAcceptance: '检查接受度',
  communicationPreference: '沟通偏好',
  potentialNeeds: '潜在需求',
  followUpFocus: '回访关注点',
};

function valOf(v: unknown): string {
  if (Array.isArray(v)) return v.map((x) => primToStr(x) ?? '').filter(Boolean).join('、');
  return primToStr(v) ?? '';
}

const cards = computed(() =>
  CARD_DEFS.map((def) => ({
    title: def.title,
    rows: def.keys
      .filter((k) => valOf(c.value[k]))
      .map((k) => ({ label: LABELS[k] || k, value: valOf(c.value[k]) })),
  })).filter((card) => card.rows.length),
);

// 门店内部安全版导出：仅取非敏感卡片，按卡片分段，布局清晰。
const exportSections = computed<ExportSection[]>(() =>
  cards.value
    .filter((card) => !EXPORT_EXCLUDED_CARDS.has(card.title))
    .map((card) => ({
      label: card.title,
      lines: card.rows.map((r) => `${r.label}：${r.value}`),
    })),
);

function onExportPdf() {
  try {
    exportAsPdf({
      title: props.docTitle,
      meta: props.meta ?? [],
      notices: [STORE_INTERNAL_EXPORT_NOTICE],
      sections: exportSections.value,
    });
  } catch (e) {
    uni.showToast({ title: e instanceof Error ? e.message : '导出失败', icon: 'none' });
  }
}
async function onExportImage() {
  imgBusy.value = true;
  try {
    await exportAsImage(
      {
        title: props.docTitle,
        meta: props.meta ?? [],
        notices: [STORE_INTERNAL_EXPORT_NOTICE],
        sections: exportSections.value,
      },
      `${props.docTitle}.png`,
    );
  } catch (e) {
    uni.showToast({
      title: e instanceof Error ? e.message : '导出图片失败，请改用导出 PDF',
      icon: 'none',
    });
  } finally {
    imgBusy.value = false;
  }
}
</script>
