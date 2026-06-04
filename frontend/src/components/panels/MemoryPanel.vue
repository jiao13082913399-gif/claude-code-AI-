<template>
  <view class="panel">
    <view class="panel-head">
      <text class="panel-title">AI 搭档 / Memory</text>
      <view class="head-actions">
        <button
          v-if="memory && pendingSuggestions.length"
          class="btn warn small"
          @click="showSuggestions = true"
        >
          AI 建议更新 ({{ pendingSuggestions.length }})
        </button>
        <button v-if="memory && mode === 'view'" class="btn small" @click="startEdit">编辑</button>
      </view>
    </view>

    <AppStateBlock
      v-if="loading || loadError"
      :status="loading ? 'loading' : 'error'"
      loading-text="正在加载 Memory…"
      :error-text="loadError"
      @retry="loadMemory"
    />

    <!-- 首次：初始化表单 -->
    <view v-else-if="!memory" class="init-form">
      <text class="form-tip">首次使用，请填写以下信息生成你的个人 Memory（均可后续编辑）。</text>
      <view class="field"><text class="lab">城市</text><input v-model="form.city" class="input" placeholder="如：上海" /></view>
      <view class="field"><text class="lab">门店</text><input v-model="form.store" class="input" placeholder="如：示范宠物医院" /></view>
      <view class="field"><text class="lab">岗位</text><input v-model="form.position" class="input" placeholder="如：主治医师" /></view>
      <view class="field"><text class="lab">个人背景</text><textarea v-model="form.background" class="textarea" placeholder="从业年限 / 专长等" /></view>
      <view class="field"><text class="lab">工作场景</text><textarea v-model="form.workScenarios" class="textarea" placeholder="门诊接诊 / 手术 / 回访等" /></view>
      <view class="field"><text class="lab">常见任务</text><textarea v-model="form.commonTasks" class="textarea" placeholder="病例书写 / 客户沟通等" /></view>
      <view class="field"><text class="lab">个人偏好</text><textarea v-model="form.preferences" class="textarea" placeholder="沟通风格 / 输出偏好等" /></view>
      <text v-if="actionError" class="err">{{ actionError }}</text>
      <button class="btn primary" :loading="submitting" @click="onInit">生成 Memory</button>
    </view>

    <!-- 已有：查看 / 编辑 -->
    <view v-else class="memory-body">
      <view v-if="mode === 'view'" class="md-view">
        <rich-text :nodes="memoryHtml"></rich-text>
      </view>
      <view v-else class="edit-area">
        <textarea v-model="editContent" class="md-editor" />
        <text v-if="actionError" class="err">{{ actionError }}</text>
        <view class="edit-actions">
          <button class="btn" @click="cancelEdit">取消</button>
          <button class="btn primary" :loading="submitting" @click="saveEdit">保存</button>
        </view>
      </view>
    </view>

    <!-- AI 建议更新弹窗 -->
    <view v-if="showSuggestions" class="modal-mask" @click="showSuggestions = false">
      <view class="modal" @click.stop>
        <view class="modal-head">
          <text class="modal-title">AI 建议更新 Memory</text>
          <text class="modal-close" @click="showSuggestions = false">✕</text>
        </view>
        <text class="compliance">AI 生成内容仅供辅助，需人工确认后才会写入 Memory。</text>
        <scroll-view scroll-y class="modal-body">
          <view v-if="!pendingSuggestions.length" class="state">暂无待处理建议</view>
          <view v-for="s in pendingSuggestions" :key="s.id" class="sugg">
            <text class="sugg-content">{{ s.suggestedContent }}</text>
            <text v-if="s.reason" class="sugg-reason">理由：{{ s.reason }}</text>
            <view class="sugg-actions">
              <button class="btn small" :disabled="busyId === s.id" @click="onReject(s.id)">拒绝</button>
              <button class="btn primary small" :disabled="busyId === s.id" @click="onAccept(s.id)">接受并写入</button>
            </view>
          </view>
        </scroll-view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import AppStateBlock from '../AppStateBlock.vue';
import {
  getMemory,
  initMemory,
  updateMemory,
  acceptSuggestion,
  rejectSuggestion,
  type MemoryDTO,
  type MemorySuggestionDTO,
  type MemoryInitInput,
} from '../../api/memory';
import { markdownToHtml } from '../../utils/markdown';
import { RequestError } from '../../utils/request';

const emit = defineEmits<{ (e: 'unauthorized'): void }>();

const loading = ref(false);
const loadError = ref('');
const memory = ref<MemoryDTO | null>(null);
const pendingSuggestions = ref<MemorySuggestionDTO[]>([]);
const mode = ref<'view' | 'edit'>('view');
const editContent = ref('');
const submitting = ref(false);
const actionError = ref('');
const showSuggestions = ref(false);
const busyId = ref('');

const form = reactive<MemoryInitInput>({
  city: '',
  store: '',
  position: '',
  background: '',
  workScenarios: '',
  commonTasks: '',
  preferences: '',
});

const memoryHtml = computed(() => markdownToHtml(memory.value?.content ?? ''));

function msgOf(e: unknown): string {
  if (e instanceof RequestError) return e.message;
  if (e instanceof Error) return e.message;
  return '操作失败';
}

async function loadMemory() {
  loading.value = true;
  loadError.value = '';
  try {
    const data = await getMemory();
    memory.value = data.memory;
    pendingSuggestions.value = data.pendingSuggestions;
    mode.value = 'view';
  } catch (e) {
    if (e instanceof RequestError && e.code === 40100) emit('unauthorized');
    else loadError.value = msgOf(e);
  } finally {
    loading.value = false;
  }
}

async function onInit() {
  actionError.value = '';
  submitting.value = true;
  try {
    const { memory: m } = await initMemory({ ...form });
    memory.value = m;
    mode.value = 'view';
  } catch (e) {
    actionError.value = msgOf(e);
  } finally {
    submitting.value = false;
  }
}

function startEdit() {
  editContent.value = memory.value?.content ?? '';
  actionError.value = '';
  mode.value = 'edit';
}

function cancelEdit() {
  mode.value = 'view';
}

async function saveEdit() {
  actionError.value = '';
  if (!editContent.value.trim()) {
    actionError.value = '内容不能为空';
    return;
  }
  submitting.value = true;
  try {
    const { memory: m } = await updateMemory(editContent.value);
    memory.value = m;
    mode.value = 'view';
  } catch (e) {
    actionError.value = msgOf(e);
  } finally {
    submitting.value = false;
  }
}

async function onAccept(id: string) {
  busyId.value = id;
  try {
    const data = await acceptSuggestion(id);
    memory.value = data.memory;
    pendingSuggestions.value = pendingSuggestions.value.filter((s) => s.id !== id);
    uni.showToast({ title: '已写入 Memory', icon: 'none' });
    if (!pendingSuggestions.value.length) showSuggestions.value = false;
  } catch (e) {
    uni.showToast({ title: msgOf(e), icon: 'none' });
  } finally {
    busyId.value = '';
  }
}

async function onReject(id: string) {
  busyId.value = id;
  try {
    await rejectSuggestion(id);
    pendingSuggestions.value = pendingSuggestions.value.filter((s) => s.id !== id);
    if (!pendingSuggestions.value.length) showSuggestions.value = false;
  } catch (e) {
    uni.showToast({ title: msgOf(e), icon: 'none' });
  } finally {
    busyId.value = '';
  }
}

onMounted(loadMemory);
</script>

<style>
/* T25：色值/圆角/阴影统一引用设计令牌；标题行加分隔线；去掉 markdown 视图内嵌框（消除卡中卡）。 */
.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: var(--sp-5);
  max-width: 820px;
  box-shadow: var(--shadow-card);
}
.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--sp-4);
  padding-bottom: var(--sp-3);
  border-bottom: 1px solid var(--border);
}
.head-actions {
  display: flex;
  gap: var(--sp-2);
}
.panel-title {
  font-size: var(--fs-lg);
  font-weight: 600;
  color: var(--text);
}
.input {
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  font-size: var(--fs-base);
  background: var(--surface);
  color: var(--text);
}
.textarea {
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  font-size: var(--fs-base);
  min-height: 64px;
  width: 100%;
  box-sizing: border-box;
  color: var(--text);
}
.err {
  color: var(--danger);
  font-size: 13px;
}
.btn {
  border: 1px solid var(--border-strong);
  background: var(--surface);
  border-radius: var(--radius);
  padding: 8px 16px;
  font-size: var(--fs-base);
  color: var(--text);
  line-height: 1.4;
}
.btn::after { border: none; }
.btn.primary {
  background: var(--brand);
  color: var(--text-inverse);
  border-color: var(--brand);
}
.btn.warn {
  background: var(--warn);
  color: var(--text-inverse);
  border-color: var(--warn);
}
.btn.small {
  font-size: var(--fs-sm);
  padding: 6px 12px;
}
.init-form {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}
.form-tip {
  font-size: 13px;
  color: var(--text-muted);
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
.md-view {
  font-size: var(--fs-base);
  line-height: 1.7;
  color: var(--text);
}
.md-editor {
  width: 100%;
  box-sizing: border-box;
  min-height: 320px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  padding: var(--sp-3);
  font-size: var(--fs-base);
  line-height: 1.6;
  color: var(--text);
}
.edit-actions {
  display: flex;
  gap: var(--sp-3);
  justify-content: flex-end;
  margin-top: var(--sp-3);
}
.state {
  padding: var(--sp-6) 0;
  color: var(--text-muted);
  font-size: var(--fs-base);
}
.modal-mask {
  position: fixed;
  inset: 0;
  background: var(--scrim);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
}
.modal {
  background: var(--surface);
  border-radius: var(--radius-lg);
  width: 560px;
  max-width: 90vw;
  max-height: 80vh;
  padding: var(--sp-5);
  display: flex;
  flex-direction: column;
  box-shadow: var(--shadow-pop);
}
.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.modal-title {
  font-size: var(--fs-lg);
  font-weight: 600;
  color: var(--text);
}
.modal-close {
  font-size: var(--fs-lg);
  color: var(--text-faint);
}
.compliance {
  font-size: var(--fs-sm);
  color: var(--warn);
  background: var(--warn-bg);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  margin: 10px 0;
}
.modal-body {
  flex: 1;
}
.sugg {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: var(--sp-3);
  margin-bottom: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sugg-content {
  font-size: var(--fs-base);
  color: var(--text);
}
.sugg-reason {
  font-size: var(--fs-sm);
  color: var(--text-muted);
}
.sugg-actions {
  display: flex;
  gap: var(--sp-2);
  justify-content: flex-end;
}
</style>
