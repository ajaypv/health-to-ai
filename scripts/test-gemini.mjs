// Tries the same Gemini calls the app makes, from a computer, so you can check a key and a food photo.
//
//   GEMINI_API_KEY=your-key node scripts/test-gemini.mjs "https://example.com/food.jpg"   (bash)
//   $env:GEMINI_API_KEY='your-key'; node scripts/test-gemini.mjs "https://example.com/food.jpg"   (PowerShell)
//
// The key is read from the environment only. Never put it in a file you commit.
const key = process.env.GEMINI_API_KEY;
const imageUrl = process.argv[2];
if (!key || !imageUrl) {
  console.error('Usage: set GEMINI_API_KEY, then: node scripts/test-gemini.mjs <image-url> ["search text"]');
  process.exit(1);
}
const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const PREFERRED = ['gemini-4-hydrogen', 'gemini-4-argon', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
const SHAPE =
  'Reply with ONLY a JSON object with keys: name, items (array of {name, portion, calories, protein_g, carbs_g, fat_g}), ' +
  'calories, protein_g, carbs_g, fat_g (meal totals), confidence ("low"|"medium"|"high"), notes. Numbers only.';

async function call(path, body) {
  const res = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-goog-api-key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

const models = (await call('/models?pageSize=200')).models
  .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
  .map((m) => m.name.replace(/^models\//, ''));
const model = process.env.GEMINI_MODEL || PREFERRED.find((p) => models.includes(p)) || models.find((n) => /flash/.test(n));
console.log('Model:', model, `(${models.length} models available)`);

const img = await fetch(imageUrl);
if (!img.ok) throw new Error(`Could not download the image: HTTP ${img.status}`);
const mime = (img.headers.get('content-type') || 'image/jpeg').split(';')[0];
const data = Buffer.from(await img.arrayBuffer()).toString('base64');
console.log(`Image: ${mime}, ${Math.round(data.length * 0.75 / 1024)} KB`);

const photo = await call(`/models/${model}:generateContent`, {
  contents: [{ role: 'user', parts: [{ text: `Identify the food in this photo and estimate calories and macros for the portion shown. ${SHAPE}` }, { inlineData: { mimeType: mime, data } }] }],
  generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
});
console.log('\nPHOTO RESULT:\n', photo.candidates?.[0]?.content?.parts?.map((p) => p.text).join(''));

const query = process.argv[3];
if (query) {
  const search = await call(`/models/${model}:generateContent`, {
    contents: [{ role: 'user', parts: [{ text: `Search the web for reliable calorie data for: "${query}". ${SHAPE}` }] }],
    generationConfig: { temperature: 0.2 },
    tools: [{ google_search: {} }],
  });
  const cand = search.candidates?.[0];
  console.log('\nSEARCH RESULT:\n', cand?.content?.parts?.map((p) => p.text).join(''));
  console.log('Sources:', (cand?.groundingMetadata?.groundingChunks ?? []).map((c) => c.web?.uri).filter(Boolean));
}
