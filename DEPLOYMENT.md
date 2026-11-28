# Cloud deployment (Vercel + Render)

This deployment setup keeps the existing React/Vite frontend and C++20 REST API.
The simulation engine, algorithms, calculations, UI components, and API route
handlers are not changed by the deployment configuration.

## 1. Deploy the C++ backend to Render

1. Push the complete repository to GitHub. Keep `render.yaml` at the repository root.
2. In Render, choose **New → Blueprint** and select the GitHub repository.
3. Review the `adaptive-hybrid-memory-api` service before applying the Blueprint.
4. The service builds `backend/Dockerfile`, which compiles the existing C++20
   server and bundled SQLite source. Render provides the `PORT` environment variable.
5. The Blueprint attaches a persistent disk at `/var/data` and sets
   `SIM_DB=/var/data/simulator.db` so SQLite history survives service restarts and
   deployments. A persistent disk requires a paid Render service plan; review
   current pricing before creating the service.
6. Wait for the deployment to finish. Verify the health endpoint: `https://YOUR-RENDER-SERVICE.onrender.com/api/health`.
   It should return JSON with `"status":"ok"`.

## 2. Deploy the frontend to Vercel

1. In Vercel, choose **Add New → Project** and import the same GitHub repository.
2. Set **Root Directory** to `frontend`.
3. Use these settings (also declared in `frontend/vercel.json`):
   - Framework: Vite
   - Install command: `npm ci`
   - Build command: `npm run build`
   - Output directory: `dist`
4. In **Environment Variables**, add:
   - Name: `VITE_API_BASE_URL`
   - Value: `https://YOUR-RENDER-SERVICE.onrender.com/api`
   Apply it to Production (and Preview if desired). Replace the hostname with
   the actual Render service hostname.
5. Deploy or redeploy after adding the environment variable.

## 3. Verify the live application

- Open the Vercel URL.
- Confirm the dashboard loads and API-backed state appears.
- Create a process, add segments, allocate memory, and test address translation.
- Run workload generation, simulation, and algorithm comparison.
- Save a history entry, refresh the page, and confirm it remains available.

## Local development remains unchanged

When `VITE_API_BASE_URL` is not set, the frontend continues to use `/api`, and
`frontend/vite.config.ts` continues to proxy API requests to `http://localhost:8080`.
The existing Windows `run.bat` launcher is retained.

## Important notes

- The frontend and backend are separate hosted services. The frontend must use
  the Render API URL in `VITE_API_BASE_URL`; `/api` alone is only the local-dev
  proxy path.
- The backend already sends permissive CORS headers for API requests.
- Do not commit local database files, build outputs, or secrets.
- The prebuilt Windows executable is retained for the existing Windows launcher;
  Render builds a Linux executable from the supplied C++ source instead.
