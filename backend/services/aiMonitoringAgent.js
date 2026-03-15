const AgentRun = require('../models/AgentRun');
const Hospital = require('../models/Hospital');
const NetworkNotification = require('../models/NetworkNotification');
const { getHospitalStateCollection } = require('./networkAnalyticsService');
const { getEquipmentAvailability, rankSupportHospitals } = require('./networkDecisionSupport');
const { createNetworkNotification, emitNetworkEvent } = require('./notificationService');
const { createTransferRequest } = require('./transferRequestService');

async function hasRecentAlert(hospitalId, message) {
    const threshold = new Date(Date.now() - 20 * 60 * 1000);
    const existing = await NetworkNotification.findOne({
        hospital: hospitalId,
        type: 'resource_alert',
        message,
        createdAt: { $gte: threshold }
    }).select('_id');
    return Boolean(existing);
}

function derivePriority(hospital) {
    if (hospital.needsRedirect || hospital.predictedLoadScore >= 85) return 'critical';
    if (hospital.predictedLoadScore >= 70 || hospital.criticalShortages.length >= 2) return 'high';
    if (hospital.predictedLoadScore >= 55) return 'medium';
    return 'low';
}

function getUnavailableSpecialists(hospital) {
    return (hospital.specialists || []).filter((item) => item.total > 0 && item.available <= 0);
}

function getCriticalEquipmentGaps(hospital) {
    return (hospital.equipment || []).filter((item) => /ventilator|ecg|defibrillator|ct|dialysis|oxygen/i.test(item.name) && item.available <= 0);
}

async function updateHospitalLoadState(hospital) {
    await Hospital.findByIdAndUpdate(hospital._id, {
        operationalStatus: hospital.operationalStatus,
        'operationalMetrics.currentLoadScore': hospital.currentLoadScore,
        'operationalMetrics.predictedLoadScore': hospital.predictedLoadScore,
        'operationalMetrics.lastAgentAnalysisAt': new Date()
    });
}

async function createAlertIfNeeded(io, hospital) {
    if (hospital.operationalStatus === 'normal' && !hospital.criticalShortages.length) {
        return false;
    }

    const message = `${hospital.name} load ${hospital.predictedLoadScore}/100 with ${hospital.criticalShortages.length || 0} critical constraints.`;
    if (await hasRecentAlert(hospital._id, message)) {
        return false;
    }

    await createNetworkNotification({
        io,
        type: 'resource_alert',
        severity: hospital.operationalStatus === 'critical' ? 'critical' : 'warning',
        title: `${hospital.name} requires coordination`,
        message,
        hospital: hospital._id,
        metadata: {
            predictedLoadScore: hospital.predictedLoadScore,
            criticalShortages: hospital.criticalShortages,
            waitTimeMinutes: hospital.waitingTimeMinutes
        },
        recipients: [
            { audience: 'network_admin' },
            { audience: 'hospital_admin', hospital: hospital._id }
        ]
    });

    return true;
}

function pickDoctorForTransfer(candidateHospital, specialization) {
    return (candidateHospital.doctorRoster || []).find((doctor) => {
        return String(doctor.specialization).toLowerCase() === String(specialization).toLowerCase() &&
            doctor.available !== false &&
            Number(doctor.currentPatients || 0) < Number(doctor.maxPatients || 5);
    });
}

async function createSpecialistTransfer(io, hospital, hospitalStates) {
    const unavailable = getUnavailableSpecialists(hospital)
        .filter((item) => hospital.emergencyCases > 0 || hospital.predictedLoadScore >= 60)
        .sort((a, b) => a.specialization.localeCompare(b.specialization))[0];

    if (!unavailable) return null;

    const candidate = rankSupportHospitals(hospitalStates, {
        excludeHospitalId: hospital._id,
        patientLocation: hospital.location,
        specialization: unavailable.specialization,
        equipment: [],
        bedType: 'Emergency'
    }).find((entry) => entry.specialist?.available > 0 && entry.hospital.predictedLoadScore <= 65);

    if (!candidate) return null;

    const doctor = pickDoctorForTransfer(candidate.hospital, unavailable.specialization);
    if (!doctor) return null;

    return createTransferRequest({
        io,
        actor: { name: 'AI Monitoring Agent', role: 'system' },
        payload: {
            requestType: 'doctor_transfer',
            triggerType: 'ai_monitor',
            priority: derivePriority(hospital),
            fromHospital: candidate.hospital._id,
            toHospital: hospital._id,
            resourceType: 'doctor',
            resourceName: unavailable.specialization,
            quantity: 1,
            relatedDoctor: doctor._id,
            aiReasoning: `${hospital.name} has no available ${unavailable.specialization} while ${candidate.hospital.name} has spare specialist coverage and lower load.`,
            expectedImpact: 'Restore specialist coverage for current emergency and consultation demand.',
            shortageSummary: hospital.criticalShortages,
            recommendedWindowMinutes: 90,
            doctorEtaMinutes: Math.max(10, Math.round(candidate.distanceKm / 45 * 60))
        }
    });
}

async function createEquipmentTransfer(io, hospital, hospitalStates) {
    const gap = getCriticalEquipmentGaps(hospital)[0];
    if (!gap) return null;

    const candidate = rankSupportHospitals(hospitalStates, {
        excludeHospitalId: hospital._id,
        patientLocation: hospital.location,
        specialization: 'General Medicine',
        equipment: [gap.name],
        bedType: 'Emergency'
    }).find((entry) => {
        const equipment = getEquipmentAvailability(entry.hospital, gap.name);
        return equipment && equipment.available > 0 && entry.hospital.predictedLoadScore <= 65;
    });

    if (!candidate) return null;

    return createTransferRequest({
        io,
        actor: { name: 'AI Monitoring Agent', role: 'system' },
        payload: {
            requestType: 'equipment_transfer',
            triggerType: 'ai_monitor',
            priority: derivePriority(hospital),
            fromHospital: candidate.hospital._id,
            toHospital: hospital._id,
            resourceType: 'equipment',
            resourceName: gap.name,
            quantity: 1,
            resourceDetails: { category: gap.category },
            aiReasoning: `${hospital.name} has no ${gap.name} available, and ${candidate.hospital.name} can release one unit with minimal load impact.`,
            expectedImpact: 'Close the equipment gap before emergency throughput degrades further.',
            shortageSummary: hospital.criticalShortages,
            recommendedWindowMinutes: 120
        }
    });
}

async function createBedOrRedirectTransfer(io, hospital, hospitalStates) {
    const requiresIcuSupport = hospital.beds.icu.available <= 1 || hospital.needsRedirect;
    const candidate = rankSupportHospitals(hospitalStates, {
        excludeHospitalId: hospital._id,
        patientLocation: hospital.location,
        specialization: 'General Medicine',
        equipment: [],
        bedType: requiresIcuSupport ? 'ICU' : 'Emergency'
    }).find((entry) => {
        return requiresIcuSupport ? entry.hospital.beds.icu.available > 0 : entry.hospital.beds.emergency.available > 0;
    });

    if (!candidate) return null;

    if (hospital.needsRedirect) {
        return createTransferRequest({
            io,
            actor: { name: 'AI Monitoring Agent', role: 'system' },
            payload: {
                requestType: 'patient_redirect',
                triggerType: 'ai_monitor',
                priority: 'critical',
                fromHospital: hospital._id,
                toHospital: candidate.hospital._id,
                resourceType: 'patient',
                resourceName: requiresIcuSupport ? 'ICU bed' : 'Emergency bed',
                quantity: 1,
                aiReasoning: `${hospital.name} is short on multiple critical resources. Redirecting to ${candidate.hospital.name} reduces risk faster than waiting for multiple transfers.`,
                expectedImpact: 'Protect emergency care continuity by routing the next critical patient to a lower-load hospital.',
                shortageSummary: hospital.criticalShortages,
                recommendedWindowMinutes: 45,
                patientEtaMinutes: Math.max(10, Math.round(candidate.distanceKm / 45 * 60))
            }
        });
    }

    return createTransferRequest({
        io,
        actor: { name: 'AI Monitoring Agent', role: 'system' },
        payload: {
            requestType: 'bed_allocation',
            triggerType: 'ai_monitor',
            priority: derivePriority(hospital),
            fromHospital: candidate.hospital._id,
            toHospital: hospital._id,
            resourceType: requiresIcuSupport ? 'icu_bed' : 'general_bed',
            resourceName: requiresIcuSupport ? 'ICU bed' : 'Emergency bed',
            quantity: 1,
            aiReasoning: `${hospital.name} is approaching bed saturation, while ${candidate.hospital.name} has reserve capacity to absorb the next critical admission.`,
            expectedImpact: 'Reserve network capacity before local wait times and emergency response degrade.',
            shortageSummary: hospital.criticalShortages,
            recommendedWindowMinutes: 60
        }
    });
}

async function runMonitoringCycle({ io, trigger = 'scheduler' } = {}) {
    const run = await AgentRun.create({
        trigger,
        status: 'started',
        startedAt: new Date()
    });

    try {
        const hospitalStates = await getHospitalStateCollection();
        let alertsCreated = 0;
        const createdTransfers = [];

        for (const hospital of hospitalStates) {
            await updateHospitalLoadState(hospital);
            if (await createAlertIfNeeded(io, hospital)) {
                alertsCreated += 1;
            }
        }

        const priorityHospitals = [...hospitalStates].sort((a, b) => b.predictedLoadScore - a.predictedLoadScore);
        for (const hospital of priorityHospitals) {
            if (hospital.predictedLoadScore < 55 && !hospital.criticalShortages.length) {
                continue;
            }

            const actions = [];
            if (hospital.needsRedirect || hospital.beds.icu.available <= 1) {
                actions.push(createBedOrRedirectTransfer(io, hospital, hospitalStates));
            }
            if (getUnavailableSpecialists(hospital).length) {
                actions.push(createSpecialistTransfer(io, hospital, hospitalStates));
            }
            if (getCriticalEquipmentGaps(hospital).length) {
                actions.push(createEquipmentTransfer(io, hospital, hospitalStates));
            }

            const results = await Promise.all(actions);
            results.filter(Boolean).forEach((transfer) => createdTransfers.push(transfer));
        }

        run.status = 'completed';
        run.finishedAt = new Date();
        run.summary = `Analyzed ${hospitalStates.length} hospitals and produced ${createdTransfers.length} transfer recommendations.`;
        run.hospitalsAnalyzed = hospitalStates.length;
        run.recommendationsCreated = createdTransfers.length;
        run.alertsCreated = alertsCreated;
        run.assessments = hospitalStates.map((hospital) => ({
            hospital: hospital._id,
            hospitalName: hospital.name,
            currentLoadScore: hospital.currentLoadScore,
            predictedLoadScore: hospital.predictedLoadScore,
            criticalShortages: hospital.criticalShortages,
            surplusResources: hospital.surplusResources,
            recommendationCount: createdTransfers.filter((transfer) => String(transfer.toHospital?._id || transfer.toHospital) === String(hospital._id) || String(transfer.fromHospital?._id || transfer.fromHospital) === String(hospital._id)).length
        }));
        await run.save();

        emitNetworkEvent(io, 'network:agent-run', {
            status: run.status,
            summary: run.summary,
            recommendationsCreated: run.recommendationsCreated,
            alertsCreated: run.alertsCreated,
            timestamp: run.finishedAt
        });
        emitNetworkEvent(io, 'network:dashboard-updated', { timestamp: new Date().toISOString() });

        return {
            run,
            hospitalStates,
            createdTransfers,
            alertsCreated
        };
    } catch (error) {
        run.status = 'failed';
        run.finishedAt = new Date();
        run.errorMessage = error.message;
        await run.save();
        throw error;
    }
}

module.exports = {
    runMonitoringCycle
};

