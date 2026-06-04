import { request } from '../utils/request';

/** 单条澄清对话消息。 */
export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
  sectionKey?: string | null;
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

export type RequirementSections = Record<string, string>;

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

export interface CustomToolRequirementListItemDTO {
  id: string;
  title: string;
  description: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

/** POST /api/custom-tools/conversations */
export function createConversation(title?: string) {
  return request<{ conversation: ConversationDTO }>({
    url: '/custom-tools/conversations',
    method: 'POST',
    data: title ? { title } : {},
  });
}

/** POST /api/custom-tools/conversations/:id/message */
export function sendConversationMessage(id: string, content: string) {
  return request<{ conversation: ConversationDTO }>({
    url: `/custom-tools/conversations/${id}/message`,
    method: 'POST',
    data: { content },
  });
}

/** POST /api/custom-tools/conversations/:id/generate-requirement */
export function generateRequirement(id: string) {
  return request<{ requirement: CustomToolRequirementDTO }>({
    url: `/custom-tools/conversations/${id}/generate-requirement`,
    method: 'POST',
  });
}

/** GET /api/custom-tools/requirements */
export function listRequirements() {
  return request<{ requirements: CustomToolRequirementListItemDTO[] }>({
    url: '/custom-tools/requirements',
  });
}

/** GET /api/custom-tools/requirements/:id */
export function getRequirement(id: string) {
  return request<{ requirement: CustomToolRequirementDTO }>({
    url: `/custom-tools/requirements/${id}`,
  });
}

export interface UpdateRequirementInput {
  title?: string;
  description?: string;
  markdown?: string;
  sections?: RequirementSections;
  status?: string;
}

/** PUT /api/custom-tools/requirements/:id */
export function updateRequirement(id: string, input: UpdateRequirementInput) {
  return request<{ requirement: CustomToolRequirementDTO }>({
    url: `/custom-tools/requirements/${id}`,
    method: 'PUT',
    data: input,
  });
}
