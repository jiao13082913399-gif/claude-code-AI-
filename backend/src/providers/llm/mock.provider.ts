import type { LLMInput, LLMOutput, LLMProvider } from '../types';
import { GenerationResultType, LLMProviderType } from '../../constants/enums';
import { env } from '../../config/env';

// Mock 大模型 provider：不调用真实 LLM，按 generationType 返回结构化示例数据，
// 供前端联调使用。所有类型都返回非空 contentText 与结构化 contentJson。

const DISCLAIMER = 'AI 生成内容仅供辅助，需人工确认。';
const MEDICAL_DISCLAIMER =
  'AI 生成内容仅供辅助，涉及医疗/用药信息务必由执业兽医人工核对后使用。';

interface MockResult {
  contentJson: unknown;
  contentText: string;
}

function buildMock(type: GenerationResultType): MockResult {
  switch (type) {
    case GenerationResultType.SUMMARY:
      return {
        contentJson: {
          chiefComplaint: '腹泻 3 天，精神食欲下降，呕吐 1 次',
          assessment: '疑似换粮引起的肠胃应激',
          plan: '益生菌 + 止泻处理，处方肠胃粮，清淡饮食',
          disclaimer: DISCLAIMER,
        },
        contentText:
          '本次问诊：宠物腹泻约 3 天，精神食欲下降，呕吐 1 次，近期更换狗粮。初步判断为换粮引起的肠胃应激，处理以益生菌、止泻及处方肠胃粮为主，建议清淡饮食并观察。\n' +
          DISCLAIMER,
      };

    case GenerationResultType.MEDICAL_RECORD:
      return {
        contentJson: {
          chiefComplaint: '腹泻 3 天，伴精神食欲下降',
          presentIllness: '3 天前更换狗粮后开始腹泻，呕吐 1 次，无便血，精神食欲下降',
          pastHistory: '既往体健，无慢性病史，疫苗与驱虫记录待主人确认',
          physicalExam: {
            temperature: '39.6℃（偏高）',
            mentation: '尚可',
            hydration: '轻度脱水',
            abdomen: '腹部触诊轻度不适',
          },
          preliminaryDiagnosis: '急性肠胃炎（疑换粮应激）',
          examinationSuggestions: ['粪便常规', '必要时血常规以评估脱水/炎症'],
          treatmentSuggestions: ['益生菌调理', '对症止泻', '处方肠胃粮过渡', '清淡饮食、少量多次'],
          doctorOrders: ['暂停零食与原狗粮', '保证饮水', '记录排便次数与性状'],
          followUpAdvice: '3 天后未好转或出现持续呕吐/便血需复诊',
          pendingDoctorConfirmation: ['止泻药种类与按体重的剂量', '是否需要补液', '疫苗/驱虫史核对'],
          disclaimer: MEDICAL_DISCLAIMER,
        },
        contentText:
          '【主诉】腹泻 3 天，精神食欲下降。\n【现病史】换粮后腹泻，呕吐 1 次，无便血。\n【既往史】既往体健，疫苗/驱虫史待确认。\n【体格检查】体温 39.6℃ 偏高，轻度脱水，腹部轻度不适。\n【初步判断】急性肠胃炎（疑换粮应激）。\n【检查建议】粪便常规，必要时血常规。\n【治疗建议】益生菌、对症止泻、处方肠胃粮过渡、清淡饮食。\n【医嘱】暂停零食与原粮，保证饮水，记录排便。\n【复诊建议】3 天未好转或持续呕吐/便血请复诊。\n【待医生确认】止泻药剂量、是否补液、疫苗/驱虫史。\n' +
          MEDICAL_DISCLAIMER,
      };

    case GenerationResultType.COMMUNICATION_REVIEW:
      return {
        contentJson: {
          completeness: '较完整：覆盖主诉、病史、饮食变化与复诊条件',
          sufficientProbing: '基本充分，建议补充呕吐物/粪便性状的追问',
          ownerConcerns: ['忌口与喂养', '多久能恢复'],
          priceSensitivityPoints: ['未明确沟通费用与预期花费'],
          riskDisclosure: '脱水与病情加重风险告知不足',
          objectionHandling: '主人配合度高，本次无明显异议',
          clarity: '表达清晰，术语解释到位',
          improvedScripts: [
            '它现在有点脱水，如果继续拉建议补液，费用大约在 X，咱们先观察还是今天处理？',
            '这几天先喂处方粮，三天没好转或带血一定要回来，我帮您记一下复诊提醒。',
          ],
          score: 82,
          disclaimer: DISCLAIMER,
        },
        contentText:
          '沟通复盘：覆盖主诉、病史与复诊条件，整体清晰、追问基本充分。可改进：补充脱水/病情加重的风险告知，主动沟通费用与预期恢复时间。综合评分 82。\n' +
          DISCLAIMER,
      };

    case GenerationResultType.CUSTOMER_PROFILE:
      return {
        contentJson: {
          ownerName: '（待补充）',
          petName: '（待补充）',
          breed: '犬（品种待确认）',
          age: '待确认',
          majorHistory: '近期换粮后急性肠胃不适',
          medicationContraindications: '暂无已知用药禁忌（待确认）',
          carePhilosophy: '关注忌口与日常护理细节，倾向科学喂养',
          priceSensitivity: '中等，未明确表达价格异议',
          examAcceptance: '配合度高，对基础检查接受度较好',
          communicationPreference: '偏好清晰的喂养指导与明确的复诊条件',
          potentialNeeds: ['肠胃日常调理', '处方粮过渡方案'],
          followUpFocus: ['腹泻是否好转', '处方粮过渡进度'],
          disclaimer: DISCLAIMER,
        },
        contentText:
          '客户画像：养犬，宠物近期换粮致肠胃不适。主人关注忌口与日常护理，沟通配合度高、对检查接受度好，价格敏感度中等。潜在需求为肠胃调理与处方粮过渡，回访重点关注腹泻恢复与换粮进度。宠主/宠物姓名待补充。\n' +
          DISCLAIMER,
      };

    case GenerationResultType.UPSELL_OPPORTUNITIES:
      return {
        contentJson: {
          opportunities: [
            {
              item: '肠道益生菌套装',
              trigger: '本次腹泻 + 肠胃敏感',
              reason: '可日常调理肠道菌群，降低复发',
              script: '它肠胃比较敏感，配合益生菌调理能减少再次拉肚子的概率，要不要给它备一套？',
              notes: '按需推荐，避免过度推销',
              needsDoctorConfirmation: false,
            },
            {
              item: '处方肠胃粮',
              trigger: '换粮应激',
              reason: '适合过渡期，减少肠胃刺激',
              script: '这几天先用处方肠胃粮过渡，肠胃稳定后再慢慢换回正常粮。',
              notes: '过渡期 7 天，逐步替换',
              needsDoctorConfirmation: false,
            },
          ],
          disclaimer: DISCLAIMER,
        },
        contentText:
          '增值机会：1) 肠道益生菌套装（触发：腹泻+肠胃敏感；日常调理降低复发）；2) 处方肠胃粮（触发：换粮应激；过渡期使用）。请按需合规推荐，避免过度推销。\n' +
          DISCLAIMER,
      };

    case GenerationResultType.SMART_FOLLOWUP:
      return {
        contentJson: {
          followUps: [
            {
              targetOwner: '宠物主人',
              petName: '（待补充）',
              followUpStage: '诊后第 3 天',
              reason: '确认腹泻是否好转、有无持续呕吐/便血',
              suggestedTime: '3 天后',
              script: '您好，它这两天腹泻好些了吗？还有没有呕吐或带血？精神食欲怎么样？',
              notes: '若未好转引导复诊',
              needsRevisitReminder: true,
            },
            {
              targetOwner: '宠物主人',
              petName: '（待补充）',
              followUpStage: '诊后第 7 天',
              reason: '跟进处方粮过渡与饮食恢复',
              suggestedTime: '7 天后',
              script: '换粮过渡得怎么样？大便成形了吗？需要的话我帮您安排下一步。',
              notes: '正常恢复可结束本轮回访',
              needsRevisitReminder: false,
            },
          ],
          disclaimer: DISCLAIMER,
        },
        contentText:
          '回访建议：3 天后回访腹泻恢复情况（必要时提醒复诊）；7 天后跟进处方粮过渡与饮食状态。\n' +
          DISCLAIMER,
      };

    case GenerationResultType.MEDICAL_RISK_CONTROL:
      return {
        contentJson: {
          // 安全：本结果仅为 AI 辅助识别与提醒，不代表 AI 已完成风险判断。
          aiRole:
            '以下内容由 AI 辅助识别并提醒，不构成诊疗结论，也不代表 AI 已完成风险判断；是否存在及如何处置须由执业兽医人工确认。',
          humanConfirmationRequired: true,
          humanConfirmationNotice:
            '医疗风险防控必须经执业兽医人工逐项确认后方可用于沟通或告知宠主。',
          // 各类风险：reminder 用「提醒/建议核对」措辞，避免「已判定/确诊」式表述。
          anesthesiaRisk: {
            identified: false,
            reminder: '本次未涉及麻醉；如后续需麻醉，提醒评估基础疾病与禁食情况并签署麻醉知情同意。',
          },
          surgeryRisk: {
            identified: false,
            reminder: '本次未涉及手术；如转为手术处置，提醒提前沟通术式风险与术后护理。',
          },
          criticalIllnessRisk: {
            identified: true,
            reminder: '存在脱水与持续呕吐/便血可能，提醒留意是否向重症进展，必要时建议留观或住院评估。',
          },
          transfusionRisk: {
            identified: false,
            reminder: '当前无输血指征；如出现明显贫血或失血，提醒先行血型/交叉配血评估。',
          },
          invasiveExamRisk: {
            identified: true,
            reminder: '如需采血/灌肠等侵入性检查，提醒事先告知不适与并发可能并取得同意。',
          },
          costDisputeRisk: {
            identified: true,
            reminder: '本次未明确沟通费用与预期花费，提醒事先告知检查/用药/复诊大致费用以降低费用争议。',
          },
          ownerMisunderstandingRisk: {
            identified: true,
            reminder: '宠主可能对「观察 vs 立即处理」「复诊触发条件」理解不足，提醒用通俗语言再次确认。',
          },
          riskDisclosureCompleteness: {
            complete: false,
            missing: ['脱水/病情加重风险告知', '费用与预期花费告知', '侵入性检查的知情同意'],
            note: '风险告知是否完整须由医生核对补全，此处仅提示可能遗漏项。',
          },
          pendingConfirmations: [
            '止泻/补液用药种类、按体重剂量是否合适',
            '是否需要进一步检查（血常规/影像）',
            '是否需要签署相关知情同意书',
            '宠主是否已充分理解病情与复诊条件',
          ],
          disclaimer: MEDICAL_DISCLAIMER,
        },
        contentText:
          '【医疗风险防控｜AI 辅助识别与提醒，须人工确认】\n' +
          '· 麻醉风险：本次未涉及；如需麻醉提醒评估基础疾病与禁食并签知情同意。\n' +
          '· 手术风险：本次未涉及；如转手术提醒沟通术式风险与术后护理。\n' +
          '· 重症风险：脱水+持续呕吐/便血需留意向重症进展，必要时建议留观。\n' +
          '· 输血风险：当前无指征；如失血/贫血提醒先评估血型与配血。\n' +
          '· 侵入性检查风险：采血/灌肠等提醒先告知不适与并发并取得同意。\n' +
          '· 费用争议风险：未明确沟通费用，提醒事先告知大致花费。\n' +
          '· 宠主未充分理解的风险：对观察/复诊条件可能理解不足，提醒通俗复述确认。\n' +
          '· 风险告知完整性：疑有遗漏（脱水/费用/知情同意），请医生核对补全。\n' +
          '· 需补充确认：用药剂量、是否补液、是否需进一步检查、是否签知情同意。\n' +
          '注意：以上为 AI 辅助识别与提醒，不代表 AI 已完成风险判断，最终须由执业兽医人工确认。\n' +
          MEDICAL_DISCLAIMER,
      };

    case GenerationResultType.TEAM_KNOWLEDGE:
      return {
        contentJson: {
          typicalCaseSummary:
            '犬，换粮后急性腹泻 3 天伴呕吐 1 次、精神食欲下降，查体体温偏高、轻度脱水；按换粮应激性肠胃炎对症处理（益生菌+止泻+处方粮过渡）。',
          excellentScripts: [
            '这几天先喂处方粮过渡，三天没好转或带血一定要回来，我帮您记个复诊提醒。',
            '它现在有点脱水，如果继续拉建议补液，费用大概在 X，咱们先观察还是今天处理？',
          ],
          treatmentPathway: [
            '问诊排查近期饮食/环境变化',
            '查体评估脱水与精神状态',
            '粪便常规（必要时血常规）',
            '益生菌+对症止泻+处方粮过渡',
            '明确复诊触发条件与回访',
          ],
          communicationSkills: [
            '用通俗语言解释「换粮应激」，降低焦虑',
            '主动量化费用与恢复预期，减少误解与争议',
            '把复诊条件讲成可执行的「红线」（持续呕吐/便血即回诊）',
          ],
          reusableExperience: [
            '急性腹泻先问饮食变化，换粮史是高频诱因',
            '处方粮 7 天逐步过渡可减少复发',
            '回访节点设在第 3 天与第 7 天较合适',
          ],
          desensitizationSuggestions:
            '沉淀为团队知识前请去除宠主/宠物真实姓名、联系方式、门店与医生个人可识别信息，仅保留病情与处置经验。',
          disclaimer: DISCLAIMER,
        },
        contentText:
          '【团队经验共享】\n' +
          '· 典型病例摘要：犬换粮应激性急性肠胃炎，对症处理（益生菌+止泻+处方粮过渡）。\n' +
          '· 优秀话术：处方粮过渡+复诊红线提醒；脱水补液的费用与观察选择沟通。\n' +
          '· 处置路径：问诊饮食变化→查体评估脱水→粪检→对症处理→明确复诊与回访。\n' +
          '· 沟通技巧：通俗解释换粮应激、量化费用与恢复预期、复诊条件讲成可执行红线。\n' +
          '· 可沉淀经验：急性腹泻先问饮食、处方粮 7 天过渡、回访设第 3/7 天。\n' +
          '· 脱敏建议：去除宠主/宠物姓名、联系方式与门店/医生个人信息后再沉淀。\n' +
          DISCLAIMER,
      };

    default:
      return {
        contentJson: { note: '未知生成类型的占位结果', disclaimer: DISCLAIMER },
        contentText: '（mock）暂未为该生成类型定义示例数据。\n' + DISCLAIMER,
      };
  }
}

// 极简 token 估算：按字符数粗略折算，仅用于 mock 日志展示。
function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 2));
}

export class MockLLMProvider implements LLMProvider {
  public readonly name = LLMProviderType.MOCK;

  async generate(input: LLMInput): Promise<LLMOutput> {
    const start = Date.now();
    // 模拟模型推理耗时。
    await new Promise((r) => setTimeout(r, 40));

    const result = buildMock(input.generationType);
    const modelName = input.modelName || env.llm.defaultModel;

    const inputTokens = estimateTokens(input.prompt + (input.context ?? ''));
    const outputTokens = estimateTokens(result.contentText);

    return {
      contentJson: result.contentJson,
      contentText: result.contentText,
      tokens: {
        input: inputTokens,
        output: outputTokens,
        total: inputTokens + outputTokens,
      },
      latencyMs: Date.now() - start,
      modelName,
    };
  }
}
