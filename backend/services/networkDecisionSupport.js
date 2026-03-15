const { getDistanceKm } = require('../utils/geo');

const PROFILE_RULES = [
    {
        pattern: /heart|cardiac|chest pain|myocardial|arrhythmia/i,
        specialization: 'Cardiology',
        equipment: ['ECG Machine', 'Defibrillator'],
        bedType: 'ICU',
        urgency: 'critical'
    },
    {
        pattern: /stroke|brain|seizure|neuro/i,
        specialization: 'Neurology',
        equipment: ['CT Scanner'],
        bedType: 'ICU',
        urgency: 'critical'
    },
    {
        pattern: /trauma|fracture|bleeding|injury|accident/i,
        specialization: 'General Surgery',
        equipment: ['Ventilator', 'X-Ray Unit'],
        bedType: 'Emergency',
        urgency: 'high'
    },
    {
        pattern: /respiratory|asthma|copd|oxygen|breathing/i,
        specialization: 'Pulmonology',
        equipment: ['Ventilator', 'Oxygen Support'],
        bedType: 'ICU',
        urgency: 'high'
    },
    {
        pattern: /renal|kidney|dialysis/i,
        specialization: 'Nephrology',
        equipment: ['Dialysis Unit'],
        bedType: 'ICU',
        urgency: 'high'
    }
];

function inferRequiredResources(diagnosis = {}) {
    const prediction = String(diagnosis.prediction || diagnosis.label || 'general emergency');
    const matched = PROFILE_RULES.find((rule) => rule.pattern.test(prediction));

    return matched || {
        specialization: 'General Medicine',
        equipment: ['Emergency Monitor'],
        bedType: 'Emergency',
        urgency: diagnosis.riskLevel === 'Emergency' ? 'critical' : 'medium'
    };
}

function getSpecialistAvailability(hospitalState, specialization) {
    return (hospitalState.specialists || []).find((item) => String(item.specialization).toLowerCase() === String(specialization).toLowerCase()) || null;
}

function getEquipmentAvailability(hospitalState, equipmentName) {
    return (hospitalState.equipment || []).find((item) => String(item.name).toLowerCase() === String(equipmentName).toLowerCase()) || null;
}

function detectResourceGap(hospitalState, requiredResources) {
    const gaps = [];
    const specialist = getSpecialistAvailability(hospitalState, requiredResources.specialization);
    if (!specialist || specialist.available <= 0) {
        gaps.push('specialist');
    }

    if (requiredResources.bedType === 'ICU' && hospitalState.beds.icu.available <= 0) {
        gaps.push('icu_bed');
    }
    if (requiredResources.bedType === 'Emergency' && hospitalState.beds.emergency.available <= 0) {
        gaps.push('emergency_bed');
    }

    requiredResources.equipment.forEach((equipmentName) => {
        const equipment = getEquipmentAvailability(hospitalState, equipmentName);
        if (!equipment || equipment.available <= 0) {
            gaps.push(`equipment:${equipmentName}`);
        }
    });

    return {
        gaps,
        hasMultiResourceGap: gaps.length >= 2
    };
}

function rankSupportHospitals(hospitalStates, { excludeHospitalId, patientLocation, specialization, equipment = [], bedType }) {
    return hospitalStates
        .filter((hospital) => String(hospital._id) !== String(excludeHospitalId))
        .map((hospital) => {
            const distanceKm = patientLocation ? getDistanceKm(patientLocation, hospital.location) : 0;
            const specialist = getSpecialistAvailability(hospital, specialization);
            const equipmentMatches = equipment.filter((item) => {
                const record = getEquipmentAvailability(hospital, item);
                return record && record.available > 0;
            }).length;
            const bedScore = bedType === 'ICU' ? hospital.beds.icu.available : bedType === 'Emergency' ? hospital.beds.emergency.available : hospital.beds.general.available;
            const specialistScore = specialist?.available || 0;
            const score = (specialistScore * 30) + (equipmentMatches * 20) + (bedScore * 10) + ((100 - hospital.predictedLoadScore) * 0.8) - (distanceKm * 0.7);

            return {
                hospital,
                distanceKm,
                specialist,
                equipmentMatches,
                bedScore,
                score
            };
        })
        .sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm);
}

module.exports = {
    detectResourceGap,
    getEquipmentAvailability,
    getSpecialistAvailability,
    inferRequiredResources,
    rankSupportHospitals
};

