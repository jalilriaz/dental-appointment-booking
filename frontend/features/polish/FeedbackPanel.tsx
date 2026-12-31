"use client";

import { useState } from "react";
import { toast } from "sonner";
import StarOutlined from "@mui/icons-material/StarOutlined";
import CheckCircleOutlineOutlined from "@mui/icons-material/CheckCircleOutlineOutlined";
import CancelOutlined from "@mui/icons-material/CancelOutlined";
import DeleteOutlineOutlined from "@mui/icons-material/DeleteOutlineOutlined";
import HourglassTopOutlined from "@mui/icons-material/HourglassTopOutlined";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import ReplyOutlined from "@mui/icons-material/ReplyOutlined";
import { FilterBar, PageHeader, StatCard } from "@/components/admin/shared";
import { formatKarachiDate } from "@/lib/format";
import type { FeedbackReviewRow } from "./types";

type ModerationTab = "PENDING" | "APPROVED" | "REJECTED";

export default function FeedbackPanel({
    initialReviews,
}: {
    initialReviews: FeedbackReviewRow[];
}) {
    const [reviews, setReviews] = useState<FeedbackReviewRow[]>(initialReviews);
    const [tab, setTab] = useState<ModerationTab>("PENDING");
    const [busyId, setBusyId] = useState<string | null>(null);
    const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

    const pendingReviews = reviews.filter((r) => r.status === "PENDING");
    const approvedReviews = reviews.filter((r) => r.status === "APPROVED");
    const rejectedReviews = reviews.filter((r) => r.status === "REJECTED");

    const visibleReviews =
        tab === "PENDING" ? pendingReviews : tab === "APPROVED" ? approvedReviews : rejectedReviews;

    const liveAvgRating =
        approvedReviews.length > 0
            ? (approvedReviews.reduce((s, r) => s + r.rating, 0) / approvedReviews.length).toFixed(1)
            : "—";

    const moderateReview = async (
        id: string,
        patch: { status?: ModerationTab; clinicResponse?: string | null },
        successMessage: string
    ) => {
        setBusyId(id);
        try {
            const res = await fetch(`/api/feedback-admin/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(patch),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Failed to update review");

            setReviews((prev) =>
                prev.map((r) => {
                    if (r.id !== id) return r;
                    const nextStatus = patch.status ?? r.status;
                    return {
                        ...r,
                        status: nextStatus,
                        isPublished: nextStatus === "APPROVED",
                        ...(patch.clinicResponse !== undefined
                            ? { clinicResponse: patch.clinicResponse?.trim() || null }
                            : {}),
                    };
                })
            );
            toast.success(successMessage);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to update feedback");
        } finally {
            setBusyId(null);
        }
    };

    const permanentlyDelete = async (row: FeedbackReviewRow) => {
        if (!window.confirm(`Permanently delete the review by "${row.patientName}"? This cannot be undone.`)) {
            return;
        }
        setBusyId(row.id);
        try {
            const res = await fetch(`/api/feedback-admin/${row.id}`, { method: "DELETE" });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Failed to delete review");
            setReviews((prev) => prev.filter((r) => r.id !== row.id));
            toast.success("Review permanently deleted");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to delete review");
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader
                title="Patient Feedback Moderation"
                subtitle="Review patient feedback submitted from the website before approving it to go live."
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    label="Pending Approval"
                    value={pendingReviews.length}
                    subtext="Waiting for admin review"
                    icon={<HourglassTopOutlined sx={{ fontSize: 18 }} />}
                    iconTone="amber"
                />
                <StatCard
                    label="Approved & Live"
                    value={approvedReviews.length}
                    subtext="Visible on website landing page"
                    icon={<VisibilityOutlined sx={{ fontSize: 18 }} />}
                    iconTone="teal"
                />
                <StatCard
                    label="Rejected"
                    value={rejectedReviews.length}
                    subtext="Hidden from public website"
                    icon={<CancelOutlined sx={{ fontSize: 18 }} />}
                    iconTone="sky"
                />
                <StatCard
                    label="Live Website Rating"
                    value={liveAvgRating}
                    subtext={`From ${approvedReviews.length} published review${approvedReviews.length === 1 ? "" : "s"}`}
                    icon={<StarOutlined sx={{ fontSize: 18 }} />}
                    iconTone="emerald"
                />
            </div>

            <FilterBar
                options={[
                    { value: "PENDING", label: "Pending Approval", count: pendingReviews.length },
                    { value: "APPROVED", label: "Approved (Live)", count: approvedReviews.length },
                    { value: "REJECTED", label: "Rejected", count: rejectedReviews.length },
                ]}
                value={tab}
                onChange={(v) => setTab(v as ModerationTab)}
            />

            <div className="space-y-3">
                {visibleReviews.length === 0 ? (
                    <div className="rounded-2xl border border-[#E7E2D8] bg-white p-10 text-center space-y-1">
                        <p className="text-sm font-bold text-[#404040]">
                            {tab === "PENDING"
                                ? "No reviews waiting for approval"
                                : tab === "APPROVED"
                                  ? "No approved reviews published yet"
                                  : "No rejected reviews"}
                        </p>
                        <p className="text-xs text-[#666666]">
                            {tab === "PENDING"
                                ? "When patients submit feedback on the website, it will appear here for you to approve or reject."
                                : tab === "APPROVED"
                                  ? "Approve pending reviews to publish them on the public landing page."
                                  : "Rejected reviews are stored here safely and hidden from the public website."}
                        </p>
                    </div>
                ) : (
                    visibleReviews.map((r) => {
                        const isBusy = busyId === r.id;
                        const draftReply = replyDrafts[r.id] ?? r.clinicResponse ?? "";

                        return (
                            <div
                                key={r.id}
                                className={`rounded-2xl border bg-white p-5 shadow-2xs space-y-3 ${
                                    r.status === "PENDING"
                                        ? "border-amber-200 bg-amber-50/20"
                                        : r.status === "APPROVED"
                                          ? "border-[#EADBC1]"
                                          : "border-[#E7E2D8] bg-[#FAFAF9]/40"
                                }`}
                            >
                                {/* Top Meta Row */}
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-extrabold text-[#111111]">
                                                {r.patientName}
                                            </span>
                                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-extrabold">
                                                {"★".repeat(Math.max(1, Math.min(5, r.rating)))}
                                                <span className="ml-1 text-[11px]">{r.rating}.0</span>
                                            </span>
                                            <span className="px-2 py-0.5 rounded-md bg-[#F5F3EE] text-[#525252] text-[11px] font-semibold">
                                                {r.treatmentName}
                                            </span>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                                                    r.status === "PENDING"
                                                        ? "bg-amber-100 text-amber-800 border-amber-300"
                                                        : r.status === "APPROVED"
                                                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                          : "bg-rose-50 text-rose-700 border-rose-200"
                                                }`}
                                            >
                                                {r.status === "PENDING"
                                                    ? "Pending Review"
                                                    : r.status === "APPROVED"
                                                      ? "Live on Website"
                                                      : "Rejected"}
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-[#666666] font-medium">
                                            Submitted {formatKarachiDate(r.createdAt, "medium")}
                                            {r.patientEmail ? ` · ${r.patientEmail}` : ""}
                                        </p>
                                    </div>

                                    {/* Moderation Actions */}
                                    <div className="flex flex-wrap items-center gap-2">
                                        {r.status === "PENDING" && (
                                            <>
                                                <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() =>
                                                        moderateReview(
                                                            r.id,
                                                            { status: "APPROVED" },
                                                            "Review approved and published to the website!"
                                                        )
                                                    }
                                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                                                >
                                                    <CheckCircleOutlineOutlined sx={{ fontSize: 15 }} />
                                                    <span>Approve &amp; Publish</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() =>
                                                        moderateReview(
                                                            r.id,
                                                            { status: "REJECTED" },
                                                            "Review rejected and moved to Rejected tab."
                                                        )
                                                    }
                                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                                                >
                                                    <CancelOutlined sx={{ fontSize: 15 }} />
                                                    <span>Reject</span>
                                                </button>
                                            </>
                                        )}

                                        {r.status === "APPROVED" && (
                                            <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() =>
                                                    moderateReview(
                                                        r.id,
                                                        { status: "REJECTED" },
                                                        "Review unpublished and moved to Rejected tab."
                                                    )
                                                }
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                                            >
                                                <CancelOutlined sx={{ fontSize: 15 }} />
                                                <span>Unpublish / Reject</span>
                                            </button>
                                        )}

                                        {r.status === "REJECTED" && (
                                            <>
                                                <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() =>
                                                        moderateReview(
                                                            r.id,
                                                            { status: "APPROVED" },
                                                            "Review restored and published to the website!"
                                                        )
                                                    }
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-bold cursor-pointer disabled:opacity-50"
                                                >
                                                    <CheckCircleOutlineOutlined sx={{ fontSize: 15 }} />
                                                    <span>Approve &amp; Publish</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() => permanentlyDelete(r)}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                                                >
                                                    <DeleteOutlineOutlined sx={{ fontSize: 15 }} />
                                                    <span>Delete Permanently</span>
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>

                                {/* Patient Comment */}
                                <div className="p-3.5 rounded-xl bg-[#FAFAF9] border border-[#F0ECE3] text-xs sm:text-sm text-[#262626] leading-relaxed font-medium">
                                    &ldquo;{r.comment}&rdquo;
                                </div>

                                {/* Clinic Public Response (available on Approved reviews) */}
                                {r.status === "APPROVED" && (
                                    <div className="pt-1 flex flex-col sm:flex-row gap-2">
                                        <input
                                            type="text"
                                            value={draftReply}
                                            onChange={(e) =>
                                                setReplyDrafts((prev) => ({
                                                    ...prev,
                                                    [r.id]: e.target.value,
                                                }))
                                            }
                                            placeholder="Write an official clinic reply to display under this review..."
                                            className="flex-1 h-9 px-3 rounded-xl border border-[#E7E2D8] bg-white text-xs text-[#262626] focus:outline-none focus:border-[#CA8A04]"
                                        />
                                        <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() =>
                                                moderateReview(
                                                    r.id,
                                                    { clinicResponse: draftReply },
                                                    draftReply.trim()
                                                        ? "Clinic reply saved and published!"
                                                        : "Clinic reply removed."
                                                )
                                            }
                                            className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 rounded-xl border border-[#EADBC1] bg-[#FFFDF2] hover:bg-[#FEF3C7] text-[#8A5E00] text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                                        >
                                            <ReplyOutlined sx={{ fontSize: 15 }} />
                                            <span>{r.clinicResponse ? "Update Reply" : "Post Reply"}</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}
