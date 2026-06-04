import { request } from '../utils/request';

export interface TodoDTO {
  id: string;
  title: string;
  description: string | null;
  petOwnerName: string | null;
  petName: string | null;
  dueTime: string | null;
  status: string;
  recordingId: string | null;
  generationResultId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTodoInput {
  title?: string;
  description?: string;
  petOwnerName?: string;
  petName?: string;
  dueTime?: string;
  recordingId?: string;
  /** 智能回访结果转待办：来源生成结果 id。 */
  generationResultId?: string;
  /** 来源结果含多条回访建议时，指定转成待办的条目下标。 */
  followUpIndex?: number;
}

export interface UpdateTodoInput {
  title?: string;
  description?: string;
  petOwnerName?: string;
  petName?: string;
  dueTime?: string | null;
  status?: string;
}

/** POST /api/todos */
export function createTodo(input: CreateTodoInput) {
  return request<{ todo: TodoDTO }>({
    url: '/todos',
    method: 'POST',
    data: input,
  });
}

/** GET /api/todos（仅本人；可按 status 过滤）。 */
export function listTodos(status?: string) {
  return request<{ todos: TodoDTO[] }>({
    url: status ? `/todos?status=${encodeURIComponent(status)}` : '/todos',
  });
}

/** PUT /api/todos/:id */
export function updateTodo(id: string, input: UpdateTodoInput) {
  return request<{ todo: TodoDTO }>({
    url: `/todos/${id}`,
    method: 'PUT',
    data: input,
  });
}

/** POST /api/todos/:id/complete */
export function completeTodo(id: string) {
  return request<{ todo: TodoDTO }>({
    url: `/todos/${id}/complete`,
    method: 'POST',
  });
}

/** DELETE /api/todos/:id */
export function deleteTodo(id: string) {
  return request<{ deleted: boolean }>({
    url: `/todos/${id}`,
    method: 'DELETE',
  });
}
