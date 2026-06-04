// T17 冒烟：自建工具需求澄清对话 + 结构化需求文档。
// 流程：建对话（AI 引导语）→ 逐步回答 AI 追问（覆盖 9 维度）→ 生成需求文档（markdown 含 9 个标题）
//      → 列表 / 查看 → 编辑保存 → 跨用户隔离 404。
import { prisma } from '../lib/prisma';
import {
  createConversation,
  addConversationMessage,
  generateRequirement,
  listRequirements,
  getRequirement,
  updateRequirement,
} from '../services/custom-tool.service';
import { REQUIREMENT_SECTIONS } from '../types/custom-tool';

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

  const other = await prisma.user.upsert({
    where: { username: 't17_other' },
    update: {},
    create: { username: 't17_other', passwordHash: 'x' },
  });

  // 1) 建对话：应有一条 AI 引导语。
  let conv = await createConversation(user.id, {});
  console.log('对话已建:', conv.id, '首条消息:', conv.messages[0]?.role);
  if (conv.messages.length !== 1 || conv.messages[0].role !== 'assistant') {
    throw new Error('对话首条应为 AI 引导语');
  }

  // 2) 首条用户消息（一句话描述）→ AI 追问第一个维度。
  conv = await addConversationMessage(user.id, conv.id, {
    content: '我想要一个能根据问诊录音自动生成宠主回访短信的工具。',
  });
  const firstQuestion = conv.messages[conv.messages.length - 1];
  console.log('AI 追问1:', firstQuestion.content, '| 维度:', firstQuestion.sectionKey);

  // 3) 依次回答 9 个维度的追问。
  const answers = [
    '前台和兽医',
    '问诊后忘记或来不及发回访，宠主流失',
    '每次问诊结束、需要安排回访时',
    '现在靠人工记笔记再手动编辑短信',
    '问诊录音转写文本、宠主与宠物信息',
    '一条可直接发送的中文回访短信',
    '每天多次（每个病例一次）',
    '问诊录音、客户画像、回访话术库',
    '生成的短信语气自然、信息准确、可直接发送',
  ];
  for (const a of answers) {
    conv = await addConversationMessage(user.id, conv.id, { content: a });
  }
  console.log('追问完毕，readyToGenerate =', conv.readyToGenerate);
  if (!conv.readyToGenerate) throw new Error('9 维度回答后应可生成');

  // 空消息应被拒绝。
  await expectReject('空消息', () =>
    addConversationMessage(user.id, conv.id, { content: '   ' }),
  );

  // 4) 生成需求文档：markdown 含 9 个固定二级标题。
  const req = await generateRequirement(user.id, conv.id);
  console.log('需求文档已生成:', req.id, '| status:', req.status);
  const md = req.markdown ?? '';
  const missing = REQUIREMENT_SECTIONS.filter(
    (s) => !md.includes(`## ${s.title}`),
  );
  if (!md.startsWith('# 工具需求文档')) {
    throw new Error('markdown 缺少一级标题');
  }
  if (missing.length) {
    throw new Error('markdown 缺少章节: ' + missing.map((s) => s.title).join(','));
  }
  console.log('markdown 9 个章节齐全 ✅; 角色维度回填 =', req.sections?.role);

  // 对话已标记完成并回链需求文档。
  const convAfter = await prisma.customToolConversation.findUnique({
    where: { id: conv.id },
  });
  console.log('对话状态:', convAfter?.status, '| requirementId:', convAfter?.requirementId);

  // 5) 列表 / 查看。
  const list = await listRequirements(user.id);
  console.log('需求文档列表数:', list.length);
  const got = await getRequirement(user.id, req.id);
  console.log('查看单条 ok, 标题:', got.title);

  // 6) 编辑保存（改标题 + 维度，markdown 应随维度重建）。
  const edited = await updateRequirement(user.id, req.id, {
    title: '问诊回访短信生成器',
    sections: { ...got.sections, role: '前台 / 兽医 / 院长' },
  });
  console.log('编辑后标题:', edited.title, '| 角色:', edited.sections?.role);
  if (!edited.markdown?.includes('前台 / 兽医 / 院长')) {
    throw new Error('编辑维度后 markdown 未重建');
  }

  // 7) 跨用户隔离。
  await expectReject('他人查看需求文档', () =>
    getRequirement(other.id, req.id),
  );
  await expectReject('他人追加对话消息', () =>
    addConversationMessage(other.id, conv.id, { content: 'x' }),
  );

  console.log('\nT17 冒烟全部通过 ✅');
}

main()
  .catch((e) => {
    console.error('T17 冒烟失败 ❌', e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
