// 七大结果模块展示与导出的共享工具：字段中文标签、通用结构化渲染（buildDisplay）、
// 文本分段（contentToSections）、PDF 打印导出与 PNG 图片导出（H5）。
// 各专用展示组件做差异化布局，本文件提供通用兜底渲染与导出能力。

/** 字段英文键 → 中文标签（覆盖 mock content 各模块键，真实 LLM 输出未覆盖键回落原键）。 */
export const RESULT_FIELD_LABELS: Record<string, string> = {
  chiefComplaint: '主诉',
  assessment: '评估',
  plan: '处置计划',
  disclaimer: '免责声明',
  presentIllness: '现病史',
  pastHistory: '既往史',
  physicalExam: '体格检查',
  preliminaryDiagnosis: '初步判断',
  examinationSuggestions: '检查建议',
  treatmentSuggestions: '治疗建议',
  doctorOrders: '医嘱',
  followUpAdvice: '复诊建议',
  pendingDoctorConfirmation: '待医生确认事项',
  temperature: '体温',
  mentation: '精神状态',
  hydration: '脱水情况',
  abdomen: '腹部触诊',
  completeness: '沟通完整度',
  sufficientProbing: '是否充分追问',
  ownerConcerns: '宠主疑虑点',
  priceSensitivityPoints: '价格敏感点',
  riskDisclosure: '风险告知是否充分',
  objectionHandling: '异议处理',
  clarity: '表达清晰度',
  improvedScripts: '可改进话术',
  score: '评分',
  ownerName: '宠主姓名',
  petName: '宠物姓名',
  breed: '品种',
  age: '年龄',
  majorHistory: '主要病史',
  medicationContraindications: '用药禁忌',
  carePhilosophy: '养护理念',
  priceSensitivity: '价格敏感度',
  examAcceptance: '检查接受度',
  communicationPreference: '沟通偏好',
  potentialNeeds: '潜在需求',
  followUpFocus: '回访关注点',
  opportunities: '升单机会',
  item: '机会名称',
  trigger: '触发依据',
  reason: '推荐理由',
  script: '推荐话术',
  notes: '注意事项',
  needsDoctorConfirmation: '是否需医生确认',
  followUps: '回访计划',
  targetOwner: '回访对象',
  followUpStage: '回访节点',
  suggestedTime: '建议回访时间',
  needsRevisitReminder: '是否需复诊提醒',
  aiRole: 'AI 角色',
  humanConfirmationRequired: '是否需人工确认',
  humanConfirmationNotice: '人工确认提示',
  anesthesiaRisk: '麻醉风险',
  surgeryRisk: '手术风险',
  criticalIllnessRisk: '重症风险',
  transfusionRisk: '输血风险',
  invasiveExamRisk: '侵入性检查风险',
  costDisputeRisk: '费用争议风险',
  ownerMisunderstandingRisk: '宠主未充分理解风险',
  riskDisclosureCompleteness: '风险告知完整度',
  pendingConfirmations: '需补充确认内容',
  identified: '是否识别到',
  reminder: '提醒',
  complete: '是否完整',
  missing: '可能遗漏项',
  note: '说明',
  typicalCaseSummary: '典型病例摘要',
  excellentScripts: '优秀话术',
  treatmentPathway: '处置路径',
  communicationSkills: '沟通技巧',
  reusableExperience: '可沉淀经验',
  desensitizationSuggestions: '脱敏建议',
};

// 不在通用渲染中展示的元信息键（合规提示由面板统一展示，避免重复噪音）。
const SKIP_KEYS = new Set(['disclaimer']);

export function fieldLabel(key: string): string {
  return RESULT_FIELD_LABELS[key] || key;
}

export function asContent(content: unknown): Record<string, unknown> {
  if (content && typeof content === 'object' && !Array.isArray(content)) {
    return content as Record<string, unknown>;
  }
  return {};
}

export function primToStr(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'boolean') return v ? '是' : '否';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return v;
  return null;
}

export function rowsOf(obj: unknown): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  if (!obj || typeof obj !== 'object') return rows;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (v === null || v === undefined || v === '') continue;
    const s = primToStr(v);
    rows.push({ label: fieldLabel(k), value: s ?? JSON.stringify(v) });
  }
  return rows;
}

export type DisplayItem =
  | { kind: 'field'; label: string; value: string }
  | { kind: 'group'; label: string; rows: { label: string; value: string }[] }
  | {
      kind: 'array';
      label: string;
      cards: { rows: { label: string; value: string }[]; text?: string }[];
    };

/** 把任意结构化 content 转为字段 / 分组 / 卡片三类通用展示项（兜底渲染用）。 */
export function buildDisplay(content: unknown): DisplayItem[] {
  if (!content || typeof content !== 'object') return [];
  const out: DisplayItem[] = [];
  for (const [k, v] of Object.entries(content as Record<string, unknown>)) {
    if (SKIP_KEYS.has(k)) continue;
    if (v === null || v === undefined || v === '') continue;
    const label = fieldLabel(k);
    if (Array.isArray(v)) {
      if (!v.length) continue;
      const allPrim = v.every((x) => primToStr(x) !== null);
      if (allPrim) {
        out.push({ kind: 'field', label, value: v.map((x) => primToStr(x)).join('、') });
      } else {
        const cards = v.map((item) => {
          const s = primToStr(item);
          if (s !== null) return { rows: [], text: s };
          return { rows: rowsOf(item) };
        });
        out.push({ kind: 'array', label, cards });
      }
    } else if (typeof v === 'object') {
      const rows = rowsOf(v);
      if (rows.length) out.push({ kind: 'group', label, rows });
    } else {
      const s = primToStr(v);
      if (s !== null) out.push({ kind: 'field', label, value: s });
    }
  }
  return out;
}

// ---- 导出（PDF / 图片）：仅 H5 可用，无新增依赖 ----

export interface ExportSection {
  label: string;
  lines: string[];
}

/** 导出文档头部的元信息行（宠主 / 宠物 / 医生 / 生成时间等）。 */
export interface ExportMeta {
  label: string;
  value: string;
}

/** 一次导出（PDF / 图片共用）的完整文档描述。 */
export interface ExportDoc {
  title: string;
  /** 头部元信息（如宠主姓名、宠物姓名、医生、生成时间）。 */
  meta?: ExportMeta[];
  /** 合规 / 人工确认提示，渲染在元信息下、正文上。 */
  notices?: string[];
  sections: ExportSection[];
}

/** 把结构化 content 转为「标题 + 多行文本」分段，供 PDF / 图片导出复用。 */
export function contentToSections(content: unknown): ExportSection[] {
  return buildDisplay(content).map((it) => {
    if (it.kind === 'field') return { label: it.label, lines: [it.value] };
    if (it.kind === 'group') {
      return { label: it.label, lines: it.rows.map((r) => `${r.label}：${r.value}`) };
    }
    const lines: string[] = [];
    it.cards.forEach((c, i) => {
      if (it.cards.length > 1) lines.push(`#${i + 1}`);
      if (c.text) lines.push(c.text);
      c.rows.forEach((r) => lines.push(`${r.label}：${r.value}`));
    });
    return { label: it.label, lines };
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 构造带内联样式的导出 HTML（PDF 打印与 PNG 图片共用，内联样式确保脱离外部 CSS 仍可渲染）。 */
export function buildExportHtml(doc: ExportDoc): string {
  const meta = doc.meta ?? [];
  const notices = doc.notices ?? [];
  const metaHtml = meta.length
    ? `<div style="display:flex;flex-wrap:wrap;gap:6px 24px;background:#f9fafb;border:1px solid #eef1f5;border-radius:8px;padding:10px 14px;margin-bottom:12px;">${meta
        .map(
          (m) =>
            `<div style="font-size:12px;color:#344054;line-height:1.6;"><span style="color:#98a2b3;">${escapeHtml(
              m.label,
            )}：</span>${escapeHtml(m.value)}</div>`,
        )
        .join('')}</div>`
    : '';
  const noticeHtml = notices
    .map(
      (n) =>
        `<div style="background:#fffbeb;border:1px solid #fde68a;color:#92400e;font-size:12px;padding:8px 12px;border-radius:8px;margin-bottom:8px;line-height:1.6;">${escapeHtml(
          n,
        )}</div>`,
    )
    .join('');
  const secHtml = doc.sections
    .map((s) => {
      const lines = s.lines
        .map(
          (l) =>
            `<div style="font-size:13px;color:#344054;line-height:1.7;margin-bottom:2px;white-space:pre-wrap;">${escapeHtml(
              l,
            )}</div>`,
        )
        .join('');
      return `<div style="margin-bottom:14px;"><div style="font-size:13px;font-weight:600;color:#1f2733;margin-bottom:4px;">${escapeHtml(
        s.label,
      )}</div>${lines}</div>`;
    })
    .join('');
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;width:100%;padding:24px;background:#fff;color:#1f2733;box-sizing:border-box;">
<div style="font-size:18px;font-weight:700;margin-bottom:14px;">${escapeHtml(doc.title)}</div>
${metaHtml}${noticeHtml}${secHtml}
<div style="margin-top:18px;font-size:11px;color:#98a2b3;">导出时间：${escapeHtml(new Date().toLocaleString())}</div>
</div>`;
}

/** 复制文本到剪贴板（话术复制），含轻提示。 */
export function copyText(text: string): void {
  uni.setClipboardData({
    data: text,
    success: () => uni.showToast({ title: '已复制', icon: 'success' }),
    fail: () => uni.showToast({ title: '复制失败', icon: 'none' }),
  });
}

// 第一版导出仅保证 H5：依赖 DOM/iframe/canvas/SVG foreignObject。
// 小程序后续方案：① 服务端生成 PDF（后端接 PDF 库）后经 uni.downloadFile 下载；
// ② 图片改用 canvas 2d 组件 + uni.canvasToTempFilePath + saveImageToPhotosAlbum。
// 此守卫确保在非 H5 环境抛出明确错误，由调用方 toast 提示。
function ensureH5(): Document {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    throw new Error('当前环境暂不支持导出，请在浏览器（H5）端使用');
  }
  return document;
}

/** 通过隐藏 iframe 调起浏览器打印（保存为 PDF）。规避弹窗拦截，打印内容仅为该文档。 */
export function exportAsPdf(docInput: ExportDoc): void {
  const doc = ensureH5();
  const html = buildExportHtml(docInput);
  const title = docInput.title;
  const iframe = doc.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  doc.body.appendChild(iframe);
  const win = iframe.contentWindow;
  const idoc = win?.document;
  if (!win || !idoc) {
    doc.body.removeChild(iframe);
    throw new Error('导出失败：无法创建打印视图');
  }
  idoc.open();
  idoc.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(
      title,
    )}</title></head><body style="margin:0;">${html}</body></html>`,
  );
  idoc.close();
  setTimeout(() => {
    win.focus();
    win.print();
    setTimeout(() => {
      if (iframe.parentNode) doc.body.removeChild(iframe);
    }, 800);
  }, 250);
}

function triggerDownload(href: string, filename: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** 把文档渲染为 PNG 并下载（SVG foreignObject → canvas，无第三方依赖）。失败抛错由调用方兜底。 */
export async function exportAsImage(docInput: ExportDoc, filename: string): Promise<void> {
  const doc = ensureH5();
  const width = 720;
  const html = buildExportHtml(docInput);
  // 离屏渲染以测量真实高度。
  const holder = doc.createElement('div');
  holder.style.cssText = `position:fixed;left:-99999px;top:0;width:${width}px;background:#fff;`;
  holder.innerHTML = html;
  doc.body.appendChild(holder);
  const inner = holder.firstElementChild as HTMLElement | null;
  const height = Math.ceil((inner?.getBoundingClientRect().height ?? 400) + 8);
  const serialized = new XMLSerializer().serializeToString(holder);
  doc.body.removeChild(holder);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<foreignObject x="0" y="0" width="${width}" height="${height}">` +
    serialized.replace('<div', '<div xmlns="http://www.w3.org/1999/xhtml"') +
    `</foreignObject></svg>`;
  const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = doc.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('导出图片失败：画布不可用'));
        return;
      }
      ctx.scale(scale, scale);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('导出图片失败：生成 PNG 失败'));
          return;
        }
        const url = URL.createObjectURL(blob);
        triggerDownload(url, filename);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        resolve();
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('导出图片失败：渲染异常'));
    img.src = svgUrl;
  });
}
