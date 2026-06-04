#!/usr/bin/env bash
# =============================================================
# 宠物医生 AI 医助 - 全链路 HTTP 端到端冒烟测试
# 覆盖核心闭环：登录 → Memory → 上传 → 转写 → 默认生成(6) →
#   单条结果 → 编辑/保存/采纳 → 不采纳 → 重新生成 →
#   按需生成(风控+团队，凑齐 7 Tab) → 回访转待办 →
#   待办完成/删除 → 历史 → 审计 → 归属隔离 → 未鉴权。
#
# 前置：后端已在 BASE 指向的地址运行（默认 http://localhost:3000/api，mock providers），
#       且已 `npm run db:seed`（测试账号 demo_doctor / demo123456）。
# 用法：bash scripts/e2e-smoke.sh
# 退出码 = 失败断言数（0 表示全绿）。
# =============================================================
set -u
BASE="${BASE:-http://localhost:3000/api}"
AUDIO="${AUDIO:-/tmp/petai-e2e-audio.m4a}"
[ -f "$AUDIO" ] || head -c 2048 /dev/urandom > "$AUDIO"
pass=0; fail=0
say(){ printf "\n=== %s ===\n" "$1"; }
ok(){ printf "  PASS: %s\n" "$1"; pass=$((pass+1)); }
no(){ printf "  FAIL: %s\n" "$1"; fail=$((fail+1)); }
jq_(){ node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{let o=JSON.parse(d);let v=o;for(const k of process.argv[1].split('.')){v=v?.[k];}console.log(typeof v==='object'?JSON.stringify(v):(v??''))}catch(e){console.log('')}})" "$1"; }

say "1. LOGIN"
LOGIN=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d '{"username":"demo_doctor","password":"demo123456"}')
TOKEN=$(echo "$LOGIN" | jq_ data.token)
[ -n "$TOKEN" ] && ok "login token obtained" || { no "login failed: $LOGIN"; echo "后端是否在运行 + 是否已 seed?"; exit 1; }
AUTH="Authorization: Bearer $TOKEN"

say "2. AUTH/ME"
ME=$(curl -s $BASE/auth/me -H "$AUTH")
[ "$(echo "$ME" | jq_ data.user.username)" = "demo_doctor" ] && ok "me=demo_doctor" || no "me failed: $ME"

say "3. PRIVACY CONSENT (幂等)"
PC=$(curl -s -X POST $BASE/auth/privacy-consent -H "$AUTH")
[ -n "$(echo "$PC" | jq_ data.user.privacyConsentAt)" ] && ok "privacy consent recorded" || no "consent failed: $PC"

say "4. MEMORY get/init"
MEM=$(curl -s $BASE/memory -H "$AUTH")
MEMID=$(echo "$MEM" | jq_ data.memory.id)
if [ -z "$MEMID" ]; then
  INIT=$(curl -s -X POST $BASE/memory/init -H "$AUTH" -H 'Content-Type: application/json' -d '{"city":"上海","store":"测试店","position":"主治医师"}')
  MEMID=$(echo "$INIT" | jq_ data.memory.id)
fi
[ -n "$MEMID" ] && ok "memory ready id=$MEMID" || no "memory failed: $MEM"

say "5. RECORDING UPLOAD"
UP=$(curl -s -X POST $BASE/recordings/upload -H "$AUTH" -F "file=@$AUDIO" -F "petOwnerName=测试宠主" -F "petName=旺财" -F "duration=42")
RID=$(echo "$UP" | jq_ data.recording.id)
[ -n "$RID" ] && ok "uploaded id=$RID status=$(echo "$UP"|jq_ data.recording.processingStatus)" || { no "upload failed: $UP"; exit 1; }

say "6. TRANSCRIBE"
TR=$(curl -s -X POST $BASE/recordings/$RID/transcribe -H "$AUTH")
TXT=$(echo "$TR" | jq_ data.transcript.transcriptText)
[ -n "$TXT" ] && ok "transcript len=${#TXT}" || no "transcribe failed: $TR"

say "7. GENERATE DEFAULT RESULTS (summary + 5)"
GEN=$(curl -s -X POST $BASE/recordings/$RID/generate-default-results -H "$AUTH")
[ "$(echo "$GEN" | jq_ data.totalCount)" = "6" ] && ok "default total=6 succeeded=$(echo "$GEN"|jq_ data.succeededCount)" || no "expected 6: $GEN"
RESULTS=$(curl -s $BASE/recordings/$RID -H "$AUTH")
echo "$RESULTS" | node -e "const o=JSON.parse(require('fs').readFileSync(0));const m={};(o.data.recording.generationResults||[]).forEach(r=>m[r.resultType]=r.id);require('fs').writeFileSync('/tmp/petai-e2e-rids.json',JSON.stringify(m))"
MR_ID=$(jq_ medical_record < /tmp/petai-e2e-rids.json)
SF_ID=$(jq_ smart_followup < /tmp/petai-e2e-rids.json)
CR_ID=$(jq_ communication_review < /tmp/petai-e2e-rids.json)
CP_ID=$(jq_ customer_profile < /tmp/petai-e2e-rids.json)
[ -n "$MR_ID" ] && [ -n "$SF_ID" ] && ok "module ids resolved" || no "missing module ids"

say "8. GET single result (full content)"
ONE=$(curl -s $BASE/generation-results/$MR_ID -H "$AUTH")
[ -n "$(echo "$ONE" | jq_ data.result.content)" ] && ok "content fetched requiresHumanConfirmation=$(echo "$ONE"|jq_ data.result.requiresHumanConfirmation)" || no "get one failed: $ONE"

say "9. EDIT -> SAVE -> ADOPT (medical_record)"
ED=$(curl -s -X PUT $BASE/generation-results/$MR_ID -H "$AUTH" -H 'Content-Type: application/json' -d '{"contentText":"e2e 编辑测试"}')
[ "$(echo "$ED"|jq_ data.result.contentText)" = "e2e 编辑测试" ] && ok "edit saved" || no "edit failed: $ED"
SV=$(curl -s -X POST $BASE/generation-results/$MR_ID/save -H "$AUTH")
[ "$(echo "$SV"|jq_ data.result.status)" = "saved" ] && ok "status=saved" || no "save failed: $SV"
AD=$(curl -s -X POST $BASE/generation-results/$MR_ID/adopt -H "$AUTH")
[ "$(echo "$AD"|jq_ data.result.status)" = "adopted" ] && ok "status=adopted confirmedByUser=$(echo "$AD"|jq_ data.result.confirmedByUser)" || no "adopt failed: $AD"

say "10. REJECT (固定原因校验)"
RJ=$(curl -s -X POST $BASE/generation-results/$CR_ID/reject -H "$AUTH" -H 'Content-Type: application/json' -d '{"reason":"内容不准确","customReason":"e2e"}')
[ "$(echo "$RJ"|jq_ data.result.status)" = "rejected" ] && ok "status=rejected" || no "reject failed: $RJ"
RJ2=$(curl -s -X POST $BASE/generation-results/$CR_ID/reject -H "$AUTH" -H 'Content-Type: application/json' -d '{"reason":"乱写理由"}')
[ "$(echo "$RJ2"|jq_ code)" = "40000" ] && ok "非法原因 -> 40000" || no "expected 40000: $RJ2"

say "11. REGENERATE (version+1)"
RG=$(curl -s -X POST $BASE/generation-results/$CP_ID/regenerate -H "$AUTH")
[ "$(echo "$RG"|jq_ data.result.version)" = "2" ] && ok "version=2 status=$(echo "$RG"|jq_ data.result.status)" || no "expected v2: $RG"

say "12. ON-DEMAND 风控 + 团队经验 (=> 8 类型)"
RC=$(curl -s -X POST $BASE/recordings/$RID/generate-risk-control -H "$AUTH")
[ "$(echo "$RC"|jq_ data.resultType)" = "medical_risk_control" ] && ok "risk-control generated" || no "risk-control failed: $RC"
TK=$(curl -s -X POST $BASE/recordings/$RID/generate-team-knowledge -H "$AUTH")
[ "$(echo "$TK"|jq_ data.resultType)" = "team_knowledge" ] && ok "team-knowledge generated" || no "team-knowledge failed: $TK"
ALL=$(curl -s $BASE/recordings/$RID -H "$AUTH")
NT=$(echo "$ALL" | node -e "const o=JSON.parse(require('fs').readFileSync(0));console.log(new Set((o.data.recording.generationResults||[]).map(r=>r.resultType)).size)")
[ "$NT" = "8" ] && ok "8 类型 (summary + 7 Tab)" || no "expected 8 types got $NT"

say "13. SMART FOLLOWUP -> TODO"
TD=$(curl -s -X POST $BASE/todos -H "$AUTH" -H 'Content-Type: application/json' -d "{\"generationResultId\":\"$SF_ID\",\"followUpIndex\":0}")
TID=$(echo "$TD" | jq_ data.todo.id)
[ -n "$TID" ] && ok "todo id=$TID title=$(echo "$TD"|jq_ data.todo.title)" || no "todo create failed: $TD"

say "14. TODO complete / delete"
CMP=$(curl -s -X POST $BASE/todos/$TID/complete -H "$AUTH")
[ "$(echo "$CMP"|jq_ data.todo.status)" = "completed" ] && ok "todo completed" || no "complete failed: $CMP"
DL=$(curl -s -X DELETE $BASE/todos/$TID -H "$AUTH")
[ "$(echo "$DL"|jq_ data.deleted)" = "true" ] && ok "todo deleted (硬删 + 审计)" || no "delete failed: $DL"

say "15. HISTORY recordings list"
RL=$(curl -s $BASE/recordings -H "$AUTH")
[ -n "$(echo "$RL"|jq_ data.recordings)" ] && ok "history listed" || no "history failed: $RL"

say "16. AUDIT LOGS (dev env)"
AL=$(curl -s "$BASE/audit-logs?limit=5" -H "$AUTH")
[ "$(echo "$AL"|jq_ code)" = "0" ] && ok "audit logs accessible" || no "audit logs failed: $AL"

say "17. OWNERSHIP ISOLATION"
ISO=$(curl -s $BASE/recordings/nonexistentid123 -H "$AUTH")
[ "$(echo "$ISO"|jq_ code)" = "40400" ] && ok "未知录音 -> 40400" || no "expected 40400: $ISO"

say "18. UNAUTH"
UA=$(curl -s $BASE/recordings)
[ "$(echo "$UA"|jq_ code)" = "40100" ] && ok "无 token -> 40100" || no "expected 40100: $UA"

printf "\n========== E2E RESULT: PASS=%d FAIL=%d ==========\n" "$pass" "$fail"
exit $fail
