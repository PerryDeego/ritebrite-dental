import { useCallback, useEffect, useState } from "react";
import api from "../api/client";
import { errorMessage } from "../utils/api";

export function useResource(endpoint, { filters: initialFilters = {}, immediate = true } = {}) {
    const [records, setRecords] = useState([]);
    const [meta, setMeta] = useState(null);
    const [filters, setFilters] = useState(initialFilters);
    const [loading, setLoading] = useState(immediate);
    const [error, setError] = useState(null);

    const load = useCallback(async (overrides) => {
        setLoading(true);
        setError(null);

        try {
            const { data } = await api.get(endpoint, { params: overrides ?? filters });
            const rows = Array.isArray(data)
                ? data
                : Array.isArray(data.data)
                    ? data.data
                    : [];

            setRecords(rows);
            setMeta(Array.isArray(data) ? null : data);
        } catch (requestError) {
            setError(errorMessage(requestError));
        } finally {
            setLoading(false);
        }
    }, [endpoint, filters]);

    useEffect(() => {
        if (immediate) {
            void load();
        }
    }, [immediate, load]);

    const updateFilters = useCallback((nextFilters) => {
        setFilters((current) => ({ ...current, ...nextFilters }));
    }, []);

    return { records, setRecords, meta, filters, updateFilters, loading, error, load };
}
