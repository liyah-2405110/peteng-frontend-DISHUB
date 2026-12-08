import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import ExcelJS from 'exceljs'
import logoPeteng from '../assets/logo-peteng.png'

const NAVY_RGB = [23, 37, 84]
const SLATE_TEXT_RGB = [30, 41, 59]
const MUTED_TEXT_RGB = [71, 85, 105]
const BORDER_RGB = [203, 213, 225]
const ZEBRA_RGB = [248, 250, 252]

const VALIDATION_STATUS_LABELS = {
  diajukan: 'Menunggu validasi AI',
  diproses_ai: 'AI sedang memvalidasi',
  diterima: 'Tervalidasi AI',
  diproses: 'Tervalidasi AI',
  selesai: 'Tervalidasi AI',
  ditolak: 'Tidak valid (ditolak AI)',
  gagal_validasi: 'Validasi AI gagal',
}

const HANDLING_STATUS_LABELS = {
  perlu_penanganan: 'Perlu penanganan',
  dalam_penanganan: 'Dalam penanganan',
  menunggu_verifikasi: 'Dalam penanganan',
  selesai_ditangani: 'Selesai ditangani',
}

const TAB_LABELS = {
  Semua: 'Semua Status',
  ai: 'Menunggu divalidasi AI',
  diproses: 'Dalam penanganan',
  selesai: 'Selesai ditangani',
  ditolak: 'Laporan tidak valid',
  gagal_validasi: 'Validasi gagal',
}

const PDF_PAPER_CONFIG = {
  a4: {
    format: 'a4',
    label: 'A4 (210 × 297 mm)',
    colWidths: [9, 27, 23, 24, 23, 36, 20, 20],
  },
  f4: {
    format: [215, 330],
    label: 'F4 (215 × 330 mm)',
    colWidths: [9, 27, 23, 24, 23, 41, 20, 20],
  },
}

function getValidationStatusLabel(report) {
  const aiResult = String(report?.hasil_validasi_ai?.hasil_validasi || '').trim().toLowerCase()
  if (aiResult === 'valid') return 'Tervalidasi AI'
  if (aiResult === 'tidak_valid') return 'Tidak valid (ditolak AI)'
  const status = report?.status || ''
  return VALIDATION_STATUS_LABELS[status] || status || 'Tidak tersedia'
}

function getHandlingStatusLabel(report) {
  const handling = report?.status_penanganan || ''
  if (HANDLING_STATUS_LABELS[handling]) {
    return HANDLING_STATUS_LABELS[handling]
  }
  const status = report?.status || ''
  if (status === 'selesai') return 'Selesai ditangani'
  if (status === 'diproses') return 'Dalam penanganan'
  if (status === 'diterima') return 'Perlu penanganan'
  if (status === 'ditolak') return 'Tidak ditangani'
  if (['diajukan', 'diproses_ai', 'gagal_validasi'].includes(status)) return 'Belum dimulai'
  return 'Belum tersedia'
}

function formatDateTimeID(value) {
  if (!value) return 'Waktu tidak tersedia'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return 'Waktu tidak tersedia'
  return date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}

function formatDateShortID(value) {
  if (!value) return '-'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
}

function computeSummary(reports) {
  return {
    total: reports.length,
    menungguAI: reports.filter((item) => ['diajukan', 'diproses_ai'].includes(item.status)).length,
    dalamPenanganan: reports.filter((item) => item.status === 'diproses').length,
    selesaiDitangani: reports.filter((item) => item.status === 'selesai').length,
    tidakValid: reports.filter((item) => item.status === 'ditolak').length,
  }
}

function describePeriodAndFilters(reports, filters = {}) {
  const validDates = reports
    .map((item) => new Date(item.tanggal_laporan))
    .filter((d) => !Number.isNaN(d.getTime()))
    .sort((a, b) => a.getTime() - b.getTime())

  let periodText = 'Tidak ada rentang tanggal'
  if (validDates.length === 1) {
    periodText = formatDateShortID(validDates[0])
  } else if (validDates.length > 1) {
    const start = formatDateShortID(validDates[0])
    const end = formatDateShortID(validDates[validDates.length - 1])
    periodText = start === end ? start : `${start} – ${end}`
  }

  const parts = []
  const statusLabel = TAB_LABELS[filters.activeTab] || filters.activeTab || 'Semua Status'
  parts.push(`Status: ${statusLabel}`)
  parts.push(`Kategori: ${filters.kategoriLabel || 'Semua kategori'}`)
  parts.push(`Urutan: ${filters.dateOrder === 'oldest' ? 'Terlama' : 'Terbaru'}`)
  if (filters.searchQuery?.trim()) {
    parts.push(`Pencarian: "${filters.searchQuery.trim()}"`)
  }

  return {
    periodText,
    filterText: parts.join(' | '),
  }
}

function normalizeRows(reports, categoryLabels = {}) {
  return reports.map((item, idx) => {
    const reporterName = item.pelapor?.nama?.trim() || 'Nama tidak tersedia'
    const rawDate = item.tanggal_laporan ? new Date(item.tanggal_laporan) : null
    const validDate = rawDate && !Number.isNaN(rawDate.getTime()) ? rawDate : null
    return {
      no: idx + 1,
      nomorLaporan: String(item.nomor_laporan || item.id_laporan || 'Tidak tersedia'),
      tanggalDate: validDate,
      tanggalText: formatDateTimeID(item.tanggal_laporan),
      namaPelapor: reporterName,
      kategori: categoryLabels[item.kategori] || item.kategori || 'Tidak tersedia',
      lokasi: item.keterangan_lokasi?.trim() || 'Lokasi tidak tersedia',
      statusValidasi: getValidationStatusLabel(item),
      statusPenanganan: getHandlingStatusLabel(item),
      latitude: item.latitude ?? '',
      longitude: item.longitude ?? '',
    }
  })
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function loadLogoDataUrl() {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth || img.width
        canvas.height = img.naturalHeight || img.height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.drawImage(img, 0, 0)
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          ratio: canvas.width / Math.max(1, canvas.height),
        })
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = logoPeteng
  })
}

export async function exportLaporanPDF({
  reports,
  paperSize = 'a4',
  filters = {},
  categoryLabels = {},
}) {
  if (!Array.isArray(reports) || reports.length === 0) {
    throw new Error('Tidak ada data laporan untuk diekspor ke PDF.')
  }

  const paper = PDF_PAPER_CONFIG[paperSize] || PDF_PAPER_CONFIG.a4
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paper.format,
    compress: true,
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const marginX = 14
  const contentWidth = pageWidth - marginX * 2
  const totalPagesExp = '{total_pages_count_string}'
  const generatedAt = new Date()

  const summary = computeSummary(reports)
  const { periodText, filterText } = describePeriodAndFilters(reports, filters)
  const rows = normalizeRows(reports, categoryLabels)
  const logo = await loadLogoDataUrl()

  // ---------- Header Kop Resmi ----------
  let cursorY = 13
  if (logo?.dataUrl) {
    const logoHeight = 12
    const logoWidth = Math.min(26, logoHeight * logo.ratio)
    doc.addImage(logo.dataUrl, 'PNG', marginX, cursorY, logoWidth, logoHeight)
  }

  const headerCenterX = pageWidth / 2
  doc.setTextColor(...NAVY_RGB)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('DINAS PERHUBUNGAN', headerCenterX, cursorY + 5.2, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...MUTED_TEXT_RGB)
  doc.text(
    'Portal Pelaporan & Pemantauan Penerangan Jalan Umum (PETENG-DISHUB)',
    headerCenterX,
    cursorY + 10.2,
    { align: 'center' },
  )

  cursorY += 14.5
  doc.setDrawColor(...NAVY_RGB)
  doc.setLineWidth(0.75)
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY)
  doc.setLineWidth(0.25)
  doc.line(marginX, cursorY + 1.1, pageWidth - marginX, cursorY + 1.1)

  // ---------- Judul & Metadata Dokumen ----------
  cursorY += 7
  doc.setTextColor(...NAVY_RGB)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11.5)
  doc.text('LAPORAN REKAPITULASI PENGADUAN MASYARAKAT', pageWidth / 2, cursorY, { align: 'center' })

  cursorY += 4.8
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.2)
  doc.setTextColor(...SLATE_TEXT_RGB)
  doc.text('Laporan Pengaduan Penerangan Jalan Umum (PJU)', pageWidth / 2, cursorY, { align: 'center' })

  cursorY += 6
  doc.setFillColor(...ZEBRA_RGB)
  doc.setDrawColor(...BORDER_RGB)
  doc.setLineWidth(0.25)

  const filterLines = doc.splitTextToSize(filterText, contentWidth - 42)
  const metaBoxHeight = 14 + Math.max(1, filterLines.length) * 3.8
  doc.roundedRect(marginX, cursorY, contentWidth, metaBoxHeight, 1.5, 1.5, 'FD')

  doc.setFontSize(8)
  const metaLabelX = marginX + 3
  const metaValX = marginX + 38

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...NAVY_RGB)
  doc.text('Periode Data', metaLabelX, cursorY + 5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...SLATE_TEXT_RGB)
  doc.text(`: ${periodText}`, metaValX, cursorY + 5)

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...NAVY_RGB)
  doc.text('Filter Aktif', metaLabelX, cursorY + 9.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...SLATE_TEXT_RGB)
  doc.text(`: ${filterLines[0] || '-'}`, metaValX, cursorY + 9.5)
  for (let i = 1; i < filterLines.length; i += 1) {
    doc.text(`  ${filterLines[i]}`, metaValX, cursorY + 9.5 + i * 3.8)
  }

  const printedY = cursorY + 9.5 + filterLines.length * 3.8 + 0.5
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...NAVY_RGB)
  doc.text('Waktu Dibuat', metaLabelX, printedY)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...SLATE_TEXT_RGB)
  doc.text(`: ${formatDateTimeID(generatedAt)} WIB  |  Format: ${paper.label}`, metaValX, printedY)

  cursorY += metaBoxHeight + 5

  // ---------- Ringkasan Laporan ----------
  const summaryItems = [
    ['TOTAL LAPORAN', summary.total],
    ['MENUNGGU VALIDASI AI', summary.menungguAI],
    ['DALAM PENANGANAN', summary.dalamPenanganan],
    ['SELESAI DITANGANI', summary.selesaiDitangani],
    ['LAPORAN TIDAK VALID', summary.tidakValid],
  ]

  const cardGap = 2.5
  const cardWidth = (contentWidth - cardGap * 4) / 5
  const cardHeight = 14

  summaryItems.forEach(([label, val], idx) => {
    const x = marginX + idx * (cardWidth + cardGap)
    doc.setFillColor(255, 255, 255)
    doc.setDrawColor(...BORDER_RGB)
    doc.setLineWidth(0.25)
    doc.roundedRect(x, cursorY, cardWidth, cardHeight, 1.2, 1.2, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(5.9)
    doc.setTextColor(...MUTED_TEXT_RGB)
    doc.text(label, x + cardWidth / 2, cursorY + 4.5, { align: 'center', maxWidth: cardWidth - 2 })

    doc.setFontSize(10.5)
    doc.setTextColor(...NAVY_RGB)
    doc.text(String(val), x + cardWidth / 2, cursorY + 11.2, { align: 'center' })
  })

  cursorY += cardHeight + 5

  // ---------- Tabel Laporan ----------
  const columnStyles = {}
  paper.colWidths.forEach((w, idx) => {
    columnStyles[idx] = {
      cellWidth: w,
      halign: idx === 0 ? 'center' : 'left',
    }
  })

  autoTable(doc, {
    startY: cursorY,
    margin: { top: 14, right: marginX, bottom: 18, left: marginX },
    head: [[
      'No.',
      'Nomor Laporan',
      'Tanggal Laporan',
      'Nama Pelapor',
      'Kategori Pengaduan',
      'Lokasi Pengaduan',
      'Status Validasi',
      'Status Penanganan',
    ]],
    body: rows.map((row) => [
      row.no,
      row.nomorLaporan,
      row.tanggalText,
      row.namaPelapor,
      row.kategori,
      row.lokasi,
      row.statusValidasi,
      row.statusPenanganan,
    ]),
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize: 7.3,
      lineColor: BORDER_RGB,
      lineWidth: 0.2,
      textColor: SLATE_TEXT_RGB,
      cellPadding: { top: 2.2, right: 2, bottom: 2.2, left: 2 },
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: NAVY_RGB,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      valign: 'middle',
      cellPadding: { top: 2.6, right: 2, bottom: 2.6, left: 2 },
    },
    alternateRowStyles: {
      fillColor: ZEBRA_RGB,
    },
    columnStyles,
    didDrawPage: (data) => {
      const footerY = pageHeight - 10
      doc.setDrawColor(...BORDER_RGB)
      doc.setLineWidth(0.25)
      doc.line(marginX, footerY - 3.5, pageWidth - marginX, footerY - 3.5)

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.5)
      doc.setTextColor(...MUTED_TEXT_RGB)
      doc.text(
        'Dinas Perhubungan Kabupaten Indramayu · Rekapitulasi Pengaduan PJU (PETENG-DISHUB)',
        marginX,
        footerY,
      )
      doc.text(
        `Halaman ${data.pageNumber} dari ${totalPagesExp}`,
        pageWidth - marginX,
        footerY,
        { align: 'right' },
      )
    },
  })

  // ---------- Penutup Ringkas Tanpa Tanda Tangan ----------
  const endY = (doc.lastAutoTable?.finalY || cursorY) + 6
  if (endY <= pageHeight - 16) {
    doc.setFont('helvetica', 'italic')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED_TEXT_RGB)
    doc.text(
      `Akhir laporan · Total ${rows.length} pengaduan tercatat · Dibuat pada ${formatDateTimeID(generatedAt)} WIB`,
      marginX,
      endY,
    )
  }

  if (typeof doc.putTotalPages === 'function') {
    doc.putTotalPages(totalPagesExp)
  }

  const dateTag = generatedAt.toISOString().slice(0, 10)
  doc.save(`rekap-laporan-pju-${paperSize}-${dateTag}.pdf`)
}

export async function exportLaporanExcel({
  reports,
  filters = {},
  categoryLabels = {},
}) {
  if (!Array.isArray(reports) || reports.length === 0) {
    throw new Error('Tidak ada data laporan untuk diekspor ke Excel.')
  }

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'PETENG-DISHUB Indramayu'
  workbook.created = new Date()

  const worksheet = workbook.addWorksheet('Rekap Laporan PJU', {
    views: [{ state: 'frozen', ySplit: 6 }],
  })

  const summary = computeSummary(reports)
  const { periodText, filterText } = describePeriodAndFilters(reports, filters)
  const rows = normalizeRows(reports, categoryLabels)
  const generatedAt = new Date()

  // Title & metadata rows
  worksheet.mergeCells('A1:H1')
  worksheet.getCell('A1').value = 'PEMERINTAH KABUPATEN INDRAMAYU — DINAS PERHUBUNGAN'
  worksheet.getCell('A1').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF172554' } }

  worksheet.mergeCells('A2:H2')
  worksheet.getCell('A2').value = 'LAPORAN REKAPITULASI PENGADUAN MASYARAKAT (PENERANGAN JALAN UMUM)'
  worksheet.getCell('A2').font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF0F172A' } }

  worksheet.mergeCells('A3:H3')
  worksheet.getCell('A3').value = `Periode: ${periodText}  |  ${filterText}  |  Waktu Dibuat: ${formatDateTimeID(generatedAt)} WIB`
  worksheet.getCell('A3').font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } }

  worksheet.mergeCells('A4:H4')
  worksheet.getCell('A4').value = `Ringkasan Aktual — Total: ${summary.total}  |  Menunggu Validasi AI: ${summary.menungguAI}  |  Dalam Penanganan: ${summary.dalamPenanganan}  |  Selesai Ditangani: ${summary.selesaiDitangani}  |  Laporan Tidak Valid: ${summary.tidakValid}`
  worksheet.getCell('A4').font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF172554' } }

  worksheet.getRow(1).height = 20
  worksheet.getRow(2).height = 22
  worksheet.getRow(3).height = 18
  worksheet.getRow(4).height = 20
  worksheet.getRow(5).height = 8

  const colWidths = [7, 22, 20, 24, 24, 42, 23, 22]
  colWidths.forEach((width, idx) => {
    worksheet.getColumn(idx + 1).width = width
  })

  // Header row (Row 6)
  const headerTitles = [
    'No.',
    'Nomor Laporan',
    'Tanggal Laporan',
    'Nama Pelapor',
    'Kategori Pengaduan',
    'Lokasi Pengaduan',
    'Status Validasi',
    'Status Penanganan',
  ]
  const headerRow = worksheet.getRow(6)
  headerRow.values = headerTitles
  headerRow.height = 26

  headerRow.eachCell((cell, colNumber) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF172554' } }
    cell.alignment = {
      vertical: 'middle',
      horizontal: colNumber === 1 ? 'center' : 'left',
      wrapText: true,
    }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF172554' } },
      bottom: { style: 'thin', color: { argb: 'FF172554' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    }
  })

  // Data rows (Row 7+)
  rows.forEach((item, index) => {
    const excelRow = worksheet.addRow([
      item.no,
      item.nomorLaporan,
      item.tanggalDate ?? item.tanggalText,
      item.namaPelapor,
      item.kategori,
      item.lokasi,
      item.statusValidasi,
      item.statusPenanganan,
    ])

    const isEven = index % 2 === 1
    excelRow.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } }
      if (isEven) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }
      }
      cell.alignment = {
        vertical: 'top',
        horizontal: colNumber === 1 ? 'center' : 'left',
        wrapText: true,
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      }
      if (colNumber === 3 && item.tanggalDate) {
        cell.numFmt = 'dd/mm/yyyy hh:mm'
      }
    })
  })

  worksheet.autoFilter = {
    from: { row: 6, column: 1 },
    to: { row: 6 + rows.length, column: 8 },
  }

  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  triggerDownload(blob, `rekap-laporan-pju-${generatedAt.toISOString().slice(0, 10)}.xlsx`)
}

export function exportLaporanCSV({ reports, categoryLabels = {} }) {
  if (!Array.isArray(reports) || reports.length === 0) {
    throw new Error('Tidak ada data laporan untuk diekspor ke CSV.')
  }

  const normalized = normalizeRows(reports, categoryLabels)
  const rows = [
    [
      'No.',
      'Nomor laporan',
      'Tanggal laporan',
      'Nama pelapor',
      'Kategori',
      'Lokasi',
      'Status validasi',
      'Status penanganan',
      'Latitude',
      'Longitude',
    ],
    ...normalized.map((item) => [
      item.no,
      item.nomorLaporan,
      item.tanggalText,
      item.namaPelapor,
      item.kategori,
      item.lokasi,
      item.statusValidasi,
      item.statusPenanganan,
      item.latitude,
      item.longitude,
    ]),
  ]

  const csv = rows
    .map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(','))
    .join('\n')

  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
  triggerDownload(blob, `rekap-laporan-peteng-${new Date().toISOString().slice(0, 10)}.csv`)
}
