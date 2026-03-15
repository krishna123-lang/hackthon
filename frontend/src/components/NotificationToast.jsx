import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    AlertTriangle,
    ArrowRightLeft,
    Bell,
    Building2,
    CheckCircle2,
    RefreshCcw,
    Stethoscope,
    X
} from 'lucide-react';
import { getSocket } from '../utils/socket';
import { useAccessibility } from './AccessibilityProvider';

function createToastPayload(data, t, source = 'sms') {
    if (source === 'network') {
        return {
            id: Date.now() + Math.random(),
            title: data.title || t('networkAlertTitle'),
            message: data.message,
            type: data.type || 'system',
            timestamp: data.timestamp || data.createdAt || new Date().toISOString(),
            severity: data.severity || 'info'
        };
    }

    return {
        id: Date.now() + Math.random(),
        title: data.title || t('medaiAlertTitle'),
        message: data.message,
        type: data.type || 'system',
        timestamp: data.timestamp || new Date().toISOString(),
        to: data.to
    };
}

export default function NotificationToast() {
    const [notifications, setNotifications] = useState([]);
    const { t } = useAccessibility();

    useEffect(() => {
        const socket = getSocket();

        const pushNotification = (data, source = 'sms') => {
            const toast = createToastPayload(data, t, source);
            setNotifications((current) => [...current, toast]);

            if ('Notification' in window && Notification.permission === 'default') {
                Notification.requestPermission();
            }

            if ('Notification' in window && Notification.permission === 'granted') {
                try {
                    new Notification(toast.title, {
                        body: toast.message,
                        icon: '/favicon.ico',
                        tag: `toast-${toast.id}`,
                        requireInteraction: source === 'network' && toast.severity === 'critical'
                    });
                } catch {
                    // Ignore browser notification errors.
                }
            }

            setTimeout(() => {
                setNotifications((current) => current.filter((item) => item.id !== toast.id));
            }, 9000);
        };

        socket.on('sms:notification', (data) => pushNotification(data, 'sms'));
        socket.on('network:notification', (data) => pushNotification(data, 'network'));
        socket.on('network:agent-run', (data) => pushNotification({
            title: t('aiMonitoringCompleted'),
            message: data.summary,
            type: 'system',
            severity: data.status === 'completed' ? 'info' : 'warning',
            timestamp: data.timestamp
        }, 'network'));

        return () => {
            socket.off('sms:notification');
            socket.off('network:notification');
            socket.off('network:agent-run');
        };
    }, [t]);

    const dismiss = (id) => {
        setNotifications((current) => current.filter((item) => item.id !== id));
    };

    const getIcon = (type) => {
        switch (type) {
            case 'emergency':
            case 'resource_alert':
            case 'emergency_coordination':
                return <AlertTriangle size={20} className="text-white" />;
            case 'transfer_request':
            case 'transfer_update':
                return <ArrowRightLeft size={20} className="text-white" />;
            case 'hospital':
            case 'daily_report':
                return <Building2 size={20} className="text-white" />;
            case 'doctor':
                return <Stethoscope size={20} className="text-white" />;
            case 'system':
                return <RefreshCcw size={20} className="text-white" />;
            default:
                return <Bell size={20} className="text-white" />;
        }
    };

    const getBg = (type, severity) => {
        if (severity === 'critical' || type === 'emergency' || type === 'emergency_coordination') {
            return 'linear-gradient(135deg, #B91C1C, #EF4444)';
        }
        if (type === 'transfer_request' || type === 'transfer_update') {
            return 'linear-gradient(135deg, #1D4ED8, #3B82F6)';
        }
        if (type === 'daily_report' || type === 'hospital') {
            return 'linear-gradient(135deg, #0F766E, #14B8A6)';
        }
        return 'linear-gradient(135deg, #334155, #64748B)';
    };

    return (
        <div className="fixed top-4 right-4 z-[9999] flex max-w-sm flex-col gap-3">
            <AnimatePresence>
                {notifications.map((notif) => (
                    <motion.div
                        key={notif.id}
                        initial={{ opacity: 0, x: 240, scale: 0.92 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={{ opacity: 0, x: 240, scale: 0.92 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
                        className="overflow-hidden rounded-2xl shadow-2xl"
                        style={{ background: getBg(notif.type, notif.severity), minWidth: '320px' }}
                    >
                        <div className="p-4">
                            <div className="flex items-start gap-3">
                                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20">
                                    {getIcon(notif.type)}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-3">
                                        <h4 className="text-sm font-bold text-white">{notif.title}</h4>
                                        <button onClick={() => dismiss(notif.id)} className="p-1 text-white/70 transition-colors hover:text-white">
                                            <X size={14} />
                                        </button>
                                    </div>
                                    <p className="mt-1 text-xs leading-relaxed text-white/90">{notif.message}</p>
                                    <div className="mt-2 flex items-center justify-between gap-3 text-[10px] text-white/60">
                                        <span>{notif.to ? `${t('toLabel')}: ${notif.to}` : notif.type.replaceAll('_', ' ')}</span>
                                        <span>{new Date(notif.timestamp).toLocaleTimeString()}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <motion.div
                            initial={{ width: '100%' }}
                            animate={{ width: '0%' }}
                            transition={{ duration: 9, ease: 'linear' }}
                            className="h-1 bg-white/30"
                        />
                    </motion.div>
                ))}
            </AnimatePresence>
        </div>
    );
}
