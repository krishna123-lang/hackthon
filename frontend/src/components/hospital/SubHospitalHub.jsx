import { useEffect, useState } from 'react';
import {
    BadgeIndianRupee,
    CalendarCheck2,
    Siren,
    UserRound
} from 'lucide-react';
import api from '../../utils/api';
import { getSocket } from '../../utils/socket';
import SubHospitalDashboard from '../network/SubHospitalDashboard';

export default function SubHospitalHub() {
    const [dashboard, setDashboard] = useState(null);
    const [loading, setLoading] = useState(true);
    const [actionBusy, setActionBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [activeTab, setActiveTab] = useState('overview');

    const loadDashboard = async () => {
        setLoading(true);
        try {
            const response = await api.get('/network/my-hospital');
            setDashboard(response.data);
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
        const refresh = () => loadDashboard().catch(() => { });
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

    const handleConfirmBooking = async (bookingId) => {
        setActionBusy(true);
        setMessage('');
        try {
            await api.post(`/consultations/admin/bookings/${bookingId}/confirm`);
            setMessage('Appointment confirmed after payment verification.');
            await loadDashboard();
        } catch (error) {
            setMessage(error.response?.data?.message || 'Unable to confirm the appointment.');
        } finally {
            setActionBusy(false);
        }
    };

    const handleRejectBooking = async (bookingId) => {
        setActionBusy(true);
        setMessage('');
        try {
            await api.post(`/consultations/admin/bookings/${bookingId}/reject`, { reason: 'Rejected by hospital admin' });
            setMessage('Appointment rejected and patient notified.');
            await loadDashboard();
        } catch (error) {
            setMessage(error.response?.data?.message || 'Unable to reject the appointment.');
        } finally {
            setActionBusy(false);
        }
    };

    const appointmentsToday = dashboard?.appointments?.today || [];
    const pendingApprovals = dashboard?.appointments?.pendingApprovals || [];
    const activeEmergencies = dashboard?.activeEmergencies || [];
    const patientRoster = dashboard?.patientRoster || [];
    const hospitalName = dashboard?.hospital?.name || 'Branch Hospital';

    return (
        <div className="space-y-8">
            <section className="stat-card">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-text-light">Branch Admin Console</p>
                        <h1 className="text-3xl font-bold text-text-primary">{hospitalName}</h1>
                        <p className="mt-2 text-text-secondary">Manage appointments, daily reports, and branch resources for the network AI.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            onClick={() => setActiveTab('appointments')}
                            className="btn-primary justify-center"
                        >
                            Review appointments
                        </button>
                        <button
                            onClick={() => setActiveTab('daily')}
                            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            Daily report
                        </button>
                    </div>
                </div>
                {message && (
                    <div className="mt-4 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-primary">{message}</div>
                )}
            </section>

            <section className="flex flex-wrap gap-2">
                {[
                    { key: 'overview', label: 'Overview' },
                    { key: 'appointments', label: 'Appointments & Payments' },
                    { key: 'cases', label: 'Active Cases' },
                    { key: 'daily', label: 'Daily Report & Network Updates' }
                ].map((tab) => (
                    <button
                        key={tab.key}
                        onClick={() => setActiveTab(tab.key)}
                        className={`rounded-xl border px-4 py-2 text-xs font-semibold transition ${activeTab === tab.key
                            ? 'border-primary bg-primary text-white shadow-sm'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-200 hover:text-slate-900'}`}
                    >
                        {tab.label}
                    </button>
                ))}
            </section>

            {activeTab === 'overview' && (
                <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <div className="stat-card">
                        <BadgeIndianRupee size={18} className="text-warning" />
                        <p className="mt-3 text-3xl font-bold text-text-primary">{pendingApprovals.length}</p>
                        <p className="text-sm text-text-secondary">Payments to approve</p>
                    </div>
                    <div className="stat-card">
                        <CalendarCheck2 size={18} className="text-primary" />
                        <p className="mt-3 text-3xl font-bold text-text-primary">{appointmentsToday.length}</p>
                        <p className="text-sm text-text-secondary">Appointments today</p>
                    </div>
                    <div className="stat-card">
                        <Siren size={18} className="text-emergency" />
                        <p className="mt-3 text-3xl font-bold text-text-primary">{activeEmergencies.length}</p>
                        <p className="text-sm text-text-secondary">Active emergencies</p>
                    </div>
                    <div className="stat-card">
                        <UserRound size={18} className="text-primary" />
                        <p className="mt-3 text-3xl font-bold text-text-primary">{patientRoster.length}</p>
                        <p className="text-sm text-text-secondary">Recent patients</p>
                    </div>
                </section>
            )}

            {activeTab === 'appointments' && (
                <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                    <div className="stat-card">
                        <div className="mb-4 flex items-center gap-2">
                            <BadgeIndianRupee size={18} className="text-warning" />
                            <h2 className="section-title">Payment approvals</h2>
                        </div>
                        <p className="mb-4 text-sm text-text-secondary">Confirm payments before releasing consultation slots to patients.</p>
                        <div className="space-y-3">
                            {loading ? (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">Loading approval queue...</div>
                            ) : pendingApprovals.length ? pendingApprovals.slice(0, 6).map((booking) => (
                                <div key={booking._id} className="rounded-2xl border border-slate-100 p-4 space-y-3">
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <p className="font-semibold text-text-primary">{booking.patient?.name} - {booking.patient?.patientId || 'ID pending'}</p>
                                            <p className="text-sm text-text-secondary">{booking.doctor?.name} | {booking.consultationDate ? new Date(booking.consultationDate).toLocaleString() : 'Time pending'}</p>
                                        </div>
                                        <span className="risk-badge risk-urgent">payment completed</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <button onClick={() => handleConfirmBooking(booking._id)} disabled={actionBusy} className="btn-primary justify-center">
                                            Confirm slot
                                        </button>
                                        <button onClick={() => handleRejectBooking(booking._id)} disabled={actionBusy} className="rounded-xl bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 transition-colors">
                                            Reject
                                        </button>
                                    </div>
                                </div>
                            )) : (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                                    No pending payment approvals right now.
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="mb-4 flex items-center gap-2">
                            <CalendarCheck2 size={18} className="text-primary" />
                            <h2 className="section-title">Today&apos;s appointments</h2>
                        </div>
                        <p className="mb-4 text-sm text-text-secondary">Track the day&apos;s consultation load for your branch.</p>
                        <div className="space-y-3">
                            {loading ? (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">Loading appointments...</div>
                            ) : appointmentsToday.length ? appointmentsToday.slice(0, 6).map((booking) => (
                                <div key={booking._id} className="rounded-2xl border border-slate-100 p-4">
                                    <p className="font-semibold text-text-primary">{booking.patient?.name} - {booking.patient?.patientId || 'ID pending'}</p>
                                    <p className="text-sm text-text-secondary">{booking.doctor?.name} | {booking.consultationDate ? new Date(booking.consultationDate).toLocaleString() : 'Time pending'}</p>
                                    <p className="mt-1 text-xs text-text-light capitalize">{booking.bookingStatus?.replaceAll('_', ' ')}</p>
                                </div>
                            )) : (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                                    No appointments scheduled for today yet.
                                </div>
                            )}
                        </div>
                    </div>
                </section>
            )}

            {activeTab === 'cases' && (
                <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                    <div className="stat-card">
                        <div className="mb-4 flex items-center gap-2">
                            <Siren size={18} className="text-emergency" />
                            <h2 className="section-title">Active cases</h2>
                        </div>
                        <p className="mb-4 text-sm text-text-secondary">Live emergency cases assigned to this hospital.</p>
                        <div className="space-y-3">
                            {loading ? (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">Loading emergencies...</div>
                            ) : activeEmergencies.length ? activeEmergencies.slice(0, 6).map((item) => (
                                <div key={item._id} className="rounded-2xl border border-slate-100 p-4">
                                    <p className="font-semibold text-text-primary">{item.patientName || 'Patient'} - {item.diagnosis?.prediction || 'Emergency'}</p>
                                    <p className="text-sm text-text-secondary">{item.assignedDoctorName || 'Doctor assignment pending'} | {item.ambulanceStatus || 'pending'}</p>
                                </div>
                            )) : (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                                    No active emergency cases for this branch right now.
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="mb-4 flex items-center gap-2">
                            <UserRound size={18} className="text-primary" />
                            <h2 className="section-title">Patient roster</h2>
                        </div>
                        <p className="mb-4 text-sm text-text-secondary">Recent patients visiting this hospital with their permanent IDs.</p>
                        <div className="space-y-3">
                            {loading ? (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">Loading patient roster...</div>
                            ) : patientRoster.length ? patientRoster.slice(0, 6).map((patient) => (
                                <div key={patient._id} className="rounded-2xl border border-slate-100 p-4">
                                    <p className="font-semibold text-text-primary">{patient.name} - {patient.patientId || 'ID pending'}</p>
                                    <p className="text-sm text-text-secondary">Last visit: {patient.lastVisit ? new Date(patient.lastVisit).toLocaleString() : 'N/A'}</p>
                                    <p className="text-xs text-text-light">Last doctor: {patient.lastDoctor || 'N/A'}</p>
                                </div>
                            )) : (
                                <div className="rounded-2xl bg-slate-50 p-5 text-sm text-text-secondary">
                                    Patient roster will appear after consultations are booked.
                                </div>
                            )}
                        </div>
                    </div>
                </section>
            )}

            {activeTab === 'daily' && (
                <SubHospitalDashboard />
            )}
        </div>
    );
}
