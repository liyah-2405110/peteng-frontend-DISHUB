import { authFetch } from './apiClient'

async function readResponse(res, fallbackMessage) {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message || fallbackMessage)
  }
  return data
}

// GET /api/artikel (publik, juga dipakai aplikasi warga)
export async function getArtikelJalan() {
  const res = await authFetch('/api/artikel')
  const json = await readResponse(res, 'Gagal mengambil informasi jalan dari backend')

  if (!Array.isArray(json.data)) {
    throw new Error('Respons backend tidak menyediakan daftar informasi jalan')
  }

  return json.data
}

// GET /api/dinas/artikel-terkait (khusus dashboard DISHUB)
export async function getArtikelTerkait() {
  const res = await authFetch('/api/dinas/artikel-terkait')
  const json = await readResponse(res, 'Gagal mengambil artikel terkait dari backend')

  if (!Array.isArray(json.data)) {
    throw new Error('Respons backend tidak menyediakan daftar artikel terkait')
  }

  return json.data
}

// POST /api/dinas/artikel
export async function buatArtikelJalan(payload) {
  const res = await authFetch('/api/dinas/artikel', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const json = await readResponse(res, 'Gagal menyimpan informasi jalan')
  return json.data
}

// DELETE /api/dinas/artikel/:id_artikel
export async function hapusArtikelJalan(idArtikel) {
  const res = await authFetch(`/api/dinas/artikel/${encodeURIComponent(idArtikel)}`, {
    method: 'DELETE',
  })
  return readResponse(res, 'Gagal menghapus informasi jalan')
}
