// 项目空间服务 (T18) — 占位实现。
//
// 本卡为占位模块，6 个接口仅预留契约：GET 返回空列表 + 占位提示，写接口返回占位确认，
// 均不做真实持久化。沿用既有约定：authGuard（service 接收 userId 备用）、统一占位提示。
// 后续任务卡接入真实实现时，替换本文件内部逻辑即可，路由与返回形状不变。

import {
  PROJECT_PLACEHOLDER_NOTICE,
  type ProjectDTO,
  type ProjectItemDTO,
  type ProjectPlaceholderPayload,
} from '../types/project';

function placeholder(): ProjectPlaceholderPayload {
  return { placeholder: true, notice: PROJECT_PLACEHOLDER_NOTICE };
}

/** GET /api/projects — 项目列表（占位：空列表）。 */
export function listProjects(
  _userId: string,
): { projects: ProjectDTO[] } & ProjectPlaceholderPayload {
  return { projects: [], ...placeholder() };
}

/** POST /api/projects — 新建项目（占位：不持久化）。 */
export function createProject(
  _userId: string,
  _body: Record<string, unknown>,
): { project: ProjectDTO | null } & ProjectPlaceholderPayload {
  return { project: null, ...placeholder() };
}

/** GET /api/projects/:id — 项目详情（占位）。 */
export function getProject(
  _userId: string,
  _id: string,
): { project: ProjectDTO | null } & ProjectPlaceholderPayload {
  return { project: null, ...placeholder() };
}

/** PUT /api/projects/:id — 更新项目（占位：不持久化）。 */
export function updateProject(
  _userId: string,
  _id: string,
  _body: Record<string, unknown>,
): { project: ProjectDTO | null } & ProjectPlaceholderPayload {
  return { project: null, ...placeholder() };
}

/** POST /api/projects/:id/items — 关联条目（占位：不持久化）。 */
export function addProjectItem(
  _userId: string,
  _id: string,
  _body: Record<string, unknown>,
): { item: ProjectItemDTO | null } & ProjectPlaceholderPayload {
  return { item: null, ...placeholder() };
}

/** GET /api/projects/:id/items — 项目条目列表（占位：空列表）。 */
export function listProjectItems(
  _userId: string,
  _id: string,
): { items: ProjectItemDTO[] } & ProjectPlaceholderPayload {
  return { items: [], ...placeholder() };
}
