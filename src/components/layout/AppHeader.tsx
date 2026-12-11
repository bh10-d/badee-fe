import { ChevronRight, Menu, Moon, Plus, Sun } from 'lucide-react';
import type { AppTab } from '@/components/layout/AppSidebar';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AuthUser } from '@/types';

export type { AppTab };

interface Props {
  user: AuthUser;
  tab: AppTab;
  theme: 'dark' | 'light';
  selectedPrinterName: string | null;
  wsOnline: boolean;
  onOpenMobileNav: () => void;
  onBackToFleet: () => void;
  onToggleTheme: () => void;
  onOpenAddPrinter: () => void;
}

export function AppHeader({
  user,
  tab,
  theme,
  selectedPrinterName,
  wsOnline,
  onOpenMobileNav,
  onBackToFleet,
  onToggleTheme,
  onOpenAddPrinter,
}: Props) {
  const { bi } = useI18n();
  const isStaff = user.role === 'admin' || user.role === 'operator';

  const meta: Record<AppTab, { title: string; subtitle: string }> = {
    farm: {
      title: isStaff ? bi('Xưởng in 3D', 'Print Fleet') : bi('Máy in của tôi', 'My Printers'),
      subtitle: isStaff
        ? bi('Giám sát nhiệt độ, camera và tiến độ thời gian thực', 'Live telemetry & floor operations')
        : bi('Các máy in trong phiên thuê đang hoạt động', 'Printers assigned to your active rental'),
    },
    slicer: {
      title: 'Slicer Studio',
      subtitle: bi('Cắt lớp 3D và tối ưu thông số in', '3D slicing workspace'),
    },
    farmloop: {
      title: 'FarmLoop Auto-Eject',
      subtitle: bi(
        'Lặp vòng 24/7, đẩy mẫu bằng đầu in & phân tích camera bàn sạch',
        '24/7 loop preprocessor, toolhead push & camera bed vision',
      ),
    },
    queue: {
      title: bi('Hàng đợi in', 'Print Queue'),
      subtitle: bi('Điều phối lệnh in tự động và ưu tiên chạy máy', 'Auto-dispatch and job queue'),
    },
    orders: {
      title: bi('Đơn hàng sản xuất', 'Production Orders'),
      subtitle: bi('Báo giá STL, gộp bàn in và kiểm soát 6 giai đoạn', 'STL intake, batching & lifecycle'),
    },
    spools: {
      title: bi('Kho cuộn nhựa', 'Filament Inventory'),
      subtitle: bi('Tồn kho màu sắc và tự động trừ gram theo khe AMS', 'Spool rack & AMS auto-deduction'),
    },
    analytics: {
      title: bi('Thống kê vận hành', 'Farm Analytics'),
      subtitle: bi('Hiệu suất máy in, tỉ lệ đạt và doanh thu', 'Utilization, reliability & revenue'),
    },
    dataset: {
      title: bi('Kho Dataset & Tri thức', 'Dataset & Knowledge Hub'),
      subtitle: bi(
        'Kiểm tra QC mẫu in, AI Vision và thư viện xưởng',
        'QC capture, AI vision & knowledge base',
      ),
    },
    rentals: {
      title: bi('Phiên thuê máy từ xa', 'Remote Rentals'),
      subtitle: bi('Cấp quyền truy cập theo khung giờ và ngưỡng nhiệt', 'Timed renter access & thermal caps'),
    },
    devices: {
      title: bi('Thiết bị & AI Agent', 'Devices & AI Agent'),
      subtitle: bi(
        'Quét LAN tiếp nhận máy, giới hạn phần cứng và API key',
        'LAN discovery, limits & API keys',
      ),
    },
    account: {
      title: bi('Trang cá nhân & Cài đặt', 'Account & Settings'),
      subtitle: bi(
        'Hồ sơ tài khoản, bảo mật và tùy chọn hiển thị',
        'Profile, security & display preferences',
      ),
    },
  };

  const current = meta[tab];
  const showAddPrinterCta = isStaff && !selectedPrinterName && (tab === 'farm' || tab === 'devices');

  return (
    <header className="sticky top-0 z-30 flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-border/75 bg-background/85 px-4 backdrop-blur-md lg:px-7">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label={bi('Mở menu điều hướng', 'Open navigation menu')}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden cursor-pointer"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        {selectedPrinterName ? (
          <nav
            aria-label={bi('Đường dẫn hiện tại', 'Breadcrumb')}
            className="flex min-w-0 items-center gap-1.5 text-sm"
          >
            <button
              type="button"
              onClick={onBackToFleet}
              className="rounded px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              {isStaff ? bi('Xưởng in', 'Fleet') : bi('Máy của tôi', 'My Printers')}
            </button>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" aria-hidden="true" />
            <h1 className="truncate font-semibold tracking-tight text-foreground">{selectedPrinterName}</h1>
          </nav>
        ) : (
          <div className="flex min-w-0 items-baseline gap-2.5">
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-foreground">
              {current.title}
            </h1>
            <p className="hidden truncate text-xs text-muted-foreground/85 md:block">{current.subtitle}</p>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div
          role="status"
          aria-live="polite"
          className="inline-flex h-7 items-center gap-1.5 px-2 text-xs text-muted-foreground"
        >
          <span
            className={cn('h-2 w-2 rounded-full', wsOnline ? 'bg-emerald-500' : 'bg-rose-500')}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">
            {wsOnline ? bi('Trực tuyến', 'Live') : bi('Mất kết nối', 'Offline')}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={bi('Đổi giao diện Sáng/Tối', 'Toggle color theme')}
          title={
            theme === 'dark'
              ? bi('Chuyển sang Light Mode', 'Switch to Light Mode')
              : bi('Chuyển sang Dark Mode', 'Switch to Dark Mode')
          }
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {showAddPrinterCta && (
          <Button type="button" size="xs" onClick={onOpenAddPrinter} className="ml-1">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{bi('Thêm máy', 'Add Printer')}</span>
          </Button>
        )}
      </div>
    </header>
  );
}
