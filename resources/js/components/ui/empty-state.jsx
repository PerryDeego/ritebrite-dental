export function EmptyState({ icon: Icon, title, description, action }) {
    return (
        <div className="py-12 px-6 text-center flex flex-col items-center justify-center">
            {Icon && (
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
                    <Icon className="w-6 h-6" />
                </div>
            )}
            <h3 className="text-sm font-bold text-slate-800">{title}</h3>
            {description && <p className="text-xs text-slate-500 max-w-sm mt-1">{description}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}
