## What this is
A small single-page React app that provides an AI voice assistant and a dashboard for booking and viewing dental appointments for "Chisel Dental Clinic" (Koramangala, Bangalore). It combines a client-side UI (React) with a Vite dev-server middleware that proxies assistant requests to either OpenAI or Google Generative Language APIs; appointments are extracted from conversations and stored locally in localStorage.

### Stack
- **Language(s):** JavaScript (primary), HTML (index.html)
- **Framework / runtime:** Vite dev server + React (client)
- **Notable libraries:** react, react-dom, vite, @vitejs/plugin-react

## How it's organized
```
.gitignore              (repo ignore rules)
README.md               (empty header)
ai.jsx                  (main React App component — UI, assistant logic, appointment extraction)
index.html              (single-page HTML entry)
package.json            (dev script: "vite --host 127.0.0.1" + dependencies)
package-lock.json       (lockfile)
src/
  main.jsx              (React entry that renders App from ai.jsx)
vite.config.js          (Vite config with assistantApiPlugin — server middleware calling OpenAI/Gemini)
```

How it fits together:
- index.html loads src/main.jsx which imports App from ai.jsx — ai.jsx contains the entire UI, voice hooks, FAQ shortcuts, appointment extraction (extractAppointmentData), and the dashboard UI. The Vite dev server (configured in vite.config.js) adds a local middleware at /api/assistant that forwards conversation messages to OpenAI (via the Responses API) or Google's Generative Language (Gemini) depending on env variables. Booked appointments are parsed from assistant/user messages and persisted to localStorage under STORAGE_KEY.

## How to run it
Shortest path from a fresh clone to a running dev server (assistant API requires an API key):

1. Install dependencies
   - npm install

2. Set an API key for the assistant middleware (one of the following):
   - OPENAI_API_KEY (preferred for OpenAI Responses API)
   - or GOOGLE_API_KEY or GEMINI_API_KEY (for Google Generative Language)
   - optional: GEMINI_MODEL to override the default "gemini-2.0-flash"

3. Start dev server
   - export OPENAI_API_KEY="sk_..." && npm run dev
     (on Windows PowerShell: $env:OPENAI_API_KEY="sk_..."; npm run dev)

4. Open the app in a browser:
   - http://127.0.0.1:5173/  (Vite's default port; dev script binds host to 127.0.0.1)

Notes:
- The assistant middleware is implemented inside vite.config.js as assistantApiPlugin and returns { reply } JSON; if no API key is provided the middleware returns an error and the UI will show a fallback message instructing to call the clinic.
- The app uses browser SpeechRecognition and SpeechSynthesis for voice input/output — those require a compatible browser (Chrome/Edge) and user permission.
- Appointments are stored client-side in localStorage (STORAGE_KEY = "chisel_appointments"); there is no server-side persistence included.

## Try asking
- How can I persist appointments to a server instead of localStorage — which files should I change (ai.jsx, vite.config.js)?
- The assistant middleware calls OpenAI or Gemini in vite.config.js — can you show how to add retry/error handling there or to switch models?
- The appointment-extraction logic lives in extractAppointmentData inside ai.jsx — can you expand its date/time parsing to accept more formats (e.g., "next Tuesday", "tomorrow at 4pm")?
