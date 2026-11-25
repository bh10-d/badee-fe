# AGENTS.md — Frontend Repo (PrintFarm Console)

1. **Đọc ngữ cảnh trước khi làm:** Mỗi phiên/model mới PHẢI đọc [docs/WORKFLOW_HISTORY.md](docs/WORKFLOW_HISTORY.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) và [DESIGN.md](DESIGN.md) trước khi sửa code.
2. **Ghi log sau mỗi Task:** Cập nhật [docs/WORKFLOW_HISTORY.md](docs/WORKFLOW_HISTORY.md) sau mỗi task kèm kết quả Audit 3 chiều (Hiệu suất / API & Data Fetching / Bảo mật & A11y).
3. **Quy chuẩn UI bắt buộc:** Tuân thủ tuyệt đối [DESIGN.md](DESIGN.md) (**Impeccable `Operate` mode** + **UI/UX Pro Max** + **AntiSlop**):
   - Bảng màu OKLCH Carbon-Graphite (WCAG AA >= 4.5:1), không gradient tím/indigo AI slop, không cards-in-cards.
   - Không dùng emoji thô làm icon UI (dùng `lucide-react` đồng nhất).
   - Bắt buộc `tabular-nums` cho mọi số liệu live, đầy đủ `:focus-visible`, `:disabled`, `prefers-reduced-motion`.
4. **Quy tắc an toàn Port:** Port đọc từ `.env` (`VITE_WEB_PORT=6000`, `strictPort: true`). Trước khi chạy dev server, kiểm tra port có đang bận không (`Get-NetTCPConnection`). Nếu bận, **TUYỆT ĐỐI KHÔNG tự ý kill process đó** — báo dev xác nhận đổi port khác.
