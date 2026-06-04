import type { Request } from 'express';
import { prisma } from '../lib/prisma';

/**
 * 审计日志服务 (T05)
 *
 * 敏感写操作（删除 / 恢复等）落 audit_logs，便于回溯。
 * before/after 以序列化 JSON 字符串存（SQLite 限制，与其他 JSON 字段一致）。
 * 写审计失败仅告警不阻断主流程（与 aiCallLogger 同策略）。
 */

export const AuditAction = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  RESTORE: 'restore',
} as const;
export type AuditAction = (typeof AuditAction)[keyof typeof AuditAction];

export const AuditTargetType = {
  RECORDING: 'recording',
  GENERATION_RESULT: 'generation_result',
  MEMORY: 'memory',
  TODO: 'todo',
} as const;
export type AuditTargetType =
  (typeof AuditTargetType)[keyof typeof AuditTargetType];

export interface AuditContext {
  ip?: string;
  userAgent?: string;
}

/** 从 Express 请求提取审计上下文（IP / UA），供路由层透传。 */
export function auditContextFromReq(req: Request): AuditContext {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent') ?? undefined,
  };
}

function serialize(data: unknown): string | null {
  if (data === undefined || data === null) return null;
  try {
    return JSON.stringify(data);
  } catch {
    return null;
  }
}

function deserialize(s: string | null): unknown {
  if (s === null) return null;
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}

export interface AuditLogDTO {
  id: string;
  userId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  beforeData: unknown;
  afterData: unknown;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface ListAuditLogsFilter {
  targetType?: string;
  targetId?: string;
  action?: string;
  limit?: number;
}

/**
 * 查询审计日志（按创建时间倒序）。供 GET /api/audit-logs 使用。
 * 仅管理员或开发环境可调用（访问控制在路由层）；before/after 反序列化回对象。
 */
export async function listAuditLogs(
  filter: ListAuditLogsFilter = {},
): Promise<AuditLogDTO[]> {
  const limit = Math.min(Math.max(filter.limit ?? 100, 1), 500);
  const rows = await prisma.auditLog.findMany({
    where: {
      ...(filter.targetType ? { targetType: filter.targetType } : {}),
      ...(filter.targetId ? { targetId: filter.targetId } : {}),
      ...(filter.action ? { action: filter.action } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    action: r.action,
    targetType: r.targetType,
    targetId: r.targetId,
    beforeData: deserialize(r.beforeData),
    afterData: deserialize(r.afterData),
    ip: r.ip,
    userAgent: r.userAgent,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function writeAuditLog(input: {
  userId?: string | null;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId?: string | null;
  before?: unknown;
  after?: unknown;
  ctx?: AuditContext;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.userId ?? null,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
        beforeData: serialize(input.before),
        afterData: serialize(input.after),
        ip: input.ctx?.ip ?? null,
        userAgent: input.ctx?.userAgent ?? null,
      },
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[audit] 写审计日志失败（不阻断主流程）:', err);
  }
}
