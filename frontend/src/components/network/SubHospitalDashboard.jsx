import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
    Activity,
    Bell,
    BedDouble,
    Building2,
    CalendarClock,
    ClipboardList,
    Plus,
    Save,
    Stethoscope,
    Syringe
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../utils/api';
import { getSocket } from '../../utils/socket';

function createFormState(data) {
    const hospital = data?.hospital;
    return {
        shiftLabel: 'Daily Report',
        totalDoctors: hospital?.operationalMetrics?.reportedTotalDoctors || hospital?.doctors?.totalDoctors || 0,
        availableDoctors: hospital?.operationalMetrics?.reportedAvailableDoctors || hospital?.doctors?.availableDoctors || 0,
        icuTotal: hospital?.beds?.icu?.total || 0,
        icuAvailable: hospital?.beds?.icu?.available || 0,
        emergencyTotal: hospital?.beds?.emergency?.total || 0,
        emergencyAvailable: hospital?.beds?.emergency?.available || 0,
        generalTotal: hospital?.beds?.general?.total || 0,
        generalAvailable: hospital?.beds?.general?.available || 0,
        dailyPatientCount: hospital?.dailyPatientCount || 0,
        averageWaitingTimeMinutes: hospital?.waitingTimeMinutes || 0,
        appointmentsToday: hospital?.appointmentsToday || hospital?.operationalMetrics?.appointmentsToday || 0,
        pendingPayments: hospital?.pendingPayments || 0,
        emergencyCases: hospital?.emergencyCases || 0,
        scheduledOperations: hospital?.scheduledOperations || 0,
        pendingOperations: hospital?.pendingOperations || 0,
        notes: '',
        specialistAvailability: hospital?.specialists?.length ? hospital.specialists.map((item) => ({
            specialization: item.specialization,
            total: item.total,
            available: item.available,
            onCall: item.onCall
        })) : [{ specialization: 'General Medicine', total: 0, available: 0, onCall: 0 }],
        equipmentAvailability: hospital?.equipment?.length ? hospital.equipment.map((item) => ({
            name: item.name,
            category: item.category,
            total: item.total,
            available: item.available,
            status: item.status
        })) : [{ name: 'Emergency Monitor', category: 'general', total: 0, available: 0, status: 'operational' }]
    };
}

export default function SubHospitalDashboard() {
    const [dashboard, setDashboard] = useState(null);
    const [form, setForm] = useState(createFormState());
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');

    const loadDashboard = async () => {
        setLoading(true);
        try {
            const response = await api.get('/network/my-hospital');
            setDashboard(response.data);
            setForm(createFormState(response.data));
        } catch (error) {
            setMessage(error.response?.data?.message || 'Unable to load the branch dashboard.');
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
        return () => {
            socket.off('network:dashboard-updated', refresh);
            socket.off('network:transfer-request', refresh);
            socket.off('network:transfer-updated', refresh);
            socket.off('network:notification', refresh);
        };
    }, []);

    const updateSpecialist = (index, field, value) => {
        setForm((current) => ({
            ...current,
            specialistAvailability: current.specialistAvailability.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: field === 'specialization' ? value : Number(value) || 0 } : item)
        }));
    };

    const updateEquipment = (index, field, value) => {
        setForm((current) => ({
            ...current,
            equipmentAvailability: current.equipmentAvailability.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: ['name', 'category', 'status'].includes(field) ? value : Number(value) || 0 } : item)
        }));
    };

    const saveOperations = async (event) => {
        event.preventDefault();
        if (!dashboard?.hospital?._id) return;
        setSaving(true);
        setMessage('');
        try {
            await api.put(`/network/hospitals/${dashboard.hospital._id}/operations`, {
                shiftLabel: form.shiftLabel,
                doctorAvailability: {
                    totalDoctors: form.totalDoctors,
                    availableDoctors: form.availableDoctors
                },
                bedAvailability: {
                    icuTotal: form.icuTotal,
                    icuAvailable: form.icuAvailable,
                    emergencyTotal: form.emergencyTotal,
                    emergencyAvailable: form.emergencyAvailable,
                    generalTotal: form.generalTotal,
                    generalAvailable: form.generalAvailable
                },
                dailyPatientCount: form.dailyPatientCount,
                averageWaitingTimeMinutes: form.averageWaitingTimeMinutes,
                appointmentsToday: form.appointmentsToday,
                pendingPayments: form.pendingPayments,
                emergencyCases: form.emergencyCases,
                scheduledOperations: form.scheduledOperations,
                pendingOperations: form.pendingOperations,
                specialistAvailability: form.specialistAvailability,
                equipmentAvailability: form.equipmentAvailability,
                notes: form.notes
            });
            setMessage('Operational report saved and synced to the network AI agent.');
            await loadDashboard();
        } catch (error) {
            setMessage(error.response?.data?.message || 'Unable to save the branch update.');
        } finally {
            setSaving(false);
        }
    };

    if (loading && !dashboard) {
        return <div className="stat-card text-text-secondary">Loading sub hospital operations portal...</div>;
    }

    const hospital = dashboard?.hospital;
    const transfers = dashboard?.transferRequests || [];
    const notifications = dashboard?.notifications || [];
    const reports = dashboard?.recentReports || [];
    const operations = dashboard?.operations || {};
    const updateChecklist = [
        'Update doctor, bed, ICU, and equipment availability',
        'Review appointment requests and payment confirmations',
        'Submit the daily branch report for the AI monitoring agent'
    ];

    return (
        <div className="space-y-6 page-transition">
            <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="stat-card overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(15,118,110,0.16),_transparent_40%),radial-gradient(circle_at_bottom_left,_rgba(245,158,11,0.12),_transparent_32%)]" />
                <div className="relative flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-primary">
                            <Building2 size={14} /> Sub Hospital Operations Portal
                        </p>
                        <h1 className="text-3xl font-bold text-text-primary">{hospital?.name}</h1>
                        <p className="mt-2 max-w-3xl text-text-secondary">
                            Update branch resource data, review AI transfer activity, and keep the network agent synchronized with local conditions.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <Link to="/admin/consultations" className="btn-primary justify-center">
                            <CalendarClock size={16} /> Appointments and Payments
                        </Link>
                        <a href="#daily-operations" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            Jump to Daily Report
                        </a>
                    </div>
                </div>
                {message && <div className="relative mt-4 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-primary">{message}</div>}
                <div className="relative mt-5 grid grid-cols-1 gap-3 xl:grid-cols-2">
                    <div className="soft-card bg-white/80">
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-text-light">Daily branch workflow</p>
                        <div className="mt-3 space-y-3">
                            {updateChecklist.map((item, index) => (
                                <div key={item} className="flex items-start gap-3">
                                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-primary">{index + 1}</span>
                                    <p className="text-sm text-text-secondary">{item}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="soft-card bg-white/80">
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-text-light">Today's branch command view</p>
                        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                            <div>
                                <p className="text-2xl font-bold text-text-primary">{operations.appointmentsToday || 0}</p>
                                <p className="text-text-secondary">Appointments today</p>
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-text-primary">{operations.pendingPayments || 0}</p>
                                <p className="text-text-secondary">Pending payments</p>
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-text-primary">{operations.activeEmergencies || 0}</p>
                                <p className="text-text-secondary">Active emergencies</p>
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-text-primary">{operations.pendingOperations || 0}</p>
                                <p className="text-text-secondary">Pending operations</p>
                            </div>
                        </div>
                    </div>
                </div>
            </motion.section>

            <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div className="stat-card">
                    <Activity size={20} className="text-primary" />
                    <p className="mt-3 text-3xl font-bold text-text-primary">{hospital?.predictedLoadScore || 0}</p>
                    <p className="text-sm text-text-secondary">Predicted load score</p>
                </div>
                <div className="stat-card">
                    <BedDouble size={20} className="text-emergency" />
                    <p className="mt-3 text-3xl font-bold text-text-primary">{hospital?.beds?.icu?.available || 0}</p>
                    <p className="text-sm text-text-secondary">ICU beds available</p>
                </div>
                <div className="stat-card">
                    <Stethoscope size={20} className="text-success" />
                    <p className="mt-3 text-3xl font-bold text-text-primary">{hospital?.doctors?.availableDoctors || 0}</p>
                    <p className="text-sm text-text-secondary">Doctors available now</p>
                </div>
                <div className="stat-card">
                    <Bell size={20} className="text-warning" />
                    <p className="mt-3 text-3xl font-bold text-text-primary">{transfers.length}</p>
                    <p className="text-sm text-text-secondary">Transfers involving this hospital</p>
                </div>
            </section>

            <section className="grid grid-cols-1 gap-6 xl:grid-cols-[1.5fr_1fr]">
                <form id="daily-operations" onSubmit={saveOperations} className="stat-card space-y-6">
                    <div>
                        <h2 className="section-title">Daily resource update</h2>
                        <p className="section-subtitle mt-1">This report feeds the AI monitoring agent and central admin dashboard.</p>
                    </div>

                    <div>
                        <h3 className="font-semibold text-text-primary">Capacity and bed status</h3>
                        <p className="mt-1 text-sm text-text-secondary">These values drive doctor, bed, and emergency transfer recommendations from the central AI agent.</p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        <label className="text-sm text-text-secondary">
                            Shift label
                            <input className="input-field mt-1" value={form.shiftLabel} onChange={(event) => setForm((current) => ({ ...current, shiftLabel: event.target.value }))} />
                        </label>
                        <label className="text-sm text-text-secondary">
                            Total doctors
                            <input type="number" className="input-field mt-1" value={form.totalDoctors} onChange={(event) => setForm((current) => ({ ...current, totalDoctors: Number(event.target.value) || 0 }))} />
                        </label>
                        <label className="text-sm text-text-secondary">
                            Doctors available
                            <input type="number" className="input-field mt-1" value={form.availableDoctors} onChange={(event) => setForm((current) => ({ ...current, availableDoctors: Number(event.target.value) || 0 }))} />
                        </label>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        <label className="text-sm text-text-secondary">
                            ICU total
                            <input type="number" className="input-field mt-1" value={form.icuTotal} onChange={(event) => setForm((current) => ({ ...current, icuTotal: Number(event.target.value) || 0 }))} />
                        </label>
                        <label className="text-sm text-text-secondary">
                            ICU available
                            <input type="number" className="input-field mt-1" value={form.icuAvailable} onChange={(event) => setForm((current) => ({ ...current, icuAvailable: Number(event.target.value) || 0 }))} />
                        </label>
                        <label className="text-sm text-text-secondary">
                            Wait time (minutes)
                            <input type="number" className="input-field mt-1" value={form.averageWaitingTimeMinutes} onChange={(event) => setForm((current) => ({ ...current, averageWaitingTimeMinutes: Number(event.target.value) || 0 }))} />
                        </label>
                        <label className="text-sm text-text-secondary">
                            Emergency beds total
                            <input type="number" className="input-field mt-1" value={form.emergencyTotal} onChange={(event) => setForm((current) => ({ ...current, emergencyTotal: Number(event.target.value) || 0 }))} />
                        </label>
                        <label className="text-sm text-text-secondary">
                            Emergency beds available
                            <input type="number" className="input-field mt-1" value={form.emergencyAvailable} onChange={(event) => setForm((current) => ({ ...current, emergencyAvailable: Number(event.target.value) || 0 }))} />
                        </label>
                        <label className="text-sm text-text-secondary">
                            General beds available
                            <input type="number" className="input-field mt-1" value={form.generalAvailable} onChange={(event) => setForm((current) => ({ ...current, generalAvailable: Number(event.target.value) || 0 }))} />
                        </label>
                    </div>

                    <div>
                        <h3 className="font-semibold text-text-primary">Patient flow and operations</h3>
                        <p className="mt-1 text-sm text-text-secondary">Use this section to report daily patient load, wait time, appointment pressure, and operation backlog.</p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                        <label className="text-sm text-text-secondary">
                            Patients today
                            <input type="number" className="input-field mt-1" value={form.dailyPatientCount} onChange={(event) => setForm((current) => ({ ...current, dailyPatientCount: Number(event.target.value) || 0 }))} />
                        </label>
                        <label className="text-sm text-text-secondary">
                            Appointments today
                            <input type="number" className="input-field mt-1" value={form.appointmentsToday} onChange={(event) => setForm((current) => ({ ...current, appointmentsToday: Number(event.target.value) || 0 }))} />
                        </label>
                        <label className="text-sm text-text-secondary">
                            Pending payments
                            <input type="number" className="input-field mt-1" value={form.pendingPayments} onChange={(event) => setForm((current) => ({ ...current, pendingPayments: Number(event.target.value) || 0 }))} />
                        </label>
                        <label className="text-sm text-text-secondary">
                            Emergency cases
                            <input type="number" className="input-field mt-1" value={form.emergencyCases} onChange={(event) => setForm((current) => ({ ...current, emergencyCases: Number(event.target.value) || 0 }))} />
                        </label>
                        <label className="text-sm text-text-secondary">
                            Scheduled operations
                            <input type="number" className="input-field mt-1" value={form.scheduledOperations} onChange={(event) => setForm((current) => ({ ...current, scheduledOperations: Number(event.target.value) || 0 }))} />
                        </label>
                        <label className="text-sm text-text-secondary">
                            Pending operations
                            <input type="number" className="input-field mt-1" value={form.pendingOperations} onChange={(event) => setForm((current) => ({ ...current, pendingOperations: Number(event.target.value) || 0 }))} />
                        </label>
                        <label className="text-sm text-text-secondary md:col-span-2">
                            General beds total
                            <input type="number" className="input-field mt-1" value={form.generalTotal} onChange={(event) => setForm((current) => ({ ...current, generalTotal: Number(event.target.value) || 0 }))} />
                        </label>
                    </div>

                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="font-semibold text-text-primary">Specialist availability</h3>
                                <p className="text-sm text-text-secondary">Update branch-level specialist coverage for the agent.</p>
                            </div>
                            <button type="button" onClick={() => setForm((current) => ({ ...current, specialistAvailability: [...current.specialistAvailability, { specialization: '', total: 0, available: 0, onCall: 0 }] }))} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                                <Plus size={14} className="mr-2 inline" /> Add specialist
                            </button>
                        </div>
                        <div className="space-y-3">
                            {form.specialistAvailability.map((item, index) => (
                                <div key={`${item.specialization}-${index}`} className="grid grid-cols-1 gap-3 rounded-2xl bg-slate-50 p-4 md:grid-cols-4">
                                    <input className="input-field" placeholder="Specialization" value={item.specialization} onChange={(event) => updateSpecialist(index, 'specialization', event.target.value)} />
                                    <input type="number" className="input-field" placeholder="Total" value={item.total} onChange={(event) => updateSpecialist(index, 'total', event.target.value)} />
                                    <input type="number" className="input-field" placeholder="Available" value={item.available} onChange={(event) => updateSpecialist(index, 'available', event.target.value)} />
                                    <input type="number" className="input-field" placeholder="On call" value={item.onCall} onChange={(event) => updateSpecialist(index, 'onCall', event.target.value)} />
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="font-semibold text-text-primary">Equipment availability</h3>
                                <p className="text-sm text-text-secondary">Track equipment readiness for network transfers and emergency planning.</p>
                            </div>
                            <button type="button" onClick={() => setForm((current) => ({ ...current, equipmentAvailability: [...current.equipmentAvailability, { name: '', category: 'general', total: 0, available: 0, status: 'operational' }] }))} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                                <Plus size={14} className="mr-2 inline" /> Add equipment
                            </button>
                        </div>
                        <div className="space-y-3">
                            {form.equipmentAvailability.map((item, index) => (
                                <div key={`${item.name}-${index}`} className="grid grid-cols-1 gap-3 rounded-2xl bg-slate-50 p-4 md:grid-cols-5">
                                    <input className="input-field" placeholder="Equipment" value={item.name} onChange={(event) => updateEquipment(index, 'name', event.target.value)} />
                                    <input className="input-field" placeholder="Category" value={item.category} onChange={(event) => updateEquipment(index, 'category', event.target.value)} />
                                    <input type="number" className="input-field" placeholder="Total" value={item.total} onChange={(event) => updateEquipment(index, 'total', event.target.value)} />
                                    <input type="number" className="input-field" placeholder="Available" value={item.available} onChange={(event) => updateEquipment(index, 'available', event.target.value)} />
                                    <select className="input-field" value={item.status} onChange={(event) => updateEquipment(index, 'status', event.target.value)}>
                                        <option value="operational">Operational</option>
                                        <option value="limited">Limited</option>
                                        <option value="maintenance">Maintenance</option>
                                    </select>
                                </div>
                            ))}
                        </div>
                    </div>

                    <label className="text-sm text-text-secondary">
                        Notes for central admin
                        <textarea className="input-field mt-1 min-h-28" value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} />
                    </label>

                    <p className="text-sm text-text-secondary">Submitting this report updates the branch dashboard, the network dashboard, and the AI monitoring cycle inputs.</p>

                    <button type="submit" disabled={saving} className="btn-primary justify-center disabled:opacity-70">
                        <Save size={16} /> {saving ? 'Saving report...' : 'Save branch report'}
                    </button>
                </form>

                <div className="space-y-6">
                    <div className="stat-card">
                        <div className="mb-4 flex items-center gap-2">
                            <ClipboardList size={18} className="text-primary" />
                            <h2 className="section-title">AI transfer activity</h2>
                        </div>
                        <p className="mb-4 text-sm text-text-secondary">Track whether this branch is sending support, receiving support, or waiting on main-admin approval.</p>
                        <div className="space-y-3">
                            {transfers.length ? transfers.slice(0, 6).map((transfer) => (
                                <div key={transfer._id} className="rounded-2xl border border-slate-100 p-4">
                                    <div className="flex items-center justify-between gap-3">
                                        <p className="font-semibold text-text-primary">{transfer.requestType.replaceAll('_', ' ')}</p>
                                        <span className={`risk-badge ${transfer.status === 'pending_admin_review' ? 'risk-urgent' : transfer.status === 'approved' || transfer.status === 'modified' ? 'risk-routine' : 'risk-emergency'}`}>
                                            {transfer.status.replaceAll('_', ' ')}
                                        </span>
                                    </div>
                                    <p className="mt-2 text-sm text-text-secondary">
                                        {transfer.fromHospitalName} {' -> '} {transfer.toHospitalName}
                                    </p>
                                    <p className="mt-1 text-sm text-text-secondary">{transfer.resourceName || transfer.resourceType}</p>
                                </div>
                            )) : (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                                    No transfer activity is currently linked to this hospital. AI-created transfer requests will appear here when branch conditions change.
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="mb-4 flex items-center gap-2">
                            <Syringe size={18} className="text-primary" />
                            <h2 className="section-title">Recent branch reports</h2>
                        </div>
                        <p className="mb-4 text-sm text-text-secondary">Review the latest saved reports from this branch and confirm what was sent to the central dashboard.</p>
                        <div className="space-y-3">
                            {reports.length ? reports.slice(0, 5).map((report) => (
                                <div key={report._id} className="rounded-2xl border border-slate-100 p-4">
                                    <p className="font-semibold text-text-primary">{report.shiftLabel}</p>
                                    <p className="mt-1 text-sm text-text-secondary">Wait {report.averageWaitingTimeMinutes}m | Emergencies {report.emergencyCases}</p>
                                    <p className="mt-2 text-xs text-text-light">{new Date(report.createdAt).toLocaleString()}</p>
                                </div>
                            )) : (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                                    This branch has not submitted a saved report yet. Use the daily report form to generate the first entry.
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="mb-4 flex items-center gap-2">
                            <Bell size={18} className="text-warning" />
                            <h2 className="section-title">Network notifications</h2>
                        </div>
                        <p className="mb-4 text-sm text-text-secondary">Incoming updates from the main admin, the AI agent, and connected hospitals.</p>
                        <div className="space-y-3">
                            {notifications.length ? notifications.slice(0, 5).map((item) => (
                                <div key={item._id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                                    <p className="font-semibold text-text-primary">{item.title}</p>
                                    <p className="mt-1 text-sm text-text-secondary">{item.message}</p>
                                    <p className="mt-2 text-xs text-text-light">{new Date(item.createdAt || item.timestamp).toLocaleString()}</p>
                                </div>
                            )) : (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                                    No new network notifications are waiting for this branch right now.
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
}


