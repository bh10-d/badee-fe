import { describe, expect, it } from 'vitest';
import { parseInlineTokens, parseMarkdownBlocks, splitTitleKicker, stripRawEmojis } from './markdown-blocks';

describe('markdown-blocks parser', () => {
  it('parses headings, tables, lists, callouts, and paragraphs cleanly', () => {
    const md = [
      '## Thông số chuẩn',
      '',
      '> Cảnh báo: Không in ABS trên máy khung hở.',
      '',
      '| Nhựa | Nhiệt vòi | Bàn |',
      '|---|---|---|',
      '| PLA+ | 205°C | 55°C |',
      '| PETG | 235°C | 75°C |',
      '',
      '1. Sấy khô nhựa trước',
      '2. In tháp nhiệt',
      '',
      '- Giữ quạt `60/80%` cho **Bambu A1**',
    ].join('\n');

    const blocks = parseMarkdownBlocks(md);
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'callout', 'table', 'list', 'list']);

    const table = blocks[2];
    expect(table.type).toBe('table');
    if (table.type === 'table') {
      expect(table.headers.map((h) => h.text)).toEqual(['Nhựa', 'Nhiệt vòi', 'Bàn']);
      expect(table.rows).toHaveLength(2);
      expect(table.rows[0].cells.map((c) => c.text)).toEqual(['PLA+', '205°C', '55°C']);
    }

    const callout = blocks[1];
    expect(callout.type).toBe('callout');
    if (callout.type === 'callout') {
      expect(callout.tone).toBe('warning');
    }
  });

  it('parses inline bold, code, italic, and safe http links while rejecting unsafe urls', () => {
    const tokens = parseInlineTokens(
      'Đặt `outer_wall_speed` = **80 mm/s** và xem [Bambu Wiki](https://wiki.bambulab.com) (không [xss](javascript:alert(1)))',
    );
    expect(tokens.some((t) => t.type === 'code' && t.value === 'outer_wall_speed')).toBe(true);
    expect(tokens.some((t) => t.type === 'bold' && t.value === '80 mm/s')).toBe(true);
    expect(tokens.some((t) => t.type === 'link' && t.href === 'https://wiki.bambulab.com')).toBe(true);
    expect(tokens.some((t) => t.type === 'link' && t.href.startsWith('javascript:'))).toBe(false);
  });

  it('extracts bracket kickers and strips raw emojis cleanly', () => {
    expect(splitTitleKicker('[CAILAB PLA Series] Thông số 8 dòng PLA')).toEqual({
      kicker: 'CAILAB PLA Series',
      title: 'Thông số 8 dòng PLA',
    });
    expect(stripRawEmojis('⚠️ CẢNH BÁO: ❌ CẤM in ABS · ✅ PLA ổn')).toBe(
      'CẢNH BÁO: [Cấm] CẤM in ABS · [OK] PLA ổn',
    );
  });
});
