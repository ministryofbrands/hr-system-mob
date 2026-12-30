"use client";

import { useState, useMemo } from "react";
import { X, Search, Download, Printer, Filter, ChevronLeft, ChevronRight, Table } from "lucide-react";

export default function CsvViewerModal({
  isOpen,
  onClose,
  title,
  csvData,
  filename = "export_data.csv",
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  csvData: string; // Raw CSV string
  filename?: string;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Parse CSV string into rows & columns
  const { headers, rows } = useMemo(() => {
    if (!csvData) return { headers: [], rows: [] };
    const lines = csvData.trim().split("\n");
    if (lines.length === 0) return { headers: [], rows: [] };

    const parsedHeaders = lines[0].split(",").map((h) => h.replace(/^"|"$/g, "").trim());
    const parsedRows = lines.slice(1).map((line) => {
      const vals = line.split(",").map((v) => v.replace(/^"|"$/g, "").trim());
      return vals;
    });

    return { headers: parsedHeaders, rows: parsedRows };
  }, [csvData]);

  // Filter rows based on search query
  const filteredRows = useMemo(() => {
    if (!searchQuery) return rows;
    const q = searchQuery.toLowerCase();
    return rows.filter((r) => r.some((cell) => cell.toLowerCase().includes(q)));
  }, [rows, searchQuery]);

  const totalPages = Math.ceil(filteredRows.length / pageSize) || 1;
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page]);

  if (!isOpen) return null;

  function handleDownload() {
    const blob = new Blob([csvData], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-5xl w-full p-6 space-y-4 max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-2xl border border-blue-200">
              <Table className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">{title}</h3>
              <p className="text-xs text-slate-500 font-mono">In-App Built-in CSV Data Viewer ({rows.length} total records)</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="btn-press p-2 bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl cursor-pointer"
              title="Print Table"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              onClick={handleDownload}
              className="btn-press flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download CSV
            </button>
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Toolbar & Search Input */}
        <div className="flex items-center justify-between gap-4 shrink-0">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search CSV data columns..."
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-9 pr-4 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
            />
          </div>
          <span className="text-xs font-semibold text-slate-500 shrink-0">
            Showing {paginatedRows.length} of {filteredRows.length} rows
          </span>
        </div>

        {/* CSV Data Table Area */}
        <div className="flex-1 overflow-auto border border-slate-200 rounded-2xl bg-slate-50/50">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-100 text-slate-800 font-bold uppercase text-[10px] sticky top-0 border-b border-slate-200 shadow-2xs">
              <tr>
                {headers.map((h, i) => (
                  <th key={i} className="py-3 px-4 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 font-mono bg-white">
              {paginatedRows.map((r, rowIdx) => (
                <tr key={rowIdx} className="hover:bg-blue-50/40 transition-colors">
                  {r.map((cell, colIdx) => (
                    <td key={colIdx} className="py-2.5 px-4 whitespace-nowrap text-[11px]">{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-3 shrink-0">
          <span className="text-xs text-slate-500">
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
