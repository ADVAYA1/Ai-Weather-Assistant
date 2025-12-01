const express = require('express');
const fetch = require('node-fetch');
const bodyParser = require('body-parser');
const path = require('path');
// load environment variables from .env when present
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// WeatherAPI key must be provided via environment variable or .env file
const WEATHERAPI_KEY = process.env.WEATHERAPI_KEY;
if (!WEATHERAPI_KEY) {
  console.error('ERROR: WEATHERAPI_KEY is not set. Please add it to your environment or .env file.');
  process.exit(1);
}

// Optional Gemini/LLM API key (for NLU fallback and phrasing)
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || null;

app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// Resolve a user-supplied place string to a WeatherAPI location using the search endpoint
async function resolveLocation(query) {
  const base = 'http://api.weatherapi.com/v1';
  const url = `${base}/search.json?key=${WEATHERAPI_KEY}&q=${encodeURIComponent(query)}`;
  const res = await fetch(url);
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`WeatherAPI search error: ${res.status} ${txt}`);
  }
  const results = await res.json();
  if (!Array.isArray(results) || results.length === 0) {
    throw new Error('City not found');
  }
  // Prefer exact match on name (case-insensitive), else return first
  const exact = results.find(r => r.name && r.name.toLowerCase() === query.toLowerCase());
  return exact || results[0];
}

// Gemini (Generative) helpers — lightweight wrappers using Google Generative API (text-bison)
async function callGeminiForNLU(text) {
  if (!GEMINI_API_KEY) return null;
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta2/models/text-bison-001:generate?key=${GEMINI_API_KEY}`;
    const prompt = `Extract the city/place and the time intent (today or tomorrow) from the user's text. Respond ONLY in JSON with keys \"city\" and \"when\" where \"when\" is one of \"today\", \"tomorrow\" or \"unknown\". If city is not present, set city to null.\nUser text: "${text}"`;
    const body = { prompt: { text: prompt }, temperature: 0 };
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) return null;
    const j = await res.json();
    const out = (j.candidates && j.candidates[0] && j.candidates[0].output) || (j.output && j.output[0] && j.output[0].content) || null;
    if (!out) return null;
    // attempt to find JSON object inside output
    const jsonMatch = out.match(/\{[\s\S]*\}/);
    const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(out);
    return { city: parsed.city || null, when: parsed.when || 'unknown', raw: out };
  } catch (e) {
    return null;
  }
}

async function callGeminiForPhrasing(weather, when, rawQuery) {
  if (!GEMINI_API_KEY) return null;
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta2/models/text-bison-001:generate?key=${GEMINI_API_KEY}`;
    // Provide structured data and ask for a friendly natural spoken reply in 1-2 sentences
    const payload = {
      location: weather.location || {},
      current: weather.current || {},
      forecast: weather.forecast || {}
    };
    const prompt = `You are a friendly weather assistant. Given the following structured weather data (JSON) and the user intent (when=${when}), produce a short natural, conversational voice reply (1-2 sentences). Mention the city name and one suggestion if relevant (umbrella, nice day, drive carefully). Respond only with the reply text, no JSON.\nData:\n${JSON.stringify(payload)}\nUser query: "${rawQuery}"`;
    const body = { prompt: { text: prompt }, temperature: 0.3 };
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) return null;
    const j = await res.json();
    const out = (j.candidates && j.candidates[0] && j.candidates[0].output) || (j.output && j.output[0] && j.output[0].content) || null;
    if (!out) return null;
    return out.trim();
  } catch (e) {
    return null;
  }
}

// Helper: fetch current or forecast weather from WeatherAPI.com using resolved location
async function fetchWeather(rawQuery, when = 'today') {
  if (!rawQuery) throw new Error('No city provided');

  const base = 'http://api.weatherapi.com/v1';
  try {
    // Normalize and try to extract explicit city if the input looks like a question
    let cityQuery = rawQuery.trim();
    const genericPattern = /\b(what|when|will|is|are|there|any|how|who|why|where|should|could|would|can|rain|snow|hot|cold|temperature|weather)\b/i;
    const hasLocationPreposition = /\b(in|at|for|near|around)\b/i.test(cityQuery);
    if (genericPattern.test(cityQuery) && !hasLocationPreposition) {
      const m = cityQuery.match(/\b(?:in|at|for|near|around)\s+([A-Za-z ]{2,80})/i);
      if (m) cityQuery = m[1].trim();
      else throw new Error('City not detected');
    }

    // final validation: avoid passing generic questions
    if (/\b(what|will|rain|weather|today|tomorrow)\b/i.test(cityQuery)) {
      throw new Error('City not detected');
    }

    const loc = await resolveLocation(cityQuery);
    // Build query: prefer lat,lon if available
    const q = (loc.lat && loc.lon) ? `${loc.lat},${loc.lon}` : loc.name;

    if (when === '7day') {
      const url = `${base}/forecast.json?key=${WEATHERAPI_KEY}&q=${encodeURIComponent(q)}&days=7&aqi=no&alerts=no`;
      const res = await fetch(url);
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`WeatherAPI error: ${res.status} ${txt}`);
      }
      const data = await res.json();
      if (data && data.error) throw new Error(data.error.message || 'Unknown API error');
      return data;
    }

    if (when === 'tomorrow') {
      const url = `${base}/forecast.json?key=${WEATHERAPI_KEY}&q=${encodeURIComponent(q)}&days=2&aqi=no&alerts=no`;
      const res = await fetch(url);
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`WeatherAPI error: ${res.status} ${txt}`);
      }
      const data = await res.json();
      if (data && data.error) throw new Error(data.error.message || 'Unknown API error');
      const forecastDay = data.forecast && data.forecast.forecastday && data.forecast.forecastday[1];
      if (!forecastDay) throw new Error('City not found or no forecast available');
      return {
        location: data.location,
        forecast: forecastDay,
        current: data.current
      };
    }

    // default: current weather
    const url = `${base}/current.json?key=${WEATHERAPI_KEY}&q=${encodeURIComponent(q)}&aqi=no`;
    const res = await fetch(url);
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`WeatherAPI error: ${res.status} ${txt}`);
    }
    const data = await res.json();
    if (data && data.error) throw new Error(data.error.message || 'Unknown API error');
    return data;
  } catch (err) {
    throw err;
  }
}

// Generate varied, friendly replies. If GEMINI_API_KEY is set, optionally call Gemini to phrase the reply.
async function generateFriendlyReply(weather, when = 'today', rawQuery = '') {
  // Try LLM phrasing when available for more natural/interactive output
  if (GEMINI_API_KEY) {
    const llm = await callGeminiForPhrasing(weather, when, rawQuery);
    if (llm) return llm;
  }

  // Fallback templates (non-LLM)
  const locName = weather.location && weather.location.name ? weather.location.name : rawQuery;
  if (when === '7day') {
    // Try LLM phrasing when available for more natural/interactive output
    if (GEMINI_API_KEY) {
      const llm = await callGeminiForPhrasing(weather, when, rawQuery);
      if (llm) return llm;
    }
    // Fallback summary for 7-day
    const days = (weather.forecast && weather.forecast.forecastday) || [];
    if (!days.length) return `I couldn't retrieve a 7-day forecast for ${rawQuery}.`;
    let totalAvg = 0; let count = 0;
    let wettest = { chance: -1, date: null, cond: null };
    for (const d of days) {
      const day = d.day || {};
      const avg = day.avgtemp_c || ((day.maxtemp_c + day.mintemp_c) / 2 || 0);
      totalAvg += avg; count++;
      const chance = parseInt(day.daily_chance_of_rain || day.daily_chance_of_rain || 0, 10) || 0;
      if (chance > wettest.chance) {
        wettest = { chance, date: d.date, cond: day.condition && day.condition.text };
      }
    }
    const avgTemp = Math.round((totalAvg / Math.max(1, count)) * 10) / 10;
    let reply = `Here's the 7-day forecast for ${rawQuery}: average temperature around ${avgTemp}°C.`;
    if (wettest.chance > 0) reply += ` The wettest day looks like ${wettest.date} with about ${wettest.chance}% chance of rain and ${wettest.cond}.`;
    if (wettest.chance >= 50) reply += ' Consider carrying an umbrella on that day.';
    return reply;
  }
  if (when === 'tomorrow') {
    const fd = weather.forecast.day;
    const chance = parseInt(fd.daily_chance_of_rain || 0, 10) || 0;
    const temp = fd.avgtemp_c;
    const cond = fd.condition && fd.condition.text ? fd.condition.text : '';
    const templates = [
      `Tomorrow in ${locName}, there's a ${chance}% chance of rain with temperatures around ${temp}°C and ${cond}.`,
      `I checked the forecast for ${locName} — ${cond} is expected tomorrow, about ${temp}°C, with a ${chance}% chance of rain.`,
      `For ${locName} tomorrow: ${cond}, roughly ${temp}°C, and about ${chance}% chance of rain.`
    ];
    let reply = templates[Math.floor(Math.random() * templates.length)];
    if (chance >= 60) reply += ' I\'d definitely grab an umbrella.';
    else if (chance >= 30) reply += ' You may want to carry a light umbrella just in case.';
    else if (/clear|sunny/i.test(cond)) reply += ' Sounds like a nice day to be outside!';
    return reply;
  } else {
    // today / current
    const cur = weather.current || {};
    const temp = cur.temp_c;
    const cond = cur.condition && cur.condition.text ? cur.condition.text : '';
    const templates = [
      `Let me check that for you... The weather in ${locName} is currently ${temp}°C and ${cond}.`,`Right now in ${locName} it's ${temp}°C with ${cond}.`, `At the moment, ${locName} is ${temp}°C and ${cond}.`
    ];
    let reply = templates[Math.floor(Math.random() * templates.length)];
    if (/sunny|clear/i.test(cond)) reply += " It's a beautiful day!";
    else if (/partly cloud|partly cloudy|cloud/i.test(cond)) reply += ' Perfect weather for a stroll.';
    else if (/rain|shower/i.test(cond)) reply += " Don't forget an umbrella.";
    else if (/mist|fog/i.test(cond)) reply += ' Drive carefully in the mist.';
    return reply;
  }
}

// API endpoint used by the client
app.get('/api/weather', async (req, res) => {
  const city = req.query.city;
  const when = req.query.when === 'tomorrow' ? 'tomorrow' : req.query.when === '7day' ? '7day' : 'today';
  if (!city) {
    return res.status(400).json({ success: false, error: 'City parameter is required' });
  }
  try {
    const data = await fetchWeather(city, when);
    // Generate a server-side spoken reply (uses Gemini if configured)
    const reply = await generateFriendlyReply(data, when, city);
    return res.json({ success: true, when, data, reply });
  } catch (err) {
    // Differentiate city-not-found vs other failures when possible
    const msg = err && err.message ? err.message : 'Unknown error';
    if (/no forecast|not found/i.test(msg) || /Unable to find location/i.test(msg)) {
      return res.status(404).json({ success: false, error: 'City not found' });
    }
    return res.status(502).json({ success: false, error: 'Weather API request failed', detail: msg });
  }
});

// LiveKit Agents webhook placeholder: LiveKit Agents can POST transcriptions here
app.post('/livekit-agent-webhook', async (req, res) => {
  // Expected body: {text: 'user said ...', sessionId: '...', metadata: {...}}
  const body = req.body || {};
  const text = body.text;
  if (!text) return res.status(400).json({ ok: false, error: 'No text in webhook' });

  // Very simple: attempt to extract city and call weather endpoint internally
  // For production you'll want to validate requests using LiveKit signing/config
  const cityMatch = text.match(/in ([A-Za-z ]{2,40})/i);
  const city = cityMatch ? cityMatch[1].trim() : null;
  const when = /tomorrow/i.test(text) ? 'tomorrow' : 'today';

  if (!city) {
    // Try Gemini NLU fallback if key present
    if (GEMINI_API_KEY) {
      const nlu = await callGeminiForNLU(text);
      if (nlu && nlu.city) {
        city = nlu.city;
        if (!when || when === 'today') when = nlu.when === 'tomorrow' ? 'tomorrow' : 'today';
      }
    }
  }

  if (!city) {
    return res.json({ ok: true, reply: 'I could not determine the city from your speech. Could you say "in <city>"?' });
  }

  try {
    const weather = await fetchWeather(city, when);
    // Use friendly reply generator for varied, conversational responses
    const reply = await generateFriendlyReply(weather, when, city);
    return res.json({ ok: true, reply });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Failed to fetch weather', detail: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`AI Weather Assistant server listening on http://localhost:${PORT}`);
});
