<template>
  <!-- 自建工具：需求澄清对话 -->
  <CustomToolBuilderPanel
    v-if="mode === 'builder'"
    @back="goPlaza"
    @unauthorized="$emit('unauthorized')"
    @generated="onGenerated"
  />

  <!-- 需求文档查看 / 编辑 -->
  <view v-else-if="mode === 'view'" class="panel">
    <view class="panel-head">
      <button class="btn small" @click="goPlaza">← 返回工具广场</button>
      <view class="head-actions">
        <button v-if="!editing" class="btn small" @click="startEdit" :disabled="reqLoading">编辑</button>
        <template v-else>
          <button class="btn small" @click="cancelEdit">取消</button>
          <button class="btn primary small" :loading="saving" @click="saveReq">保存</button>
        </template>
      </view>
    </view>

    <AppStateBlock
      v-if="reqLoading || reqError"
      :status="reqLoading ? 'loading' : 'error'"
      loading-text="正在加载需求文档…"
      :error-text="reqError"
      @retry="loadRequirement"
    />

    <template v-else-if="current">
      <view v-if="!editing" class="req-view">
        <text class="req-title">{{ current.title }}</text>
        <text class="req-status">{{ statusLabel(current.status) }}</text>
        <view class="md-box">
          <text class="md-text">{{ current.markdown || '（暂无内容）' }}</text>
        </view>
      </view>
      <view v-else class="req-edit">
        <view class="field">
          <text class="lab">标题</text>
          <input v-model="editTitle" class="input" placeholder="需求文档标题" />
        </view>
        <view class="field">
          <text class="lab">需求文档（Markdown）</text>
          <textarea v-model="editMarkdown" class="textarea mono" placeholder="需求文档内容" />
        </view>
        <text v-if="editError" class="err">{{ editError }}</text>
      </view>
    </template>
  </view>

  <!-- 工具广场首页 -->
  <view v-else class="panel">
    <view class="panel-head">
      <text class="panel-title">工具广场</text>
      <button class="btn small" @click="loadRequirements">刷新</button>
    </view>
    <text class="form-tip">把高频 AI 能力沉淀成可一键调用的工具卡片；没有合适的，也可以「自建工具」描述需求由 AI 帮你整理。</text>

    <!-- 现成技能分类 -->
    <view class="section-title">现成技能</view>
    <view class="cat-grid">
      <view
        v-for="skill in readySkills"
        :key="skill.key"
        class="cat-card"
        @click="onReadySkill(skill.label)"
      >
        <text class="cat-name">{{ skill.label }}</text>
        <text class="cat-desc">{{ skill.desc }}</text>
        <text class="cat-tag">点击使用</text>
      </view>
    </view>

    <!-- 自建工具入口 -->
    <view class="section-title">自建工具</view>
    <view class="build-card" @click="goBuilder">
      <view class="build-main">
        <text class="build-name">+ 自建工具</text>
        <text class="build-desc">描述你想要的工具，AI 逐步追问并生成结构化需求文档。</text>
      </view>
      <button class="btn primary small" @click.stop="goBuilder">开始</button>
    </view>

    <!-- 我的需求文档 -->
    <view class="section-title">我的需求文档</view>
    <AppStateBlock
      v-if="listLoading || listError || (!requirements.length && listLoaded)"
      :status="listLoading ? 'loading' : listError ? 'error' : 'empty'"
      loading-text="正在加载…"
      :error-text="listError"
      empty-text="还没有需求文档，点击「自建工具」开始创建。"
      @retry="loadRequirements"
    />
    <view v-else-if="requirements.length" class="req-list">
      <view
        v-for="r in requirements"
        :key="r.id"
        class="req-item"
        @click="openRequirement(r.id)"
      >
        <view class="req-item-main">
          <text class="req-item-title">{{ r.title }}</text>
          <text v-if="r.description" class="req-item-desc">{{ r.description }}</text>
          <text class="req-item-time">{{ fmtTime(r.createdAt) }}</text>
        </view>
        <text class="req-item-status">{{ statusLabel(r.status) }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import AppStateBlock from '../AppStateBlock.vue';
import CustomToolBuilderPanel from './CustomToolBuilderPanel.vue';
import {
  listRequirements,
  getRequirement,
  updateRequirement,
  type CustomToolRequirementDTO,
  type CustomToolRequirementListItemDTO,
} from '../../api/custom-tool';
import { RequestError } from '../../utils/request';

const emit = defineEmits<{ (e: 'unauthorized'): void }>();

// 现成技能（第一版占位，点击提示暂未开放）。
const readySkills = [
  { key: 'medical-record', label: '病例书写助手', desc: '依据问诊录音快速生成规范病历草稿' },
  { key: 'communication', label: '客户沟通话术', desc: '生成沟通话术与异议应对建议' },
  { key: 'followup', label: '回访短信生成', desc: '根据病例自动拟回访提醒短信' },
  { key: 'upsell', label: '升单机会挖掘', desc: '从沟通中识别可推荐的健康项目' },
  { key: 'risk', label: '医疗风险提示', desc: '辅助识别需人工确认的医疗风险点' },
  { key: 'knowledge', label: '团队经验沉淀', desc: '把优秀病例与话术沉淀为可复用经验' },
] as const;

type Mode = 'plaza' | 'builder' | 'view';
const mode = ref<Mode>('plaza');

const requirements = ref<CustomToolRequirementListItemDTO[]>([]);
const listLoaded = ref(false);
const listLoading = ref(false);
const listError = ref('');

const current = ref<CustomToolRequirementDTO | null>(null);
const currentId = ref('');
const reqLoading = ref(false);
const reqError = ref('');

const editing = ref(false);
const editTitle = ref('');
const editMarkdown = ref('');
const editError = ref('');
const saving = ref(false);

function msgOf(e: unknown): string {
  if (e instanceof RequestError) return e.message;
  if (e instanceof Error) return e.message;
  return '操作失败';
}

function handleAuth(e: unknown): boolean {
  if (e instanceof RequestError && e.code === 40100) {
    emit('unauthorized');
    return true;
  }
  return false;
}

function statusLabel(s: string): string {
  if (s === 'generated') return '已生成';
  if (s === 'archived') return '已归档';
  return '草稿';
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function onReadySkill(label: string) {
  uni.showToast({ title: `「${label}」暂未开放，敬请期待`, icon: 'none' });
}

function goPlaza() {
  mode.value = 'plaza';
  editing.value = false;
  current.value = null;
  loadRequirements();
}

function goBuilder() {
  mode.value = 'builder';
}

function onGenerated(requirementId: string) {
  currentId.value = requirementId;
  mode.value = 'view';
  loadRequirement();
}

async function loadRequirements() {
  listLoading.value = true;
  listError.value = '';
  try {
    const { requirements: list } = await listRequirements();
    requirements.value = list;
    listLoaded.value = true;
  } catch (e) {
    if (!handleAuth(e)) listError.value = msgOf(e);
  } finally {
    listLoading.value = false;
  }
}

function openRequirement(id: string) {
  currentId.value = id;
  mode.value = 'view';
  loadRequirement();
}

async function loadRequirement() {
  reqLoading.value = true;
  reqError.value = '';
  editing.value = false;
  try {
    const { requirement } = await getRequirement(currentId.value);
    current.value = requirement;
  } catch (e) {
    if (!handleAuth(e)) reqError.value = msgOf(e);
  } finally {
    reqLoading.value = false;
  }
}

function startEdit() {
  if (!current.value) return;
  editTitle.value = current.value.title;
  editMarkdown.value = current.value.markdown ?? '';
  editError.value = '';
  editing.value = true;
}

function cancelEdit() {
  editing.value = false;
}

async function saveReq() {
  editError.value = '';
  if (!editTitle.value.trim()) {
    editError.value = '标题不能为空';
    return;
  }
  if (!editMarkdown.value.trim()) {
    editError.value = '需求文档内容不能为空';
    return;
  }
  saving.value = true;
  try {
    const { requirement } = await updateRequirement(currentId.value, {
      title: editTitle.value.trim(),
      markdown: editMarkdown.value.trim(),
    });
    current.value = requirement;
    editing.value = false;
    uni.showToast({ title: '已保存', icon: 'success' });
  } catch (e) {
    if (!handleAuth(e)) editError.value = msgOf(e);
  } finally {
    saving.value = false;
  }
}

onMounted(loadRequirements);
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
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}
.head-actions {
  display: flex;
  gap: 8px;
}
.panel-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text);
}
.form-tip {
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.5;
}
.section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-muted);
  margin: 20px 0 10px;
}
.cat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}
.cat-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.cat-card:hover {
  border-color: var(--brand-weak);
  box-shadow: 0 2px 8px rgba(59, 130, 246, 0.08);
}
.cat-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}
.cat-desc {
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.5;
}
.cat-tag {
  font-size: 11px;
  color: var(--brand);
  margin-top: 2px;
}
.build-card {
  border: 1px dashed var(--brand);
  background: var(--brand-weak);
  border-radius: 10px;
  padding: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
}
.build-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.build-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--brand-strong);
}
.build-desc {
  font-size: 12px;
  color: var(--text-muted);
}
.req-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.req-item {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px 14px;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  cursor: pointer;
}
.req-item:hover {
  border-color: var(--brand-weak);
}
.req-item-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.req-item-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}
.req-item-desc {
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.5;
}
.req-item-time {
  font-size: 12px;
  color: var(--text-faint);
}
.req-item-status,
.req-status {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
  background: var(--ok-bg);
  color: var(--ok);
}
.req-view {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.req-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text);
}
.req-status {
  align-self: flex-start;
}
.md-box {
  margin-top: 8px;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 16px;
  background: var(--surface-2);
}
.md-text {
  font-size: 14px;
  line-height: 1.7;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
}
.req-edit {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.lab {
  font-size: 13px;
  color: var(--text-muted);
  font-weight: 500;
}
.input {
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 14px;
  background: var(--surface);
}
.textarea {
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 14px;
  min-height: 320px;
  width: 100%;
  box-sizing: border-box;
}
.textarea.mono {
  font-family: 'SFMono-Regular', Menlo, Consolas, monospace;
  line-height: 1.6;
}
.err {
  color: var(--danger);
  font-size: 13px;
}
.btn {
  border: 1px solid var(--border-strong);
  background: var(--surface);
  border-radius: 8px;
  padding: 8px 16px;
  font-size: 14px;
  color: var(--text);
  line-height: 1.4;
}
.btn.primary {
  background: var(--brand);
  color: var(--surface);
  border-color: var(--brand);
}
.btn.small {
  font-size: 12px;
  padding: 6px 12px;
}
.btn[disabled] {
  opacity: 0.5;
}
</style>
