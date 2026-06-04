// T09 冒烟：生成结果反馈与版本机制端到端校验。
// 流程：建录音→写转写文本→默认生成→对结果模块执行 编辑/保存/采纳/不采纳/重新生成，
// 校验：每模块可编辑保存；adopt/reject/regenerate 均写 feedback；reject 无 reason 被拒；
//       重新生成 version+1、不删除旧反馈；医疗类采纳写 confirmed_by_user/confirmed_at。
import { prisma } from '../lib/prisma';
import { generateDefaultResults } from '../services/generation.service';
import {
  updateGenerationResult,
  saveGenerationResult,
  adoptGenerationResult,
  rejectGenerationResult,
  regenerateGenerationResult,
} from '../services/generation.service';
import { RecordingProcessingStatus } from '../constants/enums';

async function expectReject(
  label: string,
  fn: () => Promise<unknown>,
): Promise<boolean> {
  try {
    await fn();
    console.log(`${label}: ❌ 未按预期拒绝`);
    return false;
  } catch (e) {
    console.log(`${label}: ✅ 已拒绝 →`, e instanceof Error ? e.message : e);
    return true;
  }
}

async function main() {
  const user = await prisma.user.findFirst({
    where: { username: 'demo_doctor' },
  });
  if (!user) throw new Error('未找到测试用户 demo_doctor，请先 npm run db:seed');

  const recording = await prisma.recording.create({
    data: {
      userId: user.id,
      audioUrl: 'mock://t09-smoke',
      audioFormat: 'mp3',
      audioDuration: 120,
      uploadType: 'upload',
      processingStatus: RecordingProcessingStatus.UPLOADED,
      transcriptText:
        '医生：今天主要是哪里不舒服？\n宠物主人：它最近食欲不振，还有点呕吐。\n医生：建议先做血常规，开点胃肠保护和止吐药，注意观察。',
    },
  });
  console.log('录音已建:', recording.id);

  const def = await generateDefaultResults(user.id, recording.id);
  const byType = new Map(def.results.map((r) => [r.resultType, r]));
  const medical = byType.get('medical_record')!;
  const summary = byType.get('summary')!;
  console.log('\n默认生成模块:', [...byType.keys()].join(', '));

  // 1) 编辑 + 保存：summary 模块可编辑 content_text/content_json，保存后 status=saved
  const edited = await updateGenerationResult(user.id, summary.id, {
    contentText: '【人工编辑】本次问诊摘要……',
    contentJson: { edited: true, note: '人工修订' },
  });
  const saved = await saveGenerationResult(user.id, summary.id);
  const editOk =
    edited.contentText === '【人工编辑】本次问诊摘要……' &&
    saved.status === 'saved';
  console.log('\n编辑+保存:', {
    contentText: edited.contentText,
    status: saved.status,
  });

  // 2) 采纳：medical_record（医疗类）→ status=adopted + 人工确认标记 + feedback(adopt)
  const adopted = await adoptGenerationResult(user.id, medical.id);
  const adoptOk =
    adopted.status === 'adopted' &&
    adopted.confirmedByUser === true &&
    adopted.confirmedAt !== null &&
    adopted.requiresHumanConfirmation === true;
  console.log('\n采纳(病历):', {
    status: adopted.status,
    confirmedByUser: adopted.confirmedByUser,
    confirmedAt: adopted.confirmedAt,
    requiresHumanConfirmation: adopted.requiresHumanConfirmation,
  });

  // 3) 不采纳：无 reason 被拒；有合法 reason 通过 → status=rejected + feedback(reject)
  const followup = byType.get('smart_followup')!;
  const rejectNoReasonOk = await expectReject('不采纳缺 reason', () =>
    rejectGenerationResult(user.id, followup.id, {}),
  );
  const rejectBadReasonOk = await expectReject('不采纳非法 reason', () =>
    rejectGenerationResult(user.id, followup.id, { reason: '随便写的' }),
  );
  const rejected = await rejectGenerationResult(user.id, followup.id, {
    reason: '话术不适合客户',
    customReason: '语气太生硬',
  });
  console.log('不采纳(回访):', { status: rejected.status });

  // 4) 重新生成：communication_review → version+1、status=regenerated、不删旧反馈
  const review = byType.get('communication_review')!;
  // 先给该结果制造一条历史反馈（reject），以验证重新生成不会删除它
  await rejectGenerationResult(user.id, review.id, { reason: '信息不完整' });
  const feedbackBefore = await prisma.generationFeedback.count({
    where: { generationResultId: review.id },
  });
  const versionBefore = review.version;
  const regen = await regenerateGenerationResult(user.id, review.id);
  const feedbackAfter = await prisma.generationFeedback.count({
    where: { generationResultId: review.id },
  });
  const regenOk =
    regen.version === versionBefore + 1 &&
    regen.status === 'regenerated' &&
    ['completed', 'regenerated'].includes(regen.moduleStatus) &&
    feedbackAfter === feedbackBefore + 1;
  console.log('\n重新生成(沟通复盘):', {
    versionBefore,
    versionAfter: regen.version,
    status: regen.status,
    moduleStatus: regen.moduleStatus,
    feedbackBefore,
    feedbackAfter,
  });

  // 5) feedback 总体：adopt / reject / regenerate 各类均有记录
  const actions = await prisma.generationFeedback.groupBy({
    by: ['action'],
    where: { generationResult: { recordingId: recording.id } },
    _count: { action: true },
  });
  const actionMap = Object.fromEntries(
    actions.map((a) => [a.action, a._count.action]),
  );
  console.log('\nfeedback 统计:', actionMap);
  const feedbackOk =
    (actionMap.adopt ?? 0) >= 1 &&
    (actionMap.reject ?? 0) >= 1 &&
    (actionMap.regenerate ?? 0) >= 1;

  const ok =
    editOk &&
    adoptOk &&
    rejectNoReasonOk &&
    rejectBadReasonOk &&
    rejected.status === 'rejected' &&
    regenOk &&
    feedbackOk;
  console.log('\n结果:', ok ? '✅ 通过' : '❌ 未通过');
  await prisma.$disconnect();
  process.exit(ok ? 0 : 1);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
