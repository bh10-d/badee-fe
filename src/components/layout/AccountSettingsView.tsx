import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LayoutGrid,
  List,
  Lock,
  LogOut,
  Moon,
  PanelLeft,
  PanelLeftClose,
  Plus,
  Shield,
  SlidersHorizontal,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api, setAuthToken } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CadEmptyState } from '@/components/ui/cad-blueprint';
import { Input, Label, Select } from '@/components/ui/input';
import { SubTabBar, type SubTabItem } from '@/components/ui/sub-tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AuthUser, UserRole } from '@/types';

type AccountSection = 'profile' | 'preferences' | 'system_accounts' | 'customer_accounts';
type SystemStaffRole = 'admin' | 'operator';

interface Props {
  user: AuthUser;
  users: AuthUser[];
  theme: 'dark' | 'light';
  sidebarCollapsed: boolean;
  onSetTheme: (next: 'dark' | 'light') => void;
  onSetSidebarCollapsed: (next: boolean) => void;
  onUserUpdated: (user: AuthUser) => void;
  onUsersChanged: () => void;
  onSignOut: () => void;
}

function getPasswordStrength(password: string): { level: 0 | 1 | 2 | 3; labelVi: string; labelEn: string } {
  if (!password) return { level: 0, labelVi: '', labelEn: '' };
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12 || (/[a-z]/.test(password) && /[A-Z]/.test(password))) score++;
  if (/\d/.test(password) && /[^a-zA-Z0-9]/.test(password)) score++;
  if (score <= 1)
    return {
      level: 1,
      labelVi: 'Cơ bản (nên thêm số hoặc ký tự đặc biệt)',
      labelEn: 'Basic (add numbers or symbols)',
    };
  if (score === 2) return { level: 2, labelVi: 'Khá mạnh', labelEn: 'Good' };
  return { level: 3, labelVi: 'Rất mạnh', labelEn: 'Strong' };
}

function formatDateShort(iso?: string): string {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function AccountSettingsView({
  user,
  users,
  theme,
  sidebarCollapsed,
  onSetTheme,
  onSetSidebarCollapsed,
  onUserUpdated,
  onUsersChanged,
  onSignOut,
}: Props) {
  const { bi, lang, setLang } = useI18n();
  const isAdmin = user.role === 'admin';

  const [section, setSection] = useState<AccountSection>('profile');

  // Profile form
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setName(user.name);
    setEmail(user.email);
  }, [user.name, user.email]);

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Local workspace preferences
  const [defaultFleetView, setDefaultFleetView] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem('badee-fleet-view') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });

  // Admin account management (strictly separated: system staff vs customer accounts)
  const [showCreateStaffForm, setShowCreateStaffForm] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState<SystemStaffRole>('operator');
  const [staffPassword, setStaffPassword] = useState('');

  const [showCreateCustomerForm, setShowCreateCustomerForm] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPassword, setCustomerPassword] = useState('');

  const [memberBusyId, setMemberBusyId] = useState<string | null>(null);
  const [memberFeedback, setMemberFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const systemUsers = useMemo(
    () => users.filter((u) => u.role === 'admin' || u.role === 'operator'),
    [users],
  );
  const customerUsers = useMemo(() => users.filter((u) => u.role === 'renter'), [users]);

  const profileDirty = name.trim() !== user.name || email.trim().toLowerCase() !== user.email.toLowerCase();
  const pwStrength = useMemo(() => getPasswordStrength(newPassword), [newPassword]);
  const pwMismatch = confirmPassword.length > 0 && confirmPassword !== newPassword;
  const userInitial = (user.name || user.email || 'U').trim().charAt(0).toUpperCase();

  const roleMeta = (role: UserRole) => {
    if (role === 'admin') {
      return {
        label: bi('Quản trị viên', 'Administrator'),
        variant: 'default' as const,
        scope: bi(
          'Toàn quyền quản trị xưởng, cấu hình phần cứng, AI Agent và quản lý thành viên.',
          'Full access to fleet control, hardware limits, AI agents, and team accounts.',
        ),
      };
    }
    if (role === 'operator') {
      return {
        label: bi('Vận hành viên', 'Operator'),
        variant: 'secondary' as const,
        scope: bi(
          'Vận hành máy in, cắt lớp Slicer Studio, điều phối hàng đợi, đơn hàng và kho nhựa.',
          'Operate printers, slice jobs, dispatch queues, orders, and filament inventory.',
        ),
      };
    }
    return {
      label: bi('Khách thuê', 'Renter'),
      variant: 'outline' as const,
      scope: bi(
        'Điều khiển máy in được cấp trong phiên thuê đang hiệu lực theo giới hạn an toàn.',
        'Control printers assigned to active rental sessions within thermal safety limits.',
      ),
    };
  };

  const tabs: SubTabItem<AccountSection>[] = useMemo(() => {
    const list: SubTabItem<AccountSection>[] = [
      { id: 'profile', label: bi('Hồ sơ & Bảo mật', 'Profile & Security'), icon: User },
      {
        id: 'preferences',
        label: bi('Giao diện & Thói quen', 'Display & Preferences'),
        icon: SlidersHorizontal,
      },
    ];
    if (isAdmin) {
      list.push(
        {
          id: 'system_accounts',
          label: bi('Tài khoản hệ thống', 'System Accounts'),
          icon: Shield,
          count: systemUsers.length,
        },
        {
          id: 'customer_accounts',
          label: bi('Tài khoản khách', 'Customer Accounts'),
          icon: Users,
          count: customerUsers.length,
        },
      );
    }
    return list;
  }, [bi, isAdmin, systemUsers.length, customerUsers.length]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    if (trimmedName.length < 2) {
      setProfileFeedback({
        type: 'err',
        text: bi('Tên hiển thị cần tối thiểu 2 ký tự.', 'Display name must be at least 2 characters.'),
      });
      return;
    }
    setProfileSaving(true);
    try {
      const res = await api.updateProfile({ name: trimmedName, email: trimmedEmail });
      setAuthToken(res.accessToken);
      onUserUpdated(res.user);
      setProfileFeedback({
        type: 'ok',
        text: bi('Đã lưu thông tin tài khoản.', 'Account profile updated.'),
      });
    } catch (err) {
      setProfileFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);
    if (newPassword.length < 8) {
      setPwFeedback({
        type: 'err',
        text: bi('Mật khẩu mới cần tối thiểu 8 ký tự.', 'New password must be at least 8 characters.'),
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwFeedback({
        type: 'err',
        text: bi('Mật khẩu xác nhận không khớp.', 'Confirmation password does not match.'),
      });
      return;
    }
    setPwSaving(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwFeedback({
        type: 'ok',
        text: bi('Đã cập nhật mật khẩu thành công.', 'Password changed successfully.'),
      });
    } catch (err) {
      setPwFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setPwSaving(false);
    }
  };

  const handleSetFleetView = (next: 'grid' | 'list') => {
    setDefaultFleetView(next);
    try {
      localStorage.setItem('badee-fleet-view', next);
    } catch {
      /* ignore storage errors */
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setMemberFeedback(null);
    setMemberBusyId('__create_staff__');
    try {
      await api.createSystemUser({
        name: staffName.trim(),
        email: staffEmail.trim().toLowerCase(),
        password: staffPassword,
        role: staffRole,
      });
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      setStaffRole('operator');
      setShowCreateStaffForm(false);
      setMemberFeedback({
        type: 'ok',
        text: bi('Đã tạo tài khoản hệ thống mới.', 'New system account created.'),
      });
      onUsersChanged();
    } catch (err) {
      setMemberFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setMemberBusyId(null);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setMemberFeedback(null);
    setMemberBusyId('__create_customer__');
    try {
      await api.createCustomerUser({
        name: customerName.trim(),
        email: customerEmail.trim().toLowerCase(),
        password: customerPassword,
      });
      setCustomerName('');
      setCustomerEmail('');
      setCustomerPassword('');
      setShowCreateCustomerForm(false);
      setMemberFeedback({
        type: 'ok',
        text: bi('Đã tạo tài khoản khách thuê mới.', 'New customer account created.'),
      });
      onUsersChanged();
    } catch (err) {
      setMemberFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setMemberBusyId(null);
    }
  };

  const handleUpdateSystemUser = async (
    targetId: string,
    patch: { role?: SystemStaffRole; isActive?: boolean },
  ) => {
    setMemberFeedback(null);
    setMemberBusyId(targetId);
    try {
      await api.updateSystemUser(targetId, patch);
      onUsersChanged();
    } catch (err) {
      setMemberFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setMemberBusyId(null);
    }
  };

  const handleUpdateCustomerUser = async (targetId: string, patch: { isActive: boolean }) => {
    setMemberFeedback(null);
    setMemberBusyId(targetId);
    try {
      await api.updateCustomerUser(targetId, patch);
      onUsersChanged();
    } catch (err) {
      setMemberFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setMemberBusyId(null);
    }
  };

  const currentRole = roleMeta(user.role);

  return (
    <div className="space-y-6">
      <SubTabBar
        items={tabs}
        value={section}
        onChange={(next) => {
          setSection(next);
          setMemberFeedback(null);
        }}
        ariaLabel={bi('Mục cài đặt cá nhân', 'Account settings sections')}
      />

      {section === 'profile' && (
        <div className="space-y-8">
          {/* Identity Summary Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-6">
            <div className="flex items-center gap-4">
              <span
                className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/14 text-lg font-semibold text-primary"
                aria-hidden="true"
              >
                {userInitial}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold tracking-tight text-foreground">{user.name}</h2>
                  <Badge variant={currentRole.variant}>{currentRole.label}</Badge>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                  <span>{user.email}</span>
                  {user.createdAt && (
                    <span className="tabular">
                      · {bi('Tham gia', 'Joined')} {formatDateShort(user.createdAt)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
              <span>{bi('Tài khoản đang hoạt động', 'Active account')}</span>
            </div>
          </div>

          {/* Section 1: Account Info */}
          <section className="grid grid-cols-1 gap-6 border-b border-border/70 pb-8 md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)]">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-foreground">
                {bi('Thông tin cơ bản', 'Basic Information')}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {bi(
                  'Tên hiển thị trên nhật ký lệnh in và địa chỉ email dùng để đăng nhập hệ thống.',
                  'Display name shown in print logs and email used to sign in.',
                )}
              </p>
            </div>

            <form onSubmit={(e) => void handleSaveProfile(e)} className="max-w-lg space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="account-name">{bi('Tên hiển thị', 'Display name')}</Label>
                <Input
                  id="account-name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setProfileFeedback(null);
                  }}
                  placeholder="Farm Administrator"
                  maxLength={100}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="account-email">{bi('Email đăng nhập', 'Sign-in email')}</Label>
                <Input
                  id="account-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setProfileFeedback(null);
                  }}
                  placeholder="admin@farm.local"
                  maxLength={160}
                  required
                />
              </div>

              {profileFeedback && (
                <p
                  role={profileFeedback.type === 'err' ? 'alert' : 'status'}
                  className={cn(
                    'flex items-center gap-1.5 text-xs',
                    profileFeedback.type === 'ok'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-destructive',
                  )}
                >
                  {profileFeedback.type === 'ok' && (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{profileFeedback.text}</span>
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <Button type="submit" size="sm" disabled={profileSaving || !profileDirty}>
                  {profileSaving ? bi('Đang lưu…', 'Saving…') : bi('Lưu thay đổi', 'Save changes')}
                </Button>
                {profileDirty && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setName(user.name);
                      setEmail(user.email);
                      setProfileFeedback(null);
                    }}
                  >
                    {bi('Hoàn tác', 'Reset')}
                  </Button>
                )}
              </div>
            </form>
          </section>

          {/* Section 2: Password & Security */}
          <section className="grid grid-cols-1 gap-6 border-b border-border/70 pb-8 md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)]">
            <div className="space-y-1">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <KeyRound className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                {bi('Đổi mật khẩu', 'Change Password')}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {bi(
                  'Sử dụng mật khẩu tối thiểu 8 ký tự. Mật khẩu được băm an toàn bằng scrypt trên máy chủ.',
                  'Use at least 8 characters. Passwords are salted and hashed with scrypt on the server.',
                )}
              </p>
            </div>

            <form onSubmit={(e) => void handleChangePassword(e)} className="max-w-lg space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="account-cur-pw">{bi('Mật khẩu hiện tại', 'Current password')}</Label>
                <div className="relative">
                  <Input
                    id="account-cur-pw"
                    type={showCurrentPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      setPwFeedback(null);
                    }}
                    className="pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw((v) => !v)}
                    aria-label={
                      showCurrentPw
                        ? bi('Ẩn mật khẩu', 'Hide password')
                        : bi('Hiện mật khẩu', 'Show password')
                    }
                    className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                  >
                    {showCurrentPw ? (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="account-new-pw">{bi('Mật khẩu mới', 'New password')}</Label>
                <div className="relative">
                  <Input
                    id="account-new-pw"
                    type={showNewPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setPwFeedback(null);
                    }}
                    minLength={8}
                    maxLength={128}
                    className="pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    aria-label={
                      showNewPw ? bi('Ẩn mật khẩu', 'Hide password') : bi('Hiện mật khẩu', 'Show password')
                    }
                    className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                  >
                    {showNewPw ? (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {newPassword.length > 0 && (
                  <div className="space-y-1 pt-1">
                    <div className="grid grid-cols-3 gap-1.5">
                      {[1, 2, 3].map((step) => (
                        <span
                          key={step}
                          className={cn(
                            'h-1 rounded-full transition-colors',
                            pwStrength.level >= step
                              ? pwStrength.level === 1
                                ? 'bg-amber-500'
                                : pwStrength.level === 2
                                  ? 'bg-sky-500'
                                  : 'bg-emerald-500'
                              : 'bg-muted',
                          )}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {bi(pwStrength.labelVi, pwStrength.labelEn)}
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="account-confirm-pw">
                  {bi('Nhập lại mật khẩu mới', 'Confirm new password')}
                </Label>
                <Input
                  id="account-confirm-pw"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setPwFeedback(null);
                  }}
                  required
                />
                {pwMismatch && (
                  <p className="text-[11px] text-destructive">
                    {bi('Mật khẩu nhập lại chưa khớp.', 'Passwords do not match.')}
                  </p>
                )}
              </div>

              {pwFeedback && (
                <p
                  role={pwFeedback.type === 'err' ? 'alert' : 'status'}
                  className={cn(
                    'flex items-center gap-1.5 text-xs',
                    pwFeedback.type === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive',
                  )}
                >
                  {pwFeedback.type === 'ok' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                  <span>{pwFeedback.text}</span>
                </p>
              )}

              <div className="pt-1">
                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    pwSaving || !currentPassword || newPassword.length < 8 || pwMismatch || !confirmPassword
                  }
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  {pwSaving ? bi('Đang cập nhật…', 'Updating…') : bi('Cập nhật mật khẩu', 'Update password')}
                </Button>
              </div>
            </form>
          </section>

          {/* Section 3: Permissions & Session */}
          <section className="grid grid-cols-1 gap-6 pb-4 md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)]">
            <div className="space-y-1">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Shield className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                {bi('Quyền hạn & Phiên đăng nhập', 'Permissions & Session')}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {bi(
                  'Phạm vi thao tác được cấp cho vai trò hiện tại trên hệ thống.',
                  'Scope granted to your active account role.',
                )}
              </p>
            </div>

            <div className="max-w-lg space-y-4">
              <p className="text-xs leading-relaxed text-foreground/85">{currentRole.scope}</p>
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onSignOut}
                  className="text-destructive hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  {bi('Đăng xuất khỏi thiết bị này', 'Sign out on this device')}
                </Button>
              </div>
            </div>
          </section>
        </div>
      )}

      {section === 'preferences' && (
        <div className="space-y-8">
          {/* Theme */}
          <section className="grid grid-cols-1 gap-6 border-b border-border/70 pb-8 md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)]">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-foreground">
                {bi('Chủ đề giao diện', 'Appearance')}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {bi(
                  'Đồng bộ toàn bộ Xưởng in, Printer Console và không gian cắt lớp Slicer Studio.',
                  'Synced across Print Fleet, Printer Console, and Slicer Studio.',
                )}
              </p>
            </div>

            <div className="grid max-w-lg grid-cols-2 gap-3">
              {(
                [
                  {
                    id: 'light' as const,
                    label: bi('Sáng (Light)', 'Light'),
                    icon: Sun,
                    previewBg: 'bg-[#f8f9fb] border-[#dfe2e8]',
                    previewSidebar: 'bg-[#eff1f5]',
                    previewBar: 'bg-[#2563eb]',
                    previewLine: 'bg-[#d4d8e1]',
                  },
                  {
                    id: 'dark' as const,
                    label: bi('Tối (Dark)', 'Dark'),
                    icon: Moon,
                    previewBg: 'bg-[#0e1015] border-[#262a35]',
                    previewSidebar: 'bg-[#151821]',
                    previewBar: 'bg-[#3b82f6]',
                    previewLine: 'bg-[#2d3240]',
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSetTheme(opt.id)}
                    aria-pressed={active}
                    className={cn(
                      'group flex flex-col gap-2.5 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                      active ? 'border-primary bg-primary/5' : 'border-border/80 hover:border-border-strong',
                    )}
                  >
                    <div
                      className={cn('flex h-14 w-full overflow-hidden rounded-md border', opt.previewBg)}
                      aria-hidden="true"
                    >
                      <div className={cn('w-7 shrink-0 p-1.5 space-y-1', opt.previewSidebar)}>
                        <div className={cn('h-1.5 w-3 rounded-sm', opt.previewBar)} />
                        <div className={cn('h-1 w-4 rounded-sm', opt.previewLine)} />
                        <div className={cn('h-1 w-3.5 rounded-sm', opt.previewLine)} />
                      </div>
                      <div className="flex-1 p-2 space-y-1.5">
                        <div className={cn('h-1.5 w-12 rounded-sm', opt.previewLine)} />
                        <div className="grid grid-cols-2 gap-1">
                          <div className={cn('h-5 rounded-sm opacity-60', opt.previewLine)} />
                          <div className={cn('h-5 rounded-sm opacity-60', opt.previewLine)} />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <Icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        {opt.label}
                      </span>
                      {active && <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Language */}
          <section className="grid grid-cols-1 gap-6 border-b border-border/70 pb-8 md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)]">
            <div className="space-y-1">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Globe className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                {bi('Ngôn ngữ hiển thị', 'Language')}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {bi(
                  'Áp dụng tức thì cho toàn bộ giao diện, chẩn đoán AI và báo lỗi.',
                  'Applies immediately to UI labels, AI diagnostics, and notifications.',
                )}
              </p>
            </div>

            <div className="grid max-w-lg grid-cols-2 gap-3">
              {(
                [
                  { code: 'vi' as const, title: 'Tiếng Việt', sub: 'Việt Nam (VI)' },
                  { code: 'en' as const, title: 'English', sub: 'International (EN)' },
                ] as const
              ).map((item) => {
                const active = lang === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLang(item.code)}
                    aria-pressed={active}
                    className={cn(
                      'flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                      active ? 'border-primary bg-primary/5' : 'border-border/80 hover:border-border-strong',
                    )}
                  >
                    <div>
                      <div className="text-xs font-medium text-foreground">{item.title}</div>
                      <div className="text-[11px] text-muted-foreground">{item.sub}</div>
                    </div>
                    {active && <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Fleet View & Sidebar density */}
          <section className="grid grid-cols-1 gap-6 pb-4 md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)]">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-foreground">
                {bi('Bố cục làm việc mặc định', 'Workspace Layout')}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {bi(
                  'Lưu cục bộ trên trình duyệt này cho thói quen giám sát hàng ngày.',
                  'Saved locally on this browser for your daily monitoring workflow.',
                )}
              </p>
            </div>

            <div className="max-w-lg space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-medium text-foreground">
                  {bi('Chế độ hiển thị Xưởng in', 'Default Fleet View')}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      {
                        id: 'grid' as const,
                        label: bi('Dạng thẻ trực quan', 'Visual cards'),
                        icon: LayoutGrid,
                      },
                      { id: 'list' as const, label: bi('Dạng bảng gọn', 'Compact table'), icon: List },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = defaultFleetView === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSetFleetView(opt.id)}
                        aria-pressed={active}
                        className={cn(
                          'flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                          active
                            ? 'border-primary bg-primary/5 text-foreground'
                            : 'border-border/80 text-muted-foreground hover:border-border-strong hover:text-foreground',
                        )}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          {opt.label}
                        </span>
                        {active && <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-foreground">
                  {bi('Thanh điều hướng bên trái', 'Left Navigation Sidebar')}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      { collapsed: false, label: bi('Mở rộng đầy đủ', 'Expanded'), icon: PanelLeft },
                      {
                        collapsed: true,
                        label: bi('Thu gọn biểu tượng', 'Compact icons'),
                        icon: PanelLeftClose,
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = sidebarCollapsed === opt.collapsed;
                    return (
                      <button
                        key={String(opt.collapsed)}
                        type="button"
                        onClick={() => onSetSidebarCollapsed(opt.collapsed)}
                        aria-pressed={active}
                        className={cn(
                          'flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                          active
                            ? 'border-primary bg-primary/5 text-foreground'
                            : 'border-border/80 text-muted-foreground hover:border-border-strong hover:text-foreground',
                        )}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          {opt.label}
                        </span>
                        {active && <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {section === 'system_accounts' && isAdmin && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {bi('Tài khoản hệ thống (Nội bộ)', 'System Staff Accounts')}
              </h3>
              <p className="text-xs text-muted-foreground">
                {bi(
                  'Quản trị viên và Vận hành viên nội bộ xưởng in. Chỉ phân quyền trong phạm vi hệ thống.',
                  'Internal administrators and floor operators. Role changes stay strictly within system staff.',
                )}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={showCreateStaffForm ? 'ghost' : 'default'}
              onClick={() => {
                setShowCreateStaffForm((v) => !v);
                setMemberFeedback(null);
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {showCreateStaffForm
                ? bi('Đóng biểu mẫu', 'Cancel')
                : bi('Thêm tài khoản hệ thống', 'Add staff account')}
            </Button>
          </div>

          {memberFeedback && (
            <p
              role={memberFeedback.type === 'err' ? 'alert' : 'status'}
              className={cn(
                'flex items-center gap-1.5 text-xs',
                memberFeedback.type === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive',
              )}
            >
              {memberFeedback.type === 'ok' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{memberFeedback.text}</span>
            </p>
          )}

          {showCreateStaffForm && (
            <form
              onSubmit={(e) => void handleCreateStaff(e)}
              className="grid grid-cols-1 gap-3 border-y border-border/75 py-4 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div className="space-y-1">
                <Label htmlFor="new-staff-name">{bi('Họ tên', 'Name')}</Label>
                <Input
                  id="new-staff-name"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder={bi('Nguyễn Văn A', 'Alex Nguyen')}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-staff-email">Email</Label>
                <Input
                  id="new-staff-email"
                  type="email"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="operator@farm.local"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-staff-pw">{bi('Mật khẩu ban đầu', 'Initial password')}</Label>
                <Input
                  id="new-staff-pw"
                  type="password"
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder={bi('Tối thiểu 8 ký tự', 'Min 8 chars')}
                  minLength={8}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-staff-role">{bi('Quyền hệ thống', 'System role')}</Label>
                <Select
                  id="new-staff-role"
                  value={staffRole}
                  onChange={(e) => setStaffRole(e.target.value as SystemStaffRole)}
                >
                  <option value="operator">{bi('Vận hành viên', 'Operator')}</option>
                  <option value="admin">{bi('Quản trị viên', 'Administrator')}</option>
                </Select>
              </div>
              <div className="flex items-end">
                <Button
                  type="submit"
                  size="sm"
                  className="w-full"
                  disabled={memberBusyId === '__create_staff__'}
                >
                  {memberBusyId === '__create_staff__'
                    ? bi('Đang tạo…', 'Creating…')
                    : bi('Tạo tài khoản', 'Create')}
                </Button>
              </div>
            </form>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bi('Nhân sự', 'Staff member')}</TableHead>
                <TableHead>{bi('Quyền hệ thống', 'System role')}</TableHead>
                <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
                <TableHead>{bi('Ngày tạo', 'Created')}</TableHead>
                <TableHead className="text-right">{bi('Thao tác', 'Action')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {systemUsers.map((u) => {
                const isSelf = u.id === user.id;
                const active = u.isActive !== false;
                const busy = memberBusyId === u.id;
                return (
                  <TableRow key={u.id} className={cn(!active && 'opacity-60')}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">{u.name}</span>
                        {isSelf && <Badge variant="secondary">{bi('Bạn', 'You')}</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </TableCell>
                    <TableCell className="w-[180px]">
                      {isSelf ? (
                        <Badge variant="default">{roleMeta(u.role).label}</Badge>
                      ) : (
                        <Select
                          aria-label={`${bi('Quyền hệ thống của', 'System role for')} ${u.name}`}
                          value={u.role}
                          disabled={busy}
                          onChange={(e) =>
                            void handleUpdateSystemUser(u.id, { role: e.target.value as SystemStaffRole })
                          }
                          className="h-8 text-xs"
                        >
                          <option value="admin">{bi('Quản trị viên', 'Administrator')}</option>
                          <option value="operator">{bi('Vận hành viên', 'Operator')}</option>
                        </Select>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={active ? 'success' : 'secondary'}>
                        {active ? bi('Hoạt động', 'Active') : bi('Đã khóa', 'Disabled')}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular">
                      {formatDateShort(u.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      {!isSelf ? (
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void handleUpdateSystemUser(u.id, { isActive: !active })}
                          className={
                            active
                              ? 'text-muted-foreground hover:text-destructive'
                              : 'text-emerald-600 hover:text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {active ? bi('Tạm khóa', 'Disable') : bi('Mở khóa', 'Enable')}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground/60">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {section === 'customer_accounts' && isAdmin && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {bi('Tài khoản khách', 'Customer Accounts')}
              </h3>
              <p className="text-xs text-muted-foreground">
                {bi(
                  'Tài khoản khách mặc định cố định ở vai trò Khách thuê, không thể chỉnh quyền hay nâng lên quản trị hệ thống.',
                  'Customer accounts are fixed to the Renter role by default and cannot be promoted to system staff.',
                )}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={showCreateCustomerForm ? 'ghost' : 'default'}
              onClick={() => {
                setShowCreateCustomerForm((v) => !v);
                setMemberFeedback(null);
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {showCreateCustomerForm
                ? bi('Đóng biểu mẫu', 'Cancel')
                : bi('Tạo tài khoản khách', 'Add customer')}
            </Button>
          </div>

          {memberFeedback && (
            <p
              role={memberFeedback.type === 'err' ? 'alert' : 'status'}
              className={cn(
                'flex items-center gap-1.5 text-xs',
                memberFeedback.type === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive',
              )}
            >
              {memberFeedback.type === 'ok' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{memberFeedback.text}</span>
            </p>
          )}

          {showCreateCustomerForm && (
            <form
              onSubmit={(e) => void handleCreateCustomer(e)}
              className="grid grid-cols-1 gap-3 border-y border-border/75 py-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="space-y-1">
                <Label htmlFor="new-customer-name">{bi('Tên khách hàng', 'Customer name')}</Label>
                <Input
                  id="new-customer-name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={bi('Trần Minh B', 'Minh Tran')}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-customer-email">Email</Label>
                <Input
                  id="new-customer-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="khach@example.com"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-customer-pw">{bi('Mật khẩu ban đầu', 'Initial password')}</Label>
                <Input
                  id="new-customer-pw"
                  type="password"
                  value={customerPassword}
                  onChange={(e) => setCustomerPassword(e.target.value)}
                  placeholder={bi('Tối thiểu 8 ký tự', 'Min 8 chars')}
                  minLength={8}
                  required
                />
              </div>
              <div className="flex items-end">
                <Button
                  type="submit"
                  size="sm"
                  className="w-full"
                  disabled={memberBusyId === '__create_customer__'}
                >
                  {memberBusyId === '__create_customer__'
                    ? bi('Đang tạo…', 'Creating…')
                    : bi('Tạo tài khoản khách', 'Create customer')}
                </Button>
              </div>
            </form>
          )}

          {customerUsers.length === 0 ? (
            <CadEmptyState
              variant="rental"
              title={bi('Chưa có tài khoản khách nào', 'No customer accounts yet')}
              description={bi(
                'Bấm "Tạo tài khoản khách" để cấp tài khoản thuê máy từ xa với quyền Khách thuê cố định.',
                'Click "Add customer" to provision a remote renter account locked to the Renter role.',
              )}
              action={
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setShowCreateCustomerForm(true);
                    setMemberFeedback(null);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {bi('Tạo tài khoản khách', 'Add customer')}
                </Button>
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bi('Khách hàng', 'Customer')}</TableHead>
                  <TableHead>{bi('Loại tài khoản', 'Account type')}</TableHead>
                  <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
                  <TableHead>{bi('Ngày tạo', 'Created')}</TableHead>
                  <TableHead className="text-right">{bi('Thao tác', 'Action')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customerUsers.map((u) => {
                  const active = u.isActive !== false;
                  const busy = memberBusyId === u.id;
                  return (
                    <TableRow key={u.id} className={cn(!active && 'opacity-60')}>
                      <TableCell>
                        <div className="font-medium text-foreground">{u.name}</div>
                        <div className="text-xs text-muted-foreground">{u.email}</div>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Badge variant="outline">{bi('Khách thuê', 'Renter')}</Badge>
                          <Lock className="h-3 w-3 opacity-60" aria-hidden="true" />
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={active ? 'success' : 'secondary'}>
                          {active ? bi('Hoạt động', 'Active') : bi('Đã khóa', 'Disabled')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular">
                        {formatDateShort(u.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void handleUpdateCustomerUser(u.id, { isActive: !active })}
                          className={
                            active
                              ? 'text-muted-foreground hover:text-destructive'
                              : 'text-emerald-600 hover:text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {active ? bi('Tạm khóa', 'Disable') : bi('Mở khóa', 'Enable')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      )}
    </div>
  );
}
