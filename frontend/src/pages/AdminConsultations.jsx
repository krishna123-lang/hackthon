import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminConsultationPanel from '../components/consultations/AdminConsultationPanel';
import { useAuth } from '../context/AuthContext';
import { useAccessibility } from '../components/AccessibilityProvider';

export default function AdminConsultations() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const { t } = useAccessibility();

    useEffect(() => {
        if (user?.role === 'admin' && user?.adminType !== 'hospital_admin') {
            navigate('/admin');
        }
    }, [user, navigate]);

    if (user?.role === 'admin' && user?.adminType !== 'hospital_admin') {
        return (
            <div className="stat-card text-text-secondary">
                {t('consultationsBranchOnly')}
            </div>
        );
    }

    return <AdminConsultationPanel />;
}
