// T08 冒烟：按需（主动）生成医疗风险防控 + 团队经验共享端到端校验。
// 流程：建录音→写转写文本→默认生成（核对不含两模块）→按需生成两模块→重新生成（version 递增）。
import { prisma } from '../lib/prisma';
import {
  generateDefaultResults,
  generateOnDemandResult,
} from '../services/generation.service';
import { RecordingProcessingStatus } from '../constants/enums';

async function main() {
  const user = await prisma.user.findFirst({ where: { username: 'demo_doctor' } });
  if (!user) throw new Error('未找到测试用户 demo_doctor，请先 npm run db:seed');

  const recording = await prisma.recording.create({
    data: {
      userId: user.id,
      audioUrl: 'mock://t08-smoke',
      audioFormat: 'mp3',
      audioDuration: 110,
      uploadType: 'upload',
      processingStatus: RecordingProcessingStatus.UPLOADED,
      transcriptText:
        '医生：今天主要是哪里不舒服？\n宠物主人：它拉肚子三天了，换过新狗粮，还吐了一次。\n医生：先开益生菌和止泻药，注意脱水，三天不好转请复诊。',
    },
  });
  console.log('录音已建:', recording.id);

  // 1) 默认生成：核对不含 medical_risk_control / team_knowledge
  const def = await generateDefaultResults(user.id, recording.id);
  const defTypes = def.results.map((r) => r.resultType);
  const defContainsOnDemand = defTypes.some((t) =>
    ['medical_risk_control', 'team_knowledge'].includes(t),
  );
  console.log('\n默认生成模块:', defTypes.join(', '));
  console.log('默认生成是否含按需模块:', defContainsOnDemand, '(期望 false)');

  // 2) 按需生成：医疗风险防控 + 团队经验共享
  const risk = await generateOnDemandResult(
    user.id,
    recording.id,
    'medical_risk_control',
  );
  const team = await generateOnDemandResult(
    user.id,
    recording.id,
    'team_knowledge',
  );
  console.log('\n按需生成 风控:', {
    type: risk.resultType,
    regenerated: risk.regenerated,
    moduleStatus: risk.result.moduleStatus,
    isDefault: risk.result.isDefaultGenerated,
    version: risk.result.version,
  });
  console.log('按需生成 团队:', {
    type: team.resultType,
    regenerated: team.regenerated,
    moduleStatus: team.result.moduleStatus,
    isDefault: team.result.isDefaultGenerated,
    version: team.result.version,
  });

  // 校验风控安全字段（人工确认 + 辅助识别措辞）与必备风险类别
  const riskJson = risk.result.content as Record<string, unknown> | null;
  const riskFields = [
    'anesthesiaRisk', 'surgeryRisk', 'criticalIllnessRisk', 'transfusionRisk',
    'invasiveExamRisk', 'costDisputeRisk', 'ownerMisunderstandingRisk',
    'riskDisclosureCompleteness', 'pendingConfirmations',
  ];
  const riskMissing = riskJson ? riskFields.filter((k) => !(k in riskJson)) : riskFields;
  const hasHumanConfirm = !!riskJson && riskJson.humanConfirmationRequired === true;
  console.log('\n风控缺失字段:', riskMissing.length ? riskMissing : '无');
  console.log('风控含人工确认标记:', hasHumanConfirm, '(期望 true)');

  // 校验团队经验六类字段
  const teamJson = team.result.content as Record<string, unknown> | null;
  const teamFields = [
    'typicalCaseSummary', 'excellentScripts', 'treatmentPathway',
    'communicationSkills', 'reusableExperience', 'desensitizationSuggestions',
  ];
  const teamMissing = teamJson ? teamFields.filter((k) => !(k in teamJson)) : teamFields;
  console.log('团队经验缺失字段:', teamMissing.length ? teamMissing : '无');

  // 3) 重新生成风控：regenerated=true，version 递增，且有效行仍只有 1 条
  const riskAgain = await generateOnDemandResult(
    user.id,
    recording.id,
    'medical_risk_control',
  );
  console.log('\n重新生成 风控:', {
    regenerated: riskAgain.regenerated,
    version: riskAgain.result.version,
  });

  const liveRisk = await prisma.generationResult.count({
    where: { recordingId: recording.id, resultType: 'medical_risk_control', deletedAt: null },
  });
  const allRisk = await prisma.generationResult.count({
    where: { recordingId: recording.id, resultType: 'medical_risk_control' },
  });
  const rec = await prisma.recording.findUnique({ where: { id: recording.id } });
  console.log('风控有效行:', liveRisk, '(期望 1) | 历史行(含软删):', allRisk, '(期望 2)');
  console.log('录音整体状态未被按需生成回退:', rec?.processingStatus, '(期望 completed)');

  const ok =
    !defContainsOnDemand &&
    risk.result.moduleStatus === 'completed' &&
    team.result.moduleStatus === 'completed' &&
    risk.regenerated === false &&
    riskAgain.regenerated === true &&
    riskAgain.result.version === 2 &&
    hasHumanConfirm &&
    riskMissing.length === 0 &&
    teamMissing.length === 0 &&
    liveRisk === 1 &&
    allRisk === 2 &&
    rec?.processingStatus === 'completed';
  console.log('\n结果:', ok ? '✅ 通过' : '❌ 未通过');
  await prisma.$disconnect();
  process.exit(ok ? 0 : 1);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
