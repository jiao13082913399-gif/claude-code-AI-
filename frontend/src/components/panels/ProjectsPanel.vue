<template>
  <!-- 项目详情占位 -->
  <view v-if="mode === 'detail'" class="panel">
    <view class="panel-head">
      <button class="btn small" @click="mode = 'list'">← 返回项目列表</button>
      <text class="badge">占位</text>
    </view>
    <text class="detail-title">项目详情（占位）</text>
    <text class="detail-sub">项目详情页正在建设中。未来一个项目可聚合并关联以下内容：</text>
    <view class="assoc-grid">
      <view v-for="a in associations" :key="a.key" class="assoc-card">
        <text class="assoc-name">{{ a.label }}</text>
        <text class="assoc-desc">{{ a.desc }}</text>
      </view>
    </view>
  </view>

  <!-- 项目列表占位 -->
  <view v-else class="panel">
    <view class="panel-head">
      <text class="panel-title">项目空间</text>
      <text class="badge">建设中</text>
    </view>

    <view class="notice">
      <text class="notice-text">
        项目空间用于以「项目」为单位组织工作，未来可关联录音、对话、文件、工具生成物、待办与
        Memory。当前为占位版本，接口已预留，功能即将上线。
      </text>
    </view>

    <view class="section-row">
      <text class="section-title">项目列表</text>
      <button class="btn primary small" @click="onCreate">+ 新建项目</button>
    </view>

    <AppStateBlock
      v-if="loading || error"
      :status="loading ? 'loading' : 'error'"
      loading-text="正在加载…"
      :error-text="error"
      @retry="load"
    />
    <view v-else class="empty-box">
      <text class="empty-title">暂无项目</text>
      <text class="empty-desc">「新建项目」入口已预留，项目创建与管理能力即将上线。</text>
      <button class="btn small" @click="mode = 'detail'">查看项目详情占位 →</button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import AppStateBlock from '../AppStateBlock.vue';
import { listProjects } from '../../api/project';
import { RequestError } from '../../utils/request';

const emit = defineEmits<{ (e: 'unauthorized'): void }>();

type Mode = 'list' | 'detail';
const mode = ref<Mode>('list');

const loading = ref(false);
const error = ref('');

// 未来项目可关联的内容类型（详情占位页展示）。
const associations = [
  { key: 'recording', label: '录音', desc: '把问诊 / 沟通录音归入项目' },
  { key: 'conversation', label: '对话', desc: '关联自建工具等澄清对话' },
  { key: 'file', label: '文件', desc: '上传与项目相关的资料文件' },
  { key: 'tool_output', label: '工具生成物', desc: '工具一键生成的结果' },
  { key: 'todo', label: '待办', desc: '项目内的回访与跟进待办' },
  { key: 'memory', label: 'Memory', desc: '项目相关的长期记忆与背景' },
] as const;

function onCreate() {
  uni.showToast({ title: '新建项目入口已预留，即将上线', icon: 'none' });
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    // 调用已预留接口（占位返回空列表），验证契约可用。
    await listProjects();
  } catch (e) {
    if (e instanceof RequestError && e.code === 40100) {
      emit('unauthorized');
    } else {
      error.value = e instanceof Error ? e.message : '加载失败';
    }
  } finally {
    loading.value = false;
  }
}

onMounted(load);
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
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}
.panel-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text);
}
.badge {
  font-size: 11px;
  color: var(--warn);
  background: var(--warn-bg);
  border: 1px solid var(--warn-bg);
  border-radius: 10px;
  padding: 2px 8px;
}
.notice {
  background: var(--brand-weak);
  border: 1px solid var(--brand-weak);
  border-radius: 8px;
  padding: 14px 16px;
}
.notice-text {
  font-size: 14px;
  color: var(--brand-strong);
  line-height: 1.6;
}
.section-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 20px 0 10px;
}
.section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-muted);
}
.empty-box {
  border: 1px dashed var(--border-strong);
  border-radius: 10px;
  padding: 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
}
.empty-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--text-muted);
}
.empty-desc {
  font-size: 13px;
  color: var(--text-faint);
  line-height: 1.5;
}
.detail-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text);
}
.detail-sub {
  display: block;
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.6;
  margin: 8px 0 14px;
}
.assoc-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}
.assoc-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--surface-2);
}
.assoc-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}
.assoc-desc {
  font-size: 12px;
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
</style>
