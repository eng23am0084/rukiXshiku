# rukiXshiku — AI-Powered Product Discovery

A responsive shopping discovery app powered by a bounded recommendation agent. Describe what you are looking for, set a budget, and get an explainable product shortlist from a curated catalog.

## What it does

- React + Vite storefront with responsive product cards, categories, search, sorting, saved items, and a local shopping bag.
- FastAPI backend serves a curated catalog and recommendation API.
- With no API key, the app works in transparent demo mode using a local intent parser and deterministic ranking.
- With an OpenAI API key, the backend asks the model to structure shopping preferences, then ranks only products from the local catalog.
- The model cannot browse, purchase, or execute arbitrary tools. Product ranking and budget enforcement happen in application code.
- The browser never receives an OpenAI API key.

## Run locally (Windows PowerShell)

Requirements: Python 3.11+ and Node.js 18+.

From the repository root:

```powershell
py -3 -m venv backend\.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt
npm install --prefix client
Copy-Item backend\.env.example backend\.env
```

Keep the `OPENAI_API_KEY` blank to use demo mode. To use OpenAI, add your key to `backend\.env`. Do not put keys in React, Vite environment variables, commits, screenshots, or browser storage.

Open two terminals in the repository root. Start the API:

```powershell
.\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

Start the storefront:

```powershell
npm run client
```

Open http://localhost:5173. The API health check is at http://127.0.0.1:8000/api/health. API docs are available at http://127.0.0.1:8000/api/docs in development mode only.

## Tests and production build

```powershell
.\backend\.venv\Scripts\python.exe -m pytest backend\tests -q
npm run build
```

After building the client, the FastAPI service serves `client/dist` from its root when present. For production, terminate TLS at a trusted reverse proxy, set `ENVIRONMENT=production`, set exact `ALLOWED_HOSTS` and `CORS_ORIGINS`, configure HTTPS, use a persistent shared rate-limit backend for multiple API workers, and set an application-level OpenAI spending limit.

## Render demo deployment

`render.yaml` and the root `Dockerfile` describe a single-instance Render web service. Render builds the React app, runs FastAPI in production mode, serves both from one origin, disables API documentation, restricts CORS, adds the Render hostname to the host allowlist, and limits recommendation requests to 8 per minute per client IP. The service uses Render's generated `onrender.com` address; no custom domain is required.

To publish it, push the reviewed code to a GitHub repository you choose, sign in to Render, create a Blueprint from that repository, and review the service before confirming. Enter your OpenAI key directly into Render's secret prompt or service environment settings; never put it in `render.yaml`, `.env` committed to Git, or chat. Leave it unset for demo mode. After deployment, check `/api/health`; it should return `status: ok`. The generated address is public to anyone who has it, and the free service may sleep when idle.

This is a public demo configuration, not a production commerce launch: its catalog and images remain sample content, rate limits are in-memory for a single instance, and Render/OpenAI usage limits and monitoring must be configured before real customer traffic.

## Security model and limitations

- No user accounts, passwords, payment details, order fulfillment, or personal customer profiles are collected or stored.
- API key is read from the backend environment only.
- Requests are schema-validated and bounded; unsupported fields are rejected.
- AI output is treated as untrusted and validated before it can affect recommendation intent.
- Only a fixed local product catalog is ranked. No model-selected URL, SQL, shell, or purchase action is executed.
- Recommendation endpoint is rate-limited per client IP in process memory. The Render demo is deliberately limited to one instance and one worker; multi-worker deployments must use a shared rate-limit store and edge-level abuse protection.
- CORS and host allowlists default to local development. Update them to exact deployment origins/domains before exposing the service publicly.
- Image assets and fonts load from Unsplash and Google Fonts; replace with licensed/self-hosted assets before a commercial launch.
- This project is a functional demo, not a payment system or a guarantee of internet-service security. Do not collect sensitive information or deploy with a real OpenAI key until production hosting, abuse limits, monitoring, and spend controls are configured.

## Architecture

`React storefront -> Vite /api proxy -> FastAPI -> bounded intent planner -> curated catalog ranker`

In demo mode the local planner extracts category, stated budget, and preference tags. In OpenAI mode the model only transforms a user request into a small validated preference object. The application code filters over-budget items and scores products locally.

This repository contains the rukiXshiku storefront and its recommendation API.
