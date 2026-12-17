// Bound bytes before decoding so split UTF-8 characters survive chunk boundaries.
export async function readJsonBody(request, limit = 12000, label = 'Request') {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += buffer.length;
    if (bytes > limit) throw new Error(`${label} too large.`);
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks, bytes).toString('utf8'));
}
