<script setup lang="ts">
import { onLaunch, onShow, onHide } from "@dcloudio/uni-app";
onLaunch(() => {
  console.log("App Launch");
});
onShow(() => {
  console.log("App Show");
});
onHide(() => {
  console.log("App Hide");
});
</script>
<style>
/* T25 设计令牌 + 通用样式（全局注入，单一事实来源）。 */
@import './styles/tokens.css';
@import './styles/common.css';
</style>
