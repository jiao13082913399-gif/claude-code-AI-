import { request } from '../utils/request';

/** 项目占位 DTO（与后端形状一致，后续真实实现沿用）。 */
export interface ProjectDTO {
  id: string;
  name: string;
  description: string | null;
  status: string;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

/** 项目内可关联的条目类型：录音 / 对话 / 文件 / 工具生成物 / 待办 / Memory。 */
export type ProjectItemType =
  | 'recording'
  | 'conversation'
  | 'file'
  | 'tool_output'
  | 'todo'
  | 'memory';

export interface ProjectItemDTO {
  id: string;
  projectId: string;
  type: ProjectItemType;
  refId: string;
  title: string;
  createdAt: string;
}

/** 预留接口统一返回的占位标记。 */
export interface PlaceholderMeta {
  placeholder: true;
  notice: string;
}

/** GET /api/projects */
export function listProjects() {
  return request<{ projects: ProjectDTO[] } & PlaceholderMeta>({
    url: '/projects',
  });
}

/** POST /api/projects */
export function createProject(input: { name?: string; description?: string }) {
  return request<{ project: ProjectDTO | null } & PlaceholderMeta>({
    url: '/projects',
    method: 'POST',
    data: input,
  });
}

/** GET /api/projects/:id */
export function getProject(id: string) {
  return request<{ project: ProjectDTO | null } & PlaceholderMeta>({
    url: `/projects/${id}`,
  });
}

/** PUT /api/projects/:id */
export function updateProject(
  id: string,
  input: { name?: string; description?: string; status?: string },
) {
  return request<{ project: ProjectDTO | null } & PlaceholderMeta>({
    url: `/projects/${id}`,
    method: 'PUT',
    data: input,
  });
}

/** POST /api/projects/:id/items */
export function addProjectItem(
  id: string,
  input: { type?: ProjectItemType; refId?: string; title?: string },
) {
  return request<{ item: ProjectItemDTO | null } & PlaceholderMeta>({
    url: `/projects/${id}/items`,
    method: 'POST',
    data: input,
  });
}

/** GET /api/projects/:id/items */
export function listProjectItems(id: string) {
  return request<{ items: ProjectItemDTO[] } & PlaceholderMeta>({
    url: `/projects/${id}/items`,
  });
}
