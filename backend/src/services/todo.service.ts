// 智能回访待办服务 (T10)
//
// 智能回访（smart_followup）结果「一键转成待办」+ 待办的查看/编辑/完成/删除。
// 复用既有约定：统一错误（AppError）、authGuard（以 userId 归属过滤，他人一律 404）、
// prisma 单例、T01 现有 todos schema（未新增迁移）。
// 删除走硬删（todos 无 deletedAt 字段）并写 audit_logs（与 T05 软删审计同策略）。

import { prisma } from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { TodoStatus } from '../constants/enums';
import { toTodoDTO, type TodoDTO } from '../types/todo';
import {
  writeAuditLog,
  AuditAction,
  AuditTargetType,
  type AuditContext,
} from './audit.service';

/** 取归属当前用户的待办，否则 404。 */
async function getOwnedTodo(userId: string, id: string) {
  const t = await prisma.todo.findFirst({ where: { id, userId } });
  if (!t) throw AppError.notFound('待办不存在');
  return t;
}

/** 解析客户端传入的 dueTime（ISO 字符串或时间戳），非法则报错；空值返回 null。 */
function parseDueTime(value: unknown): Date | null {
  if (value === undefined || value === null || value === '') return null;
  const d =
    typeof value === 'number' ? new Date(value) : new Date(String(value));
  if (Number.isNaN(d.getTime())) {
    throw AppError.badRequest('dueTime 格式无效，请传 ISO 时间字符串或时间戳');
  }
  return d;
}

/** 判断字段值是否为「未识别/占位」，用于跳过宠主/宠物姓名自动填充。 */
function isUnsetName(v: unknown): boolean {
  if (typeof v !== 'string') return true;
  const t = v.trim();
  if (!t) return true;
  if (t.startsWith('（') || t.startsWith('(')) return true;
  return /待补充|待确认|未提及|未知|不详/.test(t);
}

function trimOrUndefined(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t ? t : undefined;
}

/** 从智能回访结果的某个 followUp 条目派生待办的标题/描述。 */
function deriveFromFollowUp(
  item: Record<string, unknown>,
): { title?: string; description?: string; petName?: string } {
  const stage = trimOrUndefined(item.followUpStage);
  const reason = trimOrUndefined(item.reason);
  const title = stage ? `回访 · ${stage}` : reason ? `回访 · ${reason}` : undefined;
  const descParts: string[] = [];
  if (reason) descParts.push(`回访目的：${reason}`);
  if (trimOrUndefined(item.suggestedTime))
    descParts.push(`建议时间：${(item.suggestedTime as string).trim()}`);
  if (trimOrUndefined(item.script))
    descParts.push(`参考话术：${(item.script as string).trim()}`);
  if (trimOrUndefined(item.notes))
    descParts.push(`备注：${(item.notes as string).trim()}`);
  return {
    title,
    description: descParts.length ? descParts.join('\n') : undefined,
    petName: isUnsetName(item.petName) ? undefined : (item.petName as string).trim(),
  };
}

export interface CreateTodoInput {
  title?: unknown;
  description?: unknown;
  petOwnerName?: unknown;
  petName?: unknown;
  dueTime?: unknown;
  recordingId?: unknown;
  /** 来源生成结果（智能回访结果）id；提供时自动关联录音并按结果补全默认字段。 */
  generationResultId?: unknown;
  /** 当来源结果含多条 followUps 时，指定转成待办的条目下标（默认 0）。 */
  followUpIndex?: unknown;
}

/**
 * 创建待办。两种来源：
 *  1) 手动新建：直接提供 title 等字段。
 *  2) 智能回访转待办：提供 generationResultId（+可选 followUpIndex）→ 校验归属后，
 *     自动关联 recordingId、从录音补全宠主/宠物姓名、从 followUp 条目派生 title/description。
 * 客户端显式提供的字段优先于自动派生值。
 */
export async function createTodo(
  userId: string,
  input: CreateTodoInput,
): Promise<TodoDTO> {
  // 自动派生的默认值（来自来源生成结果 / 录音）。
  let derivedTitle: string | undefined;
  let derivedDescription: string | undefined;
  let derivedPetOwnerName: string | undefined;
  let derivedPetName: string | undefined;
  let linkedRecordingId: string | null = null;
  let generationResultId: string | null = null;

  if (input.generationResultId !== undefined && input.generationResultId !== null) {
    if (typeof input.generationResultId !== 'string') {
      throw AppError.badRequest('generationResultId 必须为字符串');
    }
    const result = await prisma.generationResult.findFirst({
      where: { id: input.generationResultId, userId, deletedAt: null },
    });
    if (!result) throw AppError.notFound('来源生成结果不存在');
    generationResultId = result.id;
    linkedRecordingId = result.recordingId;

    // 从录音补全宠主/宠物姓名。
    const recording = await prisma.recording.findFirst({
      where: { id: result.recordingId, userId, deletedAt: null },
    });
    if (recording) {
      derivedPetOwnerName = recording.petOwnerName ?? undefined;
      derivedPetName = recording.petName ?? undefined;
    }

    // 从智能回访结果内容派生标题/描述。
    if (result.contentJson) {
      try {
        const content = JSON.parse(result.contentJson) as Record<string, unknown>;
        const followUps = Array.isArray(content.followUps) ? content.followUps : [];
        const idx =
          typeof input.followUpIndex === 'number' ? input.followUpIndex : 0;
        const item = followUps[idx];
        if (item && typeof item === 'object') {
          const d = deriveFromFollowUp(item as Record<string, unknown>);
          derivedTitle = d.title;
          derivedDescription = d.description;
          if (d.petName) derivedPetName = d.petName;
        }
      } catch {
        // 内容解析失败时忽略派生，回退到客户端字段。
      }
    }
    if (!derivedTitle) {
      derivedTitle = result.title ? `回访 · ${result.title}` : '智能回访待办';
    }
    if (!derivedDescription) {
      derivedDescription = result.contentText ?? undefined;
    }
  }

  // 客户端 recordingId（仅在未由来源结果关联时生效），需校验归属。
  if (
    !linkedRecordingId &&
    input.recordingId !== undefined &&
    input.recordingId !== null
  ) {
    if (typeof input.recordingId !== 'string') {
      throw AppError.badRequest('recordingId 必须为字符串');
    }
    const recording = await prisma.recording.findFirst({
      where: { id: input.recordingId, userId, deletedAt: null },
    });
    if (!recording) throw AppError.notFound('关联录音不存在');
    linkedRecordingId = recording.id;
  }

  // 客户端字段优先于派生值。
  const title = trimOrUndefined(input.title) ?? derivedTitle;
  if (!title) {
    throw AppError.badRequest('title 必填');
  }
  const description = trimOrUndefined(input.description) ?? derivedDescription ?? null;
  const petOwnerName =
    trimOrUndefined(input.petOwnerName) ?? derivedPetOwnerName ?? null;
  const petName = trimOrUndefined(input.petName) ?? derivedPetName ?? null;
  const dueTime = parseDueTime(input.dueTime);

  const todo = await prisma.todo.create({
    data: {
      userId,
      recordingId: linkedRecordingId,
      generationResultId,
      title,
      description,
      petOwnerName,
      petName,
      dueTime,
      status: TodoStatus.PENDING,
    },
  });
  return toTodoDTO(todo);
}

export interface ListTodosFilter {
  status?: string;
}

/** 列出当前用户自己的待办（仅本人）。可按 status 过滤；待处理在前、其次按 dueTime/创建时间。 */
export async function listTodos(
  userId: string,
  filter: ListTodosFilter = {},
): Promise<TodoDTO[]> {
  const where: { userId: string; status?: string } = { userId };
  if (filter.status) {
    if (!(Object.values(TodoStatus) as string[]).includes(filter.status)) {
      throw AppError.badRequest('status 取值无效');
    }
    where.status = filter.status;
  }
  const todos = await prisma.todo.findMany({
    where,
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });
  return todos.map(toTodoDTO);
}

export interface UpdateTodoInput {
  title?: unknown;
  description?: unknown;
  petOwnerName?: unknown;
  petName?: unknown;
  dueTime?: unknown;
  status?: unknown;
}

/** 编辑待办（title / description / 宠主宠物 / dueTime / status）。 */
export async function updateTodo(
  userId: string,
  id: string,
  input: UpdateTodoInput,
): Promise<TodoDTO> {
  const existing = await getOwnedTodo(userId, id);

  const data: {
    title?: string;
    description?: string | null;
    petOwnerName?: string | null;
    petName?: string | null;
    dueTime?: Date | null;
    status?: string;
  } = {};

  if (input.title !== undefined) {
    const title = trimOrUndefined(input.title);
    if (!title) throw AppError.badRequest('title 不能为空');
    data.title = title;
  }
  if (input.description !== undefined) {
    data.description = trimOrUndefined(input.description) ?? null;
  }
  if (input.petOwnerName !== undefined) {
    data.petOwnerName = trimOrUndefined(input.petOwnerName) ?? null;
  }
  if (input.petName !== undefined) {
    data.petName = trimOrUndefined(input.petName) ?? null;
  }
  if (input.dueTime !== undefined) {
    data.dueTime = parseDueTime(input.dueTime);
  }
  if (input.status !== undefined) {
    const status = String(input.status);
    if (!(Object.values(TodoStatus) as string[]).includes(status)) {
      throw AppError.badRequest('status 取值无效');
    }
    data.status = status;
  }

  if (Object.keys(data).length === 0) {
    throw AppError.badRequest('请至少提供一个待更新字段');
  }

  const updated = await prisma.todo.update({
    where: { id: existing.id },
    data,
  });
  return toTodoDTO(updated);
}

/** 勾选完成：status=completed。 */
export async function completeTodo(
  userId: string,
  id: string,
): Promise<TodoDTO> {
  const existing = await getOwnedTodo(userId, id);
  const updated = await prisma.todo.update({
    where: { id: existing.id },
    data: { status: TodoStatus.COMPLETED },
  });
  return toTodoDTO(updated);
}

/** 删除待办（硬删）并写 audit_logs。 */
export async function deleteTodo(
  userId: string,
  id: string,
  ctx?: AuditContext,
): Promise<void> {
  const existing = await getOwnedTodo(userId, id);
  await prisma.todo.delete({ where: { id: existing.id } });
  await writeAuditLog({
    userId,
    action: AuditAction.DELETE,
    targetType: AuditTargetType.TODO,
    targetId: existing.id,
    before: existing,
    after: null,
    ctx,
  });
}
