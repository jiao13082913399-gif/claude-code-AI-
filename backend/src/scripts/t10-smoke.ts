// T10 冒烟：智能回访转待办端到端校验。
// 流程：建录音→写转写文本→默认生成→取 smart_followup 结果「一键转成待办」，
// 校验：转待办关联录音/生成结果、宠主宠物自动填充；手动新建；列表仅本人；
//       编辑；勾选完成 status=completed；跨用户隔离 404；删除写 audit_logs。
import { prisma } from '../lib/prisma';
import { generateDefaultResults } from '../services/generation.service';
import {
  createTodo,
  listTodos,
  updateTodo,
  completeTodo,
  deleteTodo,
} from '../services/todo.service';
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

  // 备用第二用户（跨用户隔离校验）。
  const other = await prisma.user.upsert({
    where: { username: 't10_other' },
    update: {},
    create: { username: 't10_other', passwordHash: 'x' },
  });

  const recording = await prisma.recording.create({
    data: {
      userId: user.id,
      audioUrl: 'mock://t10-smoke',
      audioFormat: 'mp3',
      audioDuration: 120,
      uploadType: 'upload',
      processingStatus: RecordingProcessingStatus.UPLOADED,
      petOwnerName: '王女士',
      petName: '豆豆',
      transcriptText:
        '医生：今天主要是哪里不舒服？\n宠物主人：它最近食欲不振，还有点呕吐。\n医生：建议先做血常规，开点胃肠保护和止吐药，3 天后复查。',
    },
  });
  console.log('录音已建:', recording.id);

  const def = await generateDefaultResults(user.id, recording.id);
  const followup = def.results.find((r) => r.resultType === 'smart_followup');
  if (!followup) throw new Error('未生成 smart_followup 结果');
  console.log('智能回访结果:', followup.id, followup.moduleStatus);

  // 1) 一键转待办：从 smart_followup 第 0 条 followUp 生成
  const converted = await createTodo(user.id, {
    generationResultId: followup.id,
    followUpIndex: 0,
  });
  const convertOk =
    converted.generationResultId === followup.id &&
    converted.recordingId === recording.id &&
    converted.petOwnerName === '王女士' &&
    converted.petName === '豆豆' &&
    converted.status === 'pending' &&
    !!converted.title &&
    !!converted.description;
  console.log('\n转待办:', {
    title: converted.title,
    petOwnerName: converted.petOwnerName,
    petName: converted.petName,
    recordingId: converted.recordingId,
    generationResultId: converted.generationResultId,
    status: converted.status,
  });

  // 2) 第二条 followUp 也可转待办
  const converted2 = await createTodo(user.id, {
    generationResultId: followup.id,
    followUpIndex: 1,
  });

  // 3) 手动新建（title 必填）
  const manual = await createTodo(user.id, {
    title: '手动回访：核对疫苗到期',
    description: '下周提醒王女士给豆豆打疫苗',
    petOwnerName: '王女士',
    petName: '豆豆',
    dueTime: '2026-06-10T09:00:00.000Z',
  });
  const manualOk = manual.title === '手动回访：核对疫苗到期' && manual.dueTime !== null;
  console.log('\n手动新建:', { title: manual.title, dueTime: manual.dueTime });

  // 4) title 缺失被拒
  const noTitleOk = await expectReject('新建缺 title', () =>
    createTodo(user.id, { description: '没有标题' }),
  );

  // 5) 列表仅本人：other 用户列表不含上述待办
  const mine = await listTodos(user.id);
  const otherList = await listTodos(other.id);
  const listOk = mine.length >= 3 && otherList.length === 0;
  console.log('\n列表:', { mineCount: mine.length, otherCount: otherList.length });

  // 6) 编辑
  const edited = await updateTodo(user.id, manual.id, {
    title: '手动回访：核对疫苗到期（已确认时间）',
    dueTime: '2026-06-11T02:00:00.000Z',
  });
  const editOk = edited.title.includes('已确认时间') && edited.dueTime !== null;

  // 7) 勾选完成
  const completed = await completeTodo(user.id, converted.id);
  const completeOk = completed.status === 'completed';
  console.log('\n完成:', { id: completed.id, status: completed.status });

  // 8) 跨用户隔离：other 编辑/完成/删除本人待办 → 404
  const crossOk =
    (await expectReject('他人编辑', () =>
      updateTodo(other.id, manual.id, { title: 'x' }),
    )) &&
    (await expectReject('他人完成', () => completeTodo(other.id, manual.id))) &&
    (await expectReject('他人删除', () => deleteTodo(other.id, manual.id)));

  // 9) 删除写 audit_logs
  const auditBefore = await prisma.auditLog.count({
    where: { targetType: 'todo', targetId: converted2.id },
  });
  await deleteTodo(user.id, converted2.id);
  const auditAfter = await prisma.auditLog.count({
    where: { targetType: 'todo', targetId: converted2.id },
  });
  const stillExists = await prisma.todo.findUnique({
    where: { id: converted2.id },
  });
  const deleteOk =
    stillExists === null && auditAfter === auditBefore + 1;
  console.log('\n删除:', {
    deleted: stillExists === null,
    auditBefore,
    auditAfter,
  });

  const ok =
    convertOk &&
    !!converted2.id &&
    manualOk &&
    noTitleOk &&
    listOk &&
    editOk &&
    completeOk &&
    crossOk &&
    deleteOk;
  console.log('\n结果:', ok ? '✅ 通过' : '❌ 未通过');
  await prisma.$disconnect();
  process.exit(ok ? 0 : 1);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
