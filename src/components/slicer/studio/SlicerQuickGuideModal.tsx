import { BookOpen, Keyboard, MousePointerClick, Paintbrush, Scissors, Wrench, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

interface SlicerQuickGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function SlicerQuickGuideModal({ open, onClose }: SlicerQuickGuideModalProps) {
  const { bi } = useI18n();
  if (!open) return null;

  const sections = [
    {
      icon: MousePointerClick,
      color: 'text-sky-500',
      title: bi('1. Bàn in & Sắp xếp mẫu', '1. Build Plate & Arrangement'),
      items: [
        [bi('Tự xoay tối ưu (Auto-Orient)', 'Auto-Orient'), bi('Tự tìm mặt phẳng lớn nhất để đặt sát bàn in.', 'Automatically finds the flattest face to rest on the bed.')],
        [bi('Tự sắp xếp (Arrange - A)', 'Auto-Arrange (A)'), bi('Xếp gọn tất cả vật thể trên bàn không đụng nhau.', 'Packs all objects cleanly onto the build plate without overlap.')],
        [bi('Úp mặt xuống bàn (Lay on Face - F)', 'Lay on Face (F)'), bi('Hiện các mảng phẳng trắng Convex Hull — click mảng nào là úp mặt đó xuống bàn.', 'Shows white Convex Hull flat patches — click any patch to snap it flat onto the bed.')],
        [bi('Chiều cao lớp biến thiên (Variable Layer)', 'Variable Layer Height'), bi('Bấm Adaptive để tính lớp mịn (xanh) / dày (cam), Smooth để làm mượt, hoặc kéo trực tiếp trên thanh đồ thị mép phải.', 'Click Adaptive for fine (green) / coarse (orange) layers, Smooth to blend, or drag directly on the right-edge curve bar.')],
        [bi('6 nút bên hông bàn in', '6 Side Plate Icons'), bi('Xóa bàn · Xoay tự động · Xếp gọn · Khóa bàn · Cài đặt bàn · Đưa lên đầu.', 'Delete plate · Auto-Orient · Arrange · Lock · Plate Settings · Move to front.')],
      ],
    },
    {
      icon: Paintbrush,
      color: 'text-emerald-500',
      title: bi('2. Nhóm Tô 3D (Painting)', '2. 3D Painting Tools'),
      items: [
        [bi('Tô màu đa sắc (N)', 'Color Painting (N)'), bi('Chọn cuộn nhựa #1..#8 rồi tô trực tiếp lên bề mặt 3D (Cọ, Smart Fill theo góc, Đổ vùng, Theo chiều cao Z).', 'Pick filament #1..#8 and paint directly on the 3D mesh (Brush, Smart Fill, Bucket, Height Range).')],
        [bi('Tô Support', 'Support Painting'), bi('Xanh lá (Enforcer) = bắt buộc tạo support; Đỏ (Blocker) = chặn không tạo support.', 'Green (Enforcer) forces supports; Red (Blocker) blocks supports.')],
        [bi('Tô Đường Seam', 'Seam Painting'), bi('Trắng = ép đường nối seam đi qua; Đỏ = tránh đặt seam ở mặt đẹp.', 'White forces seam placement; Red hides seams away from visible surfaces.')],
        [bi('Tô Nhám (Fuzzy Skin)', 'Fuzzy Skin Painting'), bi('Tím = tạo bề mặt nhám chống thấy vân lớp tại vùng tô; Vàng = chặn nhám.', 'Purple adds textured fuzzy skin on painted areas; Amber blocks it.')],
        [bi('Mẹo thao tác nhanh', 'Quick Paint Tips'), bi('Giữ Shift + Click để tẩy nhanh · Chuột phải kéo để xoay camera.', 'Hold Shift + Click to quick-erase · Right-drag to orbit camera.')],
      ],
    },
    {
      icon: Scissors,
      color: 'text-orange-500',
      title: bi('3. Cắt, Khớp nối & Chỉnh sửa hình học', '3. Cut, Joints & Geometry Tools'),
      items: [
        [bi('Cắt & Khớp nối (Cut - C)', 'Cut & Joints (C)'), bi('Cắt đôi vật thể theo trục X/Y/Z và tự đục chốt cắm / rãnh đuôi én (Plug / Dovetail / Snap), hỗ trợ giảm lưới Decimate.', 'Slice models along X/Y/Z with auto Plug / Dovetail / Snap connectors & mesh Decimate.')],
        [bi('Chữ 3D (T) & Chèn SVG 3D', '3D Text (T) & SVG Emboss'), bi('Tạo chữ nổi hoặc import file .SVG thành khối 3D: chọn Khối nối, Khoét chìm (Negative) hoặc Modifier.', 'Extrude text or .SVG files into 3D meshes as Join Part, Negative Cut, or Modifier.')],
        [bi('Tai Brim chống cong (Brim Ears)', 'Manual Brim Ears'), bi('Click vào các góc nhọn trên bàn in để gắn đĩa mỏng 1 lớp (0.24mm) chống cong vênh ABS/PETG.', 'Click sharp corners on the bed to drop 1-layer (0.24mm) anti-warp brim discs.')],
        [bi('Ghép mặt (Assemble)', 'Assemble (Mate Faces)'), bi('Click Mặt 1 trên vật thể A → click Mặt 2 trên vật thể B để ghép khít (có chỉnh khe hở Gap mm).', 'Click Face 1 on Object A then Face 2 on Object B to mate them flush.')],
        [bi('Làm rỗng (Hollow) & Lỗ thoát', 'Hollow & Drain Holes'), bi('Chuyển thành vỏ rỗng (Infill 0%) theo độ dày thành mm và đục sẵn lỗ thoát Ø ở đáy.', 'Converts to 0% infill hollow shell by wall thickness (mm) + bottom drain hole punch.')],
        [bi('Boolean & Khối hình / Khoét lỗ', 'Boolean & Primitives'), bi('Cộng / Trừ / Giao 2 vật thể, hoặc thêm khối Negative (khoét lỗ) & Modifier (chỉnh thông số riêng vùng).', 'Union / Subtract / Intersect meshes, or add Negative (cutout) & Modifier volumes.')],
      ],
    },
    {
      icon: Wrench,
      color: 'text-violet-500',
      title: bi('4. Biến đổi & Đo đạc', '4. Transform & Measure'),
      items: [
        [bi('Di chuyển (M) · Xoay (R) · Tỷ lệ (S)', 'Move (M) · Rotate (R) · Scale (S)'), bi('Kéo trực tiếp bằng trục 3D hoặc nhập số chính xác (mm / độ / %) ở bảng nổi góc trên-phải.', 'Drag 3D gizmo handles or enter exact mm / deg / % values in the top-right numeric HUD.')],
        [bi('Lật gương (Mirror X/Y/Z)', 'Mirror X/Y/Z'), bi('Lật đối xứng vật thể theo trục X, Y hoặc Z.', 'Flips the selected object symmetrically along X, Y, or Z.')],
        [bi('Đo khoảng cách (Measure - U)', 'Measure Distance (U)'), bi('Click 2 điểm bất kỳ trên mẫu 3D để đo khoảng cách thực (mm) và ΔX, ΔY, ΔZ.', 'Click any 2 points on the 3D model to measure distance (mm) and ΔX, ΔY, ΔZ.')],
      ],
    },
  ];

  const shortcuts: Array<[string, string]> = [
    ['M / R / S', bi('Di chuyển / Xoay / Tỷ lệ', 'Move / Rotate / Scale')],
    ['F', bi('Úp mặt xuống bàn (Lay on Face)', 'Lay on Face')],
    ['A', bi('Tự sắp xếp bàn in', 'Auto-Arrange Plate')],
    ['C', bi('Cắt & Tạo khớp nối', 'Cut & Joints')],
    ['N', bi('Tô màu đa sắc 3D', 'Color Painting')],
    ['T', bi('Tạo chữ nổi 3D', '3D Text Emboss')],
    ['U', bi('Đo khoảng cách 3D', 'Measure Distance')],
    ['Ctrl + Z / Y', bi('Hoàn tác / Làm lại', 'Undo / Redo')],
    ['Del', bi('Xóa vật thể đang chọn', 'Delete Selected')],
    ['Esc', bi('Thoát công cụ / Đóng bảng', 'Exit Tool / Close Panel')],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-[780px] flex-col overflow-hidden rounded-xl border border-studio-border-strong bg-studio-surface text-studio-fg shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-studio-border px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold">
              {bi('Hướng dẫn dùng nhanh các công cụ Slicer 3D', 'Slicer 3D Tools — Quick Guide')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-[12px]">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sections.map((sec) => {
              const Icon = sec.icon;
              return (
                <div
                  key={sec.title}
                  className="rounded-lg border border-studio-border bg-studio-panel/60 p-3 space-y-2"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-studio-fg">
                    <Icon className={`h-4 w-4 shrink-0 ${sec.color}`} />
                    <span>{sec.title}</span>
                  </div>
                  <div className="space-y-1.5">
                    {sec.items.map(([name, desc]) => (
                      <div key={name} className="leading-snug">
                        <span className="font-semibold text-studio-fg">{name}:</span>{' '}
                        <span className="text-studio-fg-secondary">{desc}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-lg border border-studio-border bg-studio-panel/60 p-3">
            <div className="mb-2 flex items-center gap-1.5 font-semibold text-studio-fg">
              <Keyboard className="h-4 w-4 text-primary" />
              <span>{bi('Phím tắt nhanh', 'Keyboard Shortcuts')}</span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
              {shortcuts.map(([key, label]) => (
                <div key={key} className="flex items-center gap-2 text-[11px]">
                  <kbd className="rounded border border-studio-border-strong bg-studio-elevated px-1.5 py-0.5 font-mono text-[10px] font-semibold text-studio-fg">
                    {key}
                  </kbd>
                  <span className="truncate text-studio-fg-secondary">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-studio-border bg-studio-panel/50 px-4 py-2 text-[11px] text-studio-fg-muted">
          <span>
            {bi(
              'Mẹo: Chuột phải trực tiếp lên vật thể hoặc bàn in để mở menu thao tác nhanh.',
              'Tip: Right-click any model or build plate for quick context actions.',
            )}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-primary px-3 py-1 font-medium text-white hover:brightness-110 cursor-pointer"
          >
            {bi('Đã hiểu', 'Got it')}
          </button>
        </div>
      </div>
    </div>
  );
}
