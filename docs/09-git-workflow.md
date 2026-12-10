# 09 — Panduan Kolaborasi Git Tim KawalDeal (`merge --no-ff` & `rebase`)

> **Standar Operasional Prosedur (SOP) Git Tim KawalDeal (4 Orang)**  
> **Topik:** *Personal Branch Workflow* dengan *Semi-Linear History*  
> **Target:** Menjaga riwayat kode proyek KawalDeal tetap rapi, stabil di `main` (*production-ready*), dan meminimalkan konflik selama pengembangan menuju **Tech League 2026 (6 Januari 2027)**.

---

## 1. Konsep Dasar

1. **Branch `main` adalah Suci (*Production-Ready*):**
   - Kode di `main` wajib 100% stabil dan lolos `go build ./...` serta `npm run build`.
   - **Dilarang keras** melakukan *commit* atau *push* langsung ke `main`.
2. **Satu Branch per Orang (Nama Pemilik):**
   - Setiap anggota tim memiliki **1 branch pribadi** dengan nama masing-masing (huruf kecil):
     - `rahmad` — Rahmad (Backend Lead, AI Agent & DevOps)
     - `arla` — Arla (Frontend Engineer)
     - `deki` — Deki (UI/UX Designer & Visual Deliverables)
     - `zaim` — Zaim (Product, Technical Writer & QA Lead)
3. **Satu Commit per Pekerjaan (Atomik):**
   - Setiap 1 tugas/pekerjaan selesai = 1 *commit* dengan format *Conventional Commits*.
4. **Hanya Backend Lead / Pemilik Repo (Rahmad) yang Boleh *Merge* ke `main` dengan `merge --no-ff`:**
   - Flag `--no-ff` (*No Fast-Forward*) memaksa Git membuat **1 titik simpul (*Merge Commit*)** agar jika suatu pembaruan memicu error, cukup *revert* 1 titik simpul tersebut (`git revert -m 1 <hash>`).
5. **Anggota Lain Wajib `rebase` Setelah `main` Diperbarui:**
   - Begitu Rahmad mengabari bahwa `main` sudah di-update, seluruh anggota lain wajib menarik pembaruan `main` lalu menjalankan **`git rebase origin/main`** di branch masing-masing agar riwayat tetap lurus dan rapi.

---

## 2. Visualisasi Alur (*Semi-Linear History*)

```mermaid
flowchart LR
    subgraph MAIN["Branch main (Production — Hanya Rahmad yang merge)"]
        A((Init KawalDeal)) --> B((Merge branch rahmad<br/>--no-ff))
        B --> C((Merge branch frontend<br/>--no-ff))
    end

    subgraph BE["Branch rahmad (Backend Go)"]
        A --> A1((feat backend: CRUD rate cards))
        A1 --> A2((feat agent: save invoice DB))
        A2 --> B
    end

    subgraph FE["Branch anggota-fe (Setelah Rebase ke B)"]
        B -. "git fetch origin &&<br/>git rebase origin/main" .-> F1((feat frontend: form edit approval))
        F1 --> F2((feat frontend: tab invoices))
        F2 --> C
    end
```

---

## 3. Simulasi Alur Kerja Harian

### Langkah 1 — Setup Branch Pribadi (Dilakukan Sekali di Awal)
```bash
git checkout main
git pull origin main
git checkout -b <nama-kamu>
git push -u origin <nama-kamu>
```

### Langkah 2 — Cek Bug (Developer + AI Agent) & Commit per Fitur
Karena setiap anggota dibantu AI Agent, **setiap 1 fitur/pekerjaan selesai langsung di-commit ke branch pribadi**, tetapi **wajib melewati Pre-Commit Check terlebih dahulu**:

1. **Verifikasi Build & Static Check:** jalankan `go build ./... && go vet ./...` (backend) atau `npm run build` (frontend).
2. **Audit Bug & Uji Nyata:** minta AI Agent meninjau potensi bug/*edge case*, lalu developer menguji sendiri alur fiturnya (cek error di terminal/console browser).
3. **Audit `git diff` & `git status`:** pastikan tidak ada perubahan liar di luar fitur dan tidak ada file `.env` yang ikut ter-stage.
4. **Commit & Push:**
```bash
git add .
git commit -m "feat(frontend): tambah form edit payload di Approval Inbox"
git push origin <nama-kamu>
```

### Langkah 3 — Rahmad Menggabungkan ke `main` (`merge --no-ff`)
Setelah PR direview dan dipastikan tidak memecahkan *build*:
```bash
git checkout main
git pull origin main
git fetch origin
git merge --no-ff origin/<nama-anggota> -m "Merge branch '<nama-anggota>' into main"
git push origin main
```
Rahmad lalu menginfokan di grup WA: *"Update `<fitur>` sudah masuk ke `main`. Yang lain jangan lupa `rebase` branch masing-masing sebelum lanjut kerja."*

### Langkah 4 — Anggota Lain Wajib `rebase` ke `main` Terbaru
```bash
# 1. Pastikan working tree bersih (commit pekerjaan saat ini dulu atau git stash)
git fetch origin
git rebase origin/main

# 2. Push hasil rebase ke branch pribadi dengan aman
git push --force-with-lease origin <nama-kamu>
```

### Langkah 5 — Jika Terjadi Konflik saat `rebase`
1. Buka file yang bertanda `CONFLICT` di editor, rapikan tanda `<<<<<<<`, `=======`, `>>>>>>>`.
2. Tandai selesai dan lanjutkan:
   ```bash
   git add <file-yang-dirapikan>
   git rebase --continue
   ```
3. Jika ingin membatalkan proses rebase sepenuhnya: `git rebase --abort`.

---

## 4. Standar Pesan Commit (*Conventional Commits*)

Format: `<tipe>(<scope>): <penjelasan singkat>`

| Awalan | Kapan Dipakai | Contoh di KawalDeal |
| :---: | :--- | :--- |
| **`feat`** | Menambah fitur/endpoint/halaman baru | `feat(backend): tambah endpoint CRUD rate cards` |
| **`fix`** | Memperbaiki *bug* | `fix(agent): tangani error timeout Midtrans API` |
| **`style`** | Perubahan tampilan/CSS tanpa ubah logika | `style(dashboard): rapikan layout kartu cashflow` |
| **`refactor`** | Merapikan struktur kode tanpa ubah perilaku | `refactor(pdf): pisah template quotation dan invoice` |
| **`docs`** | Pembaruan `docs/`, `README.md`, atau `AGENTS.md` | `docs: perbarui kontrak webhook di 04-api-and-agent-contracts.md` |
| **`chore`** | Konfigurasi build, Docker, dependency | `chore(docker): optimasi multi-stage build Go` |

> **Dilarang:** pesan commit tidak jelas seperti `"update"`, `"fix bug"`, `"lanjut kerja"`.

---

## 5. Tiga Hukum Besi (*Golden Rules*)

| No | Aturan | Penjelasan |
| :-: | :--- | :--- |
| **1** | **Jangan pernah `rebase` branch `main`** | `git rebase origin/main` hanya dijalankan saat kamu berada di branch pribadimu sendiri. |
| **2** | **Selalu pakai `--force-with-lease`** | Setelah rebase, gunakan `git push --force-with-lease` (bukan `--force` biasa) agar lebih aman. |
| **3** | **Pastikan `git status` bersih & tidak ada `.env`** | Commit/stash perubahan sebelum rebase, dan pastikan `backend/.env` serta `frontend/.env` tidak pernah ikut ter-commit. |

---

## 6. Cheat Sheet Cepat

### Untuk Anggota Tim (FE / UI-UX / QA)
```bash
# Simpan 1 pekerjaan
git add .
git commit -m "feat(frontend): deskripsi pekerjaan"
git push origin <nama-kamu>

# Wajib saat ada merge baru di main
git fetch origin
git rebase origin/main
git push --force-with-lease origin <nama-kamu>
```

### Untuk Backend Lead / Pemilik Repo (Rahmad)
```bash
# Merge branch anggota ke main dengan --no-ff
git checkout main
git pull origin main
git fetch origin
git merge --no-ff origin/<nama-anggota> -m "Merge branch '<nama-anggota>' into main"
git push origin main

# Darurat: batalkan 1 merge commit jika menyebabkan crash
git revert -m 1 <hash-merge-commit>
```
