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

function formatTime(value) {
    if (!value) return 'Just now';
    return new Date(value).toLocaleString();
}

function nextActionLabel(hospital) {
    if ((hospital?.criticalShortages || []).length >= 2) return 'Redirect high-risk patients';
    if ((hospital?.criticalShortages || []).length === 1) return 'Review transfer support';
    if ((hospital?.activeEmergencies || 0) > 0) return 'Track emergency coordination';
    return 'Stable';
}

function nextActionTone(hospital) {
    if ((hospital?.criticalShortages || []).length >= 2) return 'risk-emergency';
    if ((hospital?.criticalShortages || []).length === 1 || (hospital?.activeEmergencies || 0) > 0) return 'risk-urgent';
    return 'risk-routine';
}

export default function NetworkAdminDashboard() {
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
            setMessage(error.response?.data?.message || 'Unable to load the network dashboard.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDashboard();
    }, []);

    useEffect(() => {
        const socket = getSocket();
        const refresh = () => loadDashboard().catch(() => {});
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
            setMessage(response.data.message || 'AI monitoring cycle completed.');
            await loadDashboard();
        } catch (error) {
            setMessage(error.response?.data?.message || 'Unable to run the monitoring agent.');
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
            setMessage(`Transfer ${status} successfully.`);
        } catch (error) {
            setMessage(error.response?.data?.message || 'Unable to review the transfer request.');
        } finally {
            setBusyTransferId('');
        }
    };

    const overviewCards = useMemo(() => {
        if (!dashboard?.overview) return [];
        return [
            { label: 'Hospitals in network', value: dashboard.overview.totalHospitals, icon: Building2, tone: 'text-primary' },
            { label: 'Doctors available now', value: dashboard.overview.availableDoctors, icon: Stethoscope, tone: 'text-success' },
            { label: 'Active emergencies', value: dashboard.overview.activeEmergencies, icon: Siren, tone: 'text-emergency' },
            { label: 'Pending AI transfers', value: dashboard.overview.pendingTransfers, icon: ArrowRightLeft, tone: 'text-warning' },
            { label: 'Average wait time', value: `${dashboard.overview.averageWaitTime}m`, icon: Clock3, tone: 'text-primary' },
            { label: 'Network load score', value: dashboard.overview.networkLoadScore, icon: Activity, tone: dashboard.overview.networkLoadScore >= 75 ? 'text-emergency' : 'text-primary' }
        ];
    }, [dashboard]);

    if (loading && !dashboard) {
        return <div className="stat-card text-text-secondary">Loading hospital network coordination center...</div>;
    }

    const pendingTransfers = (dashboard?.transferRequests || []).filter((item) => item.status === 'pending_admin_review');
    const notifications = dashboard?.notifications || [];
    const hospitals = dashboard?.hospitals || [];
    const recentReports = dashboard?.recentReports || [];
    const lastAgentRun = dashboard?.recentRuns?.[0];
    const hospitalsNeedingAction = hospitals.filter((hospital) => hospital.criticalShortages.length || hospital.activeEmergencies > 0).length;
    const highRiskHospitals = hospitals.filter((hospital) => hospital.predictedLoadScore >= 80 || hospital.criticalShortages.length >= 2).length;
    const monitoringSignals = [
        'Doctor availability',
        'Specialist coverage',
        'ICU and emergency beds',
        'Equipment readiness',
        'Appointments and wait time',
        'Emergency demand',
        'Scheduled operations',
        'Daily branch reports'
    ];

    return (
        <div className="space-y-6 page-transition">
            <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="stat-card overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(37,99,235,0.15),_transparent_42%),radial-gradient(circle_at_bottom_left,_rgba(15,118,110,0.18),_transparent_35%)]" />
                <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-primary">
                            <BrainCircuit size={14} /> AI Hospital Network Resource Coordination System
                        </p>
                        <h1 className="text-3xl font-bold text-text-primary">Main Hospital Command Center</h1>
                        <p className="mt-2 max-w-3xl text-text-secondary">
                            Live network visibility for branch load, specialist coverage, emergency routing, and AI-generated transfer approvals.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <button onClick={loadDashboard} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            <RefreshCcw size={16} className="mr-2 inline" /> Refresh
                        </button>
                        <button onClick={runAgent} disabled={runningAgent} className="btn-primary justify-center disabled:opacity-70">
                            <Cpu size={16} /> {runningAgent ? 'Running AI Agent...' : 'Run AI Agent Now'}
                        </button>
                    </div>
                </div>
                {message && <div className="relative mt-4 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-primary">{message}</div>}
                <div className="relative mt-5 grid grid-cols-1 gap-3 xl:grid-cols-3">
                    <div className="soft-card bg-white/80">
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-text-light">Monitoring scope</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                            {monitoringSignals.map((signal) => (
                                <span key={signal} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                                    {signal}
                                </span>
                            ))}
                        </div>
                    </div>
                    <div className="soft-card bg-white/80">
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-text-light">Immediate priorities</p>
                        <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
                            <div>
                                <p className="text-2xl font-bold text-text-primary">{pendingTransfers.length}</p>
                                <p className="text-text-secondary">Transfers waiting</p>
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-text-primary">{hospitalsNeedingAction}</p>
                                <p className="text-text-secondary">Hospitals flagged</p>
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-text-primary">{highRiskHospitals}</p>
                                <p className="text-text-secondary">High-risk sites</p>
                            </div>
                        </div>
                    </div>
                    <div className="soft-card bg-white/80">
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-text-light">Latest AI cycle</p>
                        <div className="mt-3 space-y-2 text-sm text-text-secondary">
                            <p>
                                Status:{' '}
                                <span className={`risk-badge ${lastAgentRun?.status === 'failed' ? 'risk-emergency' : lastAgentRun?.status === 'completed' ? 'risk-routine' : 'risk-urgent'}`}>
                                    {lastAgentRun?.status || 'waiting'}
                                </span>
                            </p>
                            <p>Hospitals analyzed: <span className="font-semibold text-text-primary">{lastAgentRun?.hospitalsAnalyzed ?? dashboard?.overview?.totalHospitals ?? 0}</span></p>
                            <p>Recommendations created: <span className="font-semibold text-text-primary">{lastAgentRun?.recommendationsCreated ?? 0}</span></p>
                            <p>Last completed: <span className="font-semibold text-text-primary">{formatTime(lastAgentRun?.finishedAt || lastAgentRun?.startedAt)}</span></p>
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
                        <h2 className="section-title">Predicted load by hospital</h2>
                    </div>
                    <p className="mb-4 text-sm text-text-secondary">Compare current load against the AI agent&apos;s short-term prediction to identify which branches need relief before delays worsen.</p>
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
                        <h2 className="section-title">Bed availability across the network</h2>
                    </div>
                    <p className="mb-4 text-sm text-text-secondary">ICU, emergency, and general bed inventory are combined here so the main admin can confirm whether transfer support or patient redirection is safer.</p>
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
                        <h2 className="section-title">Pending AI transfer requests</h2>
                    </div>
                    <p className="mb-4 text-sm text-text-secondary">Approve, reject, or modify AI recommendations before resources move between hospitals.</p>
                    {!pendingTransfers.length ? (
                        <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                            No pending transfer approvals. The AI agent will raise new requests when branch data drifts into shortage territory.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {pendingTransfers.map((transfer) => {
                                const isEditing = editingTransferId === transfer._id;
                                return (
                                    <div key={transfer._id} className="rounded-2xl border border-slate-100 p-4">
                                        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className={`risk-badge ${priorityTone(transfer.priority)}`}>{transfer.priority}</span>
                                                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{transfer.requestType.replaceAll('_', ' ')}</span>
                                                </div>
                                                <p className="mt-2 text-lg font-semibold text-text-primary">
                                                    {transfer.fromHospitalName || 'Sending hospital'} to {transfer.toHospitalName || 'Receiving hospital'}
                                                </p>
                                                <p className="mt-1 text-sm text-text-secondary">
                                                    {transfer.resourceName || transfer.resourceType} | Quantity: {transfer.quantity}
                                                </p>
                                                <p className="mt-3 text-sm text-text-secondary">{transfer.aiReasoning}</p>
                                                {transfer.expectedImpact && <p className="mt-2 text-xs text-text-light">Expected impact: {transfer.expectedImpact}</p>}
                                                <p className="mt-2 text-xs text-text-light">Admin check: confirm the sending branch can release the resource without creating a new shortage.</p>
                                            </div>
                                            <p className="text-xs text-text-light">{formatTime(transfer.createdAt)}</p>
                                        </div>

                                        {isEditing ? (
                                            <div className="mt-4 grid grid-cols-1 gap-3 rounded-2xl bg-slate-50 p-4 md:grid-cols-3">
                                                <label className="text-sm text-text-secondary">
                                                    Quantity
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        className="input-field mt-1"
                                                        value={editValues.quantity}
                                                        onChange={(event) => setEditValues((current) => ({ ...current, quantity: Number(event.target.value) || 1 }))}
                                                    />
                                                </label>
                                                <label className="text-sm text-text-secondary">
                                                    Priority
                                                    <select
                                                        className="input-field mt-1"
                                                        value={editValues.priority}
                                                        onChange={(event) => setEditValues((current) => ({ ...current, priority: event.target.value }))}
                                                    >
                                                        <option value="medium">Medium</option>
                                                        <option value="high">High</option>
                                                        <option value="critical">Critical</option>
                                                    </select>
                                                </label>
                                                <label className="text-sm text-text-secondary md:col-span-3">
                                                    Review note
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
                                                        <Send size={16} /> Save Modification
                                                    </button>
                                                    <button
                                                        onClick={() => setEditingTransferId('')}
                                                        className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                                                    >
                                                        Cancel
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
                                                    <CheckCircle2 size={16} /> Approve
                                                </button>
                                                <button
                                                    onClick={() => reviewTransfer(transfer._id, 'rejected', null, 'Rejected after admin review')}
                                                    disabled={busyTransferId === transfer._id}
                                                    className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 hover:bg-red-100"
                                                >
                                                    <XCircle size={16} className="mr-2 inline" /> Reject
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        setEditingTransferId(transfer._id);
                                                        setEditValues({ quantity: transfer.quantity || 1, priority: transfer.priority || 'high', reviewNotes: 'Adjusted by central admin.' });
                                                    }}
                                                    className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                                                >
                                                    Modify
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
                            <h2 className="section-title">Resource alerts</h2>
                        </div>
                        <p className="mb-4 text-sm text-text-secondary">Centralized AI and branch-generated alerts that need operational review.</p>
                        <div className="space-y-3">
                            {notifications.length ? notifications.slice(0, 6).map((item) => (
                                <div key={item._id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <p className="font-semibold text-text-primary">{item.title}</p>
                                            <p className="mt-1 text-sm text-text-secondary">{item.message}</p>
                                        </div>
                                        <span className={`risk-badge ${item.severity === 'critical' ? 'risk-emergency' : item.severity === 'warning' ? 'risk-urgent' : 'risk-routine'}`}>
                                            {item.severity}
                                        </span>
                                    </div>
                                    <p className="mt-2 text-xs text-text-light">{formatTime(item.createdAt || item.timestamp)}</p>
                                </div>
                            )) : (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                                    No live alerts are active. The dashboard will surface new branch reports, emergency escalations, and AI findings here.
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="mb-4 flex items-center gap-2">
                            <RefreshCcw size={18} className="text-primary" />
                            <h2 className="section-title">Latest branch reports</h2>
                        </div>
                        <p className="mb-4 text-sm text-text-secondary">Recent operational submissions from sub hospitals. These reports feed the AI agent&apos;s decision scores.</p>
                        <div className="space-y-3">
                            {recentReports.length ? recentReports.slice(0, 5).map((report) => (
                                <div key={report._id} className="rounded-2xl border border-slate-100 p-4">
                                    <p className="font-semibold text-text-primary">{report.hospital?.name || 'Hospital report'}</p>
                                    <p className="mt-1 text-sm text-text-secondary">
                                        Wait {report.averageWaitingTimeMinutes}m | Patients {report.dailyPatientCount} | Emergencies {report.emergencyCases}
                                    </p>
                                    <p className="mt-1 text-xs text-text-light">Shift: {report.shiftLabel || 'Daily report'}</p>
                                    <p className="mt-2 text-xs text-text-light">{formatTime(report.createdAt)}</p>
                                </div>
                            )) : (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                                    No branch report has been submitted yet. Each branch report will appear here once saved from the sub hospital portal.
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            <section className="stat-card">
                <div className="mb-4 flex items-center gap-2">
                    <Building2 size={18} className="text-primary" />
                    <h2 className="section-title">Hospital load and resource matrix</h2>
                </div>
                <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
                    <span className="risk-badge risk-emergency">Immediate reroute or emergency support</span>
                    <span className="risk-badge risk-urgent">Transfer review required</span>
                    <span className="risk-badge risk-routine">Balanced or monitored</span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1140px] text-sm">
                        <thead>
                            <tr className="border-b border-slate-100 text-left text-text-light">
                                <th className="px-2 py-3 font-semibold">Hospital</th>
                                <th className="px-2 py-3 font-semibold">Type</th>
                                <th className="px-2 py-3 font-semibold">Predicted load</th>
                                <th className="px-2 py-3 font-semibold">Wait</th>
                                <th className="px-2 py-3 font-semibold">Appointments</th>
                                <th className="px-2 py-3 font-semibold">Doctors</th>
                                <th className="px-2 py-3 font-semibold">ICU</th>
                                <th className="px-2 py-3 font-semibold">Emergencies</th>
                                <th className="px-2 py-3 font-semibold">Critical shortages</th>
                                <th className="px-2 py-3 font-semibold">Action needed</th>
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
                                    <td className="px-2 py-4 text-text-secondary">{hospital.waitingTimeMinutes} min</td>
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
                                            )) : <span className="text-xs text-green-700">Balanced</span>}
                                        </div>
                                    </td>
                                    <td className="px-2 py-4">
                                        <span className={`risk-badge ${nextActionTone(hospital)}`}>{nextActionLabel(hospital)}</span>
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
