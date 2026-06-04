// T07 冒烟：默认生成（总摘要 + 5 业务模块）端到端校验。
// 流程：取测试用户 → 建录音 → 写入转写文本 → 调 generateDefaultResults → 核对落库。
import { prisma } from '../lib/prisma';
import { generateDefaultResults } from '../services/generation.service';
import { RecordingProcessingStatus } from '../constants/enums';

async function main() {
  const user = await prisma.user.findFirst({ where: { username: 'demo_doctor' } });
  if (!user) throw new Error('未找到测试用户 demo_doctor，请先 npm run db:seed');

  const recording = await prisma.recording.create({
    data: {
      userId: user.id,
      audioUrl: 'mock://t07-smoke',
      audioFormat: 'mp3',
      audioDuration: 92,
      uploadType: 'upload',
      processingStatus: RecordingProcessingStatus.UPLOADED,
      transcriptText:
        '医生：今天主要是哪里不舒服？\n宠物主人：它拉肚子三天了，换过新狗粮。\n医生：先开益生菌和止泻药，三天不好转请复诊。',
    },
  });
  console.log('录音已建:', recording.id);

  const before = Date.now();
  const result = await generateDefaultResults(user.id, recording.id);
  console.log(`\n生成耗时: ${Date.now() - before}ms`);
  console.log('processingStatus:', result.processingStatus);
  console.log('succeeded:', result.succeededCount, '/', result.totalCount);
  console.log('detected ownerName:', result.detectedPetOwnerName);
  console.log('detected petName:', result.detectedPetName);
  console.log('\n各模块:');
  for (const r of result.results) {
    console.log(
      `  - ${r.resultType.padEnd(22)} module_status=${r.moduleStatus}` +
        ` status=${r.status} default=${r.isDefaultGenerated}` +
        ` hasContent=${!!r.content} textLen=${r.contentText?.length ?? 0}`,
    );
  }

  // 核对落库行数与 ai_call_logs
  const rows = await prisma.generationResult.findMany({
    where: { recordingId: recording.id, deletedAt: null },
  });
  const logs = await prisma.aiCallLog.count({
    where: { recordingId: recording.id, callType: 'generation' },
  });
  const rec = await prisma.recording.findUnique({ where: { id: recording.id } });
  console.log('\n落库 generation_results 行数:', rows.length, '(期望 6)');
  console.log('ai_call_logs(generation) 条数:', logs, '(期望 >=6)');
  console.log('recording.processingStatus:', rec?.processingStatus);
  console.log('recording.petOwnerName:', rec?.petOwnerName, '| petName:', rec?.petName);

  // 校验 medical_record 结构化字段齐全
  const mr = rows.find((x) => x.resultType === 'medical_record');
  if (mr?.contentJson) {
    const json = JSON.parse(mr.contentJson);
    const need = [
      'chiefComplaint', 'presentIllness', 'pastHistory', 'physicalExam',
      'preliminaryDiagnosis', 'examinationSuggestions', 'treatmentSuggestions',
      'doctorOrders', 'followUpAdvice', 'pendingDoctorConfirmation',
    ];
    const missing = need.filter((k) => !(k in json));
    console.log('\nmedical_record 缺失字段:', missing.length ? missing : '无');
  }

  const ok = rows.length === 6 && logs >= 6 && result.processingStatus === 'completed';
  console.log('\n结果:', ok ? '✅ 通过' : '❌ 未通过');
  await prisma.$disconnect();
  process.exit(ok ? 0 : 1);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
