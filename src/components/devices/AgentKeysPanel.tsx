import { Bot, Check, Copy, KeyRound, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { TableViewSkeleton } from '@/components/ui/skeleton';
import { useI18n } from '@/lib/i18n';
import type {
  AgentApiKeyRecord,
  AgentKeyScope,
  AgentToolAuditLogRecord,
  AgentToolsCatalogResponse,
} from '@/types';

export function AgentKeysPanel() {
  const { bi } = useI18n();
  const [catalog, setCatalog] = useState<AgentToolsCatalogResponse | null>(null);
  const [keys, setKeys] = useState<AgentApiKeyRecord[]>([]);
  const [logs, setLogs] = useState<AgentToolAuditLogRecord[]>([]);
  const [name, setName] = useState('');
  const [scope, setScope] = useState<AgentKeyScope>('vision_annotator');
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [cat, k, l] = await Promise.all([
        api.getAgentToolsCatalog(),
        api.listAgentApiKeys(),
        api.listAgentAuditLogs(25),
      ]);
      setCatalog(cat);
      setKeys(k);
      setLogs(l);
    } catch {
      /* ignore if non-admin */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const created = await api.createAgentApiKey({ name: name.trim(), scope });
      setCreatedSecret(created.apiKey);
      setName('');
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = () => {
    if (!createdSecret) return;
    void navigator.clipboard?.writeText(createdSecret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/75 pb-4">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Bot className="h-4 w-4 text-primary" aria-hidden="true" />
            {bi(
              'Cổng AI Agent (/api/agent/tools) & API Keys',
              'AI Agent Gateway (/api/agent/tools) & API Keys',
            )}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {bi(
              'Cấp khóa truy cập có phân quyền cho AI Agent đọc dữ liệu xưởng, soi ảnh dataset và đề xuất thông số an toàn.',
              'Issue scoped API keys for AI Agents to inspect farm data, annotate dataset media, and propose safe parameter patches.',
            )}
          </p>
        </div>
        {catalog && (
          <div className="flex items-center gap-2">
            <Badge variant="success" className="tabular-nums">
              {catalog.totalTools} tools ready
            </Badge>
            <Badge variant="secondary" className="gap-1">
              <ShieldAlert className="h-3 w-3 text-amber-500" aria-hidden="true" />
              {bi('Execute Phase 2: Đang khóa', 'Execute Phase 2: Locked')}
            </Badge>
          </div>
        )}
      </div>

      <div className="space-y-4">
        {/* Create key row */}
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={bi(
              'Tên Agent Key (vd: Antigravity Vision, Gemini Advisor)',
              'Key name (e.g. Antigravity Vision)',
            )}
            className="h-8 min-w-[220px] flex-1 max-w-md text-xs"
          />
          <Select
            value={scope}
            onChange={(e) => setScope(e.target.value as AgentKeyScope)}
            className="h-8 w-44 text-xs"
            aria-label="Key scope"
          >
            <option value="read_only">read_only ({bi('Chỉ đọc', 'Read only')})</option>
            <option value="vision_annotator">
              vision_annotator ({bi('Đọc + Ghi AI Vision', 'Read + Vision')})
            </option>
            <option value="advisor">advisor ({bi('Đọc + Vision + Đề xuất', 'Full Phase 1')})</option>
          </Select>
          <Button type="button" size="sm" disabled={busy || !name.trim()} onClick={() => void handleCreate()}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {bi('Tạo API Key', 'Create Key')}
          </Button>
        </div>

        {/* One-time reveal strip */}
        {createdSecret && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-l-emerald-500 bg-emerald-500/8 px-3.5 py-2.5 text-xs">
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                {bi('Key mới tạo (chỉ hiển thị 1 lần duy nhất):', 'New API Key (shown once only):')}
              </div>
              <code className="break-all font-mono text-[11px] text-foreground">{createdSecret}</code>
            </div>
            <Button type="button" size="xs" variant="secondary" onClick={handleCopy}>
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? bi('Đã copy', 'Copied') : 'Copy'}
            </Button>
          </div>
        )}

        {/* Active keys list */}
        {loading && keys.length === 0 ? (
          <TableViewSkeleton rows={3} showTabs={false} />
        ) : (
          keys.length > 0 && (
            <div className="divide-y divide-border/60 border-t border-border/80">
              {keys.map((k) => (
                <div key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    <span className="font-medium text-foreground">{k.name}</span>
                    <code className="font-mono text-[11px] text-muted-foreground">{k.keyPrefix}…</code>
                    <Badge variant="secondary" className="text-[10px]">
                      {k.scope}
                    </Badge>
                    {!k.isActive && <Badge variant="destructive">Revoked</Badge>}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                    <span>
                      {k.lastUsedAt
                        ? `${bi('Dùng lúc', 'Last used')}: ${new Date(k.lastUsedAt).toLocaleString()}`
                        : bi('Chưa dùng', 'Never used')}
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={async () => {
                        await api.deleteAgentApiKey(k.id);
                        await load();
                      }}
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      aria-label={`${bi('Xóa key', 'Delete key')} ${k.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {/* Audit logs toggle */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowLogs((v) => !v)}
            className="text-xs font-medium text-primary hover:underline cursor-pointer"
          >
            {showLogs
              ? bi('Ẩn lịch sử gọi Tool', 'Hide Tool Audit Logs')
              : `${bi('Xem lịch sử gọi Tool', 'View Tool Audit Logs')} (${logs.length})`}
          </button>
          {showLogs && logs.length > 0 && (
            <div className="mt-2 max-h-60 overflow-auto border-t border-border/80">
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-border/70 text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Tool</th>
                    <th className="px-3 py-2 font-medium">Actor</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="py-2 pl-3 font-medium text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/55 tabular-nums">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2 pr-3 font-mono">{l.toolName}</td>
                      <td className="px-3 py-2 text-muted-foreground">{l.actorType}</td>
                      <td className="px-3 py-2">
                        <Badge variant={l.ok ? 'success' : 'destructive'} className="text-[10px]">
                          {l.ok ? `${l.executionMs}ms` : 'ERR'}
                        </Badge>
                      </td>
                      <td className="py-2 pl-3 text-right text-muted-foreground">
                        {new Date(l.createdAt).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
