import { request } from '../utils/request';

export interface MemoryDTO {
  id: string;
  userId: string | null;
  scope: string;
  title: string | null;
  content: string;
  source: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MemorySuggestionDTO {
  id: string;
  memoryId: string | null;
  userId: string;
  recordingId: string | null;
  suggestedContent: string;
  reason: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryInitInput {
  city?: string;
  store?: string;
  position?: string;
  background?: string;
  workScenarios?: string;
  commonTasks?: string;
  preferences?: string;
}

export interface GetMemoryResult {
  memory: MemoryDTO | null;
  pendingSuggestions: MemorySuggestionDTO[];
}

/** GET /api/memory */
export function getMemory() {
  return request<GetMemoryResult>({ url: '/memory' });
}

/** POST /api/memory/init */
export function initMemory(input: MemoryInitInput) {
  return request<{ memory: MemoryDTO }>({
    url: '/memory/init',
    method: 'POST',
    data: input,
  });
}

/** PUT /api/memory */
export function updateMemory(content: string) {
  return request<{ memory: MemoryDTO }>({
    url: '/memory',
    method: 'PUT',
    data: { content },
  });
}

/** POST /api/memory/suggestions/:id/accept */
export function acceptSuggestion(id: string) {
  return request<{ memory: MemoryDTO; suggestion: MemorySuggestionDTO }>({
    url: `/memory/suggestions/${id}/accept`,
    method: 'POST',
  });
}

/** POST /api/memory/suggestions/:id/reject */
export function rejectSuggestion(id: string) {
  return request<{ suggestion: MemorySuggestionDTO }>({
    url: `/memory/suggestions/${id}/reject`,
    method: 'POST',
  });
}
