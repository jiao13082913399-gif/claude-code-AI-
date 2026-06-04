import type { Todo } from '@prisma/client';

/**
 * 智能回访待办类型与 DTO (T10)
 *
 * 待办来源：① 智能回访（smart_followup）结果「一键转成待办」；② 手动新建。
 * 字段对应 todos 表：title / description / pet_owner_name / pet_name / due_time /
 * recording_id / generation_result_id / status。
 * 第一版不做定时推送，仅保留 due_time 字段与结构。
 */

/** 待办 DTO（对外返回；due_time / 时间统一 ISO 字符串）。 */
export interface TodoDTO {
  id: string;
  title: string;
  description: string | null;
  petOwnerName: string | null;
  petName: string | null;
  /** 计划处理时间（未设置为 null）；第一版仅存储，不触发推送。 */
  dueTime: string | null;
  status: string;
  /** 关联录音（来源回访结果所属录音）；无则 null。 */
  recordingId: string | null;
  /** 关联的生成结果（智能回访结果）；无则 null。 */
  generationResultId: string | null;
  createdAt: string;
  updatedAt: string;
}

export function toTodoDTO(t: Todo): TodoDTO {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    petOwnerName: t.petOwnerName,
    petName: t.petName,
    dueTime: t.dueTime ? t.dueTime.toISOString() : null,
    status: t.status,
    recordingId: t.recordingId,
    generationResultId: t.generationResultId,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}
