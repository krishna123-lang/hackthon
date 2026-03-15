import { useAuth } from '../context/AuthContext';
import NetworkAdminDashboard from '../components/admin/NetworkAdminDashboard';
import BranchHospitalDashboard from '../components/hospital/BranchHospitalDashboard';

export default function HospitalDashboard() {
    const { user } = useAuth();

    if (user?.adminType === 'hospital_admin') {
        return <BranchHospitalDashboard />;
    }

    return <NetworkAdminDashboard />;
}
