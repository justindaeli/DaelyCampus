const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};

const responseSchema = {
  type: 'object',
  properties: {
    courses: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          code: { type: 'string' },
          day: { type: 'integer', enum: [1, 2, 3, 4, 5, 6] },
          startTime: { type: 'string' },
          endTime: { type: 'string' },
          room: { type: 'string' },
          lecturer: { type: 'string' },
          sks: { type: 'integer' },
        },
        required: ['name', 'code', 'day', 'startTime', 'endTime', 'room', 'lecturer', 'sks'],
        additionalProperties: false,
      },
    },
  },
  required: ['courses'],
  additionalProperties: false,
};

function jsonResponse(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: corsHeaders });
}

function findOutputText(payload: Record<string, unknown>): string | null {
  if (typeof payload.output_text === 'string') return payload.output_text;
  if (!Array.isArray(payload.output)) return null;

  for (const step of payload.output) {
    if (!step || typeof step !== 'object') continue;
    const record = step as Record<string, unknown>;
    if (typeof record.text === 'string') return record.text;
    if (!Array.isArray(record.content)) continue;
    for (const content of record.content) {
      if (content && typeof content === 'object' && typeof (content as Record<string, unknown>).text === 'string') {
        return (content as Record<string, string>).text;
      }
    }
  }
  return null;
}

function getVerifiedUserId(request: Request): string | null {
  // Supabase's gateway verifies this JWT because verify_jwt stays enabled for the function.
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return null;

  const payload = authorization.slice(7).split('.')[1];
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(decoded, (char) => char.charCodeAt(0))));
    return typeof claims.sub === 'string' ? claims.sub : null;
  } catch {
    return null;
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
  const userId = getVerifiedUserId(request);
  if (!userId) {
    return jsonResponse({ error: 'Masuk ke akun terlebih dahulu.' }, 401);
  }

  const allowedUserIds = new Set(
    (Deno.env.get('GEMINI_ALLOWED_USER_IDS') ?? '').split(',').map((id) => id.trim()).filter(Boolean)
  );
  if (allowedUserIds.size === 0) {
    return jsonResponse({ error: 'Fitur AI belum diaktifkan oleh administrator.' }, 503);
  }
  if (!allowedUserIds.has(userId)) {
    return jsonResponse({ error: 'Akun ini belum diizinkan memakai fitur AI jadwal.' }, 403);
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) return jsonResponse({ error: 'Fitur AI belum dikonfigurasi oleh administrator.' }, 503);

  let body: { mimeType?: unknown; imageData?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Permintaan gambar tidak valid.' }, 400);
  }

  const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  if (
    typeof body.mimeType !== 'string' ||
    !allowedMimeTypes.has(body.mimeType) ||
    typeof body.imageData !== 'string' ||
    body.imageData.length === 0 ||
    body.imageData.length > 8_400_000 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(body.imageData)
  ) {
    return jsonResponse({ error: 'Gambar harus JPG, PNG, atau WebP dan maksimal 6 MB.' }, 400);
  }

  try {
    const geminiResponse = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model: 'gemini-4-hydrogen',
        store: false,
        input: [
          {
            type: 'text',
            text: [
              'Baca gambar jadwal kuliah dan ekstrak setiap mata kuliah yang memiliki hari serta jam mulai dan selesai.',
              'Hari harus berupa angka: Senin=1, Selasa=2, Rabu=3, Kamis=4, Jumat=5, Sabtu=6. Jangan tebak jika hari atau jam tidak terbaca; abaikan baris itu.',
              'Gunakan format waktu 24 jam HH:mm. Isi code, room, atau lecturer dengan string kosong jika tidak tersedia.',
              'Isi SKS dengan angka yang tertera; jika tidak ada gunakan 3. Jangan membuat data yang tidak tampak di gambar.',
            ].join(' '),
          },
          { type: 'image', data: body.imageData, mime_type: body.mimeType },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: responseSchema,
        },
      }),
    });

    if (!geminiResponse.ok) {
      console.error('Gemini schedule analysis failed:', geminiResponse.status);
      return jsonResponse(
        { error: geminiResponse.status === 429 ? 'Batas penggunaan AI tercapai. Coba lagi nanti.' : 'AI gagal membaca gambar jadwal.' },
        geminiResponse.status === 429 ? 429 : 502
      );
    }

    const result = await geminiResponse.json() as Record<string, unknown>;
    const outputText = findOutputText(result);
    if (!outputText) {
      return jsonResponse({ error: 'AI tidak mengembalikan hasil jadwal yang dapat dibaca.' }, 502);
    }

    let extracted: unknown;
    try {
      extracted = JSON.parse(outputText);
    } catch {
      return jsonResponse({ error: 'Format hasil AI tidak valid. Coba gambar yang lebih jelas.' }, 502);
    }
    const courses = (extracted as { courses?: unknown } | null)?.courses;
    if (!Array.isArray(courses) || courses.length === 0 || courses.length > 100) {
      return jsonResponse({ error: 'Tidak ada jadwal kuliah yang terbaca pada gambar.' }, 422);
    }

    return jsonResponse({ courses }, 200);
  } catch (error) {
    console.error('Gemini schedule analysis request failed:', error);
    return jsonResponse({ error: 'Tidak dapat terhubung ke layanan AI. Periksa koneksi internet.' }, 502);
  }
});
