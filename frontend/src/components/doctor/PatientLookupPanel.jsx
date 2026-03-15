import { useState } from 'react';
import { Activity, ClipboardList, Search } from 'lucide-react';
import api from '../../utils/api';
import { useAccessibility } from '../AccessibilityProvider';

export default function PatientLookupPanel() {
    const { t, translateEnum, locale } = useAccessibility();
    const [patientId, setPatientId] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState(null);

    const handleLookup = async () => {
        if (!patientId.trim()) return;
        setLoading(true);
        setError('');
        setResult(null);
        try {
            const response = await api.get('/patients/lookup', { params: { patientId: patientId.trim() } });
            setResult(response.data);
        } catch (lookupError) {
            setError(lookupError.response?.data?.message || t('unableLoadPatientHistory'));
        } finally {
            setLoading(false);
        }
    };

    const formatDateTime = (value) => {
        if (!value) return t('notAvailable');
        return new Date(value).toLocaleString(locale);
    };

    const riskLabel = (value) => {
        const normalized = String(value || '').toLowerCase();
        if (normalized === 'high') return t('riskLevelHigh');
        if (normalized === 'moderate') return t('riskLevelModerate');
        if (normalized === 'normal') return t('riskLevelNormal');
        if (normalized) return translateEnum('status', normalized);
        return translateEnum('status', 'routine');
    };

    return (
        <div className="stat-card space-y-4">
            <div className="flex items-center gap-2">
                <Search size={18} className="text-primary" />
                <h3 className="font-semibold text-text-primary">{t('patientHistoryLookupTitle')}</h3>
            </div>

            <div className="flex flex-col gap-3 md:flex-row md:items-end">
                <label className="flex-1 text-sm text-text-secondary">
                    {t('patientId')}
                    <input
                        value={patientId}
                        onChange={(event) => setPatientId(event.target.value)}
                        className="input-field mt-2"
                        placeholder="RHN-PT-YY-XXXXXX"
                    />
                </label>
                <button onClick={handleLookup} disabled={loading || !patientId.trim()} className="btn-primary justify-center">
                    {loading ? t('searching') : t('search')}
                </button>
            </div>

            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

            {result && (
                <div className="space-y-5">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                            <p className="text-xs text-text-light">{t('patient')}</p>
                            <p className="mt-1 font-semibold text-text-primary">{result.patient?.name}</p>
                            <p className="text-sm text-text-secondary">{result.patient?.patientId}</p>
                        </div>
                        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                            <p className="text-xs text-text-light">{t('contact')}</p>
                            <p className="mt-1 font-semibold text-text-primary">{result.patient?.phone || t('notAvailable')}</p>
                            <p className="text-sm text-text-secondary">{result.patient?.email || t('notAvailable')}</p>
                        </div>
                        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                            <p className="text-xs text-text-light">{t('summaryLabel')}</p>
                            <p className="mt-1 text-sm text-text-secondary">{t('totalVisitsLabel')}: <span className="font-semibold text-text-primary">{result.summary?.totalBookings || 0}</span></p>
                            <p className="text-sm text-text-secondary">{t('lastVisitLabel')}: <span className="font-semibold text-text-primary">{formatDateTime(result.summary?.lastVisit)}</span></p>
                            <p className="text-sm text-text-secondary">{t('lastDiagnosisLabel')}: <span className="font-semibold text-text-primary">{result.summary?.lastDiagnosis || t('notAvailable')}</span></p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                        <div className="rounded-2xl border border-slate-100 p-4 space-y-3">
                            <div className="flex items-center gap-2">
                                <ClipboardList size={16} className="text-primary" />
                                <h4 className="font-semibold text-text-primary">{t('recentConsultationsLabel')}</h4>
                            </div>
                            {result.bookings?.length ? result.bookings.slice(0, 5).map((booking) => (
                                <div key={booking._id} className="rounded-xl bg-slate-50 p-3">
                                    <p className="font-semibold text-text-primary">{booking.doctor?.name} | {booking.hospital?.name}</p>
                                    <p className="text-sm text-text-secondary">{formatDateTime(booking.consultationDate)} • {translateEnum('status', booking.bookingStatus)}</p>
                                    {booking.doctorNotes && (
                                        <p className="mt-2 text-xs text-text-secondary">{t('doctorNotesLabel')}: {booking.doctorNotes}</p>
                                    )}
                                    {booking.prescription && (
                                        <p className="mt-1 text-xs text-text-secondary">{t('prescriptionLabel')}: {booking.prescription}</p>
                                    )}
                                </div>
                            )) : (
                                <div className="rounded-xl bg-slate-50 p-3 text-sm text-text-secondary">{t('noConsultationHistoryYet')}</div>
                            )}
                        </div>

                        <div className="rounded-2xl border border-slate-100 p-4 space-y-3">
                            <div className="flex items-center gap-2">
                                <Activity size={16} className="text-teal" />
                                <h4 className="font-semibold text-text-primary">{t('recentAiDiagnosesLabel')}</h4>
                            </div>
                            {result.diagnoses?.length ? result.diagnoses.slice(0, 5).map((diag) => (
                                <div key={diag._id} className="rounded-xl bg-slate-50 p-3">
                                    <p className="font-semibold text-text-primary">{diag.prediction || t('diagnosisLabel')}</p>
                                    <p className="text-sm text-text-secondary">{formatDateTime(diag.createdAt)} • {t('risk')}: {riskLabel(diag.riskLevel)}</p>
                                </div>
                            )) : (
                                <div className="rounded-xl bg-slate-50 p-3 text-sm text-text-secondary">{t('noDiagnosisHistoryYet')}</div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
