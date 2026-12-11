import {
  ArrowUpRight,
  BarChart3,
  Cpu,
  Database,
  Disc3,
  KeyRound,
  Layers,
  ListOrdered,
  LogOut,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Repeat,
  ServerCog,
  Settings,
  Sliders,
  X,
} from 'lucide-react';
import { useEffect } from 'react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AuthUser } from '@/types';

export type AppTab =
  | 'farm'
  | 'slicer'
  | 'farmloop'
  | 'queue'
  | 'orders'
  | 'spools'
  | 'analytics'
  | 'dataset'
  | 'rentals'
  | 'devices'
  | 'account';

export interface NavCounts {
  printers: number;
  onlinePrinters: number;
  queued: number;
  pendingOrders: number;
  activeRentals: number;
  datasetDrafts: number;
}

interface NavItem {
  id: AppTab;
  label: string;
  count?: number | string | null;
  highlightCount?: boolean;
  externalStage?: boolean;
  icon: typeof Layers;
  show: boolean;
}

interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

interface Props {
  user: AuthUser;
  tab: AppTab;
  selectedPrinterId: string | null;
  counts: NavCounts;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onSelectTab: (tab: AppTab) => void;
  onSignOut: () => void;
}

/**
 * Clean borderless Linear-style Left Navigation Rail.
 * Single source of truth for navigation & account access — zero duplicated theme/status strips.
 */
export function AppSidebar({
  user,
  tab,
  selectedPrinterId,
  counts,
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
  onSelectTab,
  onSignOut,
}: Props) {
  const { bi } = useI18n();
  const isStaff = user.role === 'admin' || user.role === 'operator';
  const roleLabel =
    user.role === 'admin'
      ? bi('Quản trị viên', 'Administrator')
      : user.role === 'operator'
        ? bi('Vận hành viên', 'Operator')
        : bi('Khách thuê', 'Renter');

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen, onCloseMobile]);

  const groups: NavGroup[] = [
    {
      id: 'operations',
      label: bi('Vận hành', 'Operations'),
      items: [
        {
          id: 'farm',
          label: isStaff ? bi('Xưởng in', 'Fleet') : bi('Máy của tôi', 'My Printers'),
          count: counts.printers > 0 ? `${counts.onlinePrinters}/${counts.printers}` : null,
          icon: Layers,
          show: true,
        },
        {
          id: 'slicer',
          label: 'Slicer Studio',
          externalStage: true,
          icon: Sliders,
          show: isStaff,
        },
        {
          id: 'farmloop',
          label: 'FarmLoop',
          icon: Repeat,
          show: isStaff,
        },
        {
          id: 'queue',
          label: bi('Hàng đợi in', 'Print Queue'),
          count: counts.queued > 0 ? counts.queued : null,
          highlightCount: counts.queued > 0,
          icon: ListOrdered,
          show: isStaff,
        },
      ],
    },
    {
      id: 'production',
      label: bi('Sản xuất', 'Production'),
      items: [
        {
          id: 'orders',
          label: bi('Đơn hàng', 'Orders'),
          count: counts.pendingOrders > 0 ? counts.pendingOrders : null,
          highlightCount: counts.pendingOrders > 0,
          icon: Package,
          show: isStaff,
        },
        {
          id: 'spools',
          label: bi('Kho nhựa', 'Filaments'),
          icon: Disc3,
          show: isStaff,
        },
        {
          id: 'rentals',
          label: bi('Phiên thuê', 'Rentals'),
          count: counts.activeRentals > 0 ? counts.activeRentals : null,
          icon: KeyRound,
          show: true,
        },
      ],
    },
    {
      id: 'system',
      label: bi('Hệ thống', 'System'),
      items: [
        {
          id: 'dataset',
          label: bi('Dataset & AI', 'Dataset & AI'),
          count: counts.datasetDrafts > 0 ? counts.datasetDrafts : null,
          highlightCount: counts.datasetDrafts > 0,
          icon: Database,
          show: isStaff,
        },
        {
          id: 'analytics',
          label: bi('Thống kê', 'Analytics'),
          icon: BarChart3,
          show: isStaff,
        },
        {
          id: 'devices',
          label: bi('Thiết bị & Agent', 'Devices & Agent'),
          icon: ServerCog,
          show: user.role === 'admin',
        },
      ],
    },
  ];

  const userInitial = (user.name || user.email || 'U').trim().charAt(0).toUpperCase();

  const renderNavContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Brand header */}
      <div
        className={cn(
          'flex h-[52px] shrink-0 items-center',
          isCompact ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        <button
          type="button"
          onClick={() => {
            onSelectTab('farm');
            onCloseMobile();
          }}
          className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          title="Badee PrintFarm"
        >
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          {!isCompact && (
            <span
              className="truncate text-[14px] font-semibold tracking-tight text-sidebar-foreground"
              translate="no"
            >
              Badee
            </span>
          )}
        </button>

        {!isCompact && (
          <button
            type="button"
            onClick={mobileOpen ? onCloseMobile : onToggleCollapse}
            aria-label={
              mobileOpen
                ? bi('Đóng thanh điều hướng', 'Close navigation')
                : bi('Thu gọn thanh bên', 'Collapse sidebar')
            }
            title={mobileOpen ? bi('Đóng menu', 'Close menu') : bi('Thu gọn thanh bên', 'Collapse sidebar')}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Expand trigger when collapsed */}
      {isCompact && (
        <div className="flex justify-center py-1">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={bi('Mở rộng thanh bên', 'Expand sidebar')}
            title={bi('Mở rộng thanh bên', 'Expand sidebar')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Navigation groups — clean borderless Linear items */}
      <nav
        aria-label={bi('Điều hướng chính', 'Primary navigation')}
        className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-2.5 py-2"
      >
        {groups.map((group) => {
          const visibleItems = group.items.filter((i) => i.show);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.id} className="space-y-0.5">
              {!isCompact ? (
                <div className="px-2.5 pb-1.5 text-[11px] font-medium text-sidebar-muted/85">
                  {group.label}
                </div>
              ) : (
                <div className="mx-2 my-1.5 h-px bg-sidebar-border first:hidden" aria-hidden="true" />
              )}
              <ul className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.id === 'farm'
                      ? tab === 'farm' || Boolean(selectedPrinterId)
                      : !selectedPrinterId && tab === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTab(item.id);
                          onCloseMobile();
                        }}
                        aria-current={active ? 'page' : undefined}
                        title={isCompact ? item.label : undefined}
                        className={cn(
                          'group relative flex w-full items-center rounded-md text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                          isCompact ? 'h-8.5 justify-center px-0' : 'h-8 justify-between gap-2 px-2.5',
                          active
                            ? 'bg-sidebar-hover font-medium text-sidebar-foreground'
                            : 'font-normal text-sidebar-muted hover:bg-sidebar-hover/65 hover:text-sidebar-foreground',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={cn(
                              'h-4 w-4 shrink-0',
                              active
                                ? 'text-foreground'
                                : 'text-sidebar-muted/80 group-hover:text-sidebar-foreground',
                            )}
                            aria-hidden="true"
                          />
                          {!isCompact && <span className="truncate">{item.label}</span>}
                        </span>

                        {!isCompact && item.externalStage && (
                          <ArrowUpRight
                            className="h-3.5 w-3.5 shrink-0 opacity-50 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                            aria-hidden="true"
                          />
                        )}

                        {!isCompact && item.count !== undefined && item.count !== null && (
                          <span
                            className={cn(
                              'shrink-0 font-mono text-[11px] leading-none tabular-nums',
                              item.highlightCount
                                ? 'rounded-full bg-primary/14 px-1.5 py-0.5 font-semibold text-primary'
                                : active
                                  ? 'text-foreground/75'
                                  : 'text-sidebar-muted/75',
                            )}
                          >
                            {item.count}
                          </span>
                        )}

                        {isCompact && item.highlightCount && (
                          <span
                            className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-primary"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Single-row clickable Account Settings trigger & Sign Out */}
      <div className="shrink-0 border-t border-sidebar-border/80 px-2.5 py-2.5">
        {!isCompact ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onSelectTab('account');
                onCloseMobile();
              }}
              aria-current={tab === 'account' && !selectedPrinterId ? 'page' : undefined}
              title={bi('Mở Trang cá nhân & Cài đặt', 'Open Account & Settings')}
              className={cn(
                'group flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                tab === 'account' && !selectedPrinterId
                  ? 'bg-sidebar-hover text-sidebar-foreground'
                  : 'text-sidebar-foreground hover:bg-sidebar-hover/70',
              )}
            >
              <span
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/14 text-xs font-semibold text-primary"
                aria-hidden="true"
              >
                {userInitial}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium leading-tight text-sidebar-foreground">
                  {user.name}
                </div>
                <div className="truncate text-[11px] leading-tight text-sidebar-muted">{roleLabel}</div>
              </div>
              <Settings
                className={cn(
                  'h-3.5 w-3.5 shrink-0 transition-colors',
                  tab === 'account' && !selectedPrinterId
                    ? 'text-foreground'
                    : 'text-sidebar-muted/65 group-hover:text-sidebar-foreground',
                )}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={onSignOut}
              aria-label={bi('Đăng xuất', 'Sign out')}
              title={bi('Đăng xuất', 'Sign out')}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-destructive/12 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onSelectTab('account');
                onCloseMobile();
              }}
              aria-current={tab === 'account' && !selectedPrinterId ? 'page' : undefined}
              aria-label={bi('Trang cá nhân & Cài đặt', 'Account & Settings')}
              title={`${user.name} · ${bi('Trang cá nhân & Cài đặt', 'Account & Settings')}`}
              className={cn(
                'inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary/14 text-xs font-semibold text-primary transition-colors hover:bg-primary/22 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                tab === 'account' && !selectedPrinterId && 'ring-2 ring-primary',
              )}
            >
              {userInitial}
            </button>
            <button
              type="button"
              onClick={onSignOut}
              aria-label={bi('Đăng xuất', 'Sign out')}
              title={bi('Đăng xuất', 'Sign out')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-destructive/12 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 border-r border-sidebar-border/80 transition-[width] duration-200 lg:block',
          collapsed ? 'w-[58px]' : 'w-[228px]',
        )}
      >
        {renderNavContent(collapsed)}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={bi('Menu điều hướng', 'Navigation menu')}
        >
          <button
            type="button"
            aria-label={bi('Đóng menu', 'Close menu')}
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px] cursor-pointer"
          />
          <aside className="relative z-10 h-full w-[256px] max-w-[82vw] border-r border-sidebar-border shadow-xl">
            {renderNavContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
