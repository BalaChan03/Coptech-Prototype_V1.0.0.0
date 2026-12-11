// Excel export for the reports (ExcelJS is loaded only when someone exports).

import { monthLabel } from './procurement.js'

const COPPER = 'FFB4531E'
const COPPER_SOFT = 'FFFBEBDF'
const INK = 'FF2F343B'
const LINE = 'FFD9D2CB'

const NUMBER_FORMAT = { int: '#,##0', kg: '#,##0', mt: '#,##0.000', inr: '#,##0.00', price: '#,##0.00', pct: '0.00"%"' }
const isoDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)

/** Plain text for the on-screen table. */
export function formatCell(type, value) {
  if (value === null || value === undefined || value === '') return type === 'text' || type === 'date' || type === 'month' ? '' : '—'
  if (value === 'Total') return 'Total'
  if (type === 'date') return isoDate(value) ? value.split('-').reverse().join('.') : String(value)
  if (type === 'month') return /^\d{4}-\d{2}$/.test(String(value)) ? monthLabel(value) : String(value)
  if (type === 'int' || type === 'kg') return Number(value).toLocaleString('en-IN', { maximumFractionDigits: 0 })
  if (type === 'mt') return Number(value).toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
  if (type === 'inr' || type === 'price') return Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (type === 'pct') return `${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
  return String(value)
}

const cellValue = (type, value) => {
  if (value === null || value === undefined || value === '') return null
  if (value === 'Total') return 'Total'
  if (type === 'date' && isoDate(value)) { const [y, m, d] = value.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)) }
  if (type === 'month' && /^\d{4}-\d{2}$/.test(String(value))) return monthLabel(value)
  if (['int', 'kg', 'mt', 'inr', 'price', 'pct'].includes(type)) return Number(value)
  return String(value)
}

/** Builds the workbook and downloads it. `meta` = { title, view, summary, note, generated }. */
export async function exportReport({ columns, rows, totals }, meta) {
  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Coptech'
  workbook.created = new Date()
  const sheet = workbook.addWorksheet(meta.title.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31), { views: [{ state: 'frozen', ySplit: 6, showGridLines: false }] })
  const last = Math.max(columns.length, 4)

  // Title block
  sheet.mergeCells(1, 1, 1, last)
  sheet.getCell(1, 1).value = meta.title
  sheet.getCell(1, 1).font = { name: 'Calibri', size: 16, bold: true, color: { argb: COPPER } }
  sheet.mergeCells(2, 1, 2, last)
  sheet.getCell(2, 1).value = meta.summary
  sheet.getCell(2, 1).font = { name: 'Calibri', size: 10.5, color: { argb: INK } }
  sheet.mergeCells(3, 1, 3, last)
  sheet.getCell(3, 1).value = `Generated on ${meta.generated}  ·  Coptech copper operations`
  sheet.getCell(3, 1).font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF7A828B' } }
  sheet.mergeCells(4, 1, 4, last)
  sheet.getCell(4, 1).value = meta.note
  sheet.getCell(4, 1).font = { name: 'Calibri', size: 10, color: { argb: 'FF7A828B' } }
  sheet.getCell(4, 1).alignment = { wrapText: true, vertical: 'top' }
  sheet.getRow(4).height = Math.min(60, 15 * Math.ceil((meta.note || '').length / (last * 14)) + 4)
  sheet.getRow(5).height = 6

  // Header
  const header = sheet.getRow(6)
  columns.forEach((column, index) => {
    const cell = header.getCell(index + 1)
    cell.value = column.label
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COPPER } }
    cell.alignment = { vertical: 'middle', horizontal: ['text', 'date', 'month'].includes(column.type) ? 'left' : 'right', wrapText: true }
    cell.border = { bottom: { style: 'medium', color: { argb: 'FF7A3210' } } }
  })
  header.height = 34

  // Rows
  const widths = columns.map((column) => Math.max(11, column.label.length * 0.9))
  rows.forEach((row, rowIndex) => {
    const excelRow = sheet.getRow(7 + rowIndex)
    columns.forEach((column, index) => {
      const cell = excelRow.getCell(index + 1)
      const value = cellValue(column.type, row[column.key])
      cell.value = value
      cell.font = { name: 'Calibri', size: 10.5, color: { argb: INK } }
      cell.alignment = { vertical: 'middle', horizontal: ['text', 'date', 'month'].includes(column.type) ? 'left' : 'right' }
      if (column.type === 'date') cell.numFmt = 'dd-mmm-yyyy'
      else if (NUMBER_FORMAT[column.type]) cell.numFmt = NUMBER_FORMAT[column.type]
      cell.border = { bottom: { style: 'thin', color: { argb: LINE } } }
      if (rowIndex % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAF7F4' } }
      const text = value instanceof Date ? '00-Mmm-0000' : String(value ?? '')
      widths[index] = Math.min(46, Math.max(widths[index], text.length + 3))
    })
  })

  // Totals
  if (totals) {
    const excelRow = sheet.getRow(7 + rows.length)
    columns.forEach((column, index) => {
      const cell = excelRow.getCell(index + 1)
      cell.value = cellValue(column.type, totals[column.key])
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: INK } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COPPER_SOFT } }
      cell.alignment = { vertical: 'middle', horizontal: ['text', 'date', 'month'].includes(column.type) ? 'left' : 'right' }
      if (NUMBER_FORMAT[column.type]) cell.numFmt = NUMBER_FORMAT[column.type]
      cell.border = { top: { style: 'medium', color: { argb: COPPER } }, bottom: { style: 'medium', color: { argb: COPPER } } }
    })
  }

  columns.forEach((column, index) => { sheet.getColumn(index + 1).width = widths[index] })
  if (rows.length) sheet.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6 + rows.length, column: columns.length } }
  sheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }

  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = meta.fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
