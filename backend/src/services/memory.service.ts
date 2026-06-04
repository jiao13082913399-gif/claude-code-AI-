import { prisma } from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { MemoryScope, MemorySuggestionStatus } from '../constants/enums';
import {
  buildMemoryMarkdown,
  appendLongTermInfo,
  toMemoryDTO,
  toSuggestionDTO,
  type MemoryInitInput,
  type MemoryDTO,
  type MemorySuggestionDTO,
} from '../types/memory';

/**
 * Memory 模块业务逻辑 (T04)
 * 全部以 userId 作数据归属过滤；软删表用 deletedAt 过滤。
 * 第一版只做个人 (scope=user) Memory，每个用户至多一条活动记录。
 */

const MEMORY_TITLE = '个人 Memory';
const MEMORY_KEY = 'personal';

/** 取当前用户的活动个人 Memory（不存在返回 null）。
 * 以 key='personal' 精确定位 T04 个人 Memory，避免与其他 scope=user 记录（如种子记忆）混淆。 */
async function findActiveMemory(userId: string) {
  return prisma.memory.findFirst({
    where: {
      userId,
      scope: MemoryScope.USER,
      key: MEMORY_KEY,
      deletedAt: null,
    },
    orderBy: { createdAt: 'desc' },
  });
}

/** GET /api/memory：返回 Memory（可能为 null）+ 待处理建议列表 */
export async function getMemory(userId: string): Promise<{
  memory: MemoryDTO | null;
  pendingSuggestions: MemorySuggestionDTO[];
}> {
  const memory = await findActiveMemory(userId);
  const suggestions = await prisma.memoryUpdateSuggestion.findMany({
    where: { userId, status: MemorySuggestionStatus.PENDING },
    orderBy: { createdAt: 'desc' },
  });
  return {
    memory: memory ? toMemoryDTO(memory) : null,
    pendingSuggestions: suggestions.map(toSuggestionDTO),
  };
}

/** POST /api/memory/init：由初始化字段创建 Memory（已存在则冲突） */
export async function initMemory(
  userId: string,
  input: MemoryInitInput,
): Promise<MemoryDTO> {
  const existing = await findActiveMemory(userId);
  if (existing) {
    throw AppError.conflict('Memory 已存在，请使用编辑保存');
  }
  const content = buildMemoryMarkdown(input);
  const memory = await prisma.memory.create({
    data: {
      userId,
      scope: MemoryScope.USER,
      key: MEMORY_KEY,
      title: MEMORY_TITLE,
      content,
      source: 'manual:init',
    },
  });
  return toMemoryDTO(memory);
}

/** PUT /api/memory：编辑保存 Markdown */
export async function updateMemory(
  userId: string,
  content: string,
): Promise<MemoryDTO> {
  const memory = await findActiveMemory(userId);
  if (!memory) {
    throw AppError.notFound('Memory 不存在，请先初始化');
  }
  const updated = await prisma.memory.update({
    where: { id: memory.id },
    data: { content, source: 'manual:edit' },
  });
  return toMemoryDTO(updated);
}

/**
 * 轻量「长期有效信息」识别。
 * 更新原则：普通客户聊天 / 普通接诊沟通不默认触发更新，
 * 只有识别到长期有效信息（偏好 / 习惯 / 资质 / 固定规则等）时才返回建议。
 *
 * TODO(后续): 替换为 LLM Provider 抽象的真实判别（经 services/generation 编排并写 ai_call_logs）。
 */
const LONG_TERM_KEYWORDS = [
  '长期',
  '一直',
  '习惯',
  '偏好',
  '喜欢',
  '不喜欢',
  '总是',
  '固定',
  '每次',
  '专长',
  '擅长',
  '资质',
  '证书',
  '规则',
  '原则',
  '从不',
  '坚持',
];

export function detectLongTermInfo(text: string): {
  isLongTerm: boolean;
  summary: string;
} {
  const t = (text ?? '').trim();
  if (!t) return { isLongTerm: false, summary: '' };
  const hit = LONG_TERM_KEYWORDS.some((k) => t.includes(k));
  return { isLongTerm: hit, summary: t };
}

/**
 * POST /api/memory/suggestions：依据来源文本判断是否存在长期有效信息，
 * 命中才创建一条 pending 建议；否则不创建。
 * 也支持显式传入 suggestion（人工/系统来源）直接建档。
 */
export async function createSuggestion(
  userId: string,
  input: {
    text?: string;
    suggestion?: string;
    reason?: string;
    recordingId?: string;
  },
): Promise<{
  created: boolean;
  reason: string;
  suggestion: MemorySuggestionDTO | null;
}> {
  let suggestedContent = (input.suggestion ?? '').trim();
  const reason = (input.reason ?? '').trim() || '识别到长期有效信息';

  if (!suggestedContent) {
    const detected = detectLongTermInfo(input.text ?? '');
    if (!detected.isLongTerm) {
      return {
        created: false,
        reason: '未识别到长期有效信息，普通沟通不触发 Memory 更新',
        suggestion: null,
      };
    }
    suggestedContent = detected.summary;
  }

  const memory = await findActiveMemory(userId);
  const created = await prisma.memoryUpdateSuggestion.create({
    data: {
      userId,
      memoryId: memory?.id ?? null,
      recordingId: input.recordingId ?? null,
      suggestedContent,
      reason,
      status: MemorySuggestionStatus.PENDING,
    },
  });
  return {
    created: true,
    reason: '已创建建议，待用户确认后写入 Memory',
    suggestion: toSuggestionDTO(created),
  };
}

/** 取归属当前用户的建议（否则 404） */
async function getOwnedSuggestion(userId: string, id: string) {
  const s = await prisma.memoryUpdateSuggestion.findUnique({ where: { id } });
  if (!s || s.userId !== userId) {
    throw AppError.notFound('建议不存在');
  }
  return s;
}

/**
 * POST /api/memory/suggestions/:id/accept：接受建议并写入 Memory「长期有效信息」章节。
 * 须先有 Memory；建议须为 pending。
 */
export async function acceptSuggestion(
  userId: string,
  id: string,
): Promise<{ suggestion: MemorySuggestionDTO; memory: MemoryDTO }> {
  const suggestion = await getOwnedSuggestion(userId, id);
  if (suggestion.status !== MemorySuggestionStatus.PENDING) {
    throw AppError.conflict('该建议已处理');
  }
  const memory = await findActiveMemory(userId);
  if (!memory) {
    throw AppError.notFound('Memory 不存在，请先初始化');
  }

  const newContent = appendLongTermInfo(
    memory.content,
    suggestion.suggestedContent,
  );

  const [updatedMemory, updatedSuggestion] = await prisma.$transaction([
    prisma.memory.update({
      where: { id: memory.id },
      data: { content: newContent, source: 'suggestion:accept' },
    }),
    prisma.memoryUpdateSuggestion.update({
      where: { id: suggestion.id },
      data: {
        status: MemorySuggestionStatus.ACCEPTED,
        memoryId: memory.id,
      },
    }),
  ]);

  return {
    suggestion: toSuggestionDTO(updatedSuggestion),
    memory: toMemoryDTO(updatedMemory),
  };
}

/** POST /api/memory/suggestions/:id/reject：拒绝建议（不改 Memory） */
export async function rejectSuggestion(
  userId: string,
  id: string,
): Promise<MemorySuggestionDTO> {
  const suggestion = await getOwnedSuggestion(userId, id);
  if (suggestion.status !== MemorySuggestionStatus.PENDING) {
    throw AppError.conflict('该建议已处理');
  }
  const updated = await prisma.memoryUpdateSuggestion.update({
    where: { id: suggestion.id },
    data: { status: MemorySuggestionStatus.REJECTED },
  });
  return toSuggestionDTO(updated);
}
