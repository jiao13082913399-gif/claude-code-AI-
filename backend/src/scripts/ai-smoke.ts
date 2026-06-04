// AI 抽象层冒烟测试（T03）
//
// 用途：在没有任何真实 AI key 的情况下，验证转写 mock + 生成 mock 跑通，
// 且每次调用都写入 ai_call_logs。
//
// 运行：cd backend && npm run ai:smoke
//
// 说明：日志的 user_id 用 seed 测试用户（若存在）；recording/generation 外键留空，
// 本脚本不创建录音/生成结果业务数据（那是后续任务卡范围）。

import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { transcribeRecording } from '../services/transcription.service';
import { generateFromTranscript } from '../services/generation.service';
import { GenerationResultType, enumValues } from '../constants/enums';

async function main() {
  console.log('=== AI 抽象层冒烟测试 ===');
  console.log('TRANSCRIPTION_PROVIDER =', env.transcriptionProvider);
  console.log('LLM_PROVIDER          =', env.llm.provider);

  const demo = await prisma.user.findUnique({ where: { username: 'demo_doctor' } });
  const userId = demo?.id;
  console.log('日志归属用户：', userId ? `demo_doctor (${userId})` : '（无 seed 用户，user_id 留空）');

  const before = await prisma.aiCallLog.count();
  console.log(`\nai_call_logs 调用前计数：${before}`);

  // 1) 转写
  console.log('\n--- 转写 ---');
  const t = await transcribeRecording(
    { recordingId: 'smoke-rec-001', audioFilePath: '/tmp/smoke.mp3', audioFormat: 'mp3' },
    { userId },
  );
  console.log('detectedSpeakers:', t.detectedSpeakers, '| duration:', t.duration);
  console.log('transcriptText 长度:', t.transcriptText.length, '（非空:', t.transcriptText.length > 0, '）');

  // 2) 对每个生成类型各跑一次 mock
  console.log('\n--- 生成（逐类型）---');
  const types = enumValues(GenerationResultType) as GenerationResultType[];
  for (const type of types) {
    const g = await generateFromTranscript(
      { generationType: type, transcript: t.transcriptText },
      { userId },
    );
    const nonEmpty = g.contentText.length > 0;
    console.log(
      `· ${type.padEnd(22)} promptVersion=${g.promptVersion.padEnd(26)} ` +
        `tokens(in/out)=${g.tokens.input}/${g.tokens.output} latency=${g.latencyMs}ms 非空=${nonEmpty}`,
    );
    if (!nonEmpty) throw new Error(`生成类型 ${type} 返回了空 contentText`);
  }

  const after = await prisma.aiCallLog.count();
  const expected = 1 + types.length;
  console.log(`\nai_call_logs 调用后计数：${after}（新增 ${after - before}，期望 ${expected}）`);

  if (after - before !== expected) {
    throw new Error(`ai_call_logs 新增数量不符：期望 ${expected}，实际 ${after - before}`);
  }

  // 展示最新几条日志
  const latest = await prisma.aiCallLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: expected,
    select: { callType: true, provider: true, modelName: true, promptVersion: true, status: true, latencyMs: true },
  });
  console.log('\n最新日志样例：');
  latest.reverse().forEach((l) => console.log(' ', JSON.stringify(l)));

  console.log('\n✅ 冒烟测试通过：转写 + 生成 mock 跑通，且全部写入 ai_call_logs。');
}

main()
  .catch((e) => {
    console.error('❌ 冒烟测试失败：', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
