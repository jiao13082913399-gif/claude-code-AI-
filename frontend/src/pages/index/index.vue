<template>
  <view class="shell">
    <!-- 顶部用户信息区 -->
    <view class="topbar">
      <view class="topbar-left">
        <view class="hamburger" @click="sidebarOpen = !sidebarOpen">
          <text class="ham-icon">☰</text>
        </view>
        <text class="topbar-title">{{ activeMenuLabel }}</text>
      </view>
      <view class="topbar-right" @click="goSettings">
        <view class="avatar">{{ avatarText }}</view>
        <view class="who-box">
          <text class="who-name">{{ auth.user?.nickname || auth.user?.username || '加载中…' }}</text>
          <text class="who-role">{{ roleLabel }}</text>
        </view>
      </view>
    </view>

    <view class="body">
      <!-- 窄屏侧边栏遮罩 -->
      <view v-if="sidebarOpen" class="sidebar-mask" @click="sidebarOpen = false"></view>

      <!-- 左侧侧边栏 -->
      <view class="sidebar" :class="{ open: sidebarOpen }">
        <view class="logo">
          <view class="logo-dot">宠</view>
          <view class="logo-text">
            <text class="logo-title">宠物医生 AI 医助</text>
            <text class="logo-sub">MVP 工作台</text>
          </view>
        </view>
        <scroll-view scroll-y class="menu">
          <view
            v-for="item in menus"
            :key="item.key"
            class="menu-item"
            :class="{ active: item.key === activeMenu }"
            @click="onMenu(item.key)"
          >
            <text class="menu-icon">{{ item.icon }}</text>
            <text class="menu-label">{{ item.label }}</text>
          </view>
        </scroll-view>
        <view class="sidebar-foot">
          <text class="foot-who">{{ auth.user?.nickname || auth.user?.username || '已登录' }}</text>
          <text class="foot-logout" @click="onLogout">退出</text>
        </view>
      </view>

      <!-- 中间内容区 -->
      <scroll-view scroll-y class="content">
        <MemoryPanel v-if="activeMenu === 'memory'" @unauthorized="onUnauthorized" />
        <RecordingDetailPanel
          v-else-if="activeMenu === 'recording' && detailRecordingId"
          :recording-id="detailRecordingId"
          @back="detailRecordingId = ''"
          @unauthorized="onUnauthorized"
        />
        <RecordingPanel
          v-else-if="activeMenu === 'recording'"
          @open-detail="onOpenDetail"
          @unauthorized="onUnauthorized"
        />
        <ToolsPanel v-else-if="activeMenu === 'tools'" @unauthorized="onUnauthorized" />
        <ResourcesPanel v-else-if="activeMenu === 'resources'" />
        <ProjectsPanel v-else-if="activeMenu === 'projects'" @unauthorized="onUnauthorized" />
        <TodoPanel v-else-if="activeMenu === 'todo'" @unauthorized="onUnauthorized" />
        <DashboardPanel v-else-if="activeMenu === 'dashboard'" />
        <SettingsPanel v-else-if="activeMenu === 'settings'" @logout="onLogout" />
      </scroll-view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import { useAuthStore } from '../../stores/auth';
import { isUnauthorized } from '../../utils/errors';
import MemoryPanel from '../../components/panels/MemoryPanel.vue';
import RecordingPanel from '../../components/panels/RecordingPanel.vue';
import RecordingDetailPanel from '../../components/panels/RecordingDetailPanel.vue';
import ToolsPanel from '../../components/panels/ToolsPanel.vue';
import ResourcesPanel from '../../components/panels/ResourcesPanel.vue';
import ProjectsPanel from '../../components/panels/ProjectsPanel.vue';
import TodoPanel from '../../components/panels/TodoPanel.vue';
import DashboardPanel from '../../components/panels/DashboardPanel.vue';
import SettingsPanel from '../../components/panels/SettingsPanel.vue';

const auth = useAuthStore();

// 侧边栏菜单顺序固定，须与 PRD 一致。
const menus = [
  { key: 'memory', label: 'AI 搭档 / Memory', icon: '🤝' },
  { key: 'recording', label: 'AI 录音 / 智能工牌', icon: '🎙️' },
  { key: 'tools', label: '工具广场', icon: '🧩' },
  { key: 'resources', label: '资源库', icon: '📚' },
  { key: 'projects', label: '项目空间', icon: '📁' },
  { key: 'todo', label: '任务 / 待办', icon: '✅' },
  { key: 'dashboard', label: '院长看板', icon: '📊' },
  { key: 'settings', label: '设置 / 个人中心', icon: '⚙️' },
] as const;

type MenuKey = (typeof menus)[number]['key'];

const activeMenu = ref<MenuKey>('memory');
const sidebarOpen = ref(false);
// 当前查看的录音详情 id；非空时录音菜单渲染详情页，否则渲染录音列表面板。
const detailRecordingId = ref('');

function onOpenDetail(id: string) {
  detailRecordingId.value = id;
}

const activeMenuLabel = computed(
  () => menus.find((m) => m.key === activeMenu.value)?.label ?? '工作台',
);

const avatarText = computed(() => {
  const n = auth.user?.nickname || auth.user?.username || '宠';
  return n.slice(0, 1);
});

const roleLabel = computed(() => {
  const r = auth.user?.role;
  if (r === 'doctor') return '宠物医生';
  if (r === 'admin') return '管理员';
  if (r === 'director') return '院长';
  return r || '';
});

function onMenu(key: MenuKey) {
  // 切到其他菜单时清空详情态，回到录音菜单展示列表。
  if (key !== 'recording') detailRecordingId.value = '';
  activeMenu.value = key;
  sidebarOpen.value = false;
}

function goSettings() {
  activeMenu.value = 'settings';
  sidebarOpen.value = false;
}

function gotoLogin() {
  uni.reLaunch({ url: '/pages/login/index' });
}

function onLogout() {
  auth.logout();
  gotoLogin();
}

function onUnauthorized() {
  auth.logout();
  uni.showToast({ title: '登录已失效，请重新登录', icon: 'none' });
  gotoLogin();
}

// 路由守卫：未登录访问主框架直接跳登录页。
onShow(async () => {
  if (!auth.token) {
    gotoLogin();
    return;
  }
  // 小程序端使用三 Tab 结构，主框架（侧边栏布局）仅 H5 使用；
  // 小程序已登录时切到 Tab 首页，避免停留在 Web 布局。
  // #ifdef MP-WEIXIN
  uni.switchTab({ url: '/pages/home/index' });
  return;
  // #endif
  if (!auth.user) {
    try {
      await auth.fetchMe();
    } catch (e) {
      if (isUnauthorized(e)) {
        onUnauthorized();
      }
    }
  }
});
</script>

<style>
/* T25：全部色值/圆角引用设计令牌；侧边栏按 Theme A 改为浅色（白底·浅蓝选中）。 */
.shell {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--bg);
}

/* 顶部用户信息区 */
.topbar {
  height: 56px;
  flex-shrink: 0;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--sp-5);
}
.topbar-left {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
}
.hamburger {
  display: none;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
}
.ham-icon {
  font-size: 20px;
  color: var(--text);
}
.topbar-title {
  font-size: var(--fs-lg);
  font-weight: 600;
  color: var(--text);
}
.topbar-right {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
}
.avatar {
  width: 34px;
  height: 34px;
  border-radius: var(--radius-pill);
  background: var(--brand);
  color: var(--text-inverse);
  font-size: var(--fs-md);
  display: flex;
  align-items: center;
  justify-content: center;
}
.who-box {
  display: flex;
  flex-direction: column;
}
.who-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--text);
}
.who-role {
  font-size: 11px;
  color: var(--text-faint);
}

.body {
  flex: 1;
  display: flex;
  min-height: 0;
  position: relative;
}

/* 左侧侧边栏（浅色） */
.sidebar {
  width: 232px;
  flex-shrink: 0;
  background: var(--surface);
  border-right: 1px solid var(--border);
  color: var(--text-muted);
  display: flex;
  flex-direction: column;
  padding: var(--sp-4) var(--sp-3);
}
.logo {
  padding: 6px 10px var(--sp-4);
  display: flex;
  align-items: center;
  gap: 10px;
}
.logo-dot {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: 9px;
  background: var(--brand);
  color: var(--text-inverse);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--fs-md);
  font-weight: 700;
}
.logo-text {
  display: flex;
  flex-direction: column;
}
.logo-title {
  font-size: var(--fs-md);
  font-weight: 700;
  color: var(--text);
}
.logo-sub {
  font-size: 11px;
  color: var(--text-faint);
  margin-top: 2px;
}
.menu {
  flex: 1;
  margin-top: var(--sp-1);
}
.menu-item {
  padding: 10px 12px;
  margin: 1px 0;
  border-radius: var(--radius);
  color: var(--text-muted);
  display: flex;
  align-items: center;
  gap: 10px;
}
.menu-item:hover {
  background: var(--surface-2);
}
.menu-item.active {
  background: var(--brand-weak);
  color: var(--brand-strong);
}
.menu-item.active .menu-label {
  font-weight: 600;
}
.menu-icon {
  width: 20px;
  flex-shrink: 0;
  text-align: center;
  font-size: var(--fs-lg);
  line-height: 1;
}
.menu-label {
  font-size: var(--fs-base);
}
.sidebar-foot {
  padding: var(--sp-3) 12px 4px;
  border-top: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.foot-who {
  font-size: var(--fs-sm);
  color: var(--text-muted);
}
.foot-logout {
  font-size: var(--fs-sm);
  color: var(--danger);
}
.sidebar-mask {
  display: none;
}

/* 中间内容区 */
.content {
  flex: 1;
  min-width: 0;
  padding: var(--sp-6);
  box-sizing: border-box;
}

/* 窄屏：侧边栏折叠为抽屉 */
@media (max-width: 768px) {
  .hamburger {
    display: flex;
  }
  .who-box {
    display: none;
  }
  .sidebar {
    position: absolute;
    top: 0;
    left: 0;
    bottom: 0;
    z-index: 40;
    transform: translateX(-100%);
    transition: transform 0.2s ease;
    box-shadow: var(--shadow-pop);
  }
  .sidebar.open {
    transform: translateX(0);
  }
  .sidebar-mask {
    display: block;
    position: absolute;
    inset: 0;
    background: var(--scrim);
    z-index: 35;
  }
  .content {
    padding: var(--sp-4);
  }
}
</style>
