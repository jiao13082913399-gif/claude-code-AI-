// 自建工具服务 (T17)
//
// 需求澄清对话（AI 逐步追问，第一版 mock）+ 结构化需求文档（生成 / 列表 / 查看 / 编辑）。
// 复用既有约定：统一错误（AppError）、authGuard（以 userId 归属过滤，他人一律 404）、
// prisma 单例、T01 现有 custom_tool_requirements + T17 新增 custom_tool_conversations。

import { prisma } from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { CustomToolRequirementStatus } from '../constants/enums';
import {
  REQUIREMENT_SECTIONS,
  REQUIREMENT_SECTION_KEYS,
  CONVERSATION_GREETING,
  CONVERSATION_READY_HINT,
  parseMessages,
  toConversationDTO,
  toRequirementDTO,
  toRequirementListItemDTO,
  buildRequirementMarkdown,
  type ConversationMessage,
  type ConversationDTO,
  type CustomToolRequirementDTO,
  type CustomToolRequirementListItemDTO,
  type RequirementSections,
  type RequirementSectionKey,
} from '../types/custom-tool';

function nowIso(): string {
  return new Date().toISOString();
}

function trimOrUndefined(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t ? t : undefined;
}

/** 取归属当前用户的对话，否则 404。 */
async function getOwnedConversation(userId: string, id: string) {
  const conv = await prisma.customToolConversation.findFirst({
    where: { id, userId },
  });
  if (!conv) throw AppError.notFound('对话不存在');
  return conv;
}

/** 取归属当前用户的需求文档，否则 404。 */
async function getOwnedRequirement(userId: string, id: string) {
  const req = await prisma.customToolRequirement.findFirst({
    where: { id, userId },
  });
  if (!req) throw AppError.notFound('需求文档不存在');
  return req;
}

/** 已追问的维度数（assistant 带 sectionKey 的消息数）。 */
function askedSectionCount(messages: ConversationMessage[]): number {
  return messages.filter((m) => m.role === 'assistant' && m.sectionKey).length;
}

/**
 * Mock AI 追问：根据已追问维度数返回下一条 assistant 消息。
 * 9 个维度都已追问后，返回「可生成」引导语（无 sectionKey）。
 */
function nextAssistantMessage(
  messages: ConversationMessage[],
): ConversationMessage {
  const asked = askedSectionCount(messages);
  if (asked < REQUIREMENT_SECTIONS.length) {
    const sec = REQUIREMENT_SECTIONS[asked];
    return {
      role: 'assistant',
      content: sec.question,
      sectionKey: sec.key,
      createdAt: nowIso(),
    };
  }
  return {
    role: 'assistant',
    content: CONVERSATION_READY_HINT,
    sectionKey: null,
    createdAt: nowIso(),
  };
}

/** 创建对话：写入 AI 引导语作为首条消息。 */
export async function createConversation(
  userId: string,
  input: { title?: unknown } = {},
): Promise<ConversationDTO> {
  const greeting: ConversationMessage = {
    role: 'assistant',
    content: CONVERSATION_GREETING,
    sectionKey: null,
    createdAt: nowIso(),
  };
  const conv = await prisma.customToolConversation.create({
    data: {
      userId,
      title: trimOrUndefined(input.title) ?? null,
      messagesJson: JSON.stringify([greeting]),
      status: 'active',
    },
  });
  return toConversationDTO(conv);
}

/**
 * 追加一条用户消息，并由 mock AI 给出下一条追问（或「可生成」提示）。
 * 第一版按固定维度顺序提问；用户的本条回答对应「上一条追问的维度」。
 */
export async function addConversationMessage(
  userId: string,
  conversationId: string,
  input: { content?: unknown },
): Promise<ConversationDTO> {
  const conv = await getOwnedConversation(userId, conversationId);
  const content = trimOrUndefined(input.content);
  if (!content) throw AppError.badRequest('消息内容不能为空');

  const messages = parseMessages(conv.messagesJson);
  messages.push({ role: 'user', content, createdAt: nowIso() });
  messages.push(nextAssistantMessage(messages));

  // 首条用户消息可作为对话标题（尚未设置时）。
  const title =
    conv.title ?? content.slice(0, 30) + (content.length > 30 ? '…' : '');

  const updated = await prisma.customToolConversation.update({
    where: { id: conv.id },
    data: { messagesJson: JSON.stringify(messages), title },
  });
  return toConversationDTO(updated);
}

/**
 * 从对话消息中提取各维度回答：
 * - 紧跟在某条带 sectionKey 的 assistant 追问之后的用户消息，即该维度的回答（后者覆盖前者）。
 * - 首条用户消息（位于任何维度追问之前）作为一句话描述。
 */
function collectAnswers(messages: ConversationMessage[]): {
  sections: RequirementSections;
  description: string | null;
} {
  const sections: RequirementSections = {};
  let pendingKey: RequirementSectionKey | null = null;
  let description: string | null = null;

  for (const m of messages) {
    if (m.role === 'assistant') {
      pendingKey = (m.sectionKey as RequirementSectionKey | undefined) ?? null;
    } else if (m.role === 'user') {
      if (pendingKey) {
        sections[pendingKey] = m.content;
        pendingKey = null;
      } else if (description === null) {
        description = m.content;
      }
    }
  }
  return { sections, description };
}

/**
 * 据对话生成结构化需求文档，写入 custom_tool_requirements，并把对话标记为已完成。
 * 第一版不强制 9 维度全部回答，缺失维度在文档中标「（待补充）」。
 */
export async function generateRequirement(
  userId: string,
  conversationId: string,
): Promise<CustomToolRequirementDTO> {
  const conv = await getOwnedConversation(userId, conversationId);
  const messages = parseMessages(conv.messagesJson);
  const hasUser = messages.some((m) => m.role === 'user');
  if (!hasUser) {
    throw AppError.badRequest('请先描述需求并完成追问，再生成需求文档');
  }

  const { sections, description } = collectAnswers(messages);
  const markdown = buildRequirementMarkdown(sections, description);
  const title =
    trimOrUndefined(conv.title) ??
    trimOrUndefined(description ?? undefined) ??
    '自建工具需求';

  const created = await prisma.customToolRequirement.create({
    data: {
      userId,
      title: title.slice(0, 80),
      description: description ?? null,
      requirementJson: JSON.stringify({
        markdown,
        sections,
        conversationId: conv.id,
      }),
      status: CustomToolRequirementStatus.GENERATED,
    },
  });

  await prisma.customToolConversation.update({
    where: { id: conv.id },
    data: { status: 'completed', requirementId: created.id },
  });

  return toRequirementDTO(created);
}

/** 列出当前用户自己的需求文档（轻量列表，不含 markdown 正文）。 */
export async function listRequirements(
  userId: string,
): Promise<CustomToolRequirementListItemDTO[]> {
  const reqs = await prisma.customToolRequirement.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
  return reqs.map(toRequirementListItemDTO);
}

/** 获取单条需求文档（含 markdown 与结构化 sections）。 */
export async function getRequirement(
  userId: string,
  id: string,
): Promise<CustomToolRequirementDTO> {
  const req = await getOwnedRequirement(userId, id);
  return toRequirementDTO(req);
}

export interface UpdateRequirementInput {
  title?: unknown;
  description?: unknown;
  markdown?: unknown;
  sections?: unknown;
  status?: unknown;
}

/** 编辑需求文档（标题 / 描述 / markdown 正文 / 结构化维度 / 状态）。 */
export async function updateRequirement(
  userId: string,
  id: string,
  input: UpdateRequirementInput,
): Promise<CustomToolRequirementDTO> {
  const existing = await getOwnedRequirement(userId, id);

  let stored: {
    markdown?: string;
    sections?: RequirementSections;
    conversationId?: string | null;
  } = {};
  if (existing.requirementJson) {
    try {
      stored = JSON.parse(existing.requirementJson);
    } catch {
      stored = {};
    }
  }

  const data: {
    title?: string;
    description?: string | null;
    requirementJson?: string;
    status?: string;
  } = {};

  if (input.title !== undefined) {
    const title = trimOrUndefined(input.title);
    if (!title) throw AppError.badRequest('title 不能为空');
    data.title = title.slice(0, 80);
  }
  if (input.description !== undefined) {
    data.description = trimOrUndefined(input.description) ?? null;
  }
  if (input.status !== undefined) {
    const status = String(input.status);
    if (
      !(Object.values(CustomToolRequirementStatus) as string[]).includes(status)
    ) {
      throw AppError.badRequest('status 取值无效');
    }
    data.status = status;
  }

  let jsonChanged = false;
  if (input.sections !== undefined) {
    if (typeof input.sections !== 'object' || input.sections === null) {
      throw AppError.badRequest('sections 必须为对象');
    }
    const raw = input.sections as Record<string, unknown>;
    const sections: RequirementSections = {};
    for (const k of REQUIREMENT_SECTION_KEYS) {
      const v = raw[k];
      if (typeof v === 'string') sections[k] = v;
    }
    stored.sections = sections;
    jsonChanged = true;
  }
  if (input.markdown !== undefined) {
    const md = trimOrUndefined(input.markdown);
    if (!md) throw AppError.badRequest('markdown 不能为空');
    stored.markdown = md;
    jsonChanged = true;
  } else if (input.sections !== undefined) {
    // 仅改了结构化维度时，按维度重建 markdown（保持一致）。
    stored.markdown = buildRequirementMarkdown(
      stored.sections ?? {},
      data.description ?? existing.description,
    );
  }

  if (jsonChanged) {
    data.requirementJson = JSON.stringify(stored);
  }

  if (Object.keys(data).length === 0) {
    throw AppError.badRequest('请至少提供一个待更新字段');
  }

  const updated = await prisma.customToolRequirement.update({
    where: { id: existing.id },
    data,
  });
  return toRequirementDTO(updated);
}
