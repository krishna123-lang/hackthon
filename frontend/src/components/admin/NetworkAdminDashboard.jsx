import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
    Activity,
    AlertTriangle,
    ArrowRightLeft,
    BedDouble,
    BrainCircuit,
    Building2,
    CheckCircle2,
    Clock3,
    Cpu,
    RefreshCcw,
    Send,
    Siren,
    Stethoscope,
    XCircle
} from 'lucide-react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from 'recharts';
import api from '../../utils/api';
import { getSocket } from '../../utils/socket';
import { useAccessibility } from '../AccessibilityProvider';

function toneFromLoad(score) {
    if (score >= 80) return 'risk-emergency';
    if (score >= 55) return 'risk-urgent';
    return 'risk-routine';
}

function priorityTone(priority) {
    if (priority === 'critical') return 'risk-emergency';
    if (priority === 'high') return 'risk-urgent';
    return 'risk-routine';
}

function formatTime(value, t) {
    if (!value) return t ? t('justNow') : 'Just now';
    return new Date(value).toLocaleString();
}

function nextActionLabel(hospital, t) {
    if ((hospital?.criticalShortages || []).length >= 2) return t('redirectHighRiskPatients');
    if ((hospital?.criticalShortages || []).length === 1) return t('reviewTransferSupport');
    if ((hospital?.activeEmergencies || 0) > 0) return t('trackEmergencyCoordination');
    return t('stable');
}

function nextActionTone(hospital) {
    if ((hospital?.criticalShortages || []).length >= 2) return 'risk-emergency';
    if ((hospital?.criticalShortages || []).length === 1 || (hospital?.activeEmergencies || 0) > 0) return 'risk-urgent';
    return 'risk-routine';
}

export default function NetworkAdminDashboard() {
    const { t, translateEnum } = useAccessibility();
    const [dashboard, setDashboard] = useState(null);
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState('');
    const [runningAgent, setRunningAgent] = useState(false);
    const [busyTransferId, setBusyTransferId] = useState('');
    const [editingTransferId, setEditingTransferId] = useState('');
    const [editValues, setEditValues] = useState({ quantity: 1, priority: 'high', reviewNotes: '' });

    const loadDashboard = async () => {
        setLoading(true);
        try {
            const response = await api.get('/network/dashboard');
            setDashboard(response.data);
        } catch (error) {
            setMessage(error.response?.data?.message || t('unableLoadNetworkDashboard'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDashboard();
    }, []);

    useEffect(() => {
        const socket = getSocket();
        const refresh = () => loadDashboard().catch(() => { });
        socket.on('network:dashboard-updated', refresh);
        socket.on('network:transfer-request', refresh);
        socket.on('network:transfer-updated', refresh);
        socket.on('network:notification', refresh);
        socket.on('network:agent-run', refresh);
        socket.on('emergency:new', refresh);
        return () => {
            socket.off('network:dashboard-updated', refresh);
            socket.off('network:transfer-request', refresh);
            socket.off('network:transfer-updated', refresh);
            socket.off('network:notification', refresh);
            socket.off('network:agent-run', refresh);
            socket.off('emergency:new', refresh);
        };
    }, []);

    const runAgent = async () => {
        setRunningAgent(true);
        setMessage('');
        try {
            const response = await api.post('/network/agent/run');
            setMessage(response.data.message || t('aiMonitoringCompleted'));
            await loadDashboard();
        } catch (error) {
            setMessage(error.response?.data?.message || t('unableRunMonitoringAgent'));
        } finally {
            setRunningAgent(false);
        }
    };

    const reviewTransfer = async (transferId, status, modifiedPlan = null, reviewNotes = '') => {
        setBusyTransferId(transferId);
        setMessage('');
        try {
            await api.patch(`/network/transfers/${transferId}/review`, {
                status,
                reviewNotes,
                modifiedPlan
            });
            setEditingTransferId('');
            await loadDashboard();
            setMessage(t('transferReviewSuccess', { status }));
        } catch (error) {
            setMessage(error.response?.data?.message || t('unableReviewTransfer'));
        } finally {
            setBusyTransferId('');
        }
    };

    const overviewCards = useMemo(() => {
        if (!dashboard?.overview) return [];
        return [
            { label: t('hospitalsInNetwork'), value: dashboard.overview.totalHospitals, icon: Building2, tone: 'text-primary' },
            { label: t('doctorsAvailableNow'), value: dashboard.overview.availableDoctors, icon: Stethoscope, tone: 'text-success' },
            { label: t('activeEmergencies'), value: dashboard.overview.activeEmergencies, icon: Siren, tone: 'text-emergency' },
            { label: t('pendingAiTransfers'), value: dashboard.overview.pendingTransfers, icon: ArrowRightLeft, tone: 'text-warning' },
            { label: t('averageWaitTime'), value: `${dashboard.overview.averageWaitTime}m`, icon: Clock3, tone: 'text-primary' },
            { label: t('networkLoadScore'), value: dashboard.overview.networkLoadScore, icon: Activity, tone: dashboard.overview.networkLoadScore >= 75 ? 'text-emergency' : 'text-primary' }
        ];
    }, [dashboard, t]);

    if (loading && !dashboard) {
        return <div className="stat-card text-text-secondary">{t('loadingNetworkDashboard')}</div>;
    }

    const pendingTransfers = (dashboard?.transferRequests || []).filter((item) => item.status === 'pending_admin_review');
    const notifications = dashboard?.notifications || [];
    const hospitals = dashboard?.hospitals || [];
    const recentReports = dashboard?.recentReports || [];
    const lastAgentRun = dashboard?.recentRuns?.[0];
    const hospitalsNeedingAction = hospitals.filter((hospital) => hospital.criticalShortages.length || hospital.activeEmergencies > 0).length;
    const highRiskHospitals = hospitals.filter((hospital) => hospital.predictedLoadScore >= 80 || hospital.criticalShortages.length >= 2).length;
    const monitoringSignals = [
        t('monitorDoctorAvailability'),
        t('monitorSpecialistCoverage'),
        t('monitorIcuEmergencyBeds'),
        t('monitorEquipmentReadiness'),
        t('monitorAppointmentsWait'),
        t('monitorEmergencyDemand'),
        t('monitorScheduledOperations'),
        t('monitorDailyReports')
    ];
    const agentStatusLabel = lastAgentRun?.status ? translateEnum('status', lastAgentRun.status) : t('waiting');

    return (
        <div className="space-y-6 page-transition">
            <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="stat-card overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(37,99,235,0.15),_transparent_42%),radial-gradient(circle_at_bottom_left,_rgba(15,118,110,0.18),_transparent_35%)]" />
                <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-primary">
                            <BrainCircuit size={14} /> {t('aiHospitalNetworkSystem')}
                        </p>
                        <h1 className="text-3xl font-bold text-text-primary">{t('mainHospitalCommandCenter')}</h1>
                        <p className="mt-2 max-w-3xl text-text-secondary">
                            {t('mainHospitalCommandCenterSubtitle')}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <button onClick={loadDashboard} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            <RefreshCcw size={16} className="mr-2 inline" /> {t('refresh')}
                        </button>
                        <button onClick={runAgent} disabled={runningAgent} className="btn-primary justify-center disabled:opacity-70">
                            <Cpu size={16} /> {runningAgent ? t('runningAiAgent') : t('runAiAgentNow')}
                        </button>
                    </div>
                </div>
                {message && <div className="relative mt-4 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-primary">{message}</div>}
                <div className="relative mt-5 grid grid-cols-1 gap-3 xl:grid-cols-3">
                    <div className="soft-card bg-white/80">
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-text-light">{t('monitoringScope')}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                            {monitoringSignals.map((signal) => (
                                <span key={signal} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                                    {signal}
                                </span>
                            ))}
                        </div>
                    </div>
                    <div className="soft-card bg-white/80">
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-text-light">{t('immediatePriorities')}</p>
                        <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
                            <div>
                                <p className="text-2xl font-bold text-text-primary">{pendingTransfers.length}</p>
                                <p className="text-text-secondary">{t('transfersWaiting')}</p>
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-text-primary">{hospitalsNeedingAction}</p>
                                <p className="text-text-secondary">{t('hospitalsFlagged')}</p>
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-text-primary">{highRiskHospitals}</p>
                                <p className="text-text-secondary">{t('highRiskSites')}</p>
                            </div>
                        </div>
                    </div>
                    <div className="soft-card bg-white/80">
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-text-light">{t('latestAiCycle')}</p>
                        <div className="mt-3 space-y-2 text-sm text-text-secondary">
                            <p>
                                {t('status')}:{' '}
                                <span className={`risk-badge ${lastAgentRun?.status === 'failed' ? 'risk-emergency' : lastAgentRun?.status === 'completed' ? 'risk-routine' : 'risk-urgent'}`}>
                                    {agentStatusLabel || t('waiting')}
                                </span>
                            </p>
                            <p>{t('hospitalsAnalyzed')}: <span className="font-semibold text-text-primary">{lastAgentRun?.hospitalsAnalyzed ?? dashboard?.overview?.totalHospitals ?? 0}</span></p>
                            <p>{t('recommendationsCreated')}: <span className="font-semibold text-text-primary">{lastAgentRun?.recommendationsCreated ?? 0}</span></p>
                            <p>{t('lastCompleted')}: <span className="font-semibold text-text-primary">{formatTime(lastAgentRun?.finishedAt || lastAgentRun?.startedAt, t)}</span></p>
                        </div>
                    </div>
                </div>
            </motion.section>

            <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {overviewCards.map((card) => (
                    <motion.div key={card.label} whileHover={{ y: -3 }} className="stat-card">
                        <div className="mb-3 flex items-center justify-between">
                            <div className="rounded-2xl bg-slate-50 p-3">
                                <card.icon size={20} className={card.tone} />
                            </div>
                        </div>
                        <p className="text-3xl font-bold text-text-primary">{card.value}</p>
                        <p className="mt-1 text-sm text-text-secondary">{card.label}</p>
                    </motion.div>
                ))}
            </section>

            <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <div className="stat-card">
                    <div className="mb-4 flex items-center gap-2">
                        <Activity size={18} className="text-primary" />
                        <h2 className="section-title">{t('predictedLoadByHospital')}</h2>
                    </div>
                    <p className="mb-4 text-sm text-text-secondary">{t('predictedLoadByHospitalDesc')}</p>
                    <ResponsiveContainer width="100%" height={280}>
                        <LineChart data={dashboard?.analytics?.loadDistribution || []}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis dataKey="hospital" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} domain={[0, 100]} />
                            <Tooltip />
                            <Line type="monotone" dataKey="currentLoad" stroke="#0F766E" strokeWidth={3} />
                            <Line type="monotone" dataKey="predictedLoad" stroke="#DC2626" strokeWidth={3} />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
                <div className="stat-card">
                    <div className="mb-4 flex items-center gap-2">
                        <BedDouble size={18} className="text-primary" />
                        <h2 className="section-title">{t('bedAvailabilityAcrossNetwork')}</h2>
                    </div>
                    <p className="mb-4 text-sm text-text-secondary">{t('bedAvailabilityAcrossNetworkDesc')}</p>
                    <ResponsiveContainer width="100%" height={280}>
                        <BarChart data={dashboard?.analytics?.bedUtilization || []}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis dataKey="hospital" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <Tooltip />
                            <Bar dataKey="availableIcu" fill="#DC2626" radius={[6, 6, 0, 0]} />
                            <Bar dataKey="availableEmergency" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                            <Bar dataKey="availableGeneral" fill="#10B981" radius={[6, 6, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </section>

            <section className="grid grid-cols-1 gap-6 xl:grid-cols-[1.4fr_1fr]">
                <div className="stat-card">
                    <div className="mb-4 flex items-center gap-2">
                        <ArrowRightLeft size={18} className="text-primary" />
                        <h2 className="section-title">{t('pendingAiTransferRequests')}</h2>
                    </div>
                    <p className="mb-4 text-sm text-text-secondary">{t('pendingAiTransferRequestsDesc')}</p>
                    {!pendingTransfers.length ? (
                        <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                            {t('noPendingTransfers')}
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {pendingTransfers.map((transfer) => {
                                const isEditing = editingTransferId === transfer._id;
                                const requestTypeLabel = translateEnum('transfer', transfer.requestType);
                                return (
                                    <div key={transfer._id} className="rounded-2xl border border-slate-100 p-4">
                                        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className={`risk-badge ${priorityTone(transfer.priority)}`}>{translateEnum('status', transfer.priority)}</span>
                                                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{requestTypeLabel}</span>
                                                </div>
                                                <p className="mt-2 text-lg font-semibold text-text-primary">
                                                    {transfer.fromHospitalName || t('sendingHospital')} {t('toLabel')} {transfer.toHospitalName || t('receivingHospital')}
                                                </p>
                                                <p className="mt-1 text-sm text-text-secondary">
                                                    {transfer.resourceName || transfer.resourceType} | {t('quantityLabel')}: {transfer.quantity}
                                                </p>
                                                <p className="mt-3 text-sm text-text-secondary">{transfer.aiReasoning}</p>
                                                {transfer.expectedImpact && <p className="mt-2 text-xs text-text-light">{t('expectedImpactLabel')}: {transfer.expectedImpact}</p>}
                                                <p className="mt-2 text-xs text-text-light">{t('adminCheckNote')}</p>
                                            </div>
                                            <p className="text-xs text-text-light">{formatTime(transfer.createdAt, t)}</p>
                                        </div>

                                        {isEditing ? (
                                            <div className="mt-4 grid grid-cols-1 gap-3 rounded-2xl bg-slate-50 p-4 md:grid-cols-3">
                                                <label className="text-sm text-text-secondary">
                                                    {t('quantityLabel')}
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        className="input-field mt-1"
                                                        value={editValues.quantity}
                                                        onChange={(event) => setEditValues((current) => ({ ...current, quantity: Number(event.target.value) || 1 }))}
                                                    />
                                                </label>
                                                <label className="text-sm text-text-secondary">
                                                    {t('priority')}
                                                    <select
                                                        className="input-field mt-1"
                                                        value={editValues.priority}
                                                        onChange={(event) => setEditValues((current) => ({ ...current, priority: event.target.value }))}
                                                    >
                                                        <option value="medium">{translateEnum('status', 'medium')}</option>
                                                        <option value="high">{translateEnum('status', 'high')}</option>
                                                        <option value="critical">{translateEnum('status', 'critical')}</option>
                                                    </select>
                                                </label>
                                                <label className="text-sm text-text-secondary md:col-span-3">
                                                    {t('reviewNote')}
                                                    <textarea
                                                        className="input-field mt-1 min-h-28"
                                                        value={editValues.reviewNotes}
                                                        onChange={(event) => setEditValues((current) => ({ ...current, reviewNotes: event.target.value }))}
                                                    />
                                                </label>
                                                <div className="md:col-span-3 flex flex-wrap gap-3">
                                                    <button
                                                        onClick={() => reviewTransfer(transfer._id, 'modified', { quantity: editValues.quantity, priority: editValues.priority }, editValues.reviewNotes)}
                                                        disabled={busyTransferId === transfer._id}
                                                        className="btn-primary justify-center"
                                                    >
                                                        <Send size={16} /> {t('saveModification')}
                                                    </button>
                                                    <button
                                                        onClick={() => setEditingTransferId('')}
                                                        className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                                                    >
                                                        {t('cancel')}
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="mt-4 flex flex-wrap gap-3">
                                                <button
                                                    onClick={() => reviewTransfer(transfer._id, 'approved')}
                                                    disabled={busyTransferId === transfer._id}
                                                    className="btn-primary justify-center"
                                                >
                                                    <CheckCircle2 size={16} /> {t('approve')}
                                                </button>
                                                <button
                                                    onClick={() => reviewTransfer(transfer._id, 'rejected', null, t('rejectedAfterReview'))}
                                                    disabled={busyTransferId === transfer._id}
                                                    className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 hover:bg-red-100"
                                                >
                                                    <XCircle size={16} className="mr-2 inline" /> {t('reject')}
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        setEditingTransferId(transfer._id);
                                                        setEditValues({ quantity: transfer.quantity || 1, priority: transfer.priority || 'high', reviewNotes: t('adjustedByAdmin') });
                                                    }}
                                                    className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                                                >
                                                    {t('modify')}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="space-y-6">
                    <div className="stat-card">
                        <div className="mb-4 flex items-center gap-2">
                            <AlertTriangle size={18} className="text-emergency" />
                            <h2 className="section-title">{t('resourceAlerts')}</h2>
                        </div>
                        <p className="mb-4 text-sm text-text-secondary">{t('resourceAlertsDesc')}</p>
                        <div className="space-y-3">
                            {notifications.length ? notifications.slice(0, 6).map((item) => (
                                <div key={item._id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <p className="font-semibold text-text-primary">{item.title}</p>
                                            <p className="mt-1 text-sm text-text-secondary">{item.message}</p>
                                        </div>
                                        <span className={`risk-badge ${item.severity === 'critical' ? 'risk-emergency' : item.severity === 'warning' ? 'risk-urgent' : 'risk-routine'}`}>
                                            {translateEnum('status', item.severity)}
                                        </span>
                                    </div>
                                    <p className="mt-2 text-xs text-text-light">{formatTime(item.createdAt || item.timestamp, t)}</p>
                                </div>
                            )) : (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                                    {t('noLiveAlerts')}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="mb-4 flex items-center gap-2">
                            <RefreshCcw size={18} className="text-primary" />
                            <h2 className="section-title">{t('latestBranchReports')}</h2>
                        </div>
                        <p className="mb-4 text-sm text-text-secondary">{t('latestBranchReportsDesc')}</p>
                        <div className="space-y-3">
                            {recentReports.length ? recentReports.slice(0, 5).map((report) => (
                                <div key={report._id} className="rounded-2xl border border-slate-100 p-4">
                                    <p className="font-semibold text-text-primary">{report.hospital?.name || t('hospitalReport')}</p>
                                    <p className="mt-1 text-sm text-text-secondary">
                                        {t('waitLabel')} {report.averageWaitingTimeMinutes}m | {t('patientsLabel')} {report.dailyPatientCount} | {t('emergenciesLabel')} {report.emergencyCases}
                                    </p>
                                    <p className="mt-1 text-xs text-text-light">{t('shiftLabel')}: {report.shiftLabel || t('dailyReport')}</p>
                                    <p className="mt-2 text-xs text-text-light">{formatTime(report.createdAt, t)}</p>
                                </div>
                            )) : (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                                    {t('noBranchReports')}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            <section className="stat-card">
                <div className="mb-4 flex items-center gap-2">
                    <Building2 size={18} className="text-primary" />
                    <h2 className="section-title">{t('hospitalLoadResourceMatrix')}</h2>
                </div>
                <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
                    <span className="risk-badge risk-emergency">{t('immediateRerouteSupport')}</span>
                    <span className="risk-badge risk-urgent">{t('transferReviewRequired')}</span>
                    <span className="risk-badge risk-routine">{t('balancedOrMonitored')}</span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1140px] text-sm">
                        <thead>
                            <tr className="border-b border-slate-100 text-left text-text-light">
                                <th className="px-2 py-3 font-semibold">{t('hospital')}</th>
                                <th className="px-2 py-3 font-semibold">{t('type')}</th>
                                <th className="px-2 py-3 font-semibold">{t('predictedLoad')}</th>
                                <th className="px-2 py-3 font-semibold">{t('waitTime')}</th>
                                <th className="px-2 py-3 font-semibold">{t('appointments')}</th>
                                <th className="px-2 py-3 font-semibold">{t('doctorsLabel')}</th>
                                <th className="px-2 py-3 font-semibold">{t('icuLabel')}</th>
                                <th className="px-2 py-3 font-semibold">{t('emergenciesLabel')}</th>
                                <th className="px-2 py-3 font-semibold">{t('criticalShortagesLabel')}</th>
                                <th className="px-2 py-3 font-semibold">{t('actionNeededLabel')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {hospitals.map((hospital) => (
                                <tr key={hospital._id} className="border-b border-slate-50 align-top hover:bg-slate-50/60">
                                    <td className="px-2 py-4">
                                        <p className="font-semibold text-text-primary">{hospital.name}</p>
                                        <p className="text-xs text-text-light">{hospital.code}</p>
                                    </td>
                                    <td className="px-2 py-4 capitalize text-text-secondary">{hospital.hospitalType}</td>
                                    <td className="px-2 py-4">
                                        <span className={`risk-badge ${toneFromLoad(hospital.predictedLoadScore)}`}>{hospital.predictedLoadScore}/100</span>
                                    </td>
                                    <td className="px-2 py-4 text-text-secondary">{hospital.waitingTimeMinutes} {t('minutes')}</td>
                                    <td className="px-2 py-4 text-text-secondary">{hospital.appointmentsToday}</td>
                                    <td className="px-2 py-4 text-text-secondary">{hospital.doctors.availableDoctors}/{hospital.doctors.totalDoctors}</td>
                                    <td className="px-2 py-4 text-text-secondary">{hospital.beds.icu.available}/{hospital.beds.icu.total}</td>
                                    <td className="px-2 py-4 text-text-secondary">{hospital.activeEmergencies}</td>
                                    <td className="px-2 py-4">
                                        <div className="flex flex-wrap gap-2">
                                            {hospital.criticalShortages.length ? hospital.criticalShortages.slice(0, 3).map((shortage) => (
                                                <span key={shortage} className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
                                                    {shortage}
                                                </span>
                                            )) : <span className="text-xs text-green-700">{t('balanced')}</span>}
                                        </div>
                                    </td>
                                    <td className="px-2 py-4">
                                        <span className={`risk-badge ${nextActionTone(hospital)}`}>{nextActionLabel(hospital, t)}</span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
