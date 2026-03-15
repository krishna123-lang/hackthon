const Hospital = require('../models/Hospital');
const Doctor = require('../models/Doctor');
const Emergency = require('../models/Emergency');
const ConsultationBooking = require('../models/ConsultationBooking');
const TransferRequest = require('../models/TransferRequest');
const NetworkNotification = require('../models/NetworkNotification');
const AgentRun = require('../models/AgentRun');
const HospitalOperationalUpdate = require('../models/HospitalOperationalUpdate');

function clamp(value, min = 0, max = 1) {
    return Math.min(Math.max(value, min), max);
}

function safeNumber(value, fallback = 0) {
    return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

function getStartOfToday() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return start;
}

function getCurrentHospitalId(doctor) {
    const assignment = doctor?.temporaryAssignment;
    if (
        doctor?.networkStatus === 'temporarily_assigned' &&
        assignment?.hospital &&
        (!assignment.assignedUntil || new Date(assignment.assignedUntil) > new Date())
    ) {
        return String(assignment.hospital);
    }

    return doctor?.hospital ? String(doctor.hospital) : null;
}

function getCurrentHospitalName(doctor) {
    const assignment = doctor?.temporaryAssignment;
    if (
        doctor?.networkStatus === 'temporarily_assigned' &&
        assignment?.hospitalName &&
        (!assignment.assignedUntil || new Date(assignment.assignedUntil) > new Date())
    ) {
        return assignment.hospitalName;
    }

    return doctor?.hospitalName || doctor?.baseHospitalName || '';
}

function buildSpecialistAvailability(hospital, doctors) {
    const reportMap = new Map();
    (hospital.operationalMetrics?.specialistAvailability || []).forEach((item) => {
        if (!item?.specialization) return;
        reportMap.set(item.specialization.toLowerCase(), {
            specialization: item.specialization,
            total: safeNumber(item.total),
            available: safeNumber(item.available),
            onCall: safeNumber(item.onCall)
        });
    });

    doctors.forEach((doctor) => {
        const key = String(doctor.specialization || 'General').toLowerCase();
        const existing = reportMap.get(key) || {
            specialization: doctor.specialization || 'General',
            total: 0,
            available: 0,
            onCall: 0
        };
        existing.total += 1;
        if (doctor.available !== false && safeNumber(doctor.currentPatients) < safeNumber(doctor.maxPatients, 5)) {
            existing.available += 1;
        }
        if (doctor.onCall !== false) {
            existing.onCall += 1;
        }
        reportMap.set(key, existing);
    });

    return Array.from(reportMap.values()).sort((a, b) => a.specialization.localeCompare(b.specialization));
}

function summarizeEquipment(inventory = []) {
    return inventory.map((item) => ({
        name: item.name,
        category: item.category || 'general',
        total: safeNumber(item.total),
        available: safeNumber(item.available),
        status: item.status || 'operational'
    }));
}

function detectCriticalShortages({ hospital, specialists, equipment, doctorSummary, consultationSummary, activeEmergencyCount }) {
    const shortages = [];
    const icuRatio = hospital.icuBedsTotal ? hospital.icuBedsAvailable / hospital.icuBedsTotal : 0;
    const emergencyRatio = hospital.emergencyBedsTotal ? hospital.emergencyBedsAvailable / hospital.emergencyBedsTotal : 0;
    const waitMinutes = safeNumber(hospital.operationalMetrics?.averageWaitingTimeMinutes);

    if (hospital.icuBedsAvailable <= 1 || icuRatio <= 0.12) {
        shortages.push('ICU bed pressure');
    }
    if (hospital.emergencyBedsAvailable <= 2 || emergencyRatio <= 0.15) {
        shortages.push('Emergency bed pressure');
    }
    if (doctorSummary.availableDoctors <= 1 || doctorSummary.utilization >= 0.85) {
        shortages.push('Doctor capacity strain');
    }
    if (waitMinutes >= 60) {
        shortages.push('Waiting time escalation');
    }
    if (activeEmergencyCount >= 4) {
        shortages.push('Emergency spike');
    }
    if (safeNumber(consultationSummary.pendingPayments) >= 8) {
        shortages.push('Appointment payment backlog');
    }
    if (safeNumber(hospital.operationalMetrics?.scheduledOperations) >= 8) {
        shortages.push('Operation theatre congestion');
    }

    specialists.forEach((item) => {
        if (item.available <= 0 && item.total > 0) {
            shortages.push(`${item.specialization} unavailable`);
        }
    });

    equipment.forEach((item) => {
        const isCritical = /ventilator|ecg|defibrillator|ct|mri|dialysis|x-ray|oxygen/i.test(item.name);
        if (isCritical && item.available <= 0) {
            shortages.push(`${item.name} unavailable`);
        }
    });

    return [...new Set(shortages)];
}

function detectSurplusResources({ hospital, specialists, equipment, doctorSummary }) {
    const surplus = [];
    const icuRatio = hospital.icuBedsTotal ? hospital.icuBedsAvailable / hospital.icuBedsTotal : 0;
    const emergencyRatio = hospital.emergencyBedsTotal ? hospital.emergencyBedsAvailable / hospital.emergencyBedsTotal : 0;

    if (icuRatio >= 0.35 && hospital.icuBedsAvailable >= 3) {
        surplus.push('ICU beds available');
    }
    if (emergencyRatio >= 0.35 && hospital.emergencyBedsAvailable >= 4) {
        surplus.push('Emergency beds available');
    }
    if (doctorSummary.availableDoctors >= 2 && doctorSummary.utilization <= 0.55) {
        surplus.push('Doctor availability surplus');
    }

    specialists.forEach((item) => {
        if (item.available >= 1) {
            surplus.push(`${item.specialization} coverage available`);
        }
    });

    equipment.forEach((item) => {
        if (item.available >= 1) {
            surplus.push(`${item.name} available`);
        }
    });

    return [...new Set(surplus)];
}

function buildDoctorSummary(doctors = [], hospital = {}) {
    const reportedTotalDoctors = safeNumber(hospital.operationalMetrics?.reportedTotalDoctors);
    const reportedAvailableDoctors = safeNumber(hospital.operationalMetrics?.reportedAvailableDoctors);
    const actualTotalDoctors = doctors.length;
    const actualAvailableDoctors = doctors.filter((doctor) => {
        return doctor.available !== false && safeNumber(doctor.currentPatients) < safeNumber(doctor.maxPatients, 5);
    }).length;
    const totalDoctors = Math.max(actualTotalDoctors, reportedTotalDoctors);
    const availableDoctors = Math.max(actualAvailableDoctors, reportedAvailableDoctors);
    const totalCapacity = doctors.reduce((sum, doctor) => sum + Math.max(safeNumber(doctor.maxPatients, 5), 1), 0)
        || Math.max(totalDoctors * 5, 1);
    const occupiedCapacity = doctors.reduce((sum, doctor) => sum + safeNumber(doctor.currentPatients), 0)
        || Math.max(totalDoctors - availableDoctors, 0);

    return {
        totalDoctors,
        availableDoctors,
        occupiedCapacity,
        totalCapacity,
        utilization: totalCapacity ? clamp(occupiedCapacity / totalCapacity) : 0
    };
}

function buildHospitalState({ hospital, doctors, emergencies, consultationSummary, transferSummary }) {
    const doctorSummary = buildDoctorSummary(doctors, hospital);
    const specialists = buildSpecialistAvailability(hospital, doctors);
    const equipment = summarizeEquipment(hospital.equipmentInventory);
    const activeEmergencyCount = emergencies.length;
    const waitingMinutes = safeNumber(hospital.operationalMetrics?.averageWaitingTimeMinutes);
    const emergencyCases = Math.max(activeEmergencyCount, safeNumber(hospital.operationalMetrics?.emergencyCases));
    const operationLoad = safeNumber(hospital.operationalMetrics?.scheduledOperations) + safeNumber(hospital.operationalMetrics?.pendingOperations) * 0.5;
    const appointmentLoad = Math.max(
        safeNumber(consultationSummary.totalBookings),
        safeNumber(hospital.operationalMetrics?.appointmentsToday)
    );
    const pendingPayments = Math.max(
        safeNumber(consultationSummary.pendingPayments),
        safeNumber(hospital.operationalMetrics?.pendingPayments)
    );

    const icuOccupancy = hospital.icuBedsTotal ? 1 - (safeNumber(hospital.icuBedsAvailable) / Math.max(safeNumber(hospital.icuBedsTotal), 1)) : 0;
    const emergencyOccupancy = hospital.emergencyBedsTotal ? 1 - (safeNumber(hospital.emergencyBedsAvailable) / Math.max(safeNumber(hospital.emergencyBedsTotal), 1)) : 0;
    const generalOccupancy = hospital.generalBedsTotal ? 1 - (safeNumber(hospital.generalBedsAvailable) / Math.max(safeNumber(hospital.generalBedsTotal), 1)) : 0;

    const bedPressure = clamp((icuOccupancy * 0.45) + (emergencyOccupancy * 0.35) + (generalOccupancy * 0.2));
    const currentLoadScore = Math.round((
        (bedPressure * 0.24) +
        (doctorSummary.utilization * 0.24) +
        (clamp(waitingMinutes / 90) * 0.16) +
        (clamp(emergencyCases / 10) * 0.16) +
        (clamp(appointmentLoad / 35) * 0.1) +
        (clamp(operationLoad / 10) * 0.1)
    ) * 100);
    const predictedLoadScore = Math.min(100, Math.round(
        currentLoadScore +
        (pendingPayments * 0.7) +
        (safeNumber(hospital.operationalMetrics?.pendingOperations) * 1.8) +
        (activeEmergencyCount * 3)
    ));

    const criticalShortages = detectCriticalShortages({
        hospital,
        specialists,
        equipment,
        doctorSummary,
        consultationSummary,
        activeEmergencyCount
    });
    const surplusResources = detectSurplusResources({ hospital, specialists, equipment, doctorSummary });
    const needsRedirect = criticalShortages.length >= 2 || (criticalShortages.length >= 1 && predictedLoadScore >= 85);

    return {
        _id: hospital._id,
        name: hospital.name,
        code: hospital.code,
        networkName: hospital.networkName,
        hospitalType: hospital.hospitalType,
        parentHospital: hospital.parentHospital,
        address: hospital.address,
        phone: hospital.phone,
        location: hospital.location,
        rating: hospital.rating,
        operationalStatus: predictedLoadScore >= 75 || criticalShortages.length >= 2 ? 'critical' : predictedLoadScore >= 55 ? 'watch' : 'normal',
        beds: {
            icu: { total: safeNumber(hospital.icuBedsTotal), available: safeNumber(hospital.icuBedsAvailable) },
            emergency: { total: safeNumber(hospital.emergencyBedsTotal), available: safeNumber(hospital.emergencyBedsAvailable) },
            general: { total: safeNumber(hospital.generalBedsTotal), available: safeNumber(hospital.generalBedsAvailable) }
        },
        ambulances: {
            total: safeNumber(hospital.ambulancesTotal),
            available: safeNumber(hospital.ambulancesAvailable)
        },
        doctors: doctorSummary,
        doctorRoster: doctors.map((doctor) => ({
            _id: doctor._id,
            name: doctor.name,
            specialization: doctor.specialization,
            available: doctor.available,
            onCall: doctor.onCall,
            phone: doctor.phone,
            currentPatients: doctor.currentPatients,
            maxPatients: doctor.maxPatients,
            hospitalName: doctor.hospitalName
        })),
        specialists,
        equipment,
        appointments: consultationSummary,
        activeEmergencies: activeEmergencyCount,
        emergencyCases,
        waitingTimeMinutes: waitingMinutes,
        appointmentsToday: appointmentLoad,
        scheduledOperations: safeNumber(hospital.operationalMetrics?.scheduledOperations),
        pendingOperations: safeNumber(hospital.operationalMetrics?.pendingOperations),
        dailyPatientCount: safeNumber(hospital.operationalMetrics?.dailyPatientCount),
        pendingPayments,
        currentLoadScore,
        predictedLoadScore,
        criticalShortages,
        surplusResources,
        needsRedirect,
        transferSummary,
        operationalMetrics: hospital.operationalMetrics || {}
    };
}

async function getHospitalStateCollection() {
    const startOfToday = getStartOfToday();
    const [hospitals, doctors, emergencies, bookings, transfers] = await Promise.all([
        Hospital.find().sort({ hospitalType: 1, name: 1 }).lean(),
        Doctor.find().lean(),
        Emergency.find({ status: { $in: ['active', 'in-progress'] } }).lean(),
        ConsultationBooking.find({ consultationDate: { $gte: startOfToday } }).select('hospital bookingStatus paymentStatus').lean(),
        TransferRequest.find({ status: { $in: ['pending_admin_review', 'approved', 'modified'] } }).select('fromHospital toHospital status priority requestType').lean()
    ]);

    const doctorsByHospital = new Map();
    doctors.forEach((doctor) => {
        const hospitalId = getCurrentHospitalId(doctor);
        if (!hospitalId) return;
        const bucket = doctorsByHospital.get(hospitalId) || [];
        bucket.push({ ...doctor, hospitalName: getCurrentHospitalName(doctor) });
        doctorsByHospital.set(hospitalId, bucket);
    });

    const emergenciesByHospital = new Map();
    emergencies.forEach((emergency) => {
        if (!emergency.assignedHospital) return;
        const key = String(emergency.assignedHospital);
        const bucket = emergenciesByHospital.get(key) || [];
        bucket.push(emergency);
        emergenciesByHospital.set(key, bucket);
    });

    const bookingsByHospital = new Map();
    bookings.forEach((booking) => {
        if (!booking.hospital) return;
        const key = String(booking.hospital);
        const summary = bookingsByHospital.get(key) || {
            totalBookings: 0,
            confirmed: 0,
            pendingPayments: 0,
            paymentCompleted: 0
        };
        summary.totalBookings += 1;
        if (booking.bookingStatus === 'confirmed') summary.confirmed += 1;
        if (booking.bookingStatus === 'payment_completed') summary.paymentCompleted += 1;
        if (booking.paymentStatus === 'pending') summary.pendingPayments += 1;
        bookingsByHospital.set(key, summary);
    });

    const transfersByHospital = new Map();
    transfers.forEach((transfer) => {
        const fromKey = transfer.fromHospital ? String(transfer.fromHospital) : null;
        const toKey = transfer.toHospital ? String(transfer.toHospital) : null;

        if (fromKey) {
            const summary = transfersByHospital.get(fromKey) || { incoming: 0, outgoing: 0, pending: 0 };
            summary.outgoing += 1;
            if (transfer.status === 'pending_admin_review') summary.pending += 1;
            transfersByHospital.set(fromKey, summary);
        }

        if (toKey) {
            const summary = transfersByHospital.get(toKey) || { incoming: 0, outgoing: 0, pending: 0 };
            summary.incoming += 1;
            if (transfer.status === 'pending_admin_review') summary.pending += 1;
            transfersByHospital.set(toKey, summary);
        }
    });

    return hospitals.map((hospital) => buildHospitalState({
        hospital,
        doctors: doctorsByHospital.get(String(hospital._id)) || [],
        emergencies: emergenciesByHospital.get(String(hospital._id)) || [],
        consultationSummary: bookingsByHospital.get(String(hospital._id)) || { totalBookings: 0, confirmed: 0, pendingPayments: 0, paymentCompleted: 0 },
        transferSummary: transfersByHospital.get(String(hospital._id)) || { incoming: 0, outgoing: 0, pending: 0 }
    }));
}

async function getNetworkDashboardData() {
    const hospitalStates = await getHospitalStateCollection();
    const [transferRequests, notifications, recentRuns, reports] = await Promise.all([
        TransferRequest.find().sort({ createdAt: -1 }).limit(20).lean(),
        NetworkNotification.find().sort({ createdAt: -1 }).limit(25).lean(),
        AgentRun.find().sort({ createdAt: -1 }).limit(10).lean(),
        HospitalOperationalUpdate.find().sort({ createdAt: -1 }).limit(15).populate('hospital', 'name hospitalType').lean()
    ]);

    const totalDoctors = hospitalStates.reduce((sum, hospital) => sum + hospital.doctors.totalDoctors, 0);
    const availableDoctors = hospitalStates.reduce((sum, hospital) => sum + hospital.doctors.availableDoctors, 0);
    const totalBeds = hospitalStates.reduce((sum, hospital) => sum + hospital.beds.icu.total + hospital.beds.emergency.total + hospital.beds.general.total, 0);
    const availableBeds = hospitalStates.reduce((sum, hospital) => sum + hospital.beds.icu.available + hospital.beds.emergency.available + hospital.beds.general.available, 0);
    const activeEmergencies = hospitalStates.reduce((sum, hospital) => sum + hospital.activeEmergencies, 0);
    const pendingTransfers = transferRequests.filter((item) => item.status === 'pending_admin_review').length;
    const averageWaitTime = hospitalStates.length
        ? Math.round(hospitalStates.reduce((sum, hospital) => sum + hospital.waitingTimeMinutes, 0) / hospitalStates.length)
        : 0;
    const networkLoadScore = hospitalStates.length
        ? Math.round(hospitalStates.reduce((sum, hospital) => sum + hospital.predictedLoadScore, 0) / hospitalStates.length)
        : 0;

    return {
        overview: {
            totalHospitals: hospitalStates.length,
            mainHospitals: hospitalStates.filter((item) => item.hospitalType === 'main').length,
            subHospitals: hospitalStates.filter((item) => item.hospitalType === 'sub').length,
            totalDoctors,
            availableDoctors,
            totalBeds,
            availableBeds,
            activeEmergencies,
            pendingTransfers,
            averageWaitTime,
            networkLoadScore
        },
        hospitals: hospitalStates.sort((a, b) => b.predictedLoadScore - a.predictedLoadScore),
        transferRequests,
        notifications,
        recentRuns,
        recentReports: reports,
        analytics: {
            loadDistribution: hospitalStates.map((hospital) => ({
                hospital: hospital.name,
                currentLoad: hospital.currentLoadScore,
                predictedLoad: hospital.predictedLoadScore
            })),
            bedUtilization: hospitalStates.map((hospital) => ({
                hospital: hospital.name,
                availableIcu: hospital.beds.icu.available,
                availableEmergency: hospital.beds.emergency.available,
                availableGeneral: hospital.beds.general.available
            })),
            doctorDistribution: hospitalStates.map((hospital) => ({
                hospital: hospital.name,
                totalDoctors: hospital.doctors.totalDoctors,
                availableDoctors: hospital.doctors.availableDoctors
            })),
            waitTimes: hospitalStates.map((hospital) => ({
                hospital: hospital.name,
                waitingTimeMinutes: hospital.waitingTimeMinutes
            })),
            emergencyStats: hospitalStates.map((hospital) => ({
                hospital: hospital.name,
                activeEmergencies: hospital.activeEmergencies,
                emergencyCases: hospital.emergencyCases
            }))
        }
    };
}

async function getHospitalDashboardData(hospitalId) {
    const startOfToday = getStartOfToday();
    const endOfToday = new Date(startOfToday);
    endOfToday.setDate(endOfToday.getDate() + 1);

    const [hospitalStates, transferRequests, notifications, reports, bookings, emergencies] = await Promise.all([
        getHospitalStateCollection(),
        TransferRequest.find({
            $or: [
                { fromHospital: hospitalId },
                { toHospital: hospitalId }
            ]
        }).sort({ createdAt: -1 }).limit(15).lean(),
        NetworkNotification.find({ hospital: hospitalId }).sort({ createdAt: -1 }).limit(15).lean(),
        HospitalOperationalUpdate.find({ hospital: hospitalId }).sort({ createdAt: -1 }).limit(10).lean(),
        ConsultationBooking.find({ hospital: hospitalId })
            .sort({ consultationDate: -1 })
            .limit(40)
            .populate({ path: 'patient', select: 'name email phone patientId' })
            .populate({ path: 'doctor', select: 'name specialization' })
            .populate({ path: 'hospital', select: 'name' })
            .lean(),
        Emergency.find({
            assignedHospital: hospitalId,
            status: { $in: ['active', 'in-progress'] }
        }).sort({ createdAt: -1 }).limit(15).lean()
    ]);

    const hospital = hospitalStates.find((item) => String(item._id) === String(hospitalId));
    if (!hospital) {
        return null;
    }

    const appointmentsToday = bookings.filter((booking) => (
        booking.consultationDate >= startOfToday && booking.consultationDate < endOfToday
    ));
    const pendingApprovals = bookings.filter((booking) => booking.bookingStatus === 'payment_completed');
    const patientRoster = [];
    const seenPatients = new Set();
    bookings.forEach((booking) => {
        const patient = booking.patient;
        if (!patient || !patient._id) return;
        const key = String(patient._id);
        if (seenPatients.has(key)) return;
        seenPatients.add(key);
        patientRoster.push({
            _id: patient._id,
            patientId: patient.patientId,
            name: patient.name,
            phone: patient.phone,
            email: patient.email,
            lastVisit: booking.consultationDate,
            lastDoctor: booking.doctor?.name
        });
    });

    return {
        hospital,
        transferRequests,
        notifications,
        recentReports: reports,
        operations: {
            dailyPatientCount: hospital.dailyPatientCount,
            waitingTimeMinutes: hospital.waitingTimeMinutes,
            appointmentsToday: hospital.appointmentsToday,
            pendingPayments: hospital.pendingPayments,
            activeEmergencies: hospital.activeEmergencies,
            scheduledOperations: hospital.scheduledOperations,
            pendingOperations: hospital.pendingOperations
        },
        appointments: {
            today: appointmentsToday,
            pendingApprovals,
            recent: bookings
        },
        activeEmergencies: emergencies,
        patientRoster
    };
}

module.exports = {
    getCurrentHospitalId,
    getCurrentHospitalName,
    getHospitalDashboardData,
    getHospitalStateCollection,
    getNetworkDashboardData
};




