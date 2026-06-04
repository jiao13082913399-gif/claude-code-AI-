// 项目空间 (T18) — 占位模块的接口契约预留。
//
// 本卡仅预留项目空间的接口结构与 DTO，不做真实持久化与业务功能。
// 后续任务卡接入真实实现时，只需替换 service 内部逻辑，路由与 DTO 形状保持不变。

/** 项目占位 DTO（后续真实实现沿用此形状）。 */
export interface ProjectDTO {
  id: string;
  name: string;
  description: string | null;
  status: string;
  /** 项目内已关联的条目数（占位阶段恒为 0）。 */
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * 项目内可关联的条目类型（预留）：
 * 录音 / 对话 / 文件 / 工具生成物 / 待办 / Memory。
 */
export type ProjectItemType =
  | 'recording'
  | 'conversation'
  | 'file'
  | 'tool_output'
  | 'todo'
  | 'memory';

/** 项目条目占位 DTO。 */
export interface ProjectItemDTO {
  id: string;
  projectId: string;
  type: ProjectItemType;
  /** 关联资源 id（录音 / 对话 / 待办等）。 */
  refId: string;
  title: string;
  createdAt: string;
}

/** 占位提示文案，所有预留接口统一返回，前端据此明确标注占位状态。 */
export const PROJECT_PLACEHOLDER_NOTICE =
  '项目空间为占位模块，接口已预留，功能即将上线。未来可关联录音、对话、文件、工具生成物、待办与 Memory。';

/** 预留接口统一返回结构。 */
export interface ProjectPlaceholderPayload {
  placeholder: true;
  notice: string;
}
