<template>
  <view class="panel">
    <view class="panel-head">
      <text class="panel-title">任务 / 待办</text>
      <view class="head-actions">
        <button class="btn small" @click="loadTodos">刷新</button>
        <button class="btn primary small" @click="openCreateTodo">新建待办</button>
      </view>
    </view>
    <text class="form-tip">
      智能回访结果可「一键转成待办」自动带出宠主 / 宠物与录音关联；这里集中查看、编辑、完成本人待办。
    </text>

    <AppStateBlock
      v-if="todoLoading || todoError || (!todos.length && loaded)"
      :status="todoLoading ? 'loading' : todoError ? 'error' : 'empty'"
      loading-text="正在加载待办…"
      :error-text="todoError"
      empty-text="暂无待办，点击「新建待办」创建。"
      @retry="loadTodos"
    >
      <template #action>
        <button class="btn primary small" @click="openCreateTodo">新建待办</button>
      </template>
    </AppStateBlock>

    <view v-else-if="todos.length" class="todo-list">
      <view
        v-for="t in todos"
        :key="t.id"
        class="todo-item"
        :class="{ done: t.status === 'completed' }"
      >
        <view class="todo-main">
          <view class="todo-line">
            <text class="todo-title">{{ t.title }}</text>
            <text class="todo-status" :class="t.status">{{ statusLabel(t.status) }}</text>
          </view>
          <text v-if="t.description" class="todo-desc">{{ t.description }}</text>
          <view class="todo-meta">
            <text v-if="t.petOwnerName">宠主：{{ t.petOwnerName }}</text>
            <text v-if="t.petName">宠物：{{ t.petName }}</text>
            <text v-if="t.dueTime">计划：{{ fmtTime(t.dueTime) }}</text>
            <text v-if="t.generationResultId" class="todo-from">来自智能回访</text>
          </view>
        </view>
        <view class="todo-actions">
          <button
            v-if="t.status !== 'completed'"
            class="btn primary small"
            :disabled="todoBusyId === t.id"
            @click="onComplete(t.id)"
          >
            完成
          </button>
          <button class="btn small" :disabled="todoBusyId === t.id" @click="openEditTodo(t)">编辑</button>
          <button class="btn small danger" :disabled="todoBusyId === t.id" @click="onDeleteTodo(t.id)">删除</button>
        </view>
      </view>
    </view>

    <!-- 新建 / 编辑待办弹窗 -->
    <view v-if="showTodoForm" class="modal-mask" @click="showTodoForm = false">
      <view class="modal" @click.stop>
        <view class="modal-head">
          <text class="modal-title">{{ todoForm.id ? '编辑待办' : '新建待办' }}</text>
          <text class="modal-close" @click="showTodoForm = false">✕</text>
        </view>
        <scroll-view scroll-y class="modal-body">
          <view class="field"><text class="lab">标题 *</text><input v-model="todoForm.title" class="input" placeholder="待办标题" /></view>
          <view class="field"><text class="lab">描述</text><textarea v-model="todoForm.description" class="textarea" placeholder="回访目的 / 参考话术 / 备注" /></view>
          <view class="field"><text class="lab">宠主</text><input v-model="todoForm.petOwnerName" class="input" placeholder="宠主姓名" /></view>
          <view class="field"><text class="lab">宠物</text><input v-model="todoForm.petName" class="input" placeholder="宠物名" /></view>
          <view class="field"><text class="lab">计划时间</text><input v-model="todoForm.dueTime" class="input" placeholder="如 2026-06-10 09:00" /></view>
          <text v-if="todoFormError" class="err">{{ todoFormError }}</text>
        </scroll-view>
        <view class="edit-actions">
          <button class="btn" @click="showTodoForm = false">取消</button>
          <button class="btn primary" :loading="todoSubmitting" @click="saveTodo">保存</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import AppStateBlock from '../AppStateBlock.vue';
import {
  listTodos,
  createTodo,
  updateTodo,
  completeTodo,
  deleteTodo,
  type TodoDTO,
} from '../../api/todo';
import { RequestError } from '../../utils/request';

const emit = defineEmits<{ (e: 'unauthorized'): void }>();

const todos = ref<TodoDTO[]>([]);
const loaded = ref(false);
const todoLoading = ref(false);
const todoError = ref('');
const todoBusyId = ref('');
const showTodoForm = ref(false);
const todoSubmitting = ref(false);
const todoFormError = ref('');
const todoForm = reactive<{
  id: string;
  title: string;
  description: string;
  petOwnerName: string;
  petName: string;
  dueTime: string;
}>({ id: '', title: '', description: '', petOwnerName: '', petName: '', dueTime: '' });

function statusLabel(s: string): string {
  if (s === 'completed') return '已完成';
  if (s === 'cancelled') return '已取消';
  return '待处理';
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function msgOf(e: unknown): string {
  if (e instanceof RequestError) return e.message;
  if (e instanceof Error) return e.message;
  return '操作失败';
}

async function loadTodos() {
  todoLoading.value = true;
  todoError.value = '';
  try {
    const { todos: list } = await listTodos();
    todos.value = list;
    loaded.value = true;
  } catch (e) {
    if (e instanceof RequestError && e.code === 40100) emit('unauthorized');
    else todoError.value = msgOf(e);
  } finally {
    todoLoading.value = false;
  }
}

function openCreateTodo() {
  Object.assign(todoForm, {
    id: '',
    title: '',
    description: '',
    petOwnerName: '',
    petName: '',
    dueTime: '',
  });
  todoFormError.value = '';
  showTodoForm.value = true;
}

function openEditTodo(t: TodoDTO) {
  Object.assign(todoForm, {
    id: t.id,
    title: t.title,
    description: t.description ?? '',
    petOwnerName: t.petOwnerName ?? '',
    petName: t.petName ?? '',
    dueTime: t.dueTime ? fmtTime(t.dueTime) : '',
  });
  todoFormError.value = '';
  showTodoForm.value = true;
}

async function saveTodo() {
  todoFormError.value = '';
  if (!todoForm.title.trim()) {
    todoFormError.value = '请填写标题';
    return;
  }
  todoSubmitting.value = true;
  try {
    const payload = {
      title: todoForm.title.trim(),
      description: todoForm.description.trim(),
      petOwnerName: todoForm.petOwnerName.trim(),
      petName: todoForm.petName.trim(),
      dueTime: todoForm.dueTime.trim() || undefined,
    };
    if (todoForm.id) {
      await updateTodo(todoForm.id, { ...payload, dueTime: payload.dueTime ?? null });
    } else {
      await createTodo(payload);
    }
    showTodoForm.value = false;
    await loadTodos();
  } catch (e) {
    todoFormError.value = msgOf(e);
  } finally {
    todoSubmitting.value = false;
  }
}

async function onComplete(id: string) {
  todoBusyId.value = id;
  try {
    await completeTodo(id);
    await loadTodos();
  } catch (e) {
    uni.showToast({ title: msgOf(e), icon: 'none' });
  } finally {
    todoBusyId.value = '';
  }
}

async function onDeleteTodo(id: string) {
  todoBusyId.value = id;
  try {
    await deleteTodo(id);
    todos.value = todos.value.filter((t) => t.id !== id);
  } catch (e) {
    uni.showToast({ title: msgOf(e), icon: 'none' });
  } finally {
    todoBusyId.value = '';
  }
}

onMounted(loadTodos);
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
  min-height: 64px;
  width: 100%;
  box-sizing: border-box;
}
.err {
  color: var(--danger);
  font-size: 13px;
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
.btn.danger {
  color: var(--danger);
  border-color: var(--danger-bg);
}
.edit-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  margin-top: 12px;
}
.todo-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}
.todo-item {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px 14px;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
.todo-item.done {
  background: var(--surface-2);
  opacity: 0.75;
}
.todo-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.todo-line {
  display: flex;
  align-items: center;
  gap: 10px;
}
.todo-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}
.todo-item.done .todo-title {
  text-decoration: line-through;
  color: var(--text-faint);
}
.todo-status {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
  background: var(--brand-weak);
  color: var(--brand);
}
.todo-status.completed {
  background: var(--ok-bg);
  color: var(--ok);
}
.todo-status.cancelled {
  background: var(--surface-2);
  color: var(--text-muted);
}
.todo-desc {
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.5;
  white-space: pre-wrap;
}
.todo-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 12px;
  color: var(--text-muted);
}
.todo-from {
  color: var(--brand);
}
.todo-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
}
.modal {
  background: var(--surface);
  border-radius: 12px;
  width: 560px;
  max-width: 90vw;
  max-height: 80vh;
  padding: 20px;
  display: flex;
  flex-direction: column;
}
.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.modal-title {
  font-size: 16px;
  font-weight: 600;
}
.modal-close {
  font-size: 16px;
  color: var(--text-faint);
}
.modal-body {
  flex: 1;
}
</style>
