<template>
  <view>
    <text v-if="contentText" class="paragraph">{{ contentText }}</text>
    <view v-for="(item, i) in items" :key="i" class="rm-section">
      <text class="rm-section-title">{{ item.label }}</text>
      <text v-if="item.kind === 'field'" class="disp-value">{{ item.value }}</text>
      <view v-else-if="item.kind === 'group'" class="rm-card">
        <view v-for="(row, ri) in item.rows" :key="ri" class="rm-card-row">
          <text class="rm-card-k">{{ row.label }}</text>
          <text class="rm-card-v">{{ row.value }}</text>
        </view>
      </view>
      <view v-else-if="item.kind === 'array'" class="rm-cards">
        <view v-for="(card, ci) in item.cards" :key="ci" class="rm-card">
          <text v-if="card.text" class="disp-value">{{ card.text }}</text>
          <view v-for="(row, ri) in card.rows" :key="ri" class="rm-card-row">
            <text class="rm-card-k">{{ row.label }}</text>
            <text class="rm-card-v">{{ row.value }}</text>
          </view>
        </view>
      </view>
    </view>
    <text v-if="!contentText && !items.length" class="muted">该模块暂无可展示的结构化内容。</text>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { buildDisplay } from '../../utils/result-display';

const props = defineProps<{ content: unknown; contentText?: string | null }>();
const items = computed(() => buildDisplay(props.content));
</script>
