const id = {
  title: "Leads",
  sites: "Situs",
  manage: "Kelola situs",
  addSite: "Tambah situs",
  duplicate: "Duplikat situs",
  dragHandle: "Geser buat ubah urutan",
  duplicateDesc:
    "Salinannya punya login sendiri di app Mac, jadi bisa dipakai untuk akun lain (misalnya Behance kedua). Perlu macOS 14 ke atas.",
  addStudio: "Tambah untuk studio",
  name: "Nama",
  namePlaceholder: "mis. LinkedIn",
  url: "Alamat",
  urlPlaceholder: "https://…",
  urlInvalid:
    "Alamatnya harus https:// dengan domain lengkap (mis. mail.google.com)",
  save: "Simpan",
  studio: "Default studio",
  mine: "Punya saya",
  hide: "Sembunyikan",
  show: "Tampilkan",
  hidden: "Disembunyikan",
  remove: "Hapus",
  removeTitle: "Hapus “{name}”?",
  removeDesc:
    "Situs ini hilang dari Leads dan ditutup di app. Login-nya tetap tersimpan di Mac ini.",
  rename: "Edit situs",
  builtInNote:
    "Ini daftar bawaan. Tambah, edit dan hapus situs aktif setelah migrasi lead_sources dijalankan.",
  open: "Buka",
  openInBrowser: "Buka di browser",
  sleep: "Tidurkan",
  sleepHint: "Hemat memori",
  back: "Kembali",
  forward: "Maju",
  reload: "Muat ulang",
  stop: "Berhenti memuat",
  empty: "Belum ada situs",
  emptyDesc:
    "Tambah situs yang biasa kamu pakai cari klien: Gmail, Telegram, Dribbble, Behance, LinkedIn…",
  webTitle: "Buka di Kretya Flow",
  webDesc:
    "{name} nggak bisa dibuka di dalam halaman web. Di app Kretya Flow, situs ini terbuka langsung di sini dengan login yang tersimpan.",
  webOpen: "Buka {name} di tab baru",
  oldAppTitle: "Perbarui Kretya Flow",
  oldAppDesc:
    "Versi app ini belum bisa membuka {name} di sini. Setelah diperbarui, situs ini terbuka langsung di sini dengan login yang tersimpan.",
  oldAppUpdate: "Periksa pembaruan",
  oldAppBrowser: "Buka di browser",
  loadFailed: "Gagal memuat daftar situs. Coba lagi sebentar lagi.",
  saveFailed: "Gagal menyimpan",
  notFound: "Situs ini tidak ada (lagi)",
  alwaysOn: "Selalu aktif",
  separate: "Profil terpisah",
  separateHint:
    "Situs ini sudah ada di daftar: yang ini punya login sendiri di app Mac (macOS 14 ke atas).",
  alwaysOnHint:
    "Situs yang selalu aktif tetap dimuat di Kretya Flow, jadi notifikasi dan jumlah belum dibaca selalu masuk. Yang lain dimuat saat dibuka dan ditutup setelah 10 menit tidak dilihat, biar hemat memori. Pilihan ini cuma untuk Mac ini.",
  alwaysOnFor: "Selalu aktif: {name}",
}

const en: Record<keyof typeof id, string> = {
  title: "Leads",
  sites: "Sites",
  manage: "Manage sites",
  addSite: "Add site",
  duplicate: "Duplicate site",
  dragHandle: "Drag to reorder",
  duplicateDesc:
    "The copy has its own sign-in in the Mac app, for another account (a second Behance, say). Needs macOS 14 or later.",
  addStudio: "Add for the studio",
  name: "Name",
  namePlaceholder: "e.g. LinkedIn",
  url: "Address",
  urlPlaceholder: "https://…",
  urlInvalid:
    "The address must be https:// with a full domain (e.g. mail.google.com)",
  save: "Save",
  studio: "Studio default",
  mine: "Mine",
  hide: "Hide",
  show: "Show",
  hidden: "Hidden",
  remove: "Remove",
  removeTitle: "Remove “{name}”?",
  removeDesc:
    "It leaves Leads and closes in the app. Its sign-in stays on this Mac.",
  rename: "Edit site",
  builtInNote:
    "These are the built-in sites. Adding, editing and removing sites turns on once the lead_sources migration has run.",
  open: "Open",
  openInBrowser: "Open in browser",
  sleep: "Put to sleep",
  sleepHint: "Saves memory",
  back: "Back",
  forward: "Forward",
  reload: "Reload",
  stop: "Stop loading",
  empty: "No sites yet",
  emptyDesc:
    "Add the sites you look for clients on: Gmail, Telegram, Dribbble, Behance, LinkedIn…",
  webTitle: "Open in Kretya Flow",
  webDesc:
    "{name} can't open inside a web page. In the Kretya Flow app it opens right here, signed in.",
  webOpen: "Open {name} in a new tab",
  oldAppTitle: "Update Kretya Flow",
  oldAppDesc:
    "This version of the app can't open {name} here yet. Once updated, it opens right here, signed in.",
  oldAppUpdate: "Check for updates",
  oldAppBrowser: "Open in browser",
  loadFailed: "Couldn't load the sites. Try again in a moment.",
  saveFailed: "Couldn't save",
  notFound: "This site doesn't exist (any more)",
  alwaysOn: "Always on",
  separate: "Separate profile",
  separateHint:
    "This site is already in the list: this one has its own sign-in in the Mac app (macOS 14 and later).",
  alwaysOnHint:
    "Always-on sites stay loaded in Kretya Flow, so their notifications and unread counts always come in. The others load when opened and close after 10 minutes unseen, to save memory. This choice is for this Mac only.",
  alwaysOnFor: "Always on: {name}",
}

export const leads = { id, en }
