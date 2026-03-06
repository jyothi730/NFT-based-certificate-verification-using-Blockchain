export async function sha256Hex(data) {
  const buffer = data instanceof ArrayBuffer ? data : await (data instanceof Blob ? data.arrayBuffer() : new Response(data).arrayBuffer());
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}
