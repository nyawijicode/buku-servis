import { useEffect } from "react";
import { Link } from "react-router-dom";
import { setPageMeta } from "../../lib/seo";
import {
  ArrowRight,
  CalendarClock,
  Camera,
  Check,
  ClipboardList,
  FileDown,
  Fuel,
  MessageCircle,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { SystemShowcase } from "./SystemShowcase";
import styles from "./LandingPage.module.css";

const WA_NOMOR = "6281327623942";

function linkWa(paket: string): string {
  const pesan = encodeURIComponent(
    `Halo, saya tertarik berlangganan Buku Servis paket ${paket}. Mohon info pembayarannya.`,
  );
  return `https://wa.me/${WA_NOMOR}?text=${pesan}`;
}

const FITUR = [
  {
    ikon: Camera,
    judul: "Scan Nota OCR Otomatis",
    deskripsi:
      "Foto struk bengkel atau SPBU (termasuk tulisan tangan), sistem langsung membaca tanggal, item, dan nominal.",
  },
  {
    ikon: Fuel,
    judul: "Pantau Konsumsi BBM (1:X)",
    deskripsi:
      "Hitung liter otomatis dari nominal pengisian, pantau rasio 1:X km/L, serta status Irit, Normal, atau Boros.",
  },
  {
    ikon: ClipboardList,
    judul: "Riwayat Servis Lengkap",
    deskripsi:
      "Catat setiap ganti oli, suku cadang, bengkel, odometer, dan simpan foto nota asli dengan aman.",
  },
  {
    ikon: CalendarClock,
    judul: "Jadwal & Pengingat Servis",
    deskripsi:
      "Ketahui unit mana yang mendekati atau melewati jadwal servis rutin berdasarkan jarak tempuh dan hari.",
  },
  {
    ikon: FileDown,
    judul: "Laporan & Cetak PDF",
    deskripsi:
      "Filter pengeluaran per unit, kategori, atau periode lalu ekspor laporan PDF siap arsip kapan saja.",
  },
  {
    ikon: ShieldCheck,
    judul: "Siap Dipakai di HP & Desktop",
    deskripsi:
      "Tampilan responsif dan bisa dipasang ke layar utama HP (PWA) untuk operasional lapangan UMKM.",
  },
];

export function LandingPage() {
  useEffect(() => {
    setPageMeta({
      title: "Buku Servis — Aplikasi Pencatatan Servis & Konsumsi BBM Kendaraan UMKM",
      robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
      canonical: "https://buku-servis-one.vercel.app/",
    });
  }, []);

  return (
    <div className={styles.halaman}>
      <header className={styles.navbar}>
        <div className={styles.navIsi}>
          <a href="#top" className={styles.brand}>
            <span className={styles.logoKotak} aria-hidden="true">
              <Wrench size={18} />
            </span>
            <span>Buku Servis</span>
          </a>
          <nav className={styles.navLink} aria-label="Navigasi landing">
            <a href="#tampilan">Tampilan</a>
            <a href="#fitur">Fitur</a>
            <a href="#harga">Harga</a>
            <a href="#kontak">Hubungi</a>
          </nav>
          <div className={styles.navAksi}>
            <Link to="/login" className={styles.tombolOutline}>
              Masuk
            </Link>
            <a
              href={linkWa("Owner")}
              target="_blank"
              rel="noreferrer"
              className={styles.tombolPrimary}
            >
              Daftar
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        <section className={styles.hero}>
          <div className={styles.kontainer}>
            <span className={styles.pill}>
              Solusi Manajemen Armada &amp; Kendaraan UMKM
            </span>
            <h1 className={styles.heroJudul}>
              Catat Servis &amp; Konsumsi BBM Usaha Lebih Rapi, Cepat, dan
              Terpantau
            </h1>
            <p className={styles.heroSub}>
              Tinggalkan nota kertas yang mudah hilang. Foto struk bengkel atau
              SPBU, hitung rasio irit/boros BBM otomatis, pantau jadwal servis,
              dan cetak laporan PDF langsung dari HP.
            </p>
            <div className={styles.heroAksi}>
              <a href="#harga" className={styles.ctaPrimary}>
                Lihat Paket Harga <ArrowRight size={18} aria-hidden="true" />
              </a>
              <Link to="/login" className={styles.ctaSecondary}>
                Masuk ke Aplikasi
              </Link>
            </div>
          </div>
        </section>

        <section id="tampilan" className={styles.bagian}>
          <div className={styles.kontainer}>
            <div className={styles.kepalaBagian}>
              <h2>Intip Tampilan Setiap Menu Sistem</h2>
              <p>
                Klik tab menu di bawah untuk melihat tampilan langsung Buku
                Servis di desktop maupun HP.
              </p>
            </div>
            <SystemShowcase />
          </div>
        </section>

        <section id="fitur" className={`${styles.bagian} ${styles.bagianAlt}`}>
          <div className={styles.kontainer}>
            <div className={styles.kepalaBagian}>
              <h2>Semua yang dibutuhkan untuk merawat kendaraan operasional</h2>
              <p>
                Dirancang praktis untuk pemilik usaha kurir, rental, ekspedisi,
                maupun kendaraan toko.
              </p>
            </div>
            <div className={styles.fiturGrid}>
              {FITUR.map((f) => (
                <article key={f.judul} className={styles.kartuFitur}>
                  <div className={styles.ikonFitur} aria-hidden="true">
                    <f.ikon size={20} />
                  </div>
                  <h3>{f.judul}</h3>
                  <p>{f.deskripsi}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="harga" className={styles.bagian}>
          <div className={styles.kontainer}>
            <div className={styles.kepalaBagian}>
              <h2>Pilihan Paket Sederhana untuk UMKM</h2>
              <p>
                Pilih sesuai kebutuhan penyimpanan data usaha Anda. Aktivasi
                cepat via WhatsApp.
              </p>
            </div>

            <div className={styles.hargaGrid}>
              <article className={styles.kartuHarga}>
                <div className={styles.hargaAtas}>
                  <span className={styles.namaPaket}>Pribadi</span>
                  <p className={styles.descPaket}>
                    Cocok untuk pencatatan operasional harian jangka pendek.
                  </p>
                  <div className={styles.angkaHarga}>
                    <strong>Rp100.000</strong>
                    <span>sekali bayar</span>
                  </div>
                </div>
                <ul className={styles.daftarBenefit}>
                  <li>
                    <Check size={16} aria-hidden="true" /> Catat servis manual
                    &amp; scan nota OCR
                  </li>
                  <li>
                    <Check size={16} aria-hidden="true" /> Pantau konsumsi BBM
                    (rasio 1:X)
                  </li>
                  <li>
                    <Check size={16} aria-hidden="true" /> Kelola unit motor
                    &amp; mobil + jadwal servis
                  </li>
                  <li>
                    <Check size={16} aria-hidden="true" /> Laporan pengeluaran
                    &amp; cetak PDF
                  </li>
                  <li>
                    <Check size={16} aria-hidden="true" /> Data tersimpan
                    otomatis selama 30 hari
                  </li>
                </ul>
                <a
                  href={linkWa("Operator (Rp100.000 sekali bayar)")}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.tombolPaketSecondary}
                >
                  <MessageCircle size={17} aria-hidden="true" /> Pilih Pribadi
                  via WhatsApp
                </a>
              </article>

              <article
                className={`${styles.kartuHarga} ${styles.kartuUnggulan}`}
              >
                <div className={styles.lencanaPopuler}>Direkomendasikan</div>
                <div className={styles.hargaAtas}>
                  <span className={styles.namaPaket}>Pemilik Usaha</span>
                  <p className={styles.descPaket}>
                    Untuk pemilik usaha yang butuh arsip data permanen tanpa
                    batas waktu.
                  </p>
                  <div className={styles.angkaHarga}>
                    <strong>Rp75.000</strong>
                    <span>/ bulan</span>
                  </div>
                </div>
                <ul className={styles.daftarBenefit}>
                  <li>
                    <Check size={16} aria-hidden="true" /> Semua fitur lengkap
                    di paket Pribadi
                  </li>
                  <li>
                    <Check size={16} aria-hidden="true" />{" "}
                    <strong>Data tersimpan permanen</strong> (tidak terhapus 30
                    hari)
                  </li>
                  <li>
                    <Check size={16} aria-hidden="true" /> Arsip foto nota
                    jangka panjang di Google Drive
                  </li>
                  <li>
                    <Check size={16} aria-hidden="true" /> Audit riwayat
                    perawatan &amp; efisiensi BBM tahunan
                  </li>
                  <li>
                    <Check size={16} aria-hidden="true" /> Prioritas bantuan
                    aktivasi &amp; pengaturan awal
                  </li>
                </ul>
                <a
                  href={linkWa("Owner (Rp75.000/bulan)")}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.tombolPaketPrimary}
                >
                  <MessageCircle size={17} aria-hidden="true" /> Berlangganan
                  Pemilik Usaha via WhatsApp
                </a>
              </article>
            </div>
          </div>
        </section>

        <section id="kontak" className={`${styles.bagian} ${styles.bagianAlt}`}>
          <div className={styles.kontainer}>
            <div className={styles.ctaBox}>
              <div>
                <h2>
                  Siap merapikan catatan perawatan kendaraan usaha Anda? Atau
                  butuh sistem custom lainnya?
                </h2>
                <p>
                  Hubungi kami melalui WhatsApp di{" "}
                  <strong>0813-2762-3942</strong> untuk aktivasi akun dan
                  pembayaran.
                </p>
              </div>
              <a
                href={linkWa("Buku Servis")}
                target="_blank"
                rel="noreferrer"
                className={styles.ctaPrimary}
              >
                <MessageCircle size={18} aria-hidden="true" /> Chat WhatsApp
                081327623942
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.kontainer}>
          <span>
            © {new Date().getFullYear()} Buku Servis · Pencatatan Perawatan
            &amp; BBM UMKM
          </span>
        </div>
      </footer>
    </div>
  );
}
