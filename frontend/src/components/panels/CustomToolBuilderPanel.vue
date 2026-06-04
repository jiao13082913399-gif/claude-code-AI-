<template>
  <view class="ct-builder">
    <view class="builder-head">
      <button class="btn small" @click="$emit('back')">← 返回工具广场</button>
      <text class="builder-title">自建工具 · 需求澄清</text>
    </view>
    <text class="form-tip">
      用一句话描述你想要的工具，AI 会逐步追问，帮你把需求整理成结构化文档。AI 生成内容仅供辅助，需人工确认。
    </text>

    <AppStateBlock
      v-if="initing || initError"
      :status="initing ? 'loading' : 'error'"
      loading-text="正在创建对话…"
      :error-text="initError"
      @retry="initConversation"
    />

    <template v-else>
      <scroll-view scroll-y class="chat" :scroll-top="scrollTop" :scroll-with-animation="true">
        <view
          v-for="(m, i) in messages"
          :key="i"
          class="msg"
          :class="m.role"
        >
          <view class="bubble">
            <text class="bubble-text">{{ m.content }}</text>
          </view>
        </view>
        <view v-if="sending" class="msg assistant">
          <view class="bubble"><text class="bubble-text">AI 正在思考…</text></view>
        </view>
      </scroll-view>

      <view v-if="readyToGenerate" class="ready-bar">
        <text class="ready-text">信息已收集完毕，可以生成需求文档了。</text>
        <button class="btn primary" :loading="generating" @click="onGenerate">生成需求文档</button>
      </view>

      <view class="composer">
        <textarea
          v-model="draft"
          class="composer-input"
          placeholder="输入你的回答…"
          :disabled="sending || generating"
          auto-height
        />
        <button
          class="btn primary"
          :disabled="!draft.trim() || sending || generating"
          @click="onSend"
        >
          发送
        </button>
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue';
import AppStateBlock from '../AppStateBlock.vue';
import {
  createConversation,
  sendConversationMessage,
  generateRequirement,
  type ConversationMessage,
} from '../../api/custom-tool';
import { RequestError } from '../../utils/request';

const emit = defineEmits<{
  (e: 'back'): void;
  (e: 'unauthorized'): void;
  (e: 'generated', requirementId: string): void;
}>();

const conversationId = ref('');
const messages = ref<ConversationMessage[]>([]);
const readyToGenerate = ref(false);
const draft = ref('');
const initing = ref(false);
const initError = ref('');
const sending = ref(false);
const generating = ref(false);
const scrollTop = ref(0);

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

function scrollToBottom() {
  nextTick(() => {
    // 递增一个较大的值确保滚动到底部。
    scrollTop.value += 100000;
  });
}

async function initConversation() {
  initing.value = true;
  initError.value = '';
  try {
    const { conversation } = await createConversation();
    conversationId.value = conversation.id;
    messages.value = conversation.messages;
    readyToGenerate.value = conversation.readyToGenerate;
    scrollToBottom();
  } catch (e) {
    if (!handleAuth(e)) initError.value = msgOf(e);
  } finally {
    initing.value = false;
  }
}

async function onSend() {
  const content = draft.value.trim();
  if (!content || sending.value) return;
  // 本地先回显用户消息，提升交互即时感。
  messages.value.push({ role: 'user', content, createdAt: new Date().toISOString() });
  draft.value = '';
  scrollToBottom();
  sending.value = true;
  try {
    const { conversation } = await sendConversationMessage(conversationId.value, content);
    messages.value = conversation.messages;
    readyToGenerate.value = conversation.readyToGenerate;
    scrollToBottom();
  } catch (e) {
    if (!handleAuth(e)) uni.showToast({ title: msgOf(e), icon: 'none' });
  } finally {
    sending.value = false;
  }
}

async function onGenerate() {
  if (generating.value) return;
  generating.value = true;
  try {
    const { requirement } = await generateRequirement(conversationId.value);
    uni.showToast({ title: '已生成需求文档', icon: 'success' });
    emit('generated', requirement.id);
  } catch (e) {
    if (!handleAuth(e)) uni.showToast({ title: msgOf(e), icon: 'none' });
  } finally {
    generating.value = false;
  }
}

onMounted(initConversation);
</script>

<style>
.ct-builder {
  background: var(--surface);
  border-radius: 12px;
  padding: 22px;
  max-width: 820px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
  display: flex;
  flex-direction: column;
}
.builder-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}
.builder-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text);
}
.chat {
  margin-top: 14px;
  height: 420px;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px;
  background: var(--surface-2);
  box-sizing: border-box;
}
.msg {
  display: flex;
  margin-bottom: 12px;
}
.msg.user {
  justify-content: flex-end;
}
.msg.assistant {
  justify-content: flex-start;
}
.bubble {
  max-width: 78%;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--surface);
  border: 1px solid var(--border);
}
.msg.user .bubble {
  background: var(--brand);
  border-color: var(--brand);
}
.bubble-text {
  font-size: 14px;
  line-height: 1.6;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
}
.msg.user .bubble-text {
  color: var(--surface);
}
.ready-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  padding: 10px 14px;
  background: var(--ok-bg);
  border: 1px solid var(--ok-bg);
  border-radius: 10px;
}
.ready-text {
  font-size: 13px;
  color: var(--ok);
}
.composer {
  display: flex;
  gap: 10px;
  align-items: flex-end;
  margin-top: 12px;
}
.composer-input {
  flex: 1;
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 14px;
  min-height: 44px;
  box-sizing: border-box;
}
.form-tip {
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.5;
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
