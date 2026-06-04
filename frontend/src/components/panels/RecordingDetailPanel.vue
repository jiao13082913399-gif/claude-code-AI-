<template>
  <view class="panel">
    <!-- 顶部：返回 + 标题 + 刷新 -->
    <view class="panel-head">
      <view class="head-left">
        <button class="btn small" @click="emit('back')">← 返回</button>
        <text class="panel-title">录音结果详情</text>
      </view>
      <button class="btn small" :disabled="pageLoading" @click="loadDetail">刷新</button>
    </view>

    <!-- 页面级三态 -->
    <AppStateBlock
      v-if="pageLoading || pageError"
      :status="pageLoading ? 'loading' : 'error'"
      loading-text="正在加载录音详情…"
      :error-text="pageError"
      @retry="loadDetail"
    />

    <template v-else-if="detail">
      <!-- 1. 录音基础信息 -->
      <view class="card">
        <text class="card-title">录音基础信息</text>
        <view class="kv-grid">
          <view class="kv"><text class="k">创建时间</text><text class="v">{{ fmtTime(detail.createdAt) }}</text></view>
          <view class="kv">
            <text class="k">处理状态</text>
            <text class="v"><text class="badge" :class="detail.processingStatus">{{ statusLabel(detail.processingStatus) }}</text></text>
          </view>
          <view class="kv"><text class="k">录音格式</text><text class="v">{{ detail.audioFormat || '未知' }}</text></view>
          <view class="kv"><text class="k">录音时长</text><text class="v">{{ fmtDuration(detail.audioDuration) }}</text></view>
        </view>
        <text v-if="detail.errorMessage" class="inline-err">{{ detail.errorMessage }}</text>
      </view>

      <!-- 2. 宠主 / 宠物绑定（可编辑保存） -->
      <view class="card">
        <view class="card-head">
          <text class="card-title">宠主 / 宠物</text>
          <button v-if="!bindingEditing" class="btn small" @click="startEditBinding">编辑</button>
        </view>
        <template v-if="!bindingEditing">
          <view class="kv-grid">
            <view class="kv"><text class="k">宠主姓名</text><text class="v">{{ detail.petOwnerName || '待补充' }}</text></view>
            <view class="kv"><text class="k">宠物姓名</text><text class="v">{{ detail.petName || '待补充' }}</text></view>
          </view>
        </template>
        <template v-else>
          <view class="form-row">
            <text class="form-label">宠主姓名</text>
            <input class="input" v-model="bindingDraft.petOwnerName" placeholder="请输入宠主姓名" />
          </view>
          <view class="form-row">
            <text class="form-label">宠物姓名</text>
            <input class="input" v-model="bindingDraft.petName" placeholder="请输入宠物姓名" />
          </view>
          <view class="row-actions">
            <button class="btn small primary" :disabled="bindingSaving" @click="saveBinding">保存</button>
            <button class="btn small" :disabled="bindingSaving" @click="bindingEditing = false">取消</button>
          </view>
        </template>
      </view>

      <!-- 3. 转写文本（可编辑保存） -->
      <view class="card">
        <view class="card-head">
          <text class="card-title">转写文本</text>
          <button v-if="!transcriptEditing" class="btn small" @click="startEditTranscript">编辑</button>
        </view>
        <template v-if="!transcriptEditing">
          <text v-if="detail.transcriptText" class="paragraph">{{ detail.transcriptText }}</text>
          <text v-else class="muted">尚无转写文本，请在录音列表点「转写」后查看，或点「编辑」手动录入。</text>
        </template>
        <template v-else>
          <textarea class="textarea" v-model="transcriptDraft" placeholder="请输入或修改转写文本" />
          <view class="row-actions">
            <button class="btn small primary" :disabled="transcriptSaving" @click="saveTranscript">保存</button>
            <button class="btn small" :disabled="transcriptSaving" @click="transcriptEditing = false">取消</button>
          </view>
        </template>
      </view>

      <!-- 4. AI 总摘要 -->
      <view class="card">
        <text class="card-title">AI 总摘要</text>
        <view class="notice small">
          <text class="notice-text">{{ AI_GENERIC_NOTICE }}</text>
        </view>
        <AppStateBlock
          v-if="summaryStatus === 'loading' || summaryStatus === 'error' || summaryStatus === 'empty'"
          :status="summaryStatus"
          loading-text="正在加载总摘要…"
          :error-text="summaryError"
          empty-text="尚未生成总摘要，请在录音列表点「生成结果」。"
          @retry="loadSummary"
        />
        <template v-else-if="summaryResult">
          <GenericResultView :content="summaryResult.content" :content-text="summaryResult.contentText" />
        </template>
      </view>

      <!-- 5. 七大结果 Tab -->
      <view class="card">
        <text class="card-title">结果模块</text>
        <view class="notice small">
          <text class="notice-text">{{ AI_GENERIC_NOTICE }}</text>
        </view>

        <scroll-view scroll-x class="tabs">
          <view
            v-for="t in tabTypes"
            :key="t"
            class="tab"
            :class="{ active: activeTab === t }"
            @click="setActiveTab(t)"
          >
            <text class="tab-text">{{ tabTitle(t) }}</text>
          </view>
        </scroll-view>

        <!-- 医疗类强提示 -->
        <view v-if="isMedical(activeTab)" class="notice strong">
          <text class="notice-text">{{ MEDICAL_STRONG_NOTICE }}</text>
        </view>

        <!-- Tab 内容区 -->
        <view class="tab-body">
          <!-- loading -->
          <AppStateBlock
            v-if="curStatus === 'loading'"
            status="loading"
            loading-text="正在加载该模块…"
          />
          <!-- generating -->
          <view v-else-if="curStatus === 'generating'" class="state-line">
            <text class="muted">正在生成「{{ tabTitle(activeTab) }}」，请稍候…</text>
          </view>
          <!-- error -->
          <AppStateBlock
            v-else-if="curStatus === 'error'"
            status="error"
            :error-text="curError || '该模块加载或生成失败'"
            @retry="loadTab(activeTab)"
          />
          <!-- empty：按需模块提示主动生成；默认模块提示先生成默认结果 -->
          <view v-else-if="curStatus === 'empty'" class="empty-block">
            <template v-if="isOnDemand(activeTab)">
              <text class="muted">该模块需主动生成。</text>
              <button class="btn primary" :disabled="genBusy" @click="onGenerateOnDemand(activeTab)">立即生成</button>
            </template>
            <template v-else>
              <text class="muted">尚未生成该模块，请先生成默认结果。</text>
              <button class="btn primary" :disabled="genBusy" @click="onGenerateDefault">生成默认结果</button>
            </template>
          </view>
          <!-- completed -->
          <template v-else-if="curStatus === 'completed' && curResult">
            <view class="result-meta">
              <text class="badge" :class="'st-' + curResult.status">{{ resultStatusLabel(curResult.status) }}</text>
              <text class="meta-text">版本 v{{ curResult.version }}</text>
              <text v-if="curResult.requiresHumanConfirmation" class="badge confirm" :class="{ ok: curResult.confirmedByUser }">
                {{ curResult.confirmedByUser ? '已人工确认' : '待人工确认' }}
              </text>
            </view>
            <view v-if="curResult.humanConfirmationNotice" class="notice strong">
              <text class="notice-text">{{ curResult.humanConfirmationNotice }}</text>
            </view>

            <!-- 展示：按 result_type 用对应组件（显式分发，兼容小程序端，不用动态 <component :is>） -->
            <template v-if="!editing">
              <MedicalRecordView
                v-if="activeTab === 'medical_record'"
                :content="curResult.content"
                :doc-title="exportTitle"
                :meta="exportMeta"
                :confirmed="curResult.confirmedByUser"
                :busy="actBusy"
                @confirm="onAdopt"
              />
              <CustomerProfileView
                v-else-if="activeTab === 'customer_profile'"
                :content="curResult.content"
                :doc-title="exportTitle"
                :meta="exportMeta"
                @request-edit="startEditJson"
              />
              <SmartFollowupView
                v-else-if="activeTab === 'smart_followup'"
                :content="curResult.content"
                :busy="actBusy"
                @add-todo="onAddTodo"
              />
              <CommunicationReviewView
                v-else-if="activeTab === 'communication_review'"
                :content="curResult.content"
              />
              <UpsellOpportunitiesView
                v-else-if="activeTab === 'upsell_opportunities'"
                :content="curResult.content"
              />
              <MedicalRiskControlView
                v-else-if="activeTab === 'medical_risk_control'"
                :content="curResult.content"
              />
              <TeamKnowledgeView
                v-else-if="activeTab === 'team_knowledge'"
                :content="curResult.content"
              />
              <GenericResultView
                v-else
                :content="curResult.content"
                :content-text="curResult.contentText"
              />
            </template>
            <!-- 兜底编辑：文本 / JSON 两种模式 -->
            <template v-else>
              <view class="edit-mode">
                <text
                  class="edit-tab"
                  :class="{ active: editMode === 'text' }"
                  @click="editMode = 'text'"
                  >文本</text
                >
                <text
                  class="edit-tab"
                  :class="{ active: editMode === 'json' }"
                  @click="editMode = 'json'"
                  >JSON</text
                >
              </view>
              <textarea
                v-if="editMode === 'text'"
                class="textarea tall"
                v-model="textDraft"
                placeholder="编辑该模块文本内容"
              />
              <textarea
                v-else
                class="textarea tall mono"
                v-model="jsonDraft"
                placeholder="编辑该模块结构化 JSON 内容"
              />
              <text class="muted">提示：JSON 模式需为合法 JSON，保存失败将提示。</text>
            </template>

            <!-- 操作区 -->
            <view class="result-actions">
              <template v-if="editing">
                <button class="btn small primary" :disabled="actBusy" @click="onSaveEdit">保存</button>
                <button class="btn small" :disabled="actBusy" @click="editing = false">取消</button>
              </template>
              <template v-else>
                <button class="btn small" :disabled="actBusy" @click="startEdit">编辑</button>
                <button class="btn small primary" :disabled="actBusy" @click="onAdopt">采纳</button>
                <button class="btn small" :disabled="actBusy" @click="openReject">不采纳</button>
                <button class="btn small" :disabled="actBusy" @click="onRegenerate">重新生成</button>
                <button
                  v-if="isOnDemand(activeTab)"
                  class="btn small"
                  :disabled="genBusy"
                  @click="onGenerateOnDemand(activeTab)"
                >
                  重新生成（按需）
                </button>
              </template>
            </view>
          </template>
        </view>
      </view>
    </template>

    <!-- 不采纳原因弹窗 -->
    <view v-if="rejectVisible" class="modal-mask" @click="rejectVisible = false">
      <view class="modal" @click.stop>
        <text class="modal-title">请选择不采纳原因</text>
        <view class="reason-list">
          <view
            v-for="r in rejectReasons"
            :key="r"
            class="reason"
            :class="{ active: rejectReason === r }"
            @click="rejectReason = r"
          >
            <text class="reason-text">{{ r }}</text>
          </view>
        </view>
        <textarea
          v-if="rejectReason === '其他'"
          class="textarea"
          v-model="rejectCustom"
          placeholder="请补充说明（选填）"
        />
        <view class="row-actions">
          <button class="btn small primary" :disabled="actBusy" @click="onReject">确认不采纳</button>
          <button class="btn small" :disabled="actBusy" @click="rejectVisible = false">取消</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import AppStateBlock from '../AppStateBlock.vue';
import {
  getRecordingDetail,
  updateTranscript,
  updateRecordingBinding,
  generateDefaultResults,
  type RecordingDetailDTO,
} from '../../api/recording';
import {
  getGenerationResult,
  saveGenerationResult,
  adoptGenerationResult,
  rejectGenerationResult,
  regenerateGenerationResult,
  generateRiskControl,
  generateTeamKnowledge,
  REJECT_REASONS,
  RESULT_TYPE_TITLES,
  type GenerationResultDTO,
  type EditGenerationResultInput,
} from '../../api/generation';
import { createTodo } from '../../api/todo';
import { useAuthStore } from '../../stores/auth';
import type { ExportMeta } from '../../utils/result-display';
import { formatError, isUnauthorized } from '../../utils/errors';
import {
  AI_GENERIC_NOTICE,
  MEDICAL_STRONG_NOTICE,
  isMedicalResultType,
} from '../../constants/notices';
import GenericResultView from '../result-modules/GenericResultView.vue';
import MedicalRecordView from '../result-modules/MedicalRecordView.vue';
import CommunicationReviewView from '../result-modules/CommunicationReviewView.vue';
import CustomerProfileView from '../result-modules/CustomerProfileView.vue';
import UpsellOpportunitiesView from '../result-modules/UpsellOpportunitiesView.vue';
import SmartFollowupView from '../result-modules/SmartFollowupView.vue';
import MedicalRiskControlView from '../result-modules/MedicalRiskControlView.vue';
import TeamKnowledgeView from '../result-modules/TeamKnowledgeView.vue';

const props = defineProps<{ recordingId: string }>();
const emit = defineEmits<{ (e: 'back'): void; (e: 'unauthorized'): void }>();

const auth = useAuthStore();

// 七大结果 Tab（不含 summary，summary 单独展示在总摘要区）。
const tabTypes = [
  'medical_record',
  'communication_review',
  'customer_profile',
  'upsell_opportunities',
  'smart_followup',
  'medical_risk_control',
  'team_knowledge',
] as const;
type TabType = (typeof tabTypes)[number];
const ON_DEMAND: string[] = ['medical_risk_control', 'team_knowledge'];
const rejectReasons = REJECT_REASONS;

const detail = ref<RecordingDetailDTO | null>(null);
const pageLoading = ref(false);
const pageError = ref('');

// 宠主 / 宠物绑定编辑
const bindingEditing = ref(false);
const bindingSaving = ref(false);
const bindingDraft = reactive({ petOwnerName: '', petName: '' });

// 转写编辑
const transcriptEditing = ref(false);
const transcriptSaving = ref(false);
const transcriptDraft = ref('');

// 总摘要
const summaryResult = ref<GenerationResultDTO | null>(null);
const summaryStatus = ref<'loading' | 'empty' | 'error' | 'completed'>('empty');
const summaryError = ref('');

// 各 Tab 状态
type TabStatus = 'loading' | 'empty' | 'error' | 'completed' | 'generating';
const activeTab = ref<TabType>('medical_record');
const results = reactive<Record<string, GenerationResultDTO | null>>({});
const tabStatus = reactive<Record<string, TabStatus>>({});
const tabError = reactive<Record<string, string>>({});
const loadedTabs = new Set<string>();

const genBusy = ref(false);
const actBusy = ref(false);

// 编辑生成结果（兜底：文本 / JSON）
const editing = ref(false);
const editMode = ref<'text' | 'json'>('text');
const textDraft = ref('');
const jsonDraft = ref('');

// 不采纳弹窗
const rejectVisible = ref(false);
const rejectReason = ref<string>('');
const rejectCustom = ref('');

const curResult = computed(() => results[activeTab.value] ?? null);
const curStatus = computed<TabStatus>(() => tabStatus[activeTab.value] ?? 'empty');
const curError = computed(() => tabError[activeTab.value] ?? '');

// 按 result_type 选展示组件（默认通用兜底组件）。
// 导出标题：模块名 · 宠主 宠物。
const exportTitle = computed(() => {
  const who = [detail.value?.petOwnerName, detail.value?.petName].filter(Boolean).join(' ');
  return `${tabTitle(activeTab.value)}${who ? ' · ' + who : ''}`;
});

const ROLE_LABELS: Record<string, string> = {
  doctor: '兽医',
  director: '院长',
  admin: '管理员',
};

// 导出文档头部元信息：宠主 / 宠物 / 医生·用户 / 生成时间（取当前模块结果生成时间）。
const exportMeta = computed<ExportMeta[]>(() => {
  const u = auth.user;
  const doctor = u
    ? `${u.nickname || u.username}${u.role ? '（' + (ROLE_LABELS[u.role] || u.role) + '）' : ''}`
    : '';
  const genTime = curResult.value?.createdAt ? fmtTime(curResult.value.createdAt) : '';
  return [
    { label: '宠主姓名', value: detail.value?.petOwnerName || '待补充' },
    { label: '宠物姓名', value: detail.value?.petName || '待补充' },
    { label: '医生 / 用户', value: doctor || '未知' },
    { label: '生成时间', value: genTime || '未知' },
  ];
});

function isOnDemand(t: string): boolean {
  return ON_DEMAND.includes(t);
}
function isMedical(t: string): boolean {
  return isMedicalResultType(t);
}
function tabTitle(t: string): string {
  return RESULT_TYPE_TITLES[t] || t;
}

// ---- 工具 ----

function msgOf(e: unknown): string {
  return formatError(e);
}
function handleErr(e: unknown): boolean {
  if (isUnauthorized(e)) {
    uni.showToast({ title: '登录已过期，请重新登录', icon: 'none' });
    emit('unauthorized');
    return true;
  }
  uni.showToast({ title: formatError(e), icon: 'none' });
  return false;
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function fmtDuration(sec: number | null): string {
  if (!sec || sec <= 0) return '未知';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(sec / 60))}:${p(sec % 60)}`;
}
function statusLabel(s: string): string {
  const map: Record<string, string> = {
    uploading: '上传中',
    uploaded: '已上传',
    transcribing: '转写中',
    generating: '生成中',
    completed: '已完成',
    failed: '失败',
  };
  return map[s] || s;
}
function resultStatusLabel(s: string): string {
  const map: Record<string, string> = {
    draft: '草稿',
    saved: '已保存',
    adopted: '已采纳',
    rejected: '已不采纳',
    regenerated: '已重新生成',
    confirmed: '已确认',
  };
  return map[s] || s;
}

// ---- 加载详情 ----

async function loadDetail() {
  pageLoading.value = true;
  pageError.value = '';
  try {
    const { recording } = await getRecordingDetail(props.recordingId);
    detail.value = recording;
    bindingDraft.petOwnerName = recording.petOwnerName || '';
    bindingDraft.petName = recording.petName || '';
    transcriptDraft.value = recording.transcriptText || '';
    // 重置缓存，按当前结果列表重新判定状态
    loadedTabs.clear();
    await loadSummary();
    await loadTab(activeTab.value, true);
  } catch (e) {
    if (isUnauthorized(e)) emit('unauthorized');
    else pageError.value = msgOf(e);
  } finally {
    pageLoading.value = false;
  }
}

function slimOf(type: string) {
  return detail.value?.generationResults.find((g) => g.resultType === type) || null;
}

async function loadSummary() {
  const slim = slimOf('summary');
  if (!slim) {
    summaryStatus.value = 'empty';
    summaryResult.value = null;
    return;
  }
  summaryStatus.value = 'loading';
  summaryError.value = '';
  try {
    const { result } = await getGenerationResult(slim.id);
    summaryResult.value = result;
    summaryStatus.value = result.moduleStatus === 'failed' ? 'error' : 'completed';
    if (result.moduleStatus === 'failed') summaryError.value = result.errorMessage || '总摘要生成失败';
  } catch (e) {
    if (handleErr(e)) return;
    summaryStatus.value = 'error';
    summaryError.value = msgOf(e);
  }
}

async function loadTab(type: TabType, force = false) {
  if (loadedTabs.has(type) && !force) return;
  editing.value = false;
  const slim = slimOf(type);
  if (!slim) {
    tabStatus[type] = 'empty';
    results[type] = null;
    loadedTabs.add(type);
    return;
  }
  tabStatus[type] = 'loading';
  tabError[type] = '';
  try {
    const { result } = await getGenerationResult(slim.id);
    results[type] = result;
    if (result.moduleStatus === 'failed') {
      tabStatus[type] = 'error';
      tabError[type] = result.errorMessage || '该模块生成失败';
    } else {
      tabStatus[type] = 'completed';
    }
    loadedTabs.add(type);
  } catch (e) {
    if (handleErr(e)) return;
    tabStatus[type] = 'error';
    tabError[type] = msgOf(e);
  }
}

function setActiveTab(t: TabType) {
  activeTab.value = t;
  editing.value = false;
  void loadTab(t);
}

// ---- 绑定编辑 ----

function startEditBinding() {
  if (!detail.value) return;
  bindingDraft.petOwnerName = detail.value.petOwnerName || '';
  bindingDraft.petName = detail.value.petName || '';
  bindingEditing.value = true;
}
async function saveBinding() {
  bindingSaving.value = true;
  try {
    const { recording } = await updateRecordingBinding(props.recordingId, {
      petOwnerName: bindingDraft.petOwnerName,
      petName: bindingDraft.petName,
    });
    detail.value = recording;
    bindingEditing.value = false;
    uni.showToast({ title: '已保存', icon: 'success' });
  } catch (e) {
    handleErr(e);
  } finally {
    bindingSaving.value = false;
  }
}

// ---- 转写编辑 ----

function startEditTranscript() {
  transcriptDraft.value = detail.value?.transcriptText || '';
  transcriptEditing.value = true;
}
async function saveTranscript() {
  if (!transcriptDraft.value.trim()) {
    uni.showToast({ title: '转写文本不能为空', icon: 'none' });
    return;
  }
  transcriptSaving.value = true;
  try {
    const { transcript } = await updateTranscript(props.recordingId, transcriptDraft.value);
    if (detail.value) detail.value.transcriptText = transcript.transcriptText;
    transcriptEditing.value = false;
    uni.showToast({ title: '已保存', icon: 'success' });
  } catch (e) {
    handleErr(e);
  } finally {
    transcriptSaving.value = false;
  }
}

// ---- 生成 ----

async function onGenerateDefault() {
  genBusy.value = true;
  try {
    await generateDefaultResults(props.recordingId);
    uni.showToast({ title: '生成完成', icon: 'success' });
    await loadDetail();
  } catch (e) {
    handleErr(e);
  } finally {
    genBusy.value = false;
  }
}

async function onGenerateOnDemand(type: TabType) {
  genBusy.value = true;
  tabStatus[type] = 'generating';
  try {
    const data =
      type === 'medical_risk_control'
        ? await generateRiskControl(props.recordingId)
        : await generateTeamKnowledge(props.recordingId);
    results[type] = data.result;
    tabStatus[type] =
      data.result.moduleStatus === 'failed' ? 'error' : 'completed';
    if (data.result.moduleStatus === 'failed') {
      tabError[type] = data.result.errorMessage || '生成失败';
    }
    loadedTabs.add(type);
    // 刷新详情以同步生成结果列表
    const { recording } = await getRecordingDetail(props.recordingId);
    detail.value = recording;
    uni.showToast({ title: '生成完成', icon: 'success' });
  } catch (e) {
    if (!handleErr(e)) {
      tabStatus[type] = 'error';
      tabError[type] = msgOf(e);
    }
  } finally {
    genBusy.value = false;
  }
}

// ---- 结果反馈 ----

function startEdit() {
  const r = curResult.value;
  if (!r) return;
  textDraft.value = r.contentText ?? '';
  jsonDraft.value = r.content ? JSON.stringify(r.content, null, 2) : '';
  editMode.value = 'text';
  editing.value = true;
}
// 客户画像卡片「修改」→ 进入 JSON 兜底编辑。
function startEditJson() {
  startEdit();
  editMode.value = 'json';
}
async function onSaveEdit() {
  const r = curResult.value;
  if (!r) return;
  let payload: EditGenerationResultInput;
  if (editMode.value === 'json') {
    try {
      payload = { contentJson: JSON.parse(jsonDraft.value) };
    } catch {
      uni.showToast({ title: 'JSON 格式有误，无法保存', icon: 'none' });
      return;
    }
  } else {
    payload = { contentText: textDraft.value };
  }
  actBusy.value = true;
  try {
    const { result } = await saveGenerationResult(r.id, payload);
    results[activeTab.value] = result;
    editing.value = false;
    uni.showToast({ title: '已保存', icon: 'success' });
  } catch (e) {
    handleErr(e);
  } finally {
    actBusy.value = false;
  }
}
// 智能回访：一键转待办（后端按 followUpIndex 从 followUps 派生）。
async function onAddTodo(index: number) {
  const r = curResult.value;
  if (!r) return;
  actBusy.value = true;
  try {
    await createTodo({ generationResultId: r.id, followUpIndex: index });
    uni.showToast({ title: '已转为待办', icon: 'success' });
  } catch (e) {
    handleErr(e);
  } finally {
    actBusy.value = false;
  }
}
async function onAdopt() {
  const r = curResult.value;
  if (!r) return;
  actBusy.value = true;
  try {
    const { result } = await adoptGenerationResult(r.id);
    results[activeTab.value] = result;
    uni.showToast({ title: '已采纳', icon: 'success' });
  } catch (e) {
    handleErr(e);
  } finally {
    actBusy.value = false;
  }
}
function openReject() {
  rejectReason.value = '';
  rejectCustom.value = '';
  rejectVisible.value = true;
}
async function onReject() {
  const r = curResult.value;
  if (!r) return;
  if (!rejectReason.value) {
    uni.showToast({ title: '请选择不采纳原因', icon: 'none' });
    return;
  }
  actBusy.value = true;
  try {
    const { result } = await rejectGenerationResult(r.id, {
      reason: rejectReason.value,
      customReason: rejectCustom.value || undefined,
    });
    results[activeTab.value] = result;
    rejectVisible.value = false;
    uni.showToast({ title: '已记录不采纳', icon: 'success' });
  } catch (e) {
    handleErr(e);
  } finally {
    actBusy.value = false;
  }
}
async function onRegenerate() {
  const r = curResult.value;
  if (!r) return;
  actBusy.value = true;
  tabStatus[activeTab.value] = 'generating';
  try {
    const { result } = await regenerateGenerationResult(r.id);
    results[activeTab.value] = result;
    tabStatus[activeTab.value] =
      result.moduleStatus === 'failed' ? 'error' : 'completed';
    if (result.moduleStatus === 'failed') {
      tabError[activeTab.value] = result.errorMessage || '重新生成失败';
    }
    uni.showToast({ title: '已重新生成', icon: 'success' });
  } catch (e) {
    if (!handleErr(e)) {
      tabStatus[activeTab.value] = 'error';
      tabError[activeTab.value] = msgOf(e);
    }
  } finally {
    actBusy.value = false;
  }
}

onMounted(() => {
  void loadDetail();
});
</script>

<style>
.panel {
  background: var(--bg);
  border-radius: 12px;
  padding: 18px;
  max-width: 920px;
}
.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}
.head-left {
  display: flex;
  align-items: center;
  gap: 12px;
}
.panel-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text);
}
.card {
  background: var(--surface);
  border-radius: 10px;
  padding: 16px 18px;
  margin-bottom: 14px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
}
.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.card-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
  display: block;
  margin-bottom: 10px;
}
.kv-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 24px;
}
.kv {
  display: flex;
  gap: 8px;
  min-width: 200px;
}
.kv .k {
  font-size: 13px;
  color: var(--text-faint);
}
.kv .v {
  font-size: 13px;
  color: var(--text);
}
.badge {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
  background: var(--brand-weak);
  color: var(--brand);
}
.badge.completed,
.badge.st-adopted {
  background: var(--ok-bg);
  color: var(--ok);
}
.badge.failed,
.badge.st-rejected {
  background: var(--danger-bg);
  color: var(--danger);
}
.badge.transcribing,
.badge.generating,
.badge.uploading {
  background: var(--warn-bg);
  color: var(--warn);
}
.badge.confirm {
  background: var(--danger-bg);
  color: var(--danger);
}
.badge.confirm.ok {
  background: var(--ok-bg);
  color: var(--ok);
}
.inline-err {
  display: block;
  margin-top: 8px;
  font-size: 12px;
  color: var(--danger);
}
.notice {
  background: var(--warn-bg);
  border: 1px solid var(--warn-bg);
  border-radius: 8px;
  padding: 8px 12px;
  margin: 8px 0;
}
.notice.small {
  padding: 6px 10px;
}
.notice.strong {
  background: var(--danger-bg);
  border-color: var(--danger-bg);
}
.notice.strong .notice-text {
  color: var(--danger);
}
.notice-text {
  font-size: 12px;
  color: var(--warn);
  line-height: 1.6;
}
.paragraph {
  display: block;
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.7;
  white-space: pre-wrap;
  margin-bottom: 8px;
}
.muted {
  font-size: 13px;
  color: var(--text-faint);
}
.form-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.form-label {
  font-size: 13px;
  color: var(--text-muted);
  width: 72px;
}
.input {
  flex: 1;
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 13px;
}
.textarea {
  width: 100%;
  min-height: 90px;
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.6;
  box-sizing: border-box;
}
.textarea.tall {
  min-height: 160px;
}
.row-actions {
  display: flex;
  gap: 10px;
  margin-top: 10px;
}
.tabs {
  white-space: nowrap;
  margin-bottom: 10px;
  border-bottom: 1px solid var(--border);
}
.tab {
  display: inline-block;
  padding: 8px 14px;
  margin-right: 4px;
  border-radius: 8px 8px 0 0;
}
.tab.active {
  background: var(--info-bg);
  border-bottom: 2px solid var(--brand);
}
.tab-text {
  font-size: 13px;
  color: var(--text-muted);
}
.tab.active .tab-text {
  color: var(--brand);
  font-weight: 600;
}
.tab-body {
  margin-top: 10px;
}
.state-line {
  padding: 18px 0;
}
.empty-block {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 18px 0;
}
.result-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.meta-text {
  font-size: 12px;
  color: var(--text-faint);
}
.disp-item {
  margin-bottom: 6px;
}
.disp-block {
  margin-bottom: 12px;
}
.disp-label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
  margin-bottom: 4px;
}
.disp-value {
  display: block;
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.6;
  white-space: pre-wrap;
}
.disp-rows,
.disp-card {
  background: var(--surface-2);
  border-radius: 8px;
  padding: 8px 12px;
}
.disp-cards {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.disp-row {
  display: flex;
  gap: 8px;
  margin-bottom: 4px;
}
.disp-row-k {
  font-size: 12px;
  color: var(--text-faint);
  min-width: 96px;
}
.disp-row-v {
  flex: 1;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.6;
  white-space: pre-wrap;
}
.result-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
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
.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}
.modal {
  background: var(--surface);
  border-radius: 12px;
  padding: 20px;
  width: 86%;
  max-width: 420px;
}
.modal-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
  display: block;
  margin-bottom: 12px;
}
.reason-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 10px;
}
.reason {
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  padding: 8px 12px;
}
.reason.active {
  border-color: var(--brand);
  background: var(--info-bg);
}
.reason-text {
  font-size: 13px;
  color: var(--text-muted);
}

/* ---- 结果模块展示组件共享样式（供 result-modules/* 复用） ---- */
.rm-toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.rm-section {
  margin-bottom: 14px;
}
.rm-section-title {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
  margin-bottom: 6px;
}
.rm-score {
  display: inline-block;
  font-size: 20px;
  font-weight: 700;
  color: var(--brand);
}
.rm-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
}
.rm-grid.wide .rm-section {
  min-width: 220px;
  flex: 1;
}
.rm-cell {
  display: flex;
  gap: 8px;
  min-width: 160px;
  padding: 6px 0;
}
.rm-cell-k {
  font-size: 12px;
  color: var(--text-faint);
  min-width: 76px;
}
.rm-cell-v {
  flex: 1;
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.6;
  white-space: pre-wrap;
}
.rm-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.rm-list-item {
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.7;
  padding-left: 14px;
  position: relative;
}
.rm-list-item::before {
  content: '·';
  position: absolute;
  left: 2px;
  color: var(--brand);
  font-weight: 700;
}
.rm-cards {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.rm-card {
  background: var(--surface-2);
  border-radius: 8px;
  padding: 10px 12px;
}
.rm-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}
.rm-card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}
.rm-card-row {
  display: flex;
  gap: 8px;
  margin-bottom: 4px;
}
.rm-card-k {
  font-size: 12px;
  color: var(--text-faint);
  min-width: 76px;
}
.rm-card-v {
  flex: 1;
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.6;
  white-space: pre-wrap;
}
.rm-profile-card,
.rm-op-card,
.rm-followup-card {
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px 14px;
  margin-bottom: 10px;
}
.rm-profile-card .rm-card-body {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
}
.rm-chip {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
  background: var(--brand-weak);
  color: var(--brand);
}
.rm-chip.danger {
  background: var(--danger-bg);
  color: var(--danger);
}
.rm-chip.warn {
  background: var(--warn-bg);
  color: var(--warn);
}
.rm-chip.mute {
  background: var(--surface-2);
  color: var(--text-faint);
}
.rm-script {
  background: var(--brand-weak);
  border-radius: 8px;
  padding: 10px 12px;
  margin-top: 8px;
}
.rm-script.highlight {
  background: var(--warn-bg);
  border: 1px solid var(--warn-bg);
  margin-bottom: 8px;
}
.rm-script-label {
  display: block;
  font-size: 12px;
  color: var(--text-faint);
  margin-bottom: 4px;
}
.rm-script-text {
  display: block;
  font-size: 13px;
  color: var(--text);
  line-height: 1.7;
  white-space: pre-wrap;
}
.rm-script-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
.rm-highlight {
  background: var(--warn-bg);
  border: 1px solid var(--warn-bg);
  border-radius: 8px;
  padding: 8px 12px;
  margin-top: 4px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.rm-highlight-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--warn);
}
.rm-highlight-item {
  font-size: 13px;
  color: var(--warn);
  line-height: 1.6;
  padding-left: 14px;
  position: relative;
}
.rm-highlight-item::before {
  content: '!';
  position: absolute;
  left: 2px;
  color: var(--warn);
  font-weight: 700;
}
.rm-airole {
  background: var(--danger-bg);
  border: 1px solid var(--danger-bg);
  border-radius: 8px;
  padding: 8px 12px;
  margin-bottom: 12px;
}
.rm-airole-text {
  font-size: 12px;
  color: var(--danger);
  line-height: 1.6;
}
.rm-risk-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 14px;
}
.rm-risk {
  background: var(--surface-2);
  border-radius: 8px;
  border-left: 3px solid var(--border-strong);
  padding: 8px 12px;
}
.rm-risk.flag {
  background: var(--warn-bg);
  border-left-color: var(--warn);
}
.rm-risk-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}
.rm-risk-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}
.rm-risk-text {
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.6;
}
.rm-steps {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.rm-step {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.rm-step-no {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--brand);
  color: var(--surface);
  font-size: 12px;
  text-align: center;
  line-height: 20px;
}
.rm-step-text {
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.6;
}
.edit-mode {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}
.edit-tab {
  font-size: 12px;
  padding: 4px 12px;
  border-radius: 6px;
  background: var(--surface-2);
  color: var(--text-muted);
}
.edit-tab.active {
  background: var(--info-bg);
  color: var(--brand);
  font-weight: 600;
}
.textarea.mono {
  font-family: 'SF Mono', Menlo, Consolas, monospace;
}
</style>
