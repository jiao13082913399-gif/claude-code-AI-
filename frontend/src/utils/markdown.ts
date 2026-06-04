/**
 * 极简 Markdown → HTML（仅供 Memory 展示用，配合 uni <rich-text> 渲染）。
 * 支持：# / ## / ### 标题、- 无序列表、空行分段、其余按段落。
 * 先做 HTML 转义，避免内容中的尖括号被当作标签。
 */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function markdownToHtml(md: string): string {
  const lines = (md ?? '').split('\n');
  const out: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    const trimmed = line.trim();

    if (trimmed === '') {
      closeList();
      continue;
    }

    const h = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (h) {
      closeList();
      const level = h[1].length;
      out.push(`<h${level}>${escapeHtml(h[2])}</h${level}>`);
      continue;
    }

    const li = /^[-*]\s+(.*)$/.exec(trimmed);
    if (li) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${escapeHtml(li[1])}</li>`);
      continue;
    }

    closeList();
    out.push(`<p>${escapeHtml(trimmed)}</p>`);
  }
  closeList();
  return out.join('');
}
