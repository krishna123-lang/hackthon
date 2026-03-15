const Doctor = require('../models/Doctor');
const Hospital = require('../models/Hospital');
const TransferRequest = require('../models/TransferRequest');
const { createNetworkNotification, emitNetworkEvent } = require('./notificationService');

function appendHistory(transfer, { action, actor, note, changes }) {
    transfer.reviewHistory.push({
        action,
        actorId: actor?.id || actor?._id,
        actorName: actor?.name,
        actorRole: actor?.role,
        note,
        changes,
        createdAt: new Date()
    });
}

function ensureEquipmentRecord(hospital, resourceName, category = 'general') {
    const inventory = hospital.equipmentInventory || [];
    let record = inventory.find((item) => item.name === resourceName);
    if (!record) {
        inventory.push({
            name: resourceName,
            category,
            total: 0,
            available: 0,
            status: 'operational'
        });
        record = inventory[inventory.length - 1];
    }
    hospital.equipmentInventory = inventory;
    return record;
}

async function applyApprovedTransfer(transfer) {
    const quantity = Math.max(Number(transfer.quantity) || 1, 1);

    if (transfer.requestType === 'doctor_transfer' || transfer.resourceType === 'doctor' || transfer.resourceType === 'specialist') {
        if (transfer.relatedDoctor) {
            const destination = await Hospital.findById(transfer.toHospital).select('name');
            await Doctor.findByIdAndUpdate(transfer.relatedDoctor, {
                networkStatus: 'temporarily_assigned',
                temporaryAssignment: {
                    hospital: destination?._id,
                    hospitalName: destination?.name,
                    transferRequest: transfer._id,
                    assignedAt: new Date(),
                    assignedUntil: new Date(Date.now() + (transfer.recommendedWindowMinutes || 240) * 60 * 1000),
                    note: transfer.aiReasoning || 'AI approved specialist transfer'
                }
            });
        }
        return;
    }

    if (transfer.requestType === 'equipment_transfer' || transfer.resourceType === 'equipment') {
        const [sourceHospital, destinationHospital] = await Promise.all([
            Hospital.findById(transfer.fromHospital),
            Hospital.findById(transfer.toHospital)
        ]);

        if (!sourceHospital || !destinationHospital) return;

        const sourceEquipment = ensureEquipmentRecord(sourceHospital, transfer.resourceName, transfer.resourceDetails?.category);
        const destinationEquipment = ensureEquipmentRecord(destinationHospital, transfer.resourceName, transfer.resourceDetails?.category);

        sourceEquipment.total = Math.max(Number(sourceEquipment.total || 0) - quantity, 0);
        sourceEquipment.available = Math.max(Number(sourceEquipment.available || 0) - quantity, 0);
        destinationEquipment.total = Number(destinationEquipment.total || 0) + quantity;
        destinationEquipment.available = Number(destinationEquipment.available || 0) + quantity;

        await Promise.all([sourceHospital.save(), destinationHospital.save()]);
        return;
    }

    if (transfer.requestType === 'bed_allocation' || transfer.requestType === 'patient_redirect') {
        const destinationHospital = await Hospital.findById(transfer.toHospital);
        if (!destinationHospital) return;

        const bedType = String(transfer.resourceName || transfer.resourceType || 'icu_bed').toLowerCase();
        if (bedType.includes('icu')) {
            destinationHospital.icuBedsAvailable = Math.max(Number(destinationHospital.icuBedsAvailable || 0) - quantity, 0);
        } else if (bedType.includes('general')) {
            destinationHospital.generalBedsAvailable = Math.max(Number(destinationHospital.generalBedsAvailable || 0) - quantity, 0);
        } else {
            destinationHospital.emergencyBedsAvailable = Math.max(Number(destinationHospital.emergencyBedsAvailable || 0) - quantity, 0);
        }

        await destinationHospital.save();
    }
}

async function populateTransfer(transferId) {
    return TransferRequest.findById(transferId)
        .populate('fromHospital', 'name hospitalType code')
        .populate('toHospital', 'name hospitalType code')
        .populate('relatedDoctor', 'name specialization phone')
        .populate('reviewedBy', 'name email role')
        .populate('relatedEmergency', 'patientName status assignedHospitalName diagnosis' );
}

async function createTransferRequest({ io, payload, actor }) {
    const [fromHospital, toHospital] = await Promise.all([
        Hospital.findById(payload.fromHospital).select('name'),
        Hospital.findById(payload.toHospital).select('name')
    ]);

    if (!fromHospital || !toHospital) {
        throw new Error('Unable to resolve hospitals for transfer request');
    }

    const duplicateQuery = {
        requestType: payload.requestType,
        status: { $in: ['pending_admin_review', 'approved', 'modified'] },
        fromHospital: payload.fromHospital,
        toHospital: payload.toHospital,
        resourceType: payload.resourceType
    };
    if (payload.resourceName) {
        duplicateQuery.resourceName = payload.resourceName;
    }
    if (payload.relatedEmergency) {
        duplicateQuery.relatedEmergency = payload.relatedEmergency;
    }

    const existing = await TransferRequest.findOne(duplicateQuery);
    if (existing) {
        return populateTransfer(existing._id);
    }

    const transfer = await TransferRequest.create({
        ...payload,
        fromHospitalName: payload.fromHospitalName || fromHospital.name,
        toHospitalName: payload.toHospitalName || toHospital.name,
        reviewHistory: [{
            action: 'created',
            actorId: actor?.id || actor?._id,
            actorName: actor?.name || 'AI Monitoring Agent',
            actorRole: actor?.role || 'system',
            note: payload.aiReasoning || 'AI-generated network transfer recommendation',
            createdAt: new Date()
        }]
    });

    const hydrated = await populateTransfer(transfer._id);
    const severity = payload.priority === 'critical' ? 'critical' : payload.priority === 'high' ? 'warning' : 'info';

    await createNetworkNotification({
        io,
        type: 'transfer_request',
        severity,
        title: `${payload.requestType.replace(/_/g, ' ')} requested`,
        message: `${fromHospital.name} -> ${toHospital.name}: ${payload.resourceName || payload.resourceType}`,
        hospital: payload.toHospital,
        transferRequest: transfer._id,
        emergency: payload.relatedEmergency,
        metadata: {
            priority: payload.priority,
            requestType: payload.requestType,
            quantity: payload.quantity
        },
        recipients: [
            { audience: 'network_admin' },
            { audience: 'sending_hospital', hospital: payload.fromHospital },
            { audience: 'receiving_hospital', hospital: payload.toHospital }
        ]
    });

    emitNetworkEvent(io, 'network:transfer-request', hydrated);
    emitNetworkEvent(io, 'network:dashboard-updated', { timestamp: new Date().toISOString() });
    return hydrated;
}

async function reviewTransferRequest({ io, transferId, reviewer, status, reviewNotes, modifiedPlan }) {
    const transfer = await TransferRequest.findById(transferId);
    if (!transfer) {
        throw new Error('Transfer request not found');
    }

    if (!['approved', 'rejected', 'modified', 'completed'].includes(status)) {
        throw new Error('Invalid transfer review status');
    }

    if (modifiedPlan && typeof modifiedPlan === 'object') {
        transfer.modifiedPlan = modifiedPlan;
        if (modifiedPlan.quantity !== undefined) {
            transfer.quantity = Math.max(Number(modifiedPlan.quantity) || transfer.quantity, 1);
        }
        if (modifiedPlan.priority) {
            transfer.priority = modifiedPlan.priority;
        }
        if (modifiedPlan.resourceName) {
            transfer.resourceName = modifiedPlan.resourceName;
        }
        if (modifiedPlan.resourceDetails && typeof modifiedPlan.resourceDetails === 'object') {
            transfer.resourceDetails = {
                ...(transfer.resourceDetails || {}),
                ...modifiedPlan.resourceDetails
            };
        }
        if (modifiedPlan.fromHospital) {
            const fromHospital = await Hospital.findById(modifiedPlan.fromHospital).select('name');
            if (fromHospital) {
                transfer.fromHospital = fromHospital._id;
                transfer.fromHospitalName = fromHospital.name;
            }
        }
        if (modifiedPlan.toHospital) {
            const toHospital = await Hospital.findById(modifiedPlan.toHospital).select('name');
            if (toHospital) {
                transfer.toHospital = toHospital._id;
                transfer.toHospitalName = toHospital.name;
            }
        }
    }

    transfer.status = status;
    transfer.reviewNotes = reviewNotes || transfer.reviewNotes;
    transfer.reviewedBy = reviewer?.id || reviewer?._id;
    transfer.reviewedAt = new Date();
    appendHistory(transfer, {
        action: status,
        actor: reviewer,
        note: reviewNotes || 'Transfer request reviewed by admin',
        changes: modifiedPlan
    });
    await transfer.save();

    if (status === 'approved' || status === 'modified') {
        await applyApprovedTransfer(transfer);
    }

    const hydrated = await populateTransfer(transfer._id);

    await createNetworkNotification({
        io,
        type: 'transfer_update',
        severity: status === 'rejected' ? 'warning' : 'info',
        title: `Transfer ${status}`,
        message: `${transfer.resourceName || transfer.resourceType} ${status} for ${transfer.toHospitalName}`,
        hospital: transfer.toHospital,
        transferRequest: transfer._id,
        emergency: transfer.relatedEmergency,
        metadata: {
            requestType: transfer.requestType,
            status,
            reviewNotes
        },
        recipients: [
            { audience: 'network_admin' },
            { audience: 'sending_hospital', hospital: transfer.fromHospital },
            { audience: 'receiving_hospital', hospital: transfer.toHospital }
        ]
    });

    emitNetworkEvent(io, 'network:transfer-updated', hydrated);
    emitNetworkEvent(io, 'network:dashboard-updated', { timestamp: new Date().toISOString() });
    return hydrated;
}

module.exports = {
    createTransferRequest,
    reviewTransferRequest
};

