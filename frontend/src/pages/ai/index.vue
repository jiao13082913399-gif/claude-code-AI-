<template>
  <!--
    小程序「AI 页」（与 Web AI 录音 / 智能工牌同一模块逻辑、同一套后端 API、同一用户）。
    复用 RecordingPanel（开始录音 / 上传音频 / 最近录音记录）与 RecordingDetailPanel
    （录音结果查看 + 七个结果 Tab）。detailRecordingId 非空时展示详情，否则展示列表。
  -->
  <view class="tab-page">
    <RecordingDetailPanel
      v-if="detailRecordingId"
      :recording-id="detailRecordingId"
      @back="detailRecordingId = ''"
      @unauthorized="onUnauthorized"
    />
    <RecordingPanel
      v-else
      @open-detail="onOpenDetail"
      @unauthorized="onUnauthorized"
    />
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import { useAuthStore } from '../../stores/auth';
import { RequestError } from '../../utils/request';
import RecordingPanel from '../../components/panels/RecordingPanel.vue';
import RecordingDetailPanel from '../../components/panels/RecordingDetailPanel.vue';

const auth = useAuthStore();
// 当前查看的录音详情 id；非空时渲染详情页（七个结果 Tab），否则渲染录音列表。
const detailRecordingId = ref('');

function onOpenDetail(id: string) {
  detailRecordingId.value = id;
}

function gotoLogin() {
  uni.reLaunch({ url: '/pages/login/index' });
}

function onUnauthorized() {
  auth.logout();
  uni.showToast({ title: '登录已失效，请重新登录', icon: 'none' });
  gotoLogin();
}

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
