"use client";

import { useState } from "react";
import DoctorSidebar from "@/components/doctor/DoctorSidebar";
import Header from "@/components/admin/Header";

export default function DoctorLayout({ children }: { children: React.ReactNode }) {
    const [sidebarOpen, setSidebarOpen] = useState(false);

    return (
        <div className="min-h-screen bg-[#F1F5F9] overflow-x-clip">
            <DoctorSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
            <div className="lg:pl-64 flex flex-col min-h-screen min-w-0">
                <Header onMenuClick={() => setSidebarOpen(true)} label="Doctor" />
                <main className="flex-1 p-4 sm:p-6 lg:p-8 w-full max-w-[1500px] mx-auto min-w-0">
                    {children}
                </main>
            </div>
        </div>
    );
}
