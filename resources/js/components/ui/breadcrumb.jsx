import { Fragment } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

export function Breadcrumbs({ items = [] }) {
    if (!items.length) return null;

    return (
        <nav aria-label="Breadcrumb" className="flex items-center text-xs text-slate-500">
            <ol className="flex items-center gap-1.5">
                {items.map((item, idx) => {
                    const isLast = idx === items.length - 1;
                    return (
                        <Fragment key={idx}>
                            <li>
                                {isLast || !item.href ? (
                                    <span className="font-semibold text-slate-800">
                                        {item.title}
                                    </span>
                                ) : (
                                    <Link
                                        to={item.href}
                                        className="hover:text-teal-700 transition"
                                    >
                                        {item.title}
                                    </Link>
                                )}
                            </li>
                            {!isLast && <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
                        </Fragment>
                    );
                })}
            </ol>
        </nav>
    );
}
