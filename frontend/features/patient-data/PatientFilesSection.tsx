"use client";

import { useState } from "react";
import { toast } from "sonner";
import UploadFileOutlined from "@mui/icons-material/UploadFileOutlined";
import DownloadOutlined from "@mui/icons-material/DownloadOutlined";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import DeleteOutlineOutlined from "@mui/icons-material/DeleteOutlineOutlined";
import LockOutlined from "@mui/icons-material/LockOutlined";
import { ConfirmDialog } from "@/components/admin/shared";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatKarachiDate } from "@/lib/format";
import type { PatientFileRow } from "./types";

interface Props {
    patientId: string;
    isAdmin: boolean;
    canDelete: boolean;
    initialFiles: PatientFileRow[];
}

export default function PatientFilesSection({ patientId, isAdmin, canDelete, initialFiles }: Props) {
    const [files, setFiles] = useState<PatientFileRow[]>(initialFiles);
    const [title, setTitle] = useState("");
    const [fileType, setFileType] = useState<"XRAY" | "PHOTO" | "REPORT" | "DOCUMENT">("XRAY");
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<PatientFileRow | null>(null);

    if (!isAdmin) {
        return (
            <div className="p-6 rounded-2xl bg-[#FAFAF9] border border-[#E7E2D8] text-center space-y-1.5">
                <LockOutlined className="text-[#737373]" sx={{ fontSize: 22 }} />
                <p className="text-xs font-semibold text-[#404040]">Restricted clinical storage</p>
                <p className="text-xs text-[#666666]">Only the clinic doctor/admin can upload, view, or download patient X-rays and diagnostic files.</p>
            </div>
        );
    }

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedFile || !title.trim()) return;
        setUploading(true);
        try {
            const fd = new FormData();
            fd.append("file", selectedFile);
            fd.append("patientId", patientId);
            fd.append("title", title.trim());
            fd.append("fileType", fileType);
            const res = await fetch("/api/patient-files", { method: "POST", body: fd });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Upload failed");
            setFiles((prev) => [data.file, ...prev]);
            setTitle("");
            setSelectedFile(null);
            toast.success("Encrypted private file uploaded & EXIF metadata stripped");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Upload failed");
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        try {
            const res = await fetch(`/api/patient-files/${deleteTarget.id}`, { method: "DELETE" });
            if (!res.ok) throw new Error("Delete failed");
            setFiles((prev) => prev.filter((f) => f.id !== deleteTarget.id));
            toast.success("File removed from active chart");
        } catch {
            toast.error("Failed to remove file");
        } finally {
            setDeleteTarget(null);
        }
    };

    return (
        <div className="space-y-4">
            <form onSubmit={handleUpload} className="p-3.5 rounded-xl bg-[#FAFAF9] border border-[#E7E2D8] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end text-xs">
                <div className="sm:col-span-4">
                    <label className="block font-semibold text-[#404040] mb-1">File title</label>
                    <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. OPG Panoramic X-ray" className="w-full px-3 py-1.5 rounded-lg border border-[#E7E2D8] bg-white" />
                </div>
                <div className="sm:col-span-3">
                    <label className="block font-semibold text-[#404040] mb-1">Type</label>
                    <Select value={fileType} onValueChange={(v) => setFileType(v as PatientFileRow["fileType"])}>
                        <SelectTrigger size="sm" className="h-9 bg-white text-xs">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="XRAY" className="text-xs">X-ray</SelectItem>
                            <SelectItem value="REPORT" className="text-xs">Lab / CBCT report</SelectItem>
                            <SelectItem value="PHOTO" className="text-xs">Clinical photo</SelectItem>
                            <SelectItem value="DOCUMENT" className="text-xs">Document</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="sm:col-span-3">
                    <label className="block font-semibold text-[#404040] mb-1">File (JPG, PNG, WEBP, PDF)</label>
                    <input required type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={(e) => setSelectedFile(e.target.files?.[0] || null)} className="w-full text-[11px]" />
                </div>
                <div className="sm:col-span-2">
                    <button type="submit" disabled={uploading} className="w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer disabled:opacity-50">
                        <UploadFileOutlined sx={{ fontSize: 15 }} /> {uploading ? "..." : "Upload"}
                    </button>
                </div>
            </form>

            {files.length === 0 ? (
                <p className="text-xs text-[#666666] text-center py-6">No diagnostic files uploaded yet.</p>
            ) : (
                <div className="divide-y divide-[#F0ECE3] border border-[#E7E2D8] rounded-xl bg-white">
                    {files.map((f) => (
                        <div key={f.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                                <p className="font-semibold text-[#111111]">{f.title}</p>
                                <p className="text-[11px] text-[#666666]">{f.fileType} · {(f.sizeBytes / 1024).toFixed(0)} KB · {formatKarachiDate(f.createdAt, "medium")}</p>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <a href={`/api/patient-files/${f.id}/download`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E7E2D8] hover:bg-[#FAFAF9] font-semibold text-[#404040]">
                                    <VisibilityOutlined sx={{ fontSize: 14 }} /> View
                                </a>
                                <a href={`/api/patient-files/${f.id}/download?download=1`} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#EADBC1] bg-[#FFFDF2] text-[#8A5E00] font-semibold">
                                    <DownloadOutlined sx={{ fontSize: 14 }} /> Download
                                </a>
                                {canDelete && (
                                <button type="button" onClick={() => setDeleteTarget(f)} aria-label={`Delete ${f.title}`} className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer">
                                    <DeleteOutlineOutlined sx={{ fontSize: 14 }} />
                                </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
            <ConfirmDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)} title="Remove file?" description={`Archive "${deleteTarget?.title || ""}" from active clinical view?`} confirmLabel="Remove" variant="danger" onConfirm={handleDelete} />
        </div>
    );
}
