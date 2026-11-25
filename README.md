# PrintFarm Frontend (React + Vite SPA)

Standalone internal control console repository for the 3D Print Farm & Rental Platform.

## Quick Start (Port >= 6000)

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

- **Web UI:** `http://127.0.0.1:6100` (proxies `/api` and `/ws` to `VITE_API_TARGET=http://127.0.0.1:6001`)
- **Design Contract:** [DESIGN.md](./DESIGN.md)
- **Docs:** [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) · [docs/WORKFLOW_HISTORY.md](./docs/WORKFLOW_HISTORY.md)
