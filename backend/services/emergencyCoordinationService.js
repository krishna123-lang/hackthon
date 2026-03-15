const Ambulance = require('../models/Ambulance');
const Doctor = require('../models/Doctor');
const Emergency = require('../models/Emergency');
const Hospital = require('../models/Hospital');
const { getDistanceKm, estimateTravelMinutes } = require('../utils/geo');
const { getHospitalStateCollection } = require('./networkAnalyticsService');
const {
    detectResourceGap,
    getEquipmentAvailability,
    getSpecialistAvailability,
    inferRequiredResources,
    rankSupportHospitals
} = require('./networkDecisionSupport');
const { createNetworkNotification, emitNetworkEvent } = require('./notificationService');
const { createTransferRequest } = require('./transferRequestService');

function pickDoctor(hospitalState, specialization) {
    const preferred = (hospitalState.doctorRoster || []).find((doctor) => {
        return String(doctor.specialization).toLowerCase() === String(specialization).toLowerCase() &&
            doctor.available !== false &&
            Number(doctor.currentPatients || 0) < Number(doctor.maxPatients || 5);
    });

    if (preferred) return preferred;

    return (hospitalState.doctorRoster || []).find((doctor) => doctor.available !== false && Number(doctor.currentPatients || 0) < Number(doctor.maxPatients || 5)) || null;
}

async function findAmbulance(selectedHospitalId) {
    let ambulances = await Ambulance.find({ hospital: selectedHospitalId, status: 'available' }).sort({ updatedAt: 1 });
    if (!ambulances.length) {
        ambulances = await Ambulance.find({ status: 'available' }).sort({ updatedAt: 1 });
    }
    return ambulances[0] || null;
}

function buildCapabilityState(hospitalState, patientLocation, requiredResources) {
    const specialist = getSpecialistAvailability(hospitalState, requiredResources.specialization);
    const bedAvailable = requiredResources.bedType === 'ICU'
        ? hospitalState.beds.icu.available > 0
        : hospitalState.beds.emergency.available > 0 || hospitalState.beds.icu.available > 0;
    const equipmentReady = requiredResources.equipment.every((equipmentName) => {
        const equipment = getEquipmentAvailability(hospitalState, equipmentName);
        return equipment && equipment.available > 0;
    });
    const resourceGap = detectResourceGap(hospitalState, requiredResources);
    const distanceKm = getDistanceKm(patientLocation, hospitalState.location);
    return {
        hospital: hospitalState,
        specialist,
        bedAvailable,
        equipmentReady,
        resourceGap,
        distanceKm,
        capabilityScore: (specialist?.available || 0) * 35 +
            (equipmentReady ? 25 : 0) +
            (bedAvailable ? 20 : 0) +
            ((100 - hospitalState.predictedLoadScore) * 0.2) -
            distanceKm
    };
}

async function reserveBed(selectedHospital, bedType) {
    const update = {};
    if (bedType === 'ICU') {
        update.icuBedsAvailable = Math.max(Number(selectedHospital.icuBedsAvailable || 0) - 1, 0);
    } else if (Number(selectedHospital.emergencyBedsAvailable || 0) > 0) {
        update.emergencyBedsAvailable = Math.max(Number(selectedHospital.emergencyBedsAvailable || 0) - 1, 0);
    } else {
        update.generalBedsAvailable = Math.max(Number(selectedHospital.generalBedsAvailable || 0) - 1, 0);
    }

    Object.assign(selectedHospital, update);
    await selectedHospital.save();
}

async function dispatchAmbulance(ambulance, hospitalLocation) {
    if (!ambulance) return;
    ambulance.status = 'dispatched';
    ambulance.currentLocation = {
        lat: hospitalLocation.lat,
        lng: hospitalLocation.lng
    };
    await ambulance.save();
}

async function incrementDoctorLoad(doctorId) {
    if (!doctorId) return;
    await Doctor.findByIdAndUpdate(doctorId, { $inc: { currentPatients: 1 } });
}

async function triggerNetworkEmergency({ diagnosis, patientLocation, patient, io, ambulanceTracker }) {
    const patientCoordinates = {
        lat: patientLocation?.lat || patient?.location?.lat || 17.3850,
        lng: patientLocation?.lng || patient?.location?.lng || 78.4867
    };
    const requiredResources = inferRequiredResources(diagnosis || {});
    const hospitalStates = await getHospitalStateCollection();
    if (!hospitalStates.length) {
        throw new Error('No hospitals available in the network');
    }

    const rankedByDistance = hospitalStates
        .map((hospitalState) => buildCapabilityState(hospitalState, patientCoordinates, requiredResources))
        .sort((a, b) => a.distanceKm - b.distanceKm);

    const nearest = rankedByDistance[0];
    const fullyCapable = rankedByDistance
        .filter((entry) => entry.bedAvailable && entry.resourceGap.gaps.length === 0)
        .sort((a, b) => a.distanceKm - b.distanceKm || b.capabilityScore - a.capabilityScore);

    let selectedEntry = fullyCapable[0] || nearest;
    let coordinationStrategy = 'local_assignment';
    let supportEntry = null;
    let transferDoctor = null;
    let coordinationNote = 'Network emergency coordination completed locally.';

    if (nearest) {
        if (nearest.resourceGap.hasMultiResourceGap || !nearest.bedAvailable) {
            const redirectEntry = fullyCapable[0] || rankedByDistance.find((entry) => entry.bedAvailable);
            if (redirectEntry && String(redirectEntry.hospital._id) !== String(nearest.hospital._id)) {
                selectedEntry = redirectEntry;
                coordinationStrategy = 'patient_redirect';
                supportEntry = nearest;
                coordinationNote = `${nearest.hospital.name} is missing ${nearest.resourceGap.gaps.join(', ')}. Redirecting to ${redirectEntry.hospital.name}.`;
            }
        } else if (nearest.resourceGap.gaps.includes('specialist')) {
            const candidates = rankSupportHospitals(hospitalStates, {
                excludeHospitalId: nearest.hospital._id,
                patientLocation: patientCoordinates,
                specialization: requiredResources.specialization,
                equipment: requiredResources.equipment,
                bedType: requiredResources.bedType
            });
            const supportCandidate = candidates.find((candidate) => candidate.specialist?.available > 0);
            if (supportCandidate) {
                selectedEntry = nearest;
                coordinationStrategy = 'doctor_transfer';
                supportEntry = supportCandidate;
                transferDoctor = pickDoctor(supportCandidate.hospital, requiredResources.specialization);
                coordinationNote = `${nearest.hospital.name} can stabilize the patient but needs a ${requiredResources.specialization}. ${supportCandidate.hospital.name} can provide support.`;
            } else if (fullyCapable[0] && String(fullyCapable[0].hospital._id) !== String(nearest.hospital._id)) {
                selectedEntry = fullyCapable[0];
                coordinationStrategy = 'patient_redirect';
                supportEntry = nearest;
                coordinationNote = `${nearest.hospital.name} has no ${requiredResources.specialization}. Redirecting to ${fullyCapable[0].hospital.name}.`;
            }
        } else {
            selectedEntry = nearest;
            coordinationNote = `${nearest.hospital.name} has the required specialty and capacity for this case.`;
        }
    }

    const selectedHospitalState = selectedEntry.hospital;
    const selectedHospital = await Hospital.findById(selectedHospitalState._id);
    const ambulance = await findAmbulance(selectedHospital._id);
    const assignedDoctorInfo = coordinationStrategy === 'doctor_transfer' && transferDoctor
        ? transferDoctor
        : pickDoctor(selectedHospitalState, requiredResources.specialization);

    await reserveBed(selectedHospital, requiredResources.bedType);
    await dispatchAmbulance(ambulance, selectedHospital.location);
    await incrementDoctorLoad(assignedDoctorInfo?._id);

    const patientTravelEta = estimateTravelMinutes(selectedEntry.distanceKm, 40, 5);
    const doctorTransferEta = supportEntry?.distanceKm ? estimateTravelMinutes(supportEntry.distanceKm, 45, 10) : undefined;

    const emergency = await Emergency.create({
        patient: patient._id || patient.id,
        patientName: patient.name,
        patientLocation: patientCoordinates,
        diagnosis: {
            prediction: diagnosis.prediction,
            riskScore: diagnosis.risk_score || diagnosis.riskScore,
            riskLevel: diagnosis.risk_level || diagnosis.riskLevel,
            confidence: diagnosis.confidence
        },
        assignedHospital: selectedHospital._id,
        assignedHospitalName: selectedHospital.name,
        assignedDoctor: assignedDoctorInfo?._id,
        assignedDoctorName: assignedDoctorInfo?.name || 'Pending Assignment',
        bedReserved: true,
        bedType: requiredResources.bedType,
        ambulanceId: ambulance?._id,
        ambulanceStatus: ambulance ? 'dispatched' : 'pending',
        ambulanceVehicle: ambulance?.vehicleNumber || 'N/A',
        estimatedArrival: patientTravelEta,
        coordination: {
            strategy: coordinationStrategy,
            requiredSpecialization: requiredResources.specialization,
            requiredEquipment: requiredResources.equipment,
            supportingHospital: supportEntry?.hospital?._id,
            supportingHospitalName: supportEntry?.hospital?.name,
            patientRedirected: coordinationStrategy === 'patient_redirect',
            doctorTransferEtaMinutes: doctorTransferEta,
            patientTravelEtaMinutes: patientTravelEta,
            note: coordinationNote
        },
        status: 'active'
    });

    let transferRequest = null;
    if (coordinationStrategy === 'doctor_transfer' && supportEntry?.hospital?._id && transferDoctor?._id) {
        transferRequest = await createTransferRequest({
            io,
            actor: { name: 'Emergency Coordination Agent', role: 'system' },
            payload: {
                requestType: 'doctor_transfer',
                triggerType: 'emergency_coordination',
                priority: 'critical',
                fromHospital: supportEntry.hospital._id,
                toHospital: selectedHospital._id,
                resourceType: 'doctor',
                resourceName: requiredResources.specialization,
                quantity: 1,
                relatedDoctor: transferDoctor._id,
                relatedEmergency: emergency._id,
                relatedPatientName: patient.name,
                aiReasoning: `Critical emergency requires ${requiredResources.specialization}. ${supportEntry.hospital.name} can transfer ${transferDoctor.name} faster than rerouting the patient.`,
                expectedImpact: 'Align specialist arrival with patient arrival to reduce treatment delay.',
                shortageSummary: nearest?.resourceGap?.gaps || [],
                recommendedWindowMinutes: patientTravelEta,
                patientEtaMinutes: patientTravelEta,
                doctorEtaMinutes: doctorTransferEta
            }
        });
    }

    if (coordinationStrategy === 'patient_redirect' && supportEntry?.hospital?._id) {
        transferRequest = await createTransferRequest({
            io,
            actor: { name: 'Emergency Coordination Agent', role: 'system' },
            payload: {
                requestType: 'patient_redirect',
                triggerType: 'emergency_coordination',
                priority: 'critical',
                fromHospital: supportEntry.hospital._id,
                toHospital: selectedHospital._id,
                resourceType: 'patient',
                resourceName: `${requiredResources.bedType} bed`,
                quantity: 1,
                relatedEmergency: emergency._id,
                relatedPatientName: patient.name,
                aiReasoning: `${supportEntry.hospital.name} lacks the full resource bundle for a ${diagnosis.prediction || 'critical'} case. ${selectedHospital.name} can absorb the patient safely.`,
                expectedImpact: 'Route the patient directly to a network hospital with lower treatment delay risk.',
                shortageSummary: supportEntry.resourceGap?.gaps || [],
                recommendedWindowMinutes: patientTravelEta,
                patientEtaMinutes: patientTravelEta
            }
        });
    }

    if (transferRequest) {
        emergency.coordination.transferRequest = transferRequest._id;
        await emergency.save();
    }

    await createNetworkNotification({
        io,
        type: 'emergency_coordination',
        severity: 'critical',
        title: 'Emergency coordination activated',
        message: `${patient.name} routed to ${selectedHospital.name} with ${coordinationStrategy.replace(/_/g, ' ')}.`,
        hospital: selectedHospital._id,
        transferRequest: transferRequest?._id,
        emergency: emergency._id,
        metadata: {
            strategy: coordinationStrategy,
            requiredSpecialization: requiredResources.specialization,
            requiredEquipment: requiredResources.equipment,
            patientEtaMinutes: patientTravelEta,
            doctorTransferEtaMinutes: doctorTransferEta
        },
        recipients: [
            { audience: 'network_admin' },
            { audience: 'receiving_hospital', hospital: selectedHospital._id },
            ...(supportEntry?.hospital?._id ? [{ audience: 'sending_hospital', hospital: supportEntry.hospital._id }] : [])
        ]
    });

    emitNetworkEvent(io, 'emergency:new', emergency);

    if (ambulanceTracker && ambulance) {
        ambulanceTracker.startTracking(
            emergency._id.toString(),
            selectedHospital.location,
            patientCoordinates,
            ambulance._id?.toString(),
            patientTravelEta
        );
    }

    return {
        emergency,
        transferRequest,
        hospital: {
            name: selectedHospital.name,
            distance: selectedEntry.distanceKm,
            distanceText: `${selectedEntry.distanceKm.toFixed(1)} km`,
            location: selectedHospital.location,
            phone: selectedHospital.phone
        },
        doctor: assignedDoctorInfo ? {
            name: assignedDoctorInfo.name,
            specialization: assignedDoctorInfo.specialization,
            phone: assignedDoctorInfo.phone
        } : null,
        ambulance: ambulance ? {
            vehicleNumber: ambulance.vehicleNumber,
            driverName: ambulance.driverName,
            driverPhone: ambulance.driverPhone,
            type: ambulance.type
        } : null,
        bedType: requiredResources.bedType,
        estimatedArrival: patientTravelEta,
        coordination: {
            strategy: coordinationStrategy,
            note: coordinationNote,
            supportHospital: supportEntry?.hospital ? {
                _id: supportEntry.hospital._id,
                name: supportEntry.hospital.name
            } : null,
            transferRequestId: transferRequest?._id || null,
            requiredSpecialization: requiredResources.specialization,
            requiredEquipment: requiredResources.equipment,
            doctorTransferEtaMinutes: doctorTransferEta,
            patientTravelEtaMinutes: patientTravelEta
        }
    };
}

module.exports = {
    triggerNetworkEmergency
};

