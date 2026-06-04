<template>
  <view class="panel">
    <view class="panel-head">
      <text class="panel-title">AI 录音 / 智能工牌</text>
      <view class="head-actions">
        <button class="btn small" :disabled="recording" @click="loadRecordings">刷新</button>
      </view>
    </view>

    <!-- 录音前同意提示 -->
    <view class="notice">
      <text class="notice-text">{{ RECORDING_CONSENT_NOTICE }}</text>
    </view>

    <!-- 录音 / 上传失败：持久错误条 + 重新尝试（不影响已上传成功的记录） -->
    <view v-if="actionError" class="warn">
      <text class="warn-text">{{ actionError }}</text>
      <view class="warn-actions">
        <button v-if="canRetry" class="btn small primary" :disabled="uploading || recording" @click="runRetry">重新尝试</button>
        <button class="btn small" @click="clearActionError">关闭</button>
      </view>
    </view>

    <!-- 浏览器不支持录音时的提示（H5） -->
    <!-- #ifdef H5 -->
    <view v-if="!supportsRecording" class="warn">
      <text class="warn-text">
        当前浏览器不支持网页录音，请改用「上传录音」上传本地音频文件（mp3 / wav / m4a）。
      </text>
    </view>
    <!-- #endif -->

    <!--
      小程序端录音权限说明：
      网页 MediaRecorder 在小程序不可用，录音须用 uni.getRecorderManager() 并申请麦克风权限
      （微信授权 scope.record，首次调用会弹授权框，拒绝后需引导至「设置」开启）。
      第一版录音能力建设中，仅开放「上传录音」（uni.chooseMessageFile 选会话音频）。
    -->
    <!-- #ifdef MP-WEIXIN -->
    <view class="warn">
      <text class="warn-text">
        小程序端录音需先授权麦克风权限（scope.record）。第一版录音能力建设中，请先使用「上传录音」上传本地音频文件（mp3 / wav / m4a）。
      </text>
    </view>
    <!-- #endif -->

    <!-- 录音中状态 -->
    <view v-if="recording" class="recording-bar">
      <view class="rec-dot"></view>
      <text class="rec-time">录音中 {{ fmtDuration(recSeconds) }}</text>
    </view>

    <!-- 主操作区 -->
    <view class="actions">
      <button
        v-if="supportsRecording && !recording"
        class="btn-big primary"
        :disabled="uploading"
        @click="startRecording"
      >
        开始录音
      </button>
      <button
        v-else-if="recording"
        class="btn-big danger"
        @click="stopRecording"
      >
        停止录音
      </button>

      <button
        class="btn-big"
        :disabled="recording || uploading"
        :loading="uploading"
        @click="chooseAndUpload"
      >
        上传录音
      </button>
    </view>
    <text class="upload-hint">支持上传 MP3 / WAV / M4A 音频文件，不支持视频。</text>

    <!-- 最近录音记录 -->
    <view class="section-head">
      <text class="section-title">最近录音记录</text>
    </view>

    <AppStateBlock
      v-if="listLoading || listError || (!recordings.length && loaded)"
      :status="listLoading ? 'loading' : listError ? 'error' : 'empty'"
      loading-text="正在加载录音记录…"
      :error-text="listError"
      empty-text="暂无录音记录，点击「开始录音」或「上传录音」创建。"
      @retry="loadRecordings"
    />

    <view v-else-if="recordings.length" class="rec-list">
      <view v-for="r in recordings" :key="r.id" class="rec-item">
        <view class="rec-main">
          <view class="rec-line">
            <text class="rec-status" :class="r.processingStatus">
              {{ statusLabel(r.processingStatus) }}
            </text>
            <text class="rec-scene">{{ sceneLabel(r.aiDetectedScene) }}</text>
          </view>
          <view class="rec-meta">
            <text>创建：{{ fmtTime(r.createdAt) }}</text>
            <text>宠主：{{ r.petOwnerName || '待补充' }}</text>
            <text>宠物：{{ r.petName || '待补充' }}</text>
          </view>
          <text v-if="r.errorMessage" class="rec-err">{{ r.errorMessage }}</text>
        </view>
        <view class="rec-actions">
          <button
            v-if="r.processingStatus === 'uploaded'"
            class="btn small primary"
            :disabled="busyId === r.id"
            @click="onTranscribe(r.id)"
          >
            转写
          </button>
          <button
            v-if="r.processingStatus === 'uploaded' || r.processingStatus === 'completed'"
            class="btn small"
            :disabled="busyId === r.id"
            @click="onGenerate(r.id)"
          >
            生成结果
          </button>
          <button
            v-if="r.processingStatus === 'failed'"
            class="btn small primary"
            :disabled="busyId === r.id"
            @click="onRetry(r.id)"
          >
            重新尝试
          </button>
          <button class="btn small" :disabled="busyId === r.id" @click="onDetail(r)">
            进入详情
          </button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import AppStateBlock from '../AppStateBlock.vue';
import {
  listRecordings,
  uploadRecording,
  transcribeRecording,
  generateDefaultResults,
  retryRecording,
  type RecordingListItemDTO,
} from '../../api/recording';
import { formatError, isUnauthorized } from '../../utils/errors';
import { RECORDING_CONSENT_NOTICE } from '../../constants/notices';

const emit = defineEmits<{
  (e: 'unauthorized'): void;
  (e: 'open-detail', id: string): void;
}>();

const recordings = ref<RecordingListItemDTO[]>([]);
const loaded = ref(false);
const listLoading = ref(false);
const listError = ref('');
const busyId = ref('');
const uploading = ref(false);

const supportsRecording = ref(false);
const recording = ref(false);
const recSeconds = ref(0);

// 录音 / 上传失败的持久错误条与重试动作（保留以便用户「重新尝试」而非仅一次性 toast）。
const actionError = ref('');
let retryFn: (() => void | Promise<void>) | null = null;
const canRetry = ref(false);

const ALLOWED_EXT = ['mp3', 'wav', 'm4a'];

// H5 录音运行时状态（不入响应式，避免序列化大对象）。
let mediaRecorder: MediaRecorder | null = null;
let mediaStream: MediaStream | null = null;
let chunks: BlobPart[] = [];
let recTimer: ReturnType<typeof setInterval> | null = null;

function clearActionError() {
  actionError.value = '';
  retryFn = null;
  canRetry.value = false;
}

function runRetry() {
  const fn = retryFn;
  clearActionError();
  if (fn) void fn();
}

/**
 * 统一异常处理：登录过期 → 冒泡登出；其余 → 明确提示。
 * 传 retry 时展示持久错误条 + 「重新尝试」按钮（录音 / 上传失败），否则用一次性 toast。
 */
function handleErr(e: unknown, retry?: () => void | Promise<void>) {
  if (isUnauthorized(e)) {
    uni.showToast({ title: '登录已过期，请重新登录', icon: 'none' });
    emit('unauthorized');
    return;
  }
  if (retry) {
    actionError.value = formatError(e);
    retryFn = retry;
    canRetry.value = true;
  } else {
    uni.showToast({ title: formatError(e), icon: 'none' });
  }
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

function sceneLabel(s: string | null): string {
  return s ? `场景：${s}` : '场景：待识别';
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function fmtDuration(sec: number): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(sec / 60))}:${p(sec % 60)}`;
}

async function loadRecordings() {
  listLoading.value = true;
  listError.value = '';
  try {
    const { recordings: list } = await listRecordings();
    recordings.value = list;
    loaded.value = true;
  } catch (e) {
    if (isUnauthorized(e)) emit('unauthorized');
    else listError.value = formatError(e);
  } finally {
    listLoading.value = false;
  }
}

// ---- 录音（H5 MediaRecorder） ----

function detectSupport() {
  supportsRecording.value =
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === 'function' &&
    typeof (window as unknown as { MediaRecorder?: unknown }).MediaRecorder !==
      'undefined';
}

function pickMimeType(): string {
  const Rec = (window as unknown as { MediaRecorder: typeof MediaRecorder })
    .MediaRecorder;
  const prefer = ['audio/mp4', 'audio/webm'];
  for (const t of prefer) {
    if (typeof Rec.isTypeSupported === 'function' && Rec.isTypeSupported(t)) {
      return t;
    }
  }
  return '';
}

async function startRecording() {
  clearActionError();
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    actionError.value = '麦克风权限被拒绝或录音失败，可重试授权或改用「上传录音」。';
    retryFn = startRecording;
    canRetry.value = true;
    return;
  }
  const mimeType = pickMimeType();
  chunks = [];
  try {
    mediaRecorder = mimeType
      ? new MediaRecorder(mediaStream, { mimeType })
      : new MediaRecorder(mediaStream);
  } catch {
    actionError.value = '录音初始化失败，可重试或改用「上传录音」。';
    retryFn = startRecording;
    canRetry.value = true;
    stopStream();
    return;
  }
  mediaRecorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };
  mediaRecorder.onstop = () => {
    void finishRecording();
  };
  mediaRecorder.start();
  recording.value = true;
  recSeconds.value = 0;
  recTimer = setInterval(() => {
    recSeconds.value += 1;
  }, 1000);
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
  recording.value = false;
  if (recTimer) {
    clearInterval(recTimer);
    recTimer = null;
  }
}

function stopStream() {
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
}

async function finishRecording() {
  const duration = recSeconds.value;
  const recMime = mediaRecorder?.mimeType || '';
  stopStream();
  mediaRecorder = null;
  if (!chunks.length) {
    uni.showToast({ title: '未录到音频', icon: 'none' });
    return;
  }
  // 后端按扩展名校验 mp3/wav/m4a；浏览器录音多为 webm/mp4 容器，
  // MVP（mock 转写不解码音频）下统一以 .m4a 提交：mp4 容器用 audio/mp4，
  // 其余以 application/octet-stream 通过 MIME 校验。真实 ASR 接入时再做转码（后续任务卡）。
  const isMp4 = recMime.includes('mp4');
  const blob = new Blob(chunks, {
    type: isMp4 ? 'audio/mp4' : 'application/octet-stream',
  });
  const filename = `recording-${Date.now()}.m4a`;
  await doUpload({ file: blob, filename, duration });
}

// ---- 上传本地音频 ----

function extOf(name: string): string {
  return name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '';
}

function chooseAndUpload() {
  // #ifdef MP-WEIXIN
  // 小程序无 chooseFile，用 chooseMessageFile 从会话选择音频文件，上传走 filePath。
  uni.chooseMessageFile({
    count: 1,
    type: 'file',
    extension: ALLOWED_EXT,
    success: (res) => {
      const f = (res.tempFiles as Array<{ path: string; name: string }> | undefined)?.[0];
      const name = f?.name || f?.path || '';
      if (!ALLOWED_EXT.includes(extOf(name))) {
        uni.showToast({ title: '仅支持 mp3 / wav / m4a 音频', icon: 'none' });
        return;
      }
      void doUpload({ filePath: f?.path, filename: name });
    },
  });
  return;
  // #endif
  // #ifndef MP-WEIXIN
  uni.chooseFile({
    count: 1,
    type: 'all',
    extension: ['.mp3', '.wav', '.m4a'],
    success: (res) => {
      const tempFile = (res.tempFiles as Array<File> | undefined)?.[0];
      const tempPath = (res.tempFilePaths as string[] | undefined)?.[0];
      const name = tempFile?.name || tempPath || '';
      if (!ALLOWED_EXT.includes(extOf(name))) {
        uni.showToast({ title: '仅支持 mp3 / wav / m4a 音频', icon: 'none' });
        return;
      }
      void doUpload({ file: tempFile, filePath: tempPath, filename: name });
    },
  });
  // #endif
}

interface DoUploadInput {
  file?: Blob | File;
  filePath?: string;
  filename: string;
  duration?: number;
}

async function doUpload(input: DoUploadInput) {
  clearActionError();
  uploading.value = true;
  try {
    await uploadRecording(input);
    uni.showToast({ title: '上传成功', icon: 'success' });
    await loadRecordings();
  } catch (e) {
    // 上传失败可直接重试同一份音频（录音 Blob / 已选文件仍在内存，不丢失）。
    handleErr(e, () => doUpload(input));
  } finally {
    uploading.value = false;
  }
}

// ---- 列表项操作 ----

async function onTranscribe(id: string) {
  busyId.value = id;
  try {
    await transcribeRecording(id);
    uni.showToast({ title: '转写完成', icon: 'success' });
    await loadRecordings();
  } catch (e) {
    // 转写失败：保留持久错误条 + 「重新尝试」（重跑同一条录音的转写，不影响已上传音频）。
    handleErr(e, () => onTranscribe(id));
    await loadRecordings();
  } finally {
    busyId.value = '';
  }
}

async function onGenerate(id: string) {
  busyId.value = id;
  try {
    await generateDefaultResults(id);
    uni.showToast({ title: '生成完成', icon: 'success' });
    await loadRecordings();
  } catch (e) {
    // AI 生成失败：保留持久错误条 + 「重新尝试」（重跑生成，后端按模块隔离，已成功结果不丢）。
    handleErr(e, () => onGenerate(id));
    await loadRecordings();
  } finally {
    busyId.value = '';
  }
}

async function onRetry(id: string) {
  busyId.value = id;
  try {
    await retryRecording(id);
    uni.showToast({ title: '已重新排队', icon: 'success' });
    await loadRecordings();
  } catch (e) {
    handleErr(e);
  } finally {
    busyId.value = '';
  }
}

function onDetail(r: RecordingListItemDTO) {
  // 进入录音结果详情页（转写文本 / 七大结果 Tab / 编辑采纳等）。
  emit('open-detail', r.id);
}

onMounted(() => {
  detectSupport();
  void loadRecordings();
});
</script>

<style>
/* T25：全部色值/圆角引用设计令牌；状态 chip 统一到令牌状态色；标题分隔线对齐其它面板。 */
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
.notice {
  background: var(--warn-bg);
  border: 1px solid var(--warn-bg);
  border-radius: var(--radius);
  padding: 10px 14px;
  margin-bottom: var(--sp-3);
}
.notice-text {
  font-size: 13px;
  color: var(--warn);
  line-height: 1.6;
}
.warn {
  background: var(--danger-bg);
  border: 1px solid var(--danger-bg);
  border-radius: var(--radius);
  padding: 10px 14px;
  margin-bottom: var(--sp-3);
}
.warn-text {
  font-size: 13px;
  color: var(--danger);
  line-height: 1.6;
}
.warn-actions {
  display: flex;
  gap: var(--sp-2);
  margin-top: var(--sp-2);
}
.recording-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: var(--sp-3);
}
.rec-dot {
  width: 12px;
  height: 12px;
  border-radius: var(--radius-pill);
  background: var(--danger);
  animation: blink 1s ease-in-out infinite;
}
@keyframes blink {
  50% {
    opacity: 0.3;
  }
}
.rec-time {
  font-size: var(--fs-base);
  color: var(--danger);
  font-weight: 500;
}
.actions {
  display: flex;
  gap: var(--sp-4);
  align-items: center;
  margin-top: var(--sp-2);
}
.btn-big {
  border: 1px solid var(--border-strong);
  background: var(--surface);
  border-radius: var(--radius);
  padding: 16px 28px;
  font-size: var(--fs-lg);
  color: var(--text);
  line-height: 1.4;
}
.btn-big::after { border: none; }
.btn-big.primary {
  background: var(--brand);
  color: var(--text-inverse);
  border-color: var(--brand);
}
.btn-big.danger {
  background: var(--danger);
  color: var(--text-inverse);
  border-color: var(--danger);
}
.upload-hint {
  display: block;
  margin-top: 10px;
  font-size: var(--fs-sm);
  color: var(--text-faint);
}
.section-head {
  margin-top: var(--sp-6);
  padding-top: var(--sp-4);
  border-top: 1px solid var(--border);
}
.section-title {
  font-size: var(--fs-md);
  font-weight: 600;
  color: var(--text);
}
.rec-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: var(--sp-3);
}
.rec-item {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 12px 14px;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--sp-3);
}
.rec-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.rec-line {
  display: flex;
  align-items: center;
  gap: 10px;
}
.rec-status {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--brand-weak);
  color: var(--brand-strong);
}
.rec-status.uploaded {
  background: var(--info-bg);
  color: var(--info);
}
.rec-status.transcribing,
.rec-status.generating,
.rec-status.uploading {
  background: var(--warn-bg);
  color: var(--warn);
}
.rec-status.completed {
  background: var(--ok-bg);
  color: var(--ok);
}
.rec-status.failed {
  background: var(--danger-bg);
  color: var(--danger);
}
.rec-scene {
  font-size: var(--fs-sm);
  color: var(--text-muted);
}
.rec-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-3);
  font-size: var(--fs-sm);
  color: var(--text-muted);
}
.rec-err {
  font-size: var(--fs-sm);
  color: var(--danger);
  line-height: 1.5;
}
.rec-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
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
.btn.small {
  font-size: var(--fs-sm);
  padding: 6px 12px;
}
</style>
