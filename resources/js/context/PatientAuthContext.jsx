import { createContext, useContext, useEffect, useState } from "react";
import api, { PATIENT_TOKEN_KEY, PATIENT_USER_KEY } from "../api/patient-client";

const PatientAuthContext = createContext(null);

export function PatientAuthProvider({ children }) {
    const [patient, setPatient] = useState(() => {
        const saved = localStorage.getItem(PATIENT_USER_KEY);
        return saved ? JSON.parse(saved) : null;
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;

        if (!localStorage.getItem(PATIENT_TOKEN_KEY)) {
            setLoading(false);
            return () => {
                active = false;
            };
        }

        api.get("/patient/me")
            .then(({ data }) => {
                if (active) {
                    localStorage.setItem(PATIENT_USER_KEY, JSON.stringify(data));
                    setPatient(data);
                }
            })
            .catch(() => {
                if (active) {
                    localStorage.removeItem(PATIENT_TOKEN_KEY);
                    localStorage.removeItem(PATIENT_USER_KEY);
                    setPatient(null);
                }
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    const persistSession = (data) => {
        if (data.token) {
            localStorage.setItem(PATIENT_TOKEN_KEY, data.token);
        }
        localStorage.setItem(PATIENT_USER_KEY, JSON.stringify(data.patient));
        setPatient(data.patient);
        return data.patient;
    };

    const login = async (email, password) => {
        const { data } = await api.post("/patient/login", { email, password });
        return persistSession(data);
    };

    const activate = async (payload) => {
        const { data } = await api.post("/patient/activate", payload);
        return persistSession(data);
    };

    const updatePatient = (updatedPatient) => {
        localStorage.setItem(PATIENT_USER_KEY, JSON.stringify(updatedPatient));
        setPatient(updatedPatient);
    };

    const logout = async () => {
        try {
            await api.post("/patient/logout");
        } catch {
            // Local sign-out must still complete if token revocation fails.
        } finally {
            localStorage.removeItem(PATIENT_TOKEN_KEY);
            localStorage.removeItem(PATIENT_USER_KEY);
            setPatient(null);
            window.location.replace("/patient/login");
        }
    };

    return (
        <PatientAuthContext.Provider
            value={{ patient, loading, login, activate, updatePatient, logout }}
        >
            {children}
        </PatientAuthContext.Provider>
    );
}

export const usePatientAuth = () => useContext(PatientAuthContext);
