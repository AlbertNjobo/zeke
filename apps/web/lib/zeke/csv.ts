/** RFC-4180 client-side CSV download helper for Purchases and Suppliers tables. */
export function downloadCsv(filename: string, headers: string[], rows: (string | number | boolean | undefined | null)[][]) {
  const escape = (cell: string | number | boolean | undefined | null) => {
    const str = cell === undefined || cell === null ? "" : String(cell);
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))];
  const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
