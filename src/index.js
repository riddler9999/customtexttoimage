// Cloudflare Workers AI — Text-to-Image API
// Model: @cf/stabilityai/stable-diffusion-xl-base-1.0

const CORS_HEADERS = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "POST, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const MODEL = "@cf/stabilityai/stable-diffusion-xl-base-1.0";

// SDXL supported dimensions (width × height, must be multiples of 64, max 1 megapixel)
const VALID_DIMENSIONS = new Set([
	"1024x1024",
	"512x512",
	"768x768",
	"1024x768",
	"768x1024",
	"576x1024",
	"1024x576",
]);

const MAX_PROMPT_LENGTH = 2000;

function jsonResponse(body, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			"Content-Type": "application/json",
			...CORS_HEADERS,
		},
	});
}

function errorResponse(message, status = 400) {
	return jsonResponse({ success: false, error: message }, status);
}

function validateRequest(body) {
	if (!body || typeof body !== "object") {
		return "Request body must be a JSON object";
	}

	if (!body.prompt || typeof body.prompt !== "string") {
		return "\"prompt\" is required and must be a string";
	}

	const prompt = body.prompt.trim();
	if (prompt.length === 0) {
		return "\"prompt\" must not be empty";
	}

	if (prompt.length > MAX_PROMPT_LENGTH) {
		return `\"prompt\" must be ${MAX_PROMPT_LENGTH} characters or fewer`;
	}

	const width = body.width ?? 1024;
	const height = body.height ?? 1024;

	if (!Number.isInteger(width) || !Number.isInteger(height)) {
		return "\"width\" and \"height\" must be integers";
	}

	const key = `${width}x${height}`;
	if (!VALID_DIMENSIONS.has(key)) {
		return `Unsupported dimensions ${key}. Valid: ${[...VALID_DIMENSIONS].join(", ")}`;
	}

	return null;
}

async function handleGenerate(request, env) {
	if (request.method !== "POST") {
		return errorResponse("Method not allowed. Use POST.", 405);
	}

	let body;
	try {
		body = await request.json();
	} catch {
		return errorResponse("Invalid JSON in request body");
	}

	const validationError = validateRequest(body);
	if (validationError) {
		return errorResponse(validationError);
	}

	const prompt = body.prompt.trim();
	const width = body.width ?? 1024;
	const height = body.height ?? 1024;

	try {
		const result = await env.AI.run(MODEL, {
			prompt,
			width,
			height,
		});

		// result is a ReadableStream of the raw PNG bytes
		const arrayBuffer = await new Response(result).arrayBuffer();
		const bytes = new Uint8Array(arrayBuffer);
		// Encode in chunks to avoid blowing the call stack on large images
		let binary = "";
		const CHUNK = 8192;
		for (let i = 0; i < bytes.length; i += CHUNK) {
			binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
		}
		const base64 = btoa(binary);

		return jsonResponse({
			success: true,
			result: {
				image: base64,
				mimeType: "image/png",
				prompt,
				width,
				height,
			},
		});
	} catch (err) {
		console.error("AI inference error:", err);
		return errorResponse("Image generation failed: " + err.message, 502);
	}
}

export default {
	async fetch(request, env) {
		const url = new URL(request.url);

		// CORS preflight
		if (request.method === "OPTIONS") {
			return new Response(null, { status: 204, headers: CORS_HEADERS });
		}

		if (url.pathname === "/generate") {
			return handleGenerate(request, env);
		}

		if (url.pathname === "/" || url.pathname === "/health") {
			return jsonResponse({
				success: true,
				status: "ok",
				model: MODEL,
				endpoints: { generate: "POST /generate" },
			});
		}

		return errorResponse("Not found", 404);
	},
};
