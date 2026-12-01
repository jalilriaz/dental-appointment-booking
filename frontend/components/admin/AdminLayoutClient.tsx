"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/admin/Sidebar";
import Header from "@/components/admin/Header";

export default function AdminLayoutClient({
    children,
    waitlistEnabled = false,
}: {
    children: React.ReactNode;
    waitlistEnabled?: boolean;
}) {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const pathname = usePathname();

    if (pathname === "/admin/unlock") {
        return <>{children}</>;
    }

    return (
        <div className="min-h-screen bg-slate-50/80">
            <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} waitlistEnabled={waitlistEnabled} />
            <div className="lg:pl-64 flex flex-col min-h-screen min-w-0">
                <Header onMenuClick={() => setSidebarOpen(true)} />
                <main className="flex-1 p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto min-w-0">
                    {children}
                </main>
            </div>
        </div>
    );
}
