import { AlertCircle, Cpu, Eye, EyeOff, Loader2, Moon, Sun } from 'lucide-react';
import { type FormEvent, type KeyboardEvent, useState } from 'react';
import { api, setAuthToken } from '@/api';
import { Button } from '@/components/ui/button';
import { BuildPlateBlueprintSvg } from '@/components/ui/cad-blueprint';
import { Input, Label } from '@/components/ui/input';
import { LanguageToggle, useI18n } from '@/lib/i18n';
import type { AuthUser } from '@/types';

interface Props {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

const SUPPORTED_BRANDS = [
  { name: 'Elegoo', dotClass: 'bg-blue-500' },
  { name: 'Anycubic', dotClass: 'bg-orange-500' },
  { name: 'Bambu Lab', dotClass: 'bg-emerald-500' },
] as const;

export function LoginView({ theme, onToggleTheme, onAuthenticated }: Props) {
  const { bi } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePasswordKeyState = (e: KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState('CapsLock'));
  };

  const formatAuthError = (raw: string): string => {
    const low = raw.toLowerCase();
    if (low.includes('invalid credentials') || low.includes('unauthorized')) {
      return bi(
        'Email hoặc mật khẩu chưa đúng, hoặc tài khoản đã bị tạm khóa.',
        'Incorrect email or password, or your account has been disabled.',
      );
    }
    if (low.includes('too many') || low.includes('rate')) {
      return bi(
        'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi 1 phút rồi thử lại.',
        'Too many sign-in attempts. Please wait a minute and try again.',
      );
    }
    return raw;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(email.trim(), password);
      setAuthToken(res.accessToken);
      onAuthenticated(res.user);
    } catch (err) {
      setError(formatAuthError((err as Error).message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-dvh grid-cols-1 bg-background text-foreground lg:grid-cols-[1.12fr_1fr]">
      {/* Left Architectural CAD Stage (Desktop) */}
      <aside className="relative hidden flex-col justify-between border-r border-border/80 bg-sidebar px-10 py-9 lg:flex xl:px-14 xl:py-11">
        {/* Top brand mark */}
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Cpu className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-foreground" translate="no">
            Badee
          </span>
        </div>

        {/* Center headline + genuine build-plate vector geometry */}
        <div className="my-auto max-w-[500px] space-y-8 py-8">
          <div className="space-y-3">
            <h1 className="text-[30px] font-semibold leading-[1.16] tracking-[-0.03em] text-foreground text-balance xl:text-[34px]">
              {bi(
                'Điều phối xưởng in 3D đa hãng trên một mặt phẳng.',
                'Multi-brand 3D print farm control on one plane.',
              )}
            </h1>
            <p className="max-w-[44ch] text-sm leading-relaxed text-muted-foreground">
              {bi(
                'Giám sát nhiệt độ, cắt lớp đa vật liệu, tự động điều phối hàng đợi và phân tách quyền thuê máy ngay trên mạng LAN xưởng.',
                'Real-time telemetry, multi-material slicing, automated job dispatch, and hardware-safe rental isolation over your local LAN.',
              )}
            </p>
          </div>

          <div className="py-1">
            <BuildPlateBlueprintSvg />
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border/75 pt-5">
            {SUPPORTED_BRANDS.map((brand) => (
              <span
                key={brand.name}
                className="inline-flex items-center gap-2 text-xs font-medium text-foreground/85"
              >
                <span className={`h-2 w-2 rounded-full ${brand.dotClass}`} aria-hidden="true" />
                <span>{brand.name}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Quiet protocol footer */}
        <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular">
          <span>LAN-first · MQTT · SDCP · FTPS</span>
          <span>Hardware Safety Gate</span>
        </div>
      </aside>

      {/* Right Open Sign-In Canvas — zero floating card box */}
      <div className="flex flex-col justify-between px-6 py-6 sm:px-10 lg:px-12 lg:py-9">
        {/* Top utility strip (brand mark on mobile, language + theme on right) */}
        <div className="flex items-center justify-between lg:justify-end">
          <div className="flex items-center gap-2.5 lg:hidden">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Cpu className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-foreground" translate="no">
              Badee
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <LanguageToggle compact />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={bi('Đổi giao diện Sáng/Tối', 'Toggle color theme')}
              title={
                theme === 'dark'
                  ? bi('Chuyển sang nền Sáng', 'Switch to Light theme')
                  : bi('Chuyển sang nền Tối', 'Switch to Dark theme')
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Centered sign-in form */}
        <main className="mx-auto my-auto w-full max-w-[360px] py-10">
          <div className="mb-8 space-y-1.5">
            <h2 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
              {bi('Đăng nhập', 'Sign in')}
            </h2>
            <p className="text-sm text-muted-foreground">
              {bi(
                'Nhập tài khoản để vào bảng điều khiển xưởng hoặc phiên thuê máy.',
                'Enter your credentials to access the console or your rental session.',
              )}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-md border border-destructive/35 bg-destructive/10 px-3.5 py-2.5 text-xs leading-relaxed text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="login-email">{bi('Email đăng nhập', 'Email')}</Label>
              <Input
                id="login-email"
                name="email"
                type="email"
                required
                autoFocus
                spellCheck={false}
                autoComplete="username"
                placeholder="name@printfarm.local"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                className="h-10"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password">{bi('Mật khẩu', 'Password')}</Label>
              <div className="relative">
                <Input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder={bi('Nhập mật khẩu của bạn', 'Enter your password')}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  onKeyUp={handlePasswordKeyState}
                  onKeyDown={handlePasswordKeyState}
                  className="h-10 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={
                    showPassword ? bi('Ẩn mật khẩu', 'Hide password') : bi('Hiện mật khẩu', 'Show password')
                  }
                  className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {capsLockOn && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  {bi('Caps Lock đang bật.', 'Caps Lock is on.')}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="h-10 w-full gap-2 text-sm font-medium"
              disabled={loading || !email.trim() || !password}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{bi('Đang xác thực…', 'Signing in…')}</span>
                </>
              ) : (
                <span>{bi('Đăng nhập', 'Sign in')}</span>
              )}
            </Button>
          </form>

          <p className="mt-8 border-t border-border/70 pt-5 text-xs leading-relaxed text-muted-foreground">
            {bi(
              'Hỗ trợ đăng nhập cho Quản trị viên, Vận hành viên và Khách thuê máy. Liên hệ quản trị xưởng nếu cần cấp lại mật khẩu.',
              'Supports Administrator, Operator, and Renter accounts. Contact your farm administrator for password resets.',
            )}
          </p>
        </main>

        {/* Bottom mobile brand footnote */}
        <div className="flex items-center justify-between text-[11px] text-muted-foreground lg:justify-end">
          <div className="flex items-center gap-3 lg:hidden">
            {SUPPORTED_BRANDS.map((brand) => (
              <span key={brand.name} className="inline-flex items-center gap-1.5">
                <span className={`h-1.5 w-1.5 rounded-full ${brand.dotClass}`} aria-hidden="true" />
                <span>{brand.name}</span>
              </span>
            ))}
          </div>
          <span translate="no">Badee PrintFarm</span>
        </div>
      </div>
    </div>
  );
}
