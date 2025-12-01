# AI Weather Assistant

Voice-enabled weather assistant with WeatherAPI integration, optional Gemini (LLM) phrasing/NLU, a LiveKit Agents webhook placeholder, and a browser client with voice I/O and a decorative particle background.

This README documents how to run the project, required environment variables, API endpoints, and common troubleshooting steps.

Features

- Voice input (Web Speech API) and voice output (SpeechSynthesis) in the browser UI
- Server-side WeatherAPI.com integration for current, tomorrow, and 7-day forecasts
- City extraction and validation (client heuristics + optional Gemini NLU fallback)
- Natural, interactive assistant replies (template fallback or Gemini phrasing when enabled)
- LiveKit Agents webhook placeholder for integrating server-side voice agents
- Decorative tsParticles background (light purple page, dark-pink particles)

Repository files

- `server.js` — Express server with `/api/weather` and `/livekit-agent-webhook` endpoints, WeatherAPI integration, optional Gemini calls, and friendly reply generation.
- `public/index.html` — Front-end single-file app (voice input, voice output, UI, and tsParticles background). Open this via the Node server at `http://localhost:3000`.
- `package.json` — project manifest and dependencies.
- `.env` — (not committed) recommended place for API keys. See `.env.example`.
- `.gitignore` — ignores `node_modules`, `.env`, and logs.

Requirements

- Node.js 14+ (LTS recommended)
- A modern browser with Web Speech API support (Chrome or Edge recommended for best results)
- WeatherAPI account and API key (https://www.weatherapi.com/)
- Optional: Google Generative API (Gemini) API key if you want LLM-based phrasing and fallback NLU

Important: Do not commit real API keys into source. Use environment variables or a local `.env` file.

Environment variables

Create a `.env` file at the project root (it is ignored by `.gitignore`) with the variables below:

```
WEATHERAPI_KEY=your_weatherapi_key_here
# Optional (only if you want Gemini NLU and phrasing):
GEMINI_API_KEY=your_gemini_api_key_here
```

If you prefer not to create `.env`, you can export the variables in your shell before starting the server.

Quick start (Windows PowerShell)

```powershell
cd 'd:\Assignment\Ai Weather  Assistant'
npm install
# set keys (example) and start
$env:WEATHERAPI_KEY = 'your_weatherapi_key_here'; npm start
```

Open: http://localhost:3000

Browser UI

- Click the 🎤 button and speak natural requests like:
  - "What's the weather in Mumbai?"
  - "Will it rain in Pune tomorrow?"
  - "7 day forecast for Bangalore"
- The recognized text appears in the input box where you can edit before sending.
- The app will speak replies using SpeechSynthesis and show the assistant text in the log.

API endpoints

- GET `/api/weather?city=<city>&when=<today|tomorrow|7day>`
  - Response (success):
    - `success: true`
    - `when`: requested period
    - `data`: WeatherAPI structured response (current or forecast json)
    - `reply`: a server-generated natural spoken reply (string). When `GEMINI_API_KEY` is set this may be produced by Gemini; otherwise a template summary is returned.
  - Errors:
    - 400: missing city
    - 404: city not found
    - 502: Weather API request failed

- POST `/livekit-agent-webhook` (placeholder)
  - Accepts JSON `{ text: 'transcribed user speech', sessionId?: '...', metadata?: {...} }`
  - Returns `{ ok: true, reply: 'assistant text' }` when successful
  - The webhook attempts local city extraction first; if that fails and `GEMINI_API_KEY` is set it will call Gemini NLU as a fallback to extract `{city, when}`.

How city extraction works

- Client uses heuristics and `compromise` NER to detect places; it prefers explicit patterns like "in <city>" or short utterances that look like a place.
- If the client cannot confidently extract the city it asks the user to clarify.
- Server resolves city names via WeatherAPI's `/search.json` to avoid ambiguous results.
- If the user says a region name (e.g., "Himachal"), WeatherAPI search may return multiple results; the server picks the best match (exact name or first result). You can customize a mapping of region → representative city if desired.

Gemini (LLM) integration

- If you set `GEMINI_API_KEY`, the server will:
  - Use Gemini as a fallback NLU to extract `{city, when}` when local heuristics fail.
  - Use Gemini to produce a more natural, interactive spoken reply from structured weather data.
- Gemini calls are optional and the server falls back to local templates if Gemini is not set or the call fails.
- Note: Gemini (Generative) API usage may incur cost and will use your API quota.

Examples

- User: "What's the weather in Mumbai?"
  - Assistant (spoken): "Let me check that for you... The weather in Mumbai is currently 28°C and sunny. It's a beautiful day!"

- User: "Will it rain in Pune tomorrow?"
  - Assistant: "Tomorrow in Pune, there's a 60% chance of rain with temperatures around 24°C. You might want to carry an umbrella!"

- User: "What will be the 7 day weather in Pune?"
  - Assistant: "Here's the 7-day forecast for Pune: average temperature around 25.4°C. The wettest day looks like 2025-12-05 with about 70% chance of rain and Heavy rain. Consider carrying an umbrella on that day." (example)

Troubleshooting

- Unexpected JSON parse error (HTML returned): Make sure you open the app from the Node server at `http://localhost:3000` and not directly from a different static server/port (e.g. Live Server on :5500). The Node server serves both the UI and the API on the same origin.
- No speech recognized: ensure microphone access is allowed and use Chrome/Edge. Try speaking clearly and wait for the final transcript (interim results may appear).
- City not recognized or wrong city returned: try saying "in <city>" explicitly (e.g., "What's the weather in Shimla?"). For ambiguous region names you can customize a small mapping.
- Gemini not being used: ensure `GEMINI_API_KEY` is set in `.env` or your environment before starting the server.

Security

- Do not commit keys to the repository. Keep them in local `.env` or environment variables.
- The LiveKit webhook is a minimal example and does not validate signatures; if you connect it to a production LiveKit deployment, secure the webhook using signing or a shared secret.

Next steps (suggested)

- Remove any real `.env` from the repo and add `.env.example` with placeholders — I can do that for you.
- Add a toggle to enable/disable Gemini calls to control costs.
- Add region → city mappings for better handling of state/region names.
- Add simple caching for WeatherAPI responses to reduce API calls.

License

This project is provided as-is for the assignment. There is no license file included.
# AI Weather Assistant

This project is a minimal voice-enabled weather assistant that demonstrates:

- Voice input (browser Web Speech API) and voice output (SpeechSynthesis)
- Server-side WeatherAPI.com integration using the provided key
- City extraction from user speech (heuristics + `compromise` NLP)
- Error handling for city not found, API failures, and unrecognized/partial speech
- A LiveKit Agents webhook placeholder and instructions to integrate LiveKit Agents if desired

Important: The project requires a WeatherAPI key. Do NOT hard-code API keys in source files — store them in environment variables or a `.env` file.

Files:

- `server.js` — Express server with `/api/weather` and `/livekit-agent-webhook` endpoints
- `public/index.html` — Browser UI demonstrating voice input and voice responses
- `package.json` — project manifest

Setup

1. Ensure Node.js 14+ is installed.
2. Open a terminal in the project folder (`d:\Assignment\Ai Weather  Assistant`).
3. Install dependencies:

```powershell
npm install
```

4. Start the server:

```powershell
# Ensure `WEATHERAPI_KEY` is set in environment or in a `.env` file in the project root.
# Example (PowerShell):
$env:WEATHERAPI_KEY = 'your_weatherapi_key_here'; npm start
```

5. Open `http://localhost:3000` in a browser (Chrome/Edge recommended for Web Speech API).

How it works

- Speak into the mic (click the 🎤 button). The recognized text is shown in the input box.
- The client attempts to extract a city using patterns like "in <city>" or using `compromise`'s place detection.
- The client calls `/api/weather?city=...&when=today|tomorrow` and receives structured weather data.
- The assistant responds with a short natural sentence and speaks it using SpeechSynthesis.

Error handling

- If speech recognition produces no final transcript, the UI prompts the user.
- If no city is found in the text, the assistant asks the user to specify the city.
- If WeatherAPI returns an error or city not found, the app reports it naturally and speaks an error message.

LiveKit Agents integration

This project contains a webhook endpoint `/livekit-agent-webhook` which can be used by LiveKit Agents to POST transcription results. To integrate fully with LiveKit Agents you'll need to:

1. Set up a LiveKit deployment and create an Agent that forwards recognized text to your server webhook.
2. Secure the webhook (validate signatures or use a shared secret). The provided webhook in `server.js` is intentionally minimal and demonstrates how you might accept `{text: '...'} ` and respond back with a `reply` message.

Notes on API keys

- WeatherAPI: Set `WEATHERAPI_KEY` in your environment or `.env`. Do not keep keys in source files.
- LiveKit: If you enable LiveKit, you will need LiveKit API credentials and configuration (not included). See LiveKit docs for how to set up Agents and webhooks.

Further improvements (optional)

- Integrate LiveKit Agent SDK for full server-side voice streaming and richer dialogues.
- Add localization and multiple voice profiles.
- Improve NER by calling a dedicated NLU/NER service for robust city extraction.
