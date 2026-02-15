# Text-to-Image API — Cloudflare Workers AI

A production-ready Cloudflare Worker that generates images from text prompts using **Stable Diffusion XL** (`@cf/stabilityai/stable-diffusion-xl-base-1.0`).

Returns base64-encoded PNG images as JSON — designed for automation tools like **n8n**, Make, Zapier, etc.

---

## Project Structure

```
├── src/
│   └── index.js        # Worker entry point
├── wrangler.toml        # Cloudflare Workers config
├── package.json
└── README.md
```

---

## Prerequisites

1. A [Cloudflare account](https://dash.cloudflare.com/sign-up) (free tier works)
2. Node.js 18+
3. Wrangler CLI

---

## Getting Your Cloudflare API Token

1. Go to https://dash.cloudflare.com/profile/api-tokens
2. Click **Create Token**
3. Use the **"Edit Cloudflare Workers"** template (or create a custom token with `Workers Scripts:Edit` and `Account:Workers AI:Read` permissions)
4. Copy the token

Then authenticate the CLI:

```bash
npx wrangler login
# or set the token directly:
export CLOUDFLARE_API_TOKEN="your-token-here"
```

---

## Setup & Deploy

```bash
# Install dependencies
npm install

# Local development
npm run dev

# Deploy to production
npm run deploy
```

After deploying, Wrangler prints the live URL:

```
https://text-to-image-api.<your-subdomain>.workers.dev
```

---

## API Reference

### `GET /` or `GET /health`

Health check. Returns model info and available endpoints.

### `POST /generate`

Generate an image from a text prompt.

**Request body (JSON):**

| Field    | Type   | Required | Default | Description                    |
|----------|--------|----------|---------|--------------------------------|
| `prompt` | string | yes      | —       | Text prompt (max 2000 chars)   |
| `width`  | int    | no       | 1024    | Image width in pixels          |
| `height` | int    | no       | 1024    | Image height in pixels         |

**Supported dimensions:**
`1024x1024`, `512x512`, `768x768`, `1024x768`, `768x1024`, `576x1024`, `1024x576`

**Success response (200):**

```json
{
  "success": true,
  "result": {
    "image": "<base64-encoded PNG>",
    "mimeType": "image/png",
    "prompt": "a cat in space",
    "width": 1024,
    "height": 1024
  }
}
```

**Error response (4xx/5xx):**

```json
{
  "success": false,
  "error": "description of what went wrong"
}
```

---

## Example: curl

```bash
curl -X POST https://text-to-image-api.<your-subdomain>.workers.dev/generate \
  -H "Content-Type: application/json" \
  -d '{"prompt": "a futuristic city at sunset, cyberpunk style, highly detailed"}' \
  | jq -r '.result.image' | base64 -d > image.png
```

With custom dimensions:

```bash
curl -X POST https://text-to-image-api.<your-subdomain>.workers.dev/generate \
  -H "Content-Type: application/json" \
  -d '{"prompt": "mountain landscape", "width": 1024, "height": 576}'
```

---

## n8n Integration

### HTTP Request Node Setup

1. Add an **HTTP Request** node
2. Configure:
   - **Method:** `POST`
   - **URL:** `https://text-to-image-api.<your-subdomain>.workers.dev/generate`
   - **Body Content Type:** JSON
   - **Body:**
     ```json
     {
       "prompt": "{{ $json.prompt }}",
       "width": 1024,
       "height": 1024
     }
     ```
3. The base64 image is at `{{ $json.result.image }}`

### Saving the Image in n8n

After the HTTP Request node, add a **Code** node to convert base64 to a binary file:

```javascript
const items = $input.all();
const newItems = [];

for (const item of items) {
  const binaryData = Buffer.from(item.json.result.image, 'base64');
  const binary = await this.helpers.prepareBinaryData(
    binaryData,
    'generated-image.png',
    'image/png'
  );
  newItems.push({ json: item.json, binary: { image: binary } });
}

return newItems;
```

Then use a **Write Binary File** or **S3/GCS** node to save it.

---

## Limits & Pricing

- **Workers AI free tier:** 10,000 neurons/day (roughly ~70-100 SDXL images)
- **Workers free tier:** 100,000 requests/day
- SDXL inference typically uses ~100-150 neurons per image
- Paid plans have higher limits; see [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
