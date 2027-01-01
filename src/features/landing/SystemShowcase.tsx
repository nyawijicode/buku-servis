import { useState } from 'react';
import {
  BarChart3, CalendarClock, Camera, CarFront, Check,
  ClipboardList, FileDown, Fuel, Plus, Settings2,
} from 'lucide-react';
import styles from './SystemShowcase.module.css';

type TabId = 'servis' | 'bbm' | 'ocr' | 'unit' | 'jadwal' | 'laporan';

const TABS: Array<{ id: TabId; label: string; path: string; ikon: typeof ClipboardList; ringkas: string }> = [
  {
    id: 'servis',
    label: 'Riwayat Servis',
    path: '/servis',
    ikon: ClipboardList,
    ringkas: 'Pantau seluruh catatan servis, bengkel, biaya, filter unit/periode, hingga cetak PDF.',
  },
  {
    id: 'bbm',
    label: 'Riwayat BBM',
    path: '/bbm',
    ikon: Fuel,
    ringkas: 'Hitung liter otomatis dari nominal pengisian dan pantau perbandingan 1:X (Irit / Normal / Boros).',
  },
  {
    id: 'ocr',
    label: 'Scan Nota OCR',
    path: '/periksa',
    ikon: Camera,
    ringkas: 'Foto nota bengkel atau struk SPBU (termasuk tulisan tangan), sistem otomatis mengisi kolom.',
  },
  {
    id: 'unit',
    label: 'Unit Kendaraan',
    path: '/unit',
    ikon: CarFront,
    ringkas: 'Kelola daftar motor dan mobil operasional, plat nomor, jenis BBM, serta odometer terakhir.',
  },
  {
    id: 'jadwal',
    label: 'Jadwal Servis',
    path: '/jadwal',
    ikon: CalendarClock,
    ringkas: 'Deteksi otomatis unit yang mendekati atau melewati batas servis rutin (km & hari).',
  },
  {
    id: 'laporan',
    label: 'Laporan & PDF',
    path: '/laporan',
    ikon: BarChart3,
    ringkas: 'Rekap total pengeluaran per unit dan per kategori perawatan, siap ekspor PDF.',
  },
];

export function SystemShowcase() {
  const [aktif, setAktif] = useState<TabId>('servis');
  const tabAktif = TABS.find((t) => t.id === aktif) || TABS[0];

  return (
    <div className={styles.wrap}>
      <div className={styles.tabBar} role="tablist" aria-label="Pratinjau menu sistem">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={aktif === t.id}
            className={`${styles.tabBtn} ${aktif === t.id ? styles.tabAktif : ''}`}
            onClick={() => setAktif(t.id)}
          >
            <t.ikon size={16} aria-hidden="true" />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      <p className={styles.tabDesc}>{tabAktif.ringkas}</p>

      <div className={styles.browserFrame}>
        <div className={styles.browserTop}>
          <div className={styles.dots} aria-hidden="true">
            <span /><span /><span />
          </div>
          <div className={styles.addressBar}>app.bukuservis.id{tabAktif.path}</div>
        </div>

        <div className={styles.appShell}>
          <aside className={styles.mockSidebar} aria-hidden="true">
            <div className={styles.mockBrand}>
              <span className={styles.mockLogo}>BS</span>
              <span>Buku Servis</span>
            </div>
            <div className={styles.mockCta}><Plus size={14} /> Catat servis</div>
            <div className={styles.mockNav}>
              {TABS.filter((t) => t.id !== 'ocr').map((t) => (
                <div key={t.id} className={`${styles.mockNavItem} ${aktif === t.id ? styles.mockNavActive : ''}`}>
                  <t.ikon size={14} />
                  <span>{t.label.replace('Riwayat ', '').replace(' Kendaraan', '').replace(' & PDF', '')}</span>
                </div>
              ))}
            </div>
          </aside>

          <div className={styles.mockMain}>
            {aktif === 'servis' && (
              <div className={styles.scene}>
                <div className={styles.sceneHead}>
                  <strong>Riwayat servis</strong>
                  <div className={styles.btnGroup}>
                    <span className={styles.btnSec}><FileDown size={13} /> Cetak PDF</span>
                    <span className={styles.btnPri}><Plus size={13} /> Catat servis</span>
                  </div>
                </div>
                <div className={styles.kpiRow}>
                  <div>
                    <div className={styles.bigNum}>Rp4.794.000</div>
                    <div className={styles.muted}>dari 12 kunjungan · Semua periode</div>
                  </div>
                </div>
                <div className={styles.tableBox}>
                  <div className={styles.tableHead}>
                    <span>Tanggal</span><span>Plat</span><span>Catatan</span><span>Bengkel</span><span>Total</span>
                  </div>
                  <div className={styles.tableRow}>
                    <span>29 Des 2026</span>
                    <span className={styles.plat}>G 9976 ZM</span>
                    <span>Ganti oli mesin, gardan, filter oli</span>
                    <span>EDDIE&apos;S SERVICE</span>
                    <strong>Rp505.000</strong>
                  </div>
                  <div className={styles.tableRow}>
                    <span>18 Des 2026</span>
                    <span className={styles.plat}>AB 1002 XX</span>
                    <span>V-belt dan roller, servis CVT</span>
                    <span>Bengkel Motor</span>
                    <strong>Rp445.000</strong>
                  </div>
                  <div className={styles.tableRow}>
                    <span>06 Des 2026</span>
                    <span className={styles.plat}>AB 1003 XX</span>
                    <span>Oli mesin 10W-40, filter udara</span>
                    <span>Bengkel Mobil</span>
                    <strong>Rp728.000</strong>
                  </div>
                </div>
              </div>
            )}

            {aktif === 'bbm' && (
              <div className={styles.scene}>
                <div className={styles.sceneHead}>
                  <strong>Riwayat BBM</strong>
                  <div className={styles.btnGroup}>
                    <span className={styles.btnSec}><Settings2 size={13} /> Harga BBM</span>
                    <span className={styles.btnSec}><FileDown size={13} /> Cetak PDF</span>
                    <span className={styles.btnPri}><Plus size={13} /> Catat BBM</span>
                  </div>
                </div>
                <div className={styles.kpiGrid3}>
                  <div className={styles.kpiCard}>
                    <span>Total biaya BBM</span>
                    <strong>Rp403.000</strong>
                    <small>2 pengisian</small>
                  </div>
                  <div className={styles.kpiCard}>
                    <span>Total volume</span>
                    <strong>34 L</strong>
                    <small>540 km ditempuh</small>
                  </div>
                  <div className={styles.kpiCard}>
                    <span>Rata-rata perbandingan</span>
                    <strong className={styles.primaryText}>1:15,8 (15,8 km/L)</strong>
                    <small>1 liter = 15,8 km</small>
                  </div>
                </div>
                <div className={styles.tableBox}>
                  <div className={styles.tableRow}>
                    <span>20 Des 2026</span>
                    <span className={styles.plat}>AB 1001 XX</span>
                    <span>Pertalite · 22.210 → 22.390 km (+180 km)</span>
                    <span className={styles.badgeIrit}>1:45 · Irit</span>
                    <strong>Rp40.000</strong>
                  </div>
                  <div className={styles.tableRow}>
                    <span>30 Des 2026</span>
                    <span className={styles.plat}>G 9976 ZM</span>
                    <span>Pertalite · 385.327 → 385.387 km (+60 km)</span>
                    <span className={styles.badgeBoros}>1:6 · Boros</span>
                    <strong>Rp100.000</strong>
                  </div>
                </div>
              </div>
            )}

            {aktif === 'ocr' && (
              <div className={styles.scene}>
                <div className={styles.sceneHead}>
                  <strong>Periksa nota OCR</strong>
                  <span className={styles.badgeIrit}>Terbaca otomatis</span>
                </div>
                <div className={styles.ocrSplit}>
                  <div className={styles.ocrPhoto}>
                    <div className={styles.receiptMock}>
                      <div className={styles.receiptTitle}>ANUGERAH AGUNG MOTOR</div>
                      <div>Firodo Grand ENR .......... 40.000</div>
                      <div>Karet step blk ........... 40.000</div>
                      <div>Laher 6203 ............... 13.000</div>
                      <div>Psg Laher ................ 15.000</div>
                      <div className={styles.receiptTotal}>TOTAL ............... Rp138.000</div>
                    </div>
                  </div>
                  <div className={styles.ocrForm}>
                    <div className={styles.ocrBanner}>
                      <span>4 kolom ditandai</span>
                      <span className={styles.btnWarn}>Setujui semua</span>
                    </div>
                    <div className={styles.ocrFields}>
                      <div className={styles.ocrField}>
                        <div className={styles.ocrLabel}><span>Bengkel</span><em>Perlu dicek <Check size={10} /></em></div>
                        <div className={styles.inputMock}>ANUGERAH AGUNG MOTOR</div>
                      </div>
                      <div className={styles.ocrField}>
                        <div className={styles.ocrLabel}><span>Item #1 (Rem)</span><em>Perlu dicek <Check size={10} /></em></div>
                        <div className={styles.inputMock}>Firodo Grand ENR · Rp40.000</div>
                      </div>
                      <div className={styles.ocrField}>
                        <div className={styles.ocrLabel}><span>Item #2 (Jasa)</span><em>Perlu dicek <Check size={10} /></em></div>
                        <div className={styles.inputMock}>Psg Laher · Rp15.000</div>
                      </div>
                    </div>
                    <div className={styles.ocrFooter}>
                      <strong>Total: Rp138.000</strong>
                      <span className={styles.btnPri}>Simpan transaksi</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {aktif === 'unit' && (
              <div className={styles.scene}>
                <div className={styles.sceneHead}>
                  <strong>Unit kendaraan</strong>
                  <span className={styles.btnPri}><Plus size={13} /> Tambah unit</span>
                </div>
                <div className={styles.tableBox}>
                  <div className={styles.unitRow}>
                    <div>
                      <div className={styles.unitTop}>
                        <span className={styles.plat}>AB 1001 XX</span>
                        <strong>Beat harian</strong>
                        <span className={styles.badgeIrit}>Aktif</span>
                      </div>
                      <div className={styles.muted}>Motor · Honda · BeAT · 2021 · Pertalite · Odometer 22.390 km</div>
                    </div>
                    <span className={styles.btnSec}>Ubah</span>
                  </div>
                  <div className={styles.unitRow}>
                    <div>
                      <div className={styles.unitTop}>
                        <span className={styles.plat}>AB 1003 XX</span>
                        <strong>Avanza operasional</strong>
                        <span className={styles.badgeIrit}>Aktif</span>
                      </div>
                      <div className={styles.muted}>Mobil · Toyota · Avanza 1.3 · 2019 · Pertamax · Odometer 75.300 km</div>
                    </div>
                    <span className={styles.btnSec}>Ubah</span>
                  </div>
                  <div className={styles.unitRow}>
                    <div>
                      <div className={styles.unitTop}>
                        <span className={styles.plat}>AB 1005 XX</span>
                        <strong>Supra lama</strong>
                        <span className={styles.badgeMuted}>Tidak Aktif</span>
                      </div>
                      <div className={styles.muted}>Motor · Honda · Supra X 125 · 2014 · Pertalite · Odometer 61.200 km</div>
                    </div>
                    <span className={styles.btnSec}>Ubah</span>
                  </div>
                </div>
              </div>
            )}

            {aktif === 'jadwal' && (
              <div className={styles.scene}>
                <div className={styles.sceneHead}>
                  <strong>Jadwal servis</strong>
                  <span className={styles.btnSec}><Settings2 size={13} /> Atur interval</span>
                </div>
                <div className={styles.jadwalGrid}>
                  <div className={styles.jadwalCard}>
                    <div className={styles.unitTop}>
                      <span className={styles.plat}>AB 1004 XX</span>
                      <strong>Pickup barang</strong>
                      <span className={styles.badgeBoros}>Perlu servis</span>
                    </div>
                    <div className={styles.muted}>5.100 / 5.000 km · 190 / 180 hari</div>
                    <div className={styles.barWrap}><div className={styles.barRed} style={{ width: '100%' }} /></div>
                  </div>
                  <div className={styles.jadwalCard}>
                    <div className={styles.unitTop}>
                      <span className={styles.plat}>AB 1001 XX</span>
                      <strong>Beat harian</strong>
                      <span className={styles.badgeIrit}>Aman</span>
                    </div>
                    <div className={styles.muted}>450 / 2.000 km · 14 / 60 hari</div>
                    <div className={styles.barWrap}><div className={styles.barGreen} style={{ width: '25%' }} /></div>
                  </div>
                </div>
              </div>
            )}

            {aktif === 'laporan' && (
              <div className={styles.scene}>
                <div className={styles.sceneHead}>
                  <strong>Laporan</strong>
                  <span className={styles.btnSec}><FileDown size={13} /> Cetak PDF</span>
                </div>
                <div className={styles.jadwalGrid}>
                  <div className={styles.jadwalCard}>
                    <strong className={styles.cardTitle}>Biaya per unit</strong>
                    <div className={styles.reportLine}><span>AB 1004 XX · Pickup</span><strong>Rp1.675.000</strong></div>
                    <div className={styles.barWrap}><div className={styles.barBlue} style={{ width: '100%' }} /></div>
                    <div className={styles.reportLine}><span>AB 1003 XX · Avanza</span><strong>Rp1.573.000</strong></div>
                    <div className={styles.barWrap}><div className={styles.barBlue} style={{ width: '92%' }} /></div>
                  </div>
                  <div className={styles.jadwalCard}>
                    <strong className={styles.cardTitle}>Biaya per kategori</strong>
                    <div className={styles.reportLine}><span>Ganti oli mesin</span><strong>Rp886.000</strong></div>
                    <div className={styles.barWrap}><div className={styles.barBlue} style={{ width: '100%' }} /></div>
                    <div className={styles.reportLine}><span>Aki &amp; kelistrikan</span><strong>Rp780.000</strong></div>
                    <div className={styles.barWrap}><div className={styles.barBlue} style={{ width: '88%' }} /></div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
