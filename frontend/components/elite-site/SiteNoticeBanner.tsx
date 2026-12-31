"use client";

import React, { useEffect, useState } from "react";

interface ActiveHoliday {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  reason?: string;
  showOnWeb: boolean;
}

export default function SiteNoticeBanner() {
  const [holiday, setHoliday] = useState<ActiveHoliday | null>(null);
  const [announcement, setAnnouncement] = useState<string>("");

  useEffect(() => {
    let isMounted = true;

    async function fetchNotice() {
      try {
        const res = await fetch("/api/settings/public");
        if (!res.ok) return;
        const data = await res.json();
        if (!isMounted) return;

        const publicContent = data.settings?.publicContent;
        if (publicContent?.announcementEnabled && publicContent?.announcementText) {
          setAnnouncement(String(publicContent.announcementText));
        }

        if (Array.isArray(data.activeHolidays) && data.activeHolidays.length > 0) {
          const todayStr = new Date().toISOString().split("T")[0];
          const active = data.activeHolidays.find((h: ActiveHoliday) => {
            const endStr = typeof h.endDate === "string" ? h.endDate.split("T")[0] : "";
            return h.showOnWeb && endStr >= todayStr;
          });
          if (active) {
            setHoliday({
              id: active.id,
              title: active.title,
              startDate: active.startDate.split("T")[0],
              endDate: active.endDate.split("T")[0],
              reason: active.reason,
              showOnWeb: active.showOnWeb,
            });
          }
        }
      } catch {
        // Silently ignore if backend is offline
      }
    }

    fetchNotice();
    return () => {
      isMounted = false;
    };
  }, []);

  if (!holiday && !announcement) return null;

  const formatDateDisplay = (dateStr: string) => {
    try {
      const [y, m, d] = dateStr.split("-").map(Number);
      const date = new Date(y, m - 1, d);
      return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    } catch {
      return dateStr;
    }
  };

  const startDisplay = holiday ? formatDateDisplay(holiday.startDate) : "";
  const endDisplay = holiday ? formatDateDisplay(holiday.endDate) : "";
  const dateRangeLabel =
    startDisplay === endDisplay ? startDisplay : `${startDisplay} – ${endDisplay}`;

  return (
    <aside className="elite-notice-banner" aria-label="Clinic Announcement">
      <div className="elite-notice-inner">
        <span className="elite-notice-badge">Notice</span>
        <p className="elite-notice-text">
          {holiday && (
            <span>
              <strong>{holiday.title}</strong> ({dateRangeLabel})
              {holiday.reason ? ` — ${holiday.reason}` : ""}
            </span>
          )}
          {holiday && announcement && <span className="elite-notice-sep"> • </span>}
          {announcement && <span>{announcement}</span>}
        </p>
      </div>
    </aside>
  );
}
