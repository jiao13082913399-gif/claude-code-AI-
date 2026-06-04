// 资源库 (T18) — 数据结构预留。
//
// 本卡仅保留 resources 数据结构，不接入真实业务功能与后端接口。
// 未来资源库用于存放工具生成内容（文案 / 图片 / 报告 / 工具生成物 / 技能包输出结果）。

/** 资源类型（预留）。 */
export type ResourceType =
  | 'copywriting'
  | 'image'
  | 'report'
  | 'tool_output'
  | 'skill_output';

/** 资源占位 DTO（后续真实实现沿用此形状）。 */
export interface ResourceDTO {
  id: string;
  type: ResourceType;
  title: string;
  /** 来源工具 / 技能 id（预留）。 */
  sourceId: string | null;
  createdAt: string;
}

/** 未来资源类型展示项（资源库占位页用）。 */
export const FUTURE_RESOURCE_TYPES: { type: ResourceType; label: string; desc: string }[] = [
  { type: 'copywriting', label: '文案', desc: '沟通话术、回访短信、营销文案等文本产出' },
  { type: 'image', label: '图片', desc: '宣传图、科普长图、导出图片等视觉产出' },
  { type: 'report', label: '报告', desc: '病历、客户画像、分析报告等结构化文档' },
  { type: 'tool_output', label: '工具生成物', desc: '各类工具一键生成的结果文件' },
  { type: 'skill_output', label: '技能包输出结果', desc: '技能包 / 自建工具运行后的输出' },
];
