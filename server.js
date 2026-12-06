// Text-to-Video app backend (Node 18+, koi package install nahi chahiye)
// Chalane ka tareeka:
//   REPLICATE_API_TOKEN=xxxx REPLICATE_MODEL=owner/model-name node server.js
// Phir browser mein kholo: http://localhost:3000

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const TOKEN = process.env.REPLICATE_API_TOKEN;
// replicate.com par koi text-to-video model chuno aur uska "owner/name" yahan daalo
const MODEL = process.env.REPLICATE_MODEL;

function sendJSON(res, code, obj) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      try { resolve(JSON.parse(data || "{}")); } catch { resolve({}); }
    });
  });
}

async function replicate(url, options = {}) {
  const r = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "content-type": "application/json",
      ...(options.headers || {}),
    },
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.detail || data.title || "Replicate error");
  return data;
}

const server = http.createServer(async (req, res) => {
  try {
    // 1) Video banana shuru karo
    if (req.method === "POST" && req.url === "/api/generate") {
      if (!TOKEN || !MODEL) {
        return sendJSON(res, 500, { error: "Server par REPLICATE_API_TOKEN aur REPLICATE_MODEL set nahi hain." });
      }
      const { prompt } = await readBody(req);
      if (!prompt || prompt.length < 3) return sendJSON(res, 400, { error: "Prompt likho." });
      if (prompt.length > 500) return sendJSON(res, 400, { error: "Prompt bahut lamba hai." });

      const pred = await replicate(`https://api.replicate.com/v1/models/${MODEL}/predictions`, {
        method: "POST",
        body: JSON.stringify({ input: { prompt } }),
      });
      return sendJSON(res, 200, { id: pred.id });
    }

    // 2) Status check karo
    if (req.method === "GET" && req.url.startsWith("/api/status/")) {
      const id = req.url.split("/").pop().replace(/[^a-zA-Z0-9]/g, "");
      const pred = await replicate(`https://api.replicate.com/v1/predictions/${id}`);
      let output = pred.output;
      if (Array.isArray(output)) output = output[0];
      return sendJSON(res, 200, { status: pred.status, video: output || null, error: pred.error || null });
    }

    // 3) Frontend file dikhao
    if (req.method === "GET") {
      // index.html same folder mein ho ya public/ folder mein, dono chalega
      const flat = path.join(__dirname, "index.html");
      const file = fs.existsSync(flat) ? flat : path.join(__dirname, "public", "index.html");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(fs.readFileSync(file));
    }

    sendJSON(res, 404, { error: "Not found" });
  } catch (e) {
    sendJSON(res, 500, { error: e.message });
  }
});

server.listen(PORT, () => console.log(`App chal raha hai: http://localhost:${PORT}`));
