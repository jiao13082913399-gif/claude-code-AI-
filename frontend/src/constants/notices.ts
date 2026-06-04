// 安全 / 合规提示统一文案 (T20)
//
// 所有 AI 结果、医疗强提示、录音同意、隐私授权的文案集中于此，避免各处硬编码漂移。
// 修改提示文案只需改这里；新增展示位置直接引用常量。

/** 通用提示：所有 AI 生成结果展示处必须出现。 */
export const AI_GENERIC_NOTICE = 'AI 生成内容仅供辅助，需人工确认。';

/** 强提示：病历 / 医疗风险 / 用药等涉及医疗判断的结果必须额外出现。 */
export const MEDICAL_STRONG_NOTICE =
  '该内容涉及医疗判断，请由具备资质的兽医或负责人确认后使用。';

/** 录音前同意提示：开始录音 / 上传前必须出现。 */
export const RECORDING_CONSENT_NOTICE =
  '请确认已获得沟通对象同意录音，并遵守所在门店及当地隐私要求。';

/** 客户画像门店内部导出提示（敏感信息不外传）。 */
export const STORE_INTERNAL_EXPORT_NOTICE =
  'AI 生成内容仅供辅助，需人工确认；本画像供门店内部参考，请勿外传。';

/** 需要展示「医疗强提示」的结果类型（病历 / 医疗风险防控；二者均含用药相关判断）。 */
export const MEDICAL_RESULT_TYPES = [
  'medical_record',
  'medical_risk_control',
] as const;

export function isMedicalResultType(t: string): boolean {
  return (MEDICAL_RESULT_TYPES as readonly string[]).includes(t);
}
