import type {
  CustomToolConversation,
  CustomToolRequirement,
} from '@prisma/client';

/**
 * 自建工具：需求澄清对话 + 结构化需求文档类型与 DTO (T17)
 *
 * 流程：用户描述想要的工具 → AI 逐步追问（覆盖 9 个需求维度）→ 用户逐步补充 →
 * AI 生成结构化需求文档（Markdown）→ 用户保存 / 查看 / 编辑。
 * 第一版 AI 追问为 mock（按固定维度顺序提问），未接真实 LLM。
 */

/** 需求文档的 9 个固定维度，顺序即 Markdown 章节顺序，也是 AI 追问顺序。 */
export const REQUIREMENT_SECTIONS = [
  {
    key: 'role',
    title: '使用者角色',
    question: '这个工具主要给谁用？请描述使用者的角色（如前台 / 兽医 / 院长 / 宠主）。',
  },
  {
    key: 'problem',
    title: '想解决的问题',
    question: '你最想用它解决什么问题或痛点？',
  },
  {
    key: 'scenario',
    title: '使用场景',
    question: '通常会在什么场景、什么时候用到它？',
  },
  {
    key: 'currentFlow',
    title: '当前流程',
    question: '现在没有这个工具时，这件事你是怎么做的？',
  },
  {
    key: 'expectedInput',
    title: '期望输入',
    question: '你希望向工具提供哪些信息作为输入？',
  },
  {
    key: 'expectedOutput',
    title: '期望输出',
    question: '你希望工具给出什么样的结果或输出？',
  },
  {
    key: 'frequency',
    title: '触发频率',
    question: '大概多久会用一次？（如每天 / 每周 / 偶尔）',
  },
  {
    key: 'dataNeeded',
    title: '需要调用的数据或资料',
    question: '它需要用到哪些已有的数据或资料？（如病历、话术库、客户信息）',
  },
  {
    key: 'acceptance',
    title: '验收标准',
    question: '满足什么条件你会觉得这个工具好用、可以验收？',
  },
] as const;

export type RequirementSectionKey =
  (typeof REQUIREMENT_SECTIONS)[number]['key'];

export const REQUIREMENT_SECTION_KEYS: RequirementSectionKey[] =
  REQUIREMENT_SECTIONS.map((s) => s.key);

/** 对话首条引导语（创建对话时由 AI 发出）。 */
export const CONVERSATION_GREETING =
  '你好，我可以帮你把想要的工具整理成一份需求文档。先用一句话描述一下：你想要一个什么样的工具，大概帮你做什么？';

/** 信息收集完毕后的引导语。 */
export const CONVERSATION_READY_HINT =
  '信息已经收集得差不多了，你可以点击「生成需求文档」，我会整理成结构化的需求文档；如还有补充也可以继续告诉我。';

export type ConversationRole = 'user' | 'assistant';

/** 单条对话消息（assistant 的追问会带上其所问的维度 sectionKey）。 */
export interface ConversationMessage {
  role: ConversationRole;
  content: string;
  sectionKey?: RequirementSectionKey | null;
  createdAt: string;
}

export interface ConversationDTO {
  id: string;
  title: string | null;
  status: string;
  messages: ConversationMessage[];
  requirementId: string | null;
  /** 9 个维度是否都已追问并回答，可以生成需求文档。 */
  readyToGenerate: boolean;
  createdAt: string;
  updatedAt: string;
}

/** 已采集维度数：assistant 消息中带 sectionKey 的条数（即已追问的维度数）。 */
function askedSectionCount(messages: ConversationMessage[]): number {
  return messages.filter((m) => m.role === 'assistant' && m.sectionKey).length;
}

export function toConversationDTO(
  conv: CustomToolConversation,
): ConversationDTO {
  const messages = parseMessages(conv.messagesJson);
  return {
    id: conv.id,
    title: conv.title,
    status: conv.status,
    messages,
    requirementId: conv.requirementId,
    readyToGenerate: askedSectionCount(messages) >= REQUIREMENT_SECTIONS.length,
    createdAt: conv.createdAt.toISOString(),
    updatedAt: conv.updatedAt.toISOString(),
  };
}

export function parseMessages(json: string | null): ConversationMessage[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) ? (arr as ConversationMessage[]) : [];
  } catch {
    return [];
  }
}

/** 结构化需求（9 维度回答）。 */
export type RequirementSections = Partial<
  Record<RequirementSectionKey, string>
>;

export interface CustomToolRequirementDTO {
  id: string;
  title: string;
  description: string | null;
  status: string;
  markdown: string | null;
  sections: RequirementSections | null;
  conversationId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** 列表项（不含 markdown 正文，更轻量）。 */
export interface CustomToolRequirementListItemDTO {
  id: string;
  title: string;
  description: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredRequirement {
  markdown?: string;
  sections?: RequirementSections;
  conversationId?: string | null;
}

export function toRequirementDTO(
  req: CustomToolRequirement,
): CustomToolRequirementDTO {
  let stored: StoredRequirement = {};
  if (req.requirementJson) {
    try {
      stored = JSON.parse(req.requirementJson) as StoredRequirement;
    } catch {
      stored = {};
    }
  }
  return {
    id: req.id,
    title: req.title,
    description: req.description,
    status: req.status,
    markdown: stored.markdown ?? null,
    sections: stored.sections ?? null,
    conversationId: stored.conversationId ?? null,
    createdAt: req.createdAt.toISOString(),
    updatedAt: req.updatedAt.toISOString(),
  };
}

export function toRequirementListItemDTO(
  req: CustomToolRequirement,
): CustomToolRequirementListItemDTO {
  return {
    id: req.id,
    title: req.title,
    description: req.description,
    status: req.status,
    createdAt: req.createdAt.toISOString(),
    updatedAt: req.updatedAt.toISOString(),
  };
}

/** 把结构化维度回答渲染为需求文档 Markdown（含 9 个固定二级标题）。 */
export function buildRequirementMarkdown(
  sections: RequirementSections,
  description?: string | null,
): string {
  const get = (k: RequirementSectionKey): string => {
    const v = sections[k];
    return v && v.trim() ? v.trim() : '（待补充）';
  };
  const lines: string[] = ['# 工具需求文档', ''];
  lines.push('> 本文档由 AI 辅助整理，仅供参考，请人工确认后再用于开发。', '');
  if (description && description.trim()) {
    lines.push(`**一句话描述**：${description.trim()}`, '');
  }
  for (const sec of REQUIREMENT_SECTIONS) {
    lines.push(`## ${sec.title}`, get(sec.key), '');
  }
  return lines.join('\n');
}
