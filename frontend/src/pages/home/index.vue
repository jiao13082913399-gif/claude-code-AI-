<template>
  <!--
    小程序「首页」= 工具广场（与 Web 工具广场同一模块逻辑、同一套后端 API、同一用户）。
    复用 ToolsPanel：技能分类卡 / 现成技能「暂未开放」提示 / 自建工具入口 / 我的需求文档列表。
  -->
  <view class="tab-page">
    <ToolsPanel @unauthorized="onUnauthorized" />
  </view>
</template>

<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app';
import { useAuthStore } from '../../stores/auth';
import { RequestError } from '../../utils/request';
import ToolsPanel from '../../components/panels/ToolsPanel.vue';

const auth = useAuthStore();

function gotoLogin() {
  uni.reLaunch({ url: '/pages/login/index' });
}

function onUnauthorized() {
  auth.logout();
  uni.showToast({ title: '登录已失效，请重新登录', icon: 'none' });
  gotoLogin();
}

// 登录守卫：未登录直接跳登录页；首次进入补拉用户信息。
onShow(async () => {
  if (!auth.token) {
    gotoLogin();
    return;
  }
  if (!auth.user) {
    try {
      await auth.fetchMe();
    } catch (e) {
      if (e instanceof RequestError && e.code === 40100) onUnauthorized();
    }
  }
});
</script>

<style>
.tab-page {
  min-height: 100vh;
  background: var(--bg);
  padding: 24rpx;
  box-sizing: border-box;
}
</style>
