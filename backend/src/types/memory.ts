import type { Memory, MemoryUpdateSuggestion } from '@prisma/client';

/**
 * Memory 模块类型与 Markdown 模板工具 (T04)
 */

/** Memory 初始化字段（前端初始化表单） */
export interface MemoryInitInput {
  /** 城市 */
  city?: string;
  /** 门店 */
  store?: string;
  /** 岗位 */
  position?: string;
  /** 个人背景 */
  background?: string;
  /** 工作场景 */
  workScenarios?: string;
  /** 常见任务 */
  commonTasks?: string;
  /** 个人偏好 */
  preferences?: string;
}

/** 对外返回的 Memory DTO */
export interface MemoryDTO {
  id: string;
  userId: string | null;
  scope: string;
  title: string | null;
  content: string;
  source: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** 对外返回的建议 DTO */
export interface MemorySuggestionDTO {
  id: string;
  memoryId: string | null;
  userId: string;
  recordingId: string | null;
  suggestedContent: string;
  reason: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Markdown 模板必须包含的章节标题（顺序固定） */
export const MEMORY_SECTIONS = {
  ROOT: '# 个人 Memory',
  BASIC: '## 基础信息',
  BACKGROUND: '## 工作背景',
  TASKS: '## 常见任务',
  PREFERENCES: '## 沟通偏好',
  LONG_TERM: '## 长期有效信息',
} as const;

const EMPTY_PLACEHOLDER = '（未填写）';
const LONG_TERM_PLACEHOLDER = '（暂无，AI 将在识别到长期有效信息后建议补充）';

function orPlaceholder(value?: string): string {
  const v = (value ?? '').trim();
  return v.length > 0 ? v : EMPTY_PLACEHOLDER;
}

/**
 * 由初始化字段生成 Memory Markdown。
 * 必含章节：# 个人 Memory / ## 基础信息 / ## 工作背景 / ## 常见任务 / ## 沟通偏好 / ## 长期有效信息
 */
export function buildMemoryMarkdown(input: MemoryInitInput): string {
  const lines: string[] = [];
  lines.push(MEMORY_SECTIONS.ROOT);
  lines.push('');
  lines.push(MEMORY_SECTIONS.BASIC);
  lines.push(`- 城市：${orPlaceholder(input.city)}`);
  lines.push(`- 门店：${orPlaceholder(input.store)}`);
  lines.push(`- 岗位：${orPlaceholder(input.position)}`);
  lines.push('');
  lines.push(MEMORY_SECTIONS.BACKGROUND);
  lines.push(`- 个人背景：${orPlaceholder(input.background)}`);
  lines.push(`- 工作场景：${orPlaceholder(input.workScenarios)}`);
  lines.push('');
  lines.push(MEMORY_SECTIONS.TASKS);
  lines.push(orPlaceholder(input.commonTasks));
  lines.push('');
  lines.push(MEMORY_SECTIONS.PREFERENCES);
  lines.push(orPlaceholder(input.preferences));
  lines.push('');
  lines.push(MEMORY_SECTIONS.LONG_TERM);
  lines.push(LONG_TERM_PLACEHOLDER);
  lines.push('');
  return lines.join('\n');
}

/**
 * 将一条长期有效信息追加到 Markdown 的「长期有效信息」章节。
 * - 若该章节存在占位说明则先移除；
 * - 以无序列表项 `- xxx` 形式追加；
 * - 章节缺失时在文末补建。
 */
export function appendLongTermInfo(contentMd: string, addition: string): string {
  const text = (addition ?? '').trim();
  if (!text) return contentMd;
  const bullet = `- ${text}`;
  const lines = contentMd.split('\n');
  const headingIdx = lines.findIndex((l) => l.trim() === MEMORY_SECTIONS.LONG_TERM);

  if (headingIdx === -1) {
    // 章节缺失，文末补建
    const tail = [MEMORY_SECTIONS.LONG_TERM, bullet, ''];
    return [...lines, '', ...tail].join('\n');
  }

  // 找到下一个二级/一级标题作为章节结束边界
  let endIdx = lines.length;
  for (let i = headingIdx + 1; i < lines.length; i++) {
    if (/^#{1,2}\s/.test(lines[i])) {
      endIdx = i;
      break;
    }
  }

  // 章节体（去掉占位说明与空行）
  const body = lines
    .slice(headingIdx + 1, endIdx)
    .filter((l) => l.trim().length > 0 && !l.trim().startsWith('（暂无'));
  body.push(bullet);

  const rebuilt = [
    ...lines.slice(0, headingIdx + 1),
    ...body,
    '',
    ...lines.slice(endIdx),
  ];
  return rebuilt.join('\n').replace(/\n{3,}/g, '\n\n');
}

export function toMemoryDTO(memory: Memory): MemoryDTO {
  return {
    id: memory.id,
    userId: memory.userId,
    scope: memory.scope,
    title: memory.title,
    content: memory.content,
    source: memory.source,
    createdAt: memory.createdAt,
    updatedAt: memory.updatedAt,
  };
}

export function toSuggestionDTO(s: MemoryUpdateSuggestion): MemorySuggestionDTO {
  return {
    id: s.id,
    memoryId: s.memoryId,
    userId: s.userId,
    recordingId: s.recordingId,
    suggestedContent: s.suggestedContent,
    reason: s.reason,
    status: s.status,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}
