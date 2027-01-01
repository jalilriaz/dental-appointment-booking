"use client";

import { useState, useEffect } from "react";
import { getKarachiDateKey } from "@/lib/format";
import CheckCircleOutlineOutlinedIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import PrintOutlinedIcon from "@mui/icons-material/PrintOutlined";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import CreditCardOutlinedIcon from "@mui/icons-material/CreditCardOutlined";
import LanguageOutlinedIcon from "@mui/icons-material/LanguageOutlined";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { formatPKR } from "@/lib/utils";
import { fetchApi } from "@/lib/api-client";
import { DatePicker } from "@/components/ui/date-picker";
import PaymentMethodSelector from "@/components/shared/PaymentMethodSelector";
import type { PaymentMethodValue } from "@/lib/constants/payment-methods";

export interface CheckoutDoctorOption {
    id: string;
    name: string;
    role?: string;
}

export interface CheckoutAppointment {
    id?: string;
    patient: { id?: string; name: string | null; phone?: string | null } | null;
    doctor?: { id?: string; name?: string | null; role?: string } | null;
    treatment: {
        id?: string;
        name: string;
        price: number;
        isMultiSession?: boolean;
        defaultSessions?: number;
    };
    price?: number | null;
    discount?: number | null;
    plannedFee?: number | null;
    patientTreatment?: {
        id: string;
        totalCost: number;
        totalSessions: number;
        clinicalStatus: string;
        financialStatus: string;
        payments?: { amount: number; type?: string }[];
    } | null;
    sessionNumber?: number | null;
    sessionLabel?: string | null;
}

export interface CheckoutConfirmData {
    amountPaid: number;
    billedPrice: number;
    discount: number;
    paymentMethod: PaymentMethodValue;
    discountPercent?: number;
    checkedOutByDoctorId?: string;
    packageCost?: number;
    totalSessions?: number;
    nextSessionDate?: string;
    nextSessionTime?: string;
    nextSessionFee?: number;
    nextSessionLabel?: string;
    caseOutcome?: "ONGOING" | "COMPLETED";
}

export default function CheckoutDialog({
    apt,
    onClose,
    onConfirm,
    amountValue,
    setAmountValue,
    discountValue: controlledDiscount,
    setDiscountValue: controlledSetDiscount,
    discountPercent: controlledDiscountPercent,
    setDiscountPercent: controlledSetDiscountPercent,
    doctors,
    editablePrice = true,
    submitting = false,
    error = null,
}: {
    apt: CheckoutAppointment | null;
    onClose: () => void;
    onConfirm: (
        amountPaid: number,
        billedPrice: number,
        discount: number,
        options?: {
            paymentMethod?: PaymentMethodValue;
            discountPercent?: number;
            checkedOutByDoctorId?: string;
            packageCost?: number;
            totalSessions?: number;
            nextSessionDate?: string;
            nextSessionTime?: string;
            nextSessionFee?: number;
            nextSessionLabel?: string;
            caseOutcome?: "ONGOING" | "COMPLETED";
            printReceipt?: boolean;
        }
    ) => void;
    amountValue: string;
    setAmountValue: (val: string) => void;
    discountValue?: string;
    setDiscountValue?: (val: string) => void;
    discountPercent?: string;
    setDiscountPercent?: (val: string) => void;
    doctors?: CheckoutDoctorOption[];
    editablePrice?: boolean;
    submitting?: boolean;
    error?: string | null;
}) {
    const [internalDiscountPercent, setInternalDiscountPercent] = useState("0");
    const discountPercent = controlledDiscountPercent ?? (controlledDiscount !== undefined ? controlledDiscount : internalDiscountPercent);
    const setDiscountPercent = controlledSetDiscountPercent ?? controlledSetDiscount ?? setInternalDiscountPercent;
    const [discountMode, setDiscountMode] = useState<"PERCENT" | "AMOUNT">("PERCENT");
    const [flatDiscountAmount, setFlatDiscountAmount] = useState("0");

    const [priceValue, setPriceValue] = useState<string>("");
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethodValue>("CASH");
    const [availableDoctors, setAvailableDoctors] = useState<CheckoutDoctorOption[]>(doctors || []);
    const [checkedOutByDoctorId, setCheckedOutByDoctorId] = useState<string>("");

    // Multi-session fields
    const isLinkedPlan = Boolean(apt?.patientTreatment);
    const isNewMultiSession = !isLinkedPlan && Boolean(apt?.treatment?.isMultiSession);
    const isMultiSession = isLinkedPlan || isNewMultiSession;

    const [packageCost, setPackageCost] = useState<string>("");
    const [caseOutcome, setCaseOutcome] = useState<"ONGOING" | "COMPLETED">("COMPLETED");

    // Next session scheduling fields
    const [scheduleNextSession, setScheduleNextSession] = useState(false);
    const [nextSessionDate, setNextSessionDate] = useState("");
    const [nextSessionTime, setNextSessionTime] = useState("14:00");
    const [nextSessionFee, setNextSessionFee] = useState<string>("");
    const [nextSessionLabel, setNextSessionLabel] = useState<string>("");

    // Calculate existing plan balance if linked
    const existingTotalCost = apt?.patientTreatment?.totalCost || 0;
    const existingPaid = (apt?.patientTreatment?.payments || []).reduce(
        (sum, p) => sum + (p.type === "REFUND" ? -p.amount : p.amount),
        0
    );
    const remainingBalance = Math.max(0, existingTotalCost - existingPaid);
    const currentSessionNumber = apt?.sessionNumber || (isLinkedPlan ? 2 : 1);

    useEffect(() => {
        if (doctors && doctors.length > 0) {
            setAvailableDoctors(doctors);
            return;
        }
        if (!apt) return;
        let cancelled = false;
        fetchApi("/api/doctors")
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!cancelled && data?.doctors) {
                    setAvailableDoctors(data.doctors);
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [apt, doctors]);

    useEffect(() => {
        if (apt) {
            const initialPrice = (apt.price && apt.price > 0) ? apt.price : (apt.treatment?.price || 0);
            setPriceValue(String(initialPrice));
            setCheckedOutByDoctorId(apt.doctor?.id || "");
            setPaymentMethod("CASH");

            let initialPct = 0;
            const initialFlat = Math.max(0, Math.round(apt.discount || 0));
            if (initialFlat > 0 && initialPrice > 0) {
                initialPct = Math.min(100, Math.round((initialFlat / initialPrice) * 100));
            }
            // A booked rupee discount that is not a whole percent must stay in rupees
            const isWholePercent = Math.round((initialPrice * initialPct) / 100) === initialFlat;
            setDiscountMode(isWholePercent ? "PERCENT" : "AMOUNT");
            setDiscountPercent(String(initialPct));
            setFlatDiscountAmount(String(initialFlat));

            const initialDiscountAmount = Math.min(initialPrice, initialFlat);
            const initialNet = Math.max(0, initialPrice - initialDiscountAmount);

            const defaultOngoing =
                apt.patientTreatment?.clinicalStatus === "IN_PROGRESS" ||
                Boolean(apt.treatment?.isMultiSession);
            setCaseOutcome(defaultOngoing ? "ONGOING" : "COMPLETED");

            if (isLinkedPlan) {
                // For an ongoing plan, default "Paid Today" to 0 or remaining balance
                setAmountValue(String(remainingBalance > 0 ? "" : "0"));
            } else if (isNewMultiSession) {
                setPackageCost(String(initialPrice));
                setAmountValue(""); // Doctor/receptionist enters initial installment (e.g. 24,000)
            } else {
                setAmountValue(String(initialNet));
            }

            setScheduleNextSession(false);
            setNextSessionDate("");
            setNextSessionTime("14:00");
            setNextSessionFee("");
            setNextSessionLabel("");
        } else {
            setPriceValue("");
            setInternalDiscountPercent("0");
            setScheduleNextSession(false);
            setNextSessionFee("");
            setNextSessionLabel("");
        }
    }, [apt]);

    const billedPrice = editablePrice ? (Number(priceValue) || 0) : (apt?.treatment?.price || 0);
    const numDiscountPercent = Math.min(100, Math.max(0, Number(discountPercent) || 0));
    const discountAmount =
        discountMode === "AMOUNT"
            ? Math.min(billedPrice, Math.max(0, Math.round(Number(flatDiscountAmount) || 0)))
            : Math.round((billedPrice * numDiscountPercent) / 100);
    const effectiveDiscountPercent =
        billedPrice > 0 ? Math.min(100, Math.round((discountAmount / billedPrice) * 100)) : 0;
    const netTotal = Math.max(0, billedPrice - discountAmount);

    // On a plan, an empty box means nothing was collected, never the whole fee
    const blankPaid = isMultiSession ? 0 : netTotal;
    const enteredPaid = amountValue !== "" ? Number(amountValue) : blankPaid;
    const remainingBalanceDue = isLinkedPlan
        ? Math.max(0, remainingBalance - enteredPaid)
        : Math.max(0, netTotal - enteredPaid);

    // Money left on a long case: closing it does not end the plan's use for later visits
    const owedOnClose = isNewMultiSession
        ? Math.max(0, (Number(packageCost) || netTotal) - enteredPaid)
        : remainingBalanceDue;
    const warnOwedOnClose =
        caseOutcome === "COMPLETED" &&
        !scheduleNextSession &&
        owedOnClose > 0 &&
        Boolean(
            apt?.treatment?.isMultiSession ||
            (apt?.patientTreatment?.totalSessions ?? 0) > 1 ||
            (apt?.sessionNumber ?? 0) > 1
        );

    const handlePriceChange = (newPrice: string) => {
        setPriceValue(newPrice);
        if (!isLinkedPlan && !isNewMultiSession) {
            const p = Number(newPrice) || 0;
            const disc =
                discountMode === "AMOUNT"
                    ? Math.min(p, Math.max(0, Math.round(Number(flatDiscountAmount) || 0)))
                    : Math.round((p * Math.min(100, Math.max(0, Number(discountPercent) || 0))) / 100);
            const net = Math.max(0, p - disc);
            setAmountValue(String(net));
        }
    };

    const handleDiscountPercentChange = (newPctStr: string) => {
        setDiscountPercent(newPctStr);
        if (!isLinkedPlan && !isNewMultiSession) {
            const pct = newPctStr === "" ? 0 : Math.min(100, Math.max(0, Number(newPctStr) || 0));
            const disc = Math.round((billedPrice * pct) / 100);
            setFlatDiscountAmount(String(disc));
            const net = Math.max(0, billedPrice - disc);
            setAmountValue(String(net));
        }
    };

    const handleFlatDiscountChange = (newFlatStr: string) => {
        setFlatDiscountAmount(newFlatStr);
        if (!isLinkedPlan && !isNewMultiSession) {
            const disc = newFlatStr === "" ? 0 : Math.min(billedPrice, Math.max(0, Math.round(Number(newFlatStr) || 0)));
            const pct = billedPrice > 0 ? Math.min(100, Math.round((disc / billedPrice) * 100)) : 0;
            setDiscountPercent(String(pct));
            const net = Math.max(0, billedPrice - disc);
            setAmountValue(String(net));
        }
    };

    const handleConfirm = (printReceipt = false) => {
        const paid = enteredPaid;

        onConfirm(paid, billedPrice, discountAmount, {
            paymentMethod,
            discountPercent: effectiveDiscountPercent,
            checkedOutByDoctorId: checkedOutByDoctorId || undefined,
            packageCost: isNewMultiSession ? Number(packageCost || billedPrice) : undefined,
            nextSessionDate: scheduleNextSession && nextSessionDate ? nextSessionDate : undefined,
            nextSessionTime: scheduleNextSession && nextSessionDate ? nextSessionTime : undefined,
            nextSessionFee: scheduleNextSession && nextSessionFee ? Number(nextSessionFee) : undefined,
            nextSessionLabel: scheduleNextSession && nextSessionLabel ? nextSessionLabel : undefined,
            caseOutcome: scheduleNextSession ? "ONGOING" : caseOutcome,
            printReceipt,
        });
    };

    const todayStr = getKarachiDateKey();

    return (
        <Dialog open={!!apt} onOpenChange={(open) => !open && !submitting && onClose()}>
            <DialogContent className="sm:max-w-[480px] bg-white border-[#E7E2D8] text-[#111111] shadow-2xl max-h-[90vh] overflow-y-auto custom-scrollbar">
                <DialogHeader>
                    <div className="mx-auto size-12 rounded-full bg-[#FFFDF2] border border-[#EADBC1] flex items-center justify-center mb-2">
                        <CheckCircleOutlineOutlinedIcon className="size-6 text-[#8A5E00]" />
                    </div>
                    <DialogTitle className="text-center text-lg font-bold text-[#111111]">Check Out Visit</DialogTitle>
                    <DialogDescription className="text-center text-[#666666]">
                        Recording clinical visit & payment for <strong className="text-[#111111]">{apt?.patient?.name}</strong>.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    {error && (
                        <div
                            role="alert"
                            className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1"
                        >
                            <div className="font-bold text-rose-800">Checkout could not be completed</div>
                            <div>{error}</div>
                        </div>
                    )}
                    {/* Multi-Session Linked Plan Ledger Card */}
                    {isLinkedPlan && apt?.patientTreatment && (
                        <div className="p-3.5 bg-[#FFFDF2] rounded-xl border border-[#EADBC1] space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold uppercase tracking-wider text-[#8A5E00] flex items-center gap-1.5">
                                    <AutoAwesomeOutlinedIcon className="size-3.5" /> Ongoing Treatment Case
                                </span>
                                <span className="text-xs bg-[#FEF3C7] text-[#8A5E00] px-2.5 py-0.5 rounded-full font-bold border border-[#EADBC1]">
                                    Visit #{currentSessionNumber}
                                </span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                                <div className="bg-white p-2 rounded-lg border border-[#E7E2D8] shadow-xs">
                                    <p className="text-[10px] text-[#666666] font-medium">Package Total</p>
                                    <p className="text-xs sm:text-sm font-bold text-[#111111]">{formatPKR(existingTotalCost)}</p>
                                </div>
                                <div className="bg-emerald-50 p-2 rounded-lg border border-emerald-200 shadow-xs">
                                    <p className="text-[10px] text-emerald-700 font-medium">Paid So Far</p>
                                    <p className="text-xs sm:text-sm font-bold text-emerald-700">{formatPKR(existingPaid)}</p>
                                </div>
                                <div className="bg-amber-50 p-2 rounded-lg border border-amber-200 shadow-xs">
                                    <p className="text-[10px] text-amber-700 font-medium">Remaining</p>
                                    <p className="text-xs sm:text-sm font-bold text-amber-700">{formatPKR(remainingBalance)}</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* New Multi-Visit Treatment Initial Package Setup (No Fixed Session Cap) */}
                    {isNewMultiSession && (
                        <div className="p-3.5 bg-sky-50/70 rounded-xl border border-sky-200 space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold uppercase tracking-wider text-sky-800 flex items-center gap-1.5">
                                    <AutoAwesomeOutlinedIcon className="size-3.5" /> Ongoing Treatment Case (Visit #1)
                                </span>
                                <span className="text-xs bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full font-semibold border border-sky-200">
                                    Open-Ended Visits
                                </span>
                            </div>
                            <div className="space-y-1">
                                <Label className="text-[11px] font-bold text-[#404040]">Total Agreed Treatment Fee (PKR) *</Label>
                                <Input
                                    type="number"
                                    value={packageCost}
                                    onChange={(e) => setPackageCost(e.target.value)}
                                    min={0}
                                    placeholder="e.g. 90,000"
                                    className="bg-white border-[#D6D0C4] h-9 text-xs text-[#111111] font-bold focus:border-[#CA8A04]"
                                />
                                <p className="text-[10px] text-[#666666]">
                                    Billed once for the case; follow-up visits attach automatically until marked Case Complete.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Standard Treatment Details */}
                    {!isLinkedPlan && !isNewMultiSession && (
                        <div className="p-3 bg-[#FAFAF9] rounded-lg border border-[#E7E2D8] space-y-1">
                            <p className="text-[10px] text-[#666666] uppercase tracking-wider font-semibold">Treatment</p>
                            <p className="text-sm font-semibold text-[#111111]">{apt?.treatment?.name}</p>
                            {!editablePrice && (
                                <p className="text-sm text-[#8A5E00] font-bold">Price: {formatPKR(apt?.treatment?.price || 0)}</p>
                            )}
                        </div>
                    )}

                    {/* Single Visit Price / Discount (only for non-linked plans) */}
                    {!isLinkedPlan && !isNewMultiSession && (
                        <div className={editablePrice ? "grid grid-cols-2 gap-3" : "space-y-2"}>
                            {editablePrice && (
                                <div className="space-y-1.5">
                                    <Label htmlFor="checkout-price" className="text-[#404040] text-xs font-semibold">Billed Price</Label>
                                    <div className="relative">
                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#737373] text-xs">Rs.</span>
                                        <Input
                                            id="checkout-price"
                                            type="number"
                                            value={priceValue}
                                            onChange={(e) => handlePriceChange(e.target.value)}
                                            min={0}
                                            className="bg-white border-[#D6D0C4] pl-8 h-9 text-sm text-[#111111] focus:border-[#CA8A04]"
                                        />
                                    </div>
                                </div>
                            )}
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <Label htmlFor="checkout-discount" className="text-[#404040] text-xs font-semibold">
                                        Discount ({discountMode === "PERCENT" ? "%" : "PKR"})
                                    </Label>
                                    <div className="inline-flex rounded-md border border-[#E7E2D8] bg-[#FAFAF9] p-0.5 text-[10px] font-bold">
                                        <button
                                            type="button"
                                            onClick={() => setDiscountMode("PERCENT")}
                                            className={`px-1.5 py-0.5 rounded cursor-pointer ${discountMode === "PERCENT" ? "bg-[#0A0A0A] text-[#FFD700]" : "text-[#525252]"}`}
                                        >
                                            %
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setDiscountMode("AMOUNT")}
                                            className={`px-1.5 py-0.5 rounded cursor-pointer ${discountMode === "AMOUNT" ? "bg-[#0A0A0A] text-[#FFD700]" : "text-[#525252]"}`}
                                        >
                                            Rs.
                                        </button>
                                    </div>
                                </div>
                                {discountMode === "PERCENT" ? (
                                    <div className="relative">
                                        <Input
                                            id="checkout-discount"
                                            type="number"
                                            value={discountPercent}
                                            onChange={(e) => handleDiscountPercentChange(e.target.value)}
                                            className="bg-white border-[#D6D0C4] pr-8 h-9 text-sm text-[#111111] font-semibold focus:border-[#CA8A04]"
                                            min={0}
                                            max={100}
                                            step="any"
                                            placeholder="0"
                                        />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A5E00] font-bold text-xs select-none pointer-events-none">
                                            %
                                        </span>
                                    </div>
                                ) : (
                                    <div className="relative">
                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#737373] text-xs">Rs.</span>
                                        <Input
                                            id="checkout-discount"
                                            type="number"
                                            value={flatDiscountAmount}
                                            onChange={(e) => handleFlatDiscountChange(e.target.value)}
                                            className="bg-white border-[#D6D0C4] pl-8 h-9 text-sm text-[#111111] font-semibold focus:border-[#CA8A04]"
                                            min={0}
                                            max={billedPrice}
                                            placeholder="0"
                                        />
                                    </div>
                                )}
                                {discountAmount > 0 && (
                                    <p className="text-[11px] font-bold text-[#8A5E00]">
                                        Discount: - {formatPKR(discountAmount)} ({effectiveDiscountPercent}%)
                                    </p>
                                )}
                                {/* Preset percentage buttons */}
                                <div className="flex items-center gap-1 pt-0.5 flex-wrap">
                                    {[0, 5, 10, 15, 20, 25].map((pct) => (
                                        <button
                                            key={pct}
                                            type="button"
                                            onClick={() => {
                                                setDiscountMode("PERCENT");
                                                handleDiscountPercentChange(String(pct));
                                            }}
                                            className={`text-[10px] font-bold px-2 py-0.5 rounded transition-all cursor-pointer ${
                                                discountMode === "PERCENT" && Number(discountPercent) === pct
                                                    ? "bg-[#0A0A0A] text-[#FFD700] shadow-2xs"
                                                    : "bg-[#F5F3EE] text-[#525252] hover:bg-[#E7E2D8]"
                                            }`}
                                        >
                                            {pct === 0 ? "None" : `${pct}%`}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Amount Collected / Paid Today */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="checkout-amount" className="text-[#262626] text-xs font-bold">
                                {isMultiSession ? "Installment Paid Today (PKR)" : "Amount Collected (PKR)"}
                            </Label>
                            {isLinkedPlan && remainingBalance > 0 ? (
                                <button
                                    type="button"
                                    onClick={() => setAmountValue(String(remainingBalance))}
                                    className="text-[11px] text-[#8A5E00] hover:text-[#111111] underline font-semibold cursor-pointer"
                                >
                                    Pay Full Balance ({formatPKR(remainingBalance)})
                                </button>
                            ) : !isLinkedPlan && !isNewMultiSession && netTotal > 0 && amountValue !== String(netTotal) ? (
                                <button
                                    type="button"
                                    onClick={() => setAmountValue(String(netTotal))}
                                    className="text-[11px] text-[#8A5E00] hover:text-[#111111] underline font-semibold cursor-pointer"
                                >
                                    Match Net Total ({formatPKR(netTotal)})
                                </button>
                            ) : null}
                        </div>
                        <div className="relative">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#737373] text-xs">Rs.</span>
                            <Input
                                id="checkout-amount"
                                type="number"
                                value={amountValue}
                                onChange={(e) => setAmountValue(e.target.value)}
                                min={0}
                                placeholder={isMultiSession ? "Enter installment amount..." : String(netTotal)}
                                className="bg-white border-[#D6D0C4] pl-8 h-10 text-sm text-[#111111] font-semibold focus:border-[#CA8A04] focus:ring-2 focus:ring-[#CA8A04]/20"
                                autoFocus
                            />
                        </div>

                        {apt?.plannedFee ? (
                            <p className="text-[11px] text-[#8A5E00] font-semibold">
                                Expected at this visit: {formatPKR(apt.plannedFee)}
                            </p>
                        ) : null}

                        {/* Live Balance Summary */}
                        <div className={`p-2.5 rounded-xl border flex items-center justify-between text-xs transition-all ${remainingBalanceDue > 0
                            ? "bg-amber-50/90 border-amber-200 text-amber-950"
                            : "bg-emerald-50/80 border-emerald-200 text-emerald-900"
                            }`}>
                            <div className="flex items-center gap-1.5 font-bold">
                                {remainingBalanceDue > 0 ? (
                                    <>
                                        <span className="size-2 rounded-full bg-amber-500 animate-pulse" />
                                        <span>Remaining Balance Due:</span>
                                    </>
                                ) : (
                                    <>
                                        <CheckCircleOutlineOutlinedIcon className="size-4 text-emerald-600" />
                                        <span>Account Settled in Full</span>
                                    </>
                                )}
                            </div>
                            <span className={`font-black text-xs sm:text-sm ${remainingBalanceDue > 0 ? "text-amber-900" : "text-emerald-800"}`}>
                                {remainingBalanceDue > 0 ? formatPKR(remainingBalanceDue) : "Rs. 0 (Cleared)"}
                            </span>
                        </div>
                    </div>

                    {/* Payment Method Selector */}
                    <div className="space-y-1.5">
                        <Label className="text-[#404040] text-xs font-semibold">Payment Method</Label>
                        <PaymentMethodSelector value={paymentMethod} onChange={setPaymentMethod} />
                    </div>

                    {/* Checked Out By (Doctor) Selector */}
                    <div className="space-y-1.5">
                        <Label htmlFor="checkout-doctor" className="text-[#404040] text-xs font-semibold">
                            Checked Out By (Doctor)
                        </Label>
                        <select
                            id="checkout-doctor"
                            value={checkedOutByDoctorId}
                            onChange={(e) => setCheckedOutByDoctorId(e.target.value)}
                            className="w-full h-9 rounded-md border border-[#D6D0C4] bg-white px-3 text-xs font-medium text-[#111111] focus:border-[#CA8A04] focus:outline-none"
                        >
                            <option value="">Select attending doctor (optional)</option>
                            {availableDoctors.map((doc) => (
                                <option key={doc.id} value={doc.id}>
                                    {doc.name}{doc.role ? ` — ${doc.role}` : ""}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Case Continuation Status + Next Visit Scheduling Section (1A) */}
                    <div className="pt-3 border-t border-[#E7E2D8] space-y-3">
                        <div className="space-y-1.5">
                            <Label className="text-[#404040] text-xs font-semibold">Case Clinical Status</Label>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setCaseOutcome("ONGOING")}
                                    className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                                        caseOutcome === "ONGOING" || scheduleNextSession
                                            ? "bg-[#FFFDF2] border-[#CA8A04] text-[#8A5E00]"
                                            : "bg-white border-[#E7E2D8] text-[#525252] hover:bg-[#FAFAF9]"
                                    }`}
                                >
                                    Ongoing (More Visits)
                                </button>
                                <button
                                    type="button"
                                    disabled={scheduleNextSession}
                                    onClick={() => setCaseOutcome("COMPLETED")}
                                    className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                                        caseOutcome === "COMPLETED" && !scheduleNextSession
                                            ? "bg-emerald-50 border-emerald-500 text-emerald-900"
                                            : "bg-white border-[#E7E2D8] text-[#525252] hover:bg-[#FAFAF9]"
                                    }`}
                                >
                                    Final Visit (Complete)
                                </button>
                            </div>
                        </div>

                        {warnOwedOnClose && (
                            <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
                                {formatPKR(owedOnClose)} is still owed. Later {apt?.treatment?.name} visits will stay on this plan until it is paid, with no new charge.
                            </p>
                        )}

                        <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-[#262626] flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={scheduleNextSession}
                                    onChange={(e) => {
                                        setScheduleNextSession(e.target.checked);
                                        if (e.target.checked) {
                                            setCaseOutcome("ONGOING");
                                            if (!nextSessionFee) {
                                                const defaultInstallment = remainingBalanceDue > 0 ? Math.min(5000, remainingBalanceDue) : 0;
                                                setNextSessionFee(defaultInstallment > 0 ? String(defaultInstallment) : "");
                                            }
                                            if (!nextSessionLabel) {
                                                setNextSessionLabel(`Visit #${currentSessionNumber + 1}`);
                                            }
                                        }
                                    }}
                                    className="rounded border-[#D6D0C4] text-[#8A5E00] focus:ring-[#CA8A04]/20 size-4 cursor-pointer"
                                />
                                <span>
                                    {caseOutcome === "ONGOING" || isMultiSession
                                        ? `Schedule Visit #${currentSessionNumber + 1}`
                                        : "Schedule Next Visit / Follow-up"}
                                </span>
                            </label>
                            {remainingBalanceDue > 0 ? (
                                <span className="text-[10px] bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full font-bold">
                                    Balance Due · Recommended
                                </span>
                            ) : isMultiSession ? (
                                <span className="text-[10px] bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] px-2 py-0.5 rounded-full font-bold">
                                    Recommended
                                </span>
                            ) : (
                                <span className="text-[10px] bg-[#F5F3EE] text-[#525252] border border-[#E7E2D8] px-2 py-0.5 rounded-full font-semibold">
                                    Optional
                                </span>
                            )}
                        </div>

                        {scheduleNextSession && (
                            <div className="p-3.5 bg-[#FAFAF9] border border-[#E7E2D8] rounded-2xl space-y-3 shadow-2xs">
                                <div className="grid grid-cols-2 gap-2.5">
                                    <div className="space-y-1">
                                        <Label className="text-[11px] font-bold text-[#404040]">Next Session Date</Label>
                                        <DatePicker
                                            value={nextSessionDate}
                                            onChange={(val) => setNextSessionDate(val)}
                                            min={todayStr}
                                            placeholder="Select next visit date"
                                            disabledDays={(date) => date.getDay() === 0}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-[11px] font-bold text-[#404040]">Preferred Time Slot</Label>
                                        <Input
                                            type="time"
                                            value={nextSessionTime}
                                            onChange={(e) => setNextSessionTime(e.target.value)}
                                            className="bg-white border-[#D6D0C4] h-9 text-xs text-[#111111] focus:border-[#CA8A04] rounded-lg"
                                        />
                                    </div>
                                </div>

                                {/* Next Appointment Planned Price / Expected Amount */}
                                <div className="space-y-1 pt-1 border-t border-[#E7E2D8]">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-[11px] font-bold text-[#262626] flex items-center gap-1">
                                            <span>Next Session Expected Amount (PKR)</span>
                                            <span className="text-[10px] font-normal text-[#737373]">(Optional)</span>
                                        </Label>
                                        {remainingBalanceDue > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setNextSessionFee(String(remainingBalanceDue))}
                                                className="text-[10px] text-[#8A5E00] hover:text-[#111111] font-bold underline cursor-pointer"
                                            >
                                                Set Full Balance ({formatPKR(remainingBalanceDue)})
                                            </button>
                                        )}
                                    </div>
                                    <div className="relative">
                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#737373] text-xs font-bold">Rs.</span>
                                        <Input
                                            type="number"
                                            value={nextSessionFee}
                                            onChange={(e) => setNextSessionFee(e.target.value)}
                                            min={0}
                                            placeholder={remainingBalanceDue > 0 ? String(remainingBalanceDue) : "e.g. 15000"}
                                            className="bg-white border-[#D6D0C4] pl-8 h-9 text-xs text-[#111111] font-bold focus:border-[#CA8A04] rounded-lg"
                                        />
                                    </div>
                                    <p className="text-[10px] text-[#666666] font-medium">
                                        {remainingBalanceDue > 0
                                            ? `Amount expected to be collected at the next appointment to clear remaining balance.`
                                            : `Custom session installment or procedure fee for the subsequent visit.`}
                                    </p>
                                </div>

                                {/* Optional Stage / Session Label */}
                                <div className="space-y-1">
                                    <Label className="text-[11px] font-semibold text-[#404040]">Next Stage / Follow-Up Note (Optional)</Label>
                                    <Input
                                        type="text"
                                        value={nextSessionLabel}
                                        onChange={(e) => setNextSessionLabel(e.target.value)}
                                        placeholder={`Visit #${currentSessionNumber + 1} Follow-up`}
                                        className="bg-white border-[#D6D0C4] h-8 text-xs text-[#111111] focus:border-[#CA8A04] rounded-lg"
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <DialogFooter className="sm:justify-end flex-wrap gap-2 pt-3 border-t border-[#E7E2D8]">
                    <Button
                        variant="outline"
                        disabled={submitting}
                        onClick={onClose}
                        className="border-[#D6D0C4] text-[#404040] hover:bg-[#F5F3EE] text-xs h-9"
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={submitting}
                        onClick={() => handleConfirm(false)}
                        className="border-[#EADBC1] text-[#8A5E00] bg-[#FFFDF2] hover:bg-[#FEF3C7] text-xs font-bold h-9 px-4 cursor-pointer disabled:opacity-50"
                    >
                        {submitting ? "Processing..." : scheduleNextSession ? "Save & Book Next" : "Save Only"}
                    </Button>
                    <Button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleConfirm(true)}
                        className="btn-brand border-0 px-5 h-9 text-xs font-semibold shadow-md shadow-black/15 gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                        <PrintOutlinedIcon sx={{ fontSize: 15 }} />
                        <span>{submitting ? "Processing..." : scheduleNextSession ? "Save, Book & Print" : "Save & Print Receipt"}</span>
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
