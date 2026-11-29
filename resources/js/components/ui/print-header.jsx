export function PrintHeader({ documentTitle = "RiteBrite Dental Studio" }) {
    return (
        <div className="mb-8 hidden items-center justify-between border-b-2 border-ink pb-4 print:flex">
            <div className="flex items-center gap-3">
                <span className="accent-gradient flex size-11 items-center justify-center rounded-xl text-sm font-extrabold text-white">
                    RB.
                </span>
                <div>
                    <p className="font-display text-lg font-extrabold text-ink">RiteBrite Dental Studio</p>
                    <p className="text-[11px] font-bold tracking-[0.14em] text-accent uppercase">
                        New Kingston, Jamaica
                    </p>
                </div>
            </div>
            <div className="text-right">
                <p className="font-display text-sm font-extrabold text-ink">{documentTitle}</p>
                <p className="text-[11px] text-slate-500">
                    Printed {new Date().toLocaleDateString("en-JM")} · {new Date().toLocaleTimeString("en-JM")}
                </p>
            </div>
        </div>
    );
}
