export type MarkdownCalloutTone = 'danger' | 'warning' | 'info';

export type MarkdownBlock =
  | { id: string; type: 'heading'; level: 2 | 3; text: string }
  | { id: string; type: 'callout'; tone: MarkdownCalloutTone; text: string }
  | {
      id: string;
      type: 'table';
      headers: Array<{ id: string; text: string }>;
      rows: Array<{ id: string; cells: Array<{ id: string; text: string }> }>;
    }
  | { id: string; type: 'list'; ordered: boolean; items: Array<{ id: string; text: string }> }
  | { id: string; type: 'paragraph'; text: string };

export type InlineToken =
  | { id: string; type: 'text'; value: string }
  | { id: string; type: 'bold'; value: string }
  | { id: string; type: 'italic'; value: string }
  | { id: string; type: 'code'; value: string }
  | { id: string; type: 'link'; label: string; href: string };

const RAW_EMOJI_RE = /(?:\p{Extended_Pictographic}|\uFE0F)/gu;

/** Strips raw decorative emojis so industrial UI stays clean while preserving text meaning. */
export function stripRawEmojis(input: string): string {
  return input
    .replace(/✅/g, '[OK]')
    .replace(/❌|⛔/g, '[Cấm]')
    .replace(/⚠️?/g, '')
    .replace(RAW_EMOJI_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Extracts an optional `[Category Kicker]` prefix from a document title for clean hierarchy. */
export function splitTitleKicker(rawTitle: string): { kicker: string | null; title: string } {
  const clean = stripRawEmojis(rawTitle);
  const match = /^\[([^\]]{2,64})\]\s*(.+)$/.exec(clean);
  if (!match) return { kicker: null, title: clean };
  return { kicker: match[1].trim(), title: match[2].trim() };
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function detectCalloutTone(line: string): MarkdownCalloutTone | null {
  const upper = line.toUpperCase();
  if (upper.includes('CẤM ') || upper.includes('KHÔNG IN TRÊN') || upper.includes('GIỚI HẠN PHẦN CỨNG')) {
    return 'danger';
  }
  if (upper.includes('CẢNH BÁO') || upper.includes('CHÚ Ý') || upper.includes('LƯU Ý QUAN TRỌNG')) {
    return 'warning';
  }
  if (line.trim().startsWith('>')) {
    return 'info';
  }
  return null;
}

/**
 * Pure, XSS-safe Markdown block parser tailored for structured 3D-printing knowledge docs:
 * headings (## / ###), GFM pipe tables, ordered/unordered lists, callout blocks, and paragraphs.
 */
export function parseMarkdownBlocks(raw: string): MarkdownBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;
  let seq = 0;
  const nextId = (prefix: string) => `${prefix}-${++seq}`;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level: 2 | 3 = headingMatch[1].length <= 2 ? 2 : 3;
      blocks.push({ id: nextId('h'), type: 'heading', level, text: stripRawEmojis(headingMatch[2]) });
      i++;
      continue;
    }

    // Blockquote / Callout
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const joined = quoteLines.join(' ').trim();
      const tone = detectCalloutTone(joined) ?? 'info';
      blocks.push({ id: nextId('c'), type: 'callout', tone, text: stripRawEmojis(joined) });
      continue;
    }

    // GFM Pipe Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const rawHeaders = parseTableRow(trimmed).map(stripRawEmojis);
      const headers = rawHeaders.map((text) => ({ id: nextId('th'), text }));
      i += 2;
      const rows: Array<{ id: string; cells: Array<{ id: string; text: string }> }> = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim().length > 0) {
        const rawCells = parseTableRow(lines[i]).map(stripRawEmojis);
        const rowId = nextId('tr');
        const cells = rawHeaders.map((_, ci) => ({
          id: `${rowId}-td-${ci}`,
          text: rawCells[ci] ?? '',
        }));
        rows.push({ id: rowId, cells });
        i++;
      }
      blocks.push({ id: nextId('tbl'), type: 'table', headers, rows });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: Array<{ id: string; text: string }> = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (/^[-*]\s+/.test(cur)) {
          items.push({ id: nextId('li'), text: stripRawEmojis(cur.replace(/^[-*]\s+/, '')) });
          i++;
        } else if (cur && /^\s+[-*]\s+/.test(lines[i])) {
          items.push({ id: nextId('li'), text: stripRawEmojis(cur.replace(/^[-*]\s+/, '')) });
          i++;
        } else {
          break;
        }
      }
      blocks.push({ id: nextId('ul'), type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: Array<{ id: string; text: string }> = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (/^\d+\.\s+/.test(cur)) {
          items.push({ id: nextId('oli'), text: stripRawEmojis(cur.replace(/^\d+\.\s+/, '')) });
          i++;
        } else if (/^\s+[-*]\s+/.test(lines[i])) {
          const prev = items.pop();
          const sub = stripRawEmojis(cur.replace(/^[-*]\s+/, ''));
          items.push({
            id: prev?.id ?? nextId('oli'),
            text: prev ? `${prev.text} — ${sub}` : sub,
          });
          i++;
        } else {
          break;
        }
      }
      blocks.push({ id: nextId('ol'), type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (or standalone warning callout line)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim().length > 0 &&
      !/^(#{1,3})\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    const text = stripRawEmojis(paraLines.join(' '));
    if (text) {
      const calloutTone = detectCalloutTone(text);
      if (
        calloutTone &&
        (text.startsWith('CẢNH BÁO') ||
          text.startsWith('LƯU Ý') ||
          text.startsWith('**CẢNH BÁO') ||
          text.startsWith('**Lưu ý'))
      ) {
        blocks.push({ id: nextId('c'), type: 'callout', tone: calloutTone, text });
      } else {
        blocks.push({ id: nextId('p'), type: 'paragraph', text });
      }
    }
  }

  return blocks;
}

const INLINE_PATTERN = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

/** Parses inline bold, italic, monospace code, and safe http(s) links. */
export function parseInlineTokens(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let lastIndex = 0;
  let seq = 0;
  INLINE_PATTERN.lastIndex = 0;

  let match: RegExpExecArray | null = INLINE_PATTERN.exec(text);
  while (match !== null) {
    if (match.index > lastIndex) {
      tokens.push({ id: `t-${++seq}`, type: 'text', value: text.slice(lastIndex, match.index) });
    }
    if (match[1] !== undefined) {
      tokens.push({ id: `c-${++seq}`, type: 'code', value: match[1] });
    } else if (match[2] !== undefined) {
      tokens.push({ id: `b-${++seq}`, type: 'bold', value: match[2] });
    } else if (match[3] !== undefined) {
      tokens.push({ id: `i-${++seq}`, type: 'italic', value: match[3] });
    } else if (match[4] !== undefined && match[5] !== undefined) {
      tokens.push({ id: `a-${++seq}`, type: 'link', label: match[4], href: match[5] });
    }
    lastIndex = INLINE_PATTERN.lastIndex;
    match = INLINE_PATTERN.exec(text);
  }

  if (lastIndex < text.length) {
    tokens.push({ id: `t-${++seq}`, type: 'text', value: text.slice(lastIndex) });
  }
  return tokens;
}
