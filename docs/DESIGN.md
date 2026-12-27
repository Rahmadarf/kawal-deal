# DESIGN — KawalDeal

Identitas visual untuk seluruh antarmuka web **KawalDeal** ([`06-ui-ux.md`](06-ui-ux.md) mengatur struktur halaman dan alur demo; dokumen ini bersama [`DESIGN.md`](../DESIGN.md) di root mengatur **rupa, token warna, tipografi, dan komponen**).

---

## 1. Arah Visual (*White + 1 Signature Accent*)

- **Mode:** **Light Mode** (*strictly light*, tanpa dark mode toggle di V1).
- **Inspirasi disiplin warna:** Seperti `lais.web.id` — **Putih bersih (`#FFFFFF`)** + netral **Warm Stone** (`#1C1917`, `#6B645E`, `#F5F3F0`, `#ECE8E4`) dipasangkan dengan **1 warna identitas utama**: **Deep Cobalt (`#1D4ED8`)**.
- **Kenapa putih + Deep Cobalt (`#1D4ED8`):**
  - Terasa bersih, profesional, dan terpercaya untuk produk keuangan/invoice freelancer.
  - Sangat tajam dan mudah dibaca saat *screen share* di Zoom (Final) maupun saat di-*screenshot* untuk Proposal Teknis & Poster Karya.
  - Tidak bertabrakan dengan warna semantik keuangan (Hijau `Paid`, Amber `Pending / Approval Gate`, Merah `Overdue`).

---

## 2. Token Warna

### 2.1 Latar & Permukaan (*Surfaces*)

| Token CSS | Hex | Peran |
| :--- | :--- | :--- |
| `--bg-canvas` | `#FFFFFF` | Latar utama halaman (*Pure White*) |
| `--bg-card` | `#FFFFFF` | Kartu utama (*Cashflow*, *Agent Box*, *Live Trace*, *Approval Inbox*) |
| `--bg-muted` | `#F5F3F0` | Permukaan sekunder *warm stone* (blok JSON trace, panel pendukung, baris hover) |
| `--border` | `#ECE8E4` | Garis tepi 1px standar kartu dan pemisah |
| `--border-input` | `#DAD5CF` | Garis tepi input form dan tombol sekunder (*outline*) |

### 2.2 Teks (*Typography Colors*)

| Token CSS | Hex | Peran & Kontras terhadap `#FFFFFF` |
| :--- | :--- | :--- |
| `--text-primary` | `#1C1917` | Judul, angka *cashflow* Rupiah, teks utama (**17.5:1 — AAA**) |
| `--text-muted` | `#6B645E` | Subjudul, label kartu, keterangan (**5.8:1 — AA+**) |
| `--text-on-primary` | `#FFFFFF` | Teks di atas tombol `--primary` `#1D4ED8` (**6.7:1 — AA/AAA**) |

### 2.3 Satu Warna Utama (*Deep Cobalt*)

| Token CSS | Hex | Peran |
| :--- | :--- | :--- |
| `--primary` | `#1D4ED8` | **CTA Utama** (*Jalankan Agen*, *Approve & Eksekusi*), tombol aktif, ikon utama |
| `--primary-hover` | `#1E40AF` | State hover tombol utama |
| `--primary-soft` | `#EFF6FF` | Isian pil terpilih, latar hover lembut, highlight *Live Agent Trace* |
| `--primary-border` | `#BFDBFE` | Border halus untuk badge atau kartu beraksen Cobalt |

### 2.4 Warna Semantik (*Hanya untuk Status*)

| Token CSS | Hex | Soft Tint | Dipakai Hanya Untuk |
| :--- | :--- | :--- | :--- |
| `--success` | `#047857` | `#ECFDF5` | Status `Paid`, *Email/WA Terkirim*, integrasi `Connected` |
| `--warning` | `#B45309` | `#FFFBEB` | Status `Unpaid`, kartu **Approval Gate Pending** |
| `--danger` | `#B91C1C` | `#FEF2F2` | Status `Overdue`, tombol *Tolak*, error |

---

## 3. Tipografi & CSS Variables (`frontend/src/index.css`)

- **Display & Heading (`h1`, `h2`, `h3`, KPI):** `Bricolage Grotesque, Plus Jakarta Sans, system-ui, sans-serif` (weight `500, 600, 700`) — memberi identitas visual khas editorial-fintech, tidak generik.
- **UI & Body:** `Plus Jakarta Sans, system-ui, sans-serif` (weight `400, 500, 600, 700`).
- **Trace, JSON & Nomor Invoice:** `IBM Plex Mono` / `ui-monospace` + `font-variant-numeric: tabular-nums` untuk seluruh nominal Rupiah (`Rp2.500.000`).

```css
@import "tailwindcss";

:root {
  --bg-canvas: #ffffff;
  --bg-card: #ffffff;
  --bg-muted: #f5f3f0;
  --border: #ece8e4;
  --border-input: #dad5cf;

  --text-primary: #1c1917;
  --text-muted: #6b645e;

  --primary: #1d4ed8;
  --primary-hover: #1e40af;
  --primary-soft: #eff6ff;
  --primary-border: #bfdbfe;

  --success: #047857;
  --warning: #b45309;
  --danger: #b91c1c;
}
```
