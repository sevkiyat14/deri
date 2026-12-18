// ─── LİSANS SİSTEMİ ──────────────────────────────────────────────────────────
// Basit hash kontrolü. Dağıtımda anahtarları değiştirin.

function hashKey(key) {
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = Math.imul(31, h) + key.charCodeAt(i) | 0;
  }
  return Math.abs(h).toString(36).toUpperCase();
}

const VALID_HASHES = new Set([
  hashKey("RETAN-DEMO-2025"),   // demo key
  hashKey("RETAN-A1B2-C3D4"),   // örnek satış anahtarı 1
  hashKey("RETAN-E5F6-G7H8"),   // örnek satış anahtarı 2
  hashKey("RETAN-X9Y0-Z1W2"),   // örnek satış anahtarı 3
]);

export function checkLicense(key) {
  if (!key) return false;
  return VALID_HASHES.has(hashKey(key.trim().toUpperCase()));
}
