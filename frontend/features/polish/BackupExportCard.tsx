"use client";

import CloudDownloadOutlined from "@mui/icons-material/CloudDownloadOutlined";

export default function BackupExportCard() {
    return (
        <section id="backup-export" className="rounded-3xl border border-[#E7E2D8] bg-white p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
                <h2 className="text-base font-bold text-[#111111]">Clinic backup &amp; full data export</h2>
                <p className="text-xs text-[#666666]">
                    Download all clinic records as JSON: patients, visits, plans, invoices, payments, clinical records, inventory and logs. Passwords are left out. Uploaded X-rays, photos and documents are not in this file; back up the server's upload folder too.
                </p>
            </div>
            <a
                href="/api/backup/export"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-semibold shadow-xs"
            >
                <CloudDownloadOutlined sx={{ fontSize: 17 }} />
                <span>Download JSON backup</span>
            </a>
        </section>
    );
}
