const express = require('express');
const Hospital = require('../models/Hospital');
const HospitalOperationalUpdate = require('../models/HospitalOperationalUpdate');
const TransferRequest = require('../models/TransferRequest');
const { protect, authorize } = require('../middleware/auth');
const { getHospitalDashboardData, getNetworkDashboardData } = require('../services/networkAnalyticsService');
const { runMonitoringCycle } = require('../services/aiMonitoringAgent');
const { reviewTransferRequest } = require('../services/transferRequestService');
const { createNetworkNotification, emitNetworkEvent } = require('../services/notificationService');

const router = express.Router();

function isNetworkAdmin(user) {
    return user?.role === 'admin' && (!user.adminType || user.adminType === 'network_admin');
}

function canManageHospital(user, hospitalId) {
    return isNetworkAdmin(user) || String(user.assignedHospital || '') === String(hospitalId);
}

function normalizeSpecialists(items = []) {
    return items
        .filter((item) => item && item.specialization)
        .map((item) => ({
            specialization: String(item.specialization).trim(),
            total: Number(item.total) || 0,
            available: Number(item.available) || 0,
            onCall: Number(item.onCall) || 0
        }));
}

function normalizeEquipment(items = []) {
    return items
        .filter((item) => item && item.name)
        .map((item) => ({
            name: String(item.name).trim(),
            category: item.category || 'general',
            total: Number(item.total) || 0,
            available: Number(item.available) || 0,
            status: item.status || 'operational'
        }));
}

router.get('/dashboard', protect, authorize('admin'), async (req, res) => {
    try {
        const data = await getNetworkDashboardData();
        res.json(data);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

router.get('/my-hospital', protect, authorize('admin'), async (req, res) => {
    try {
        const hospitalId = req.user.assignedHospital || req.query.hospitalId;
        if (!hospitalId) {
            return res.status(400).json({ message: 'This admin account is not assigned to a hospital' });
        }

        if (!canManageHospital(req.user, hospitalId)) {
            return res.status(403).json({ message: 'You are not allowed to view this hospital' });
        }

        const data = await getHospitalDashboardData(hospitalId);
        if (!data) {
            return res.status(404).json({ message: 'Hospital dashboard data not found' });
        }

        res.json(data);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

router.put('/hospitals/:hospitalId/operations', protect, authorize('admin'), async (req, res) => {
    try {
        const { hospitalId } = req.params;
        if (!canManageHospital(req.user, hospitalId)) {
            return res.status(403).json({ message: 'You cannot update this hospital' });
        }

        const hospital = await Hospital.findById(hospitalId);
        if (!hospital) {
            return res.status(404).json({ message: 'Hospital not found' });
        }

        const specialistAvailability = normalizeSpecialists(req.body.specialistAvailability || hospital.operationalMetrics?.specialistAvailability || []);
        const equipmentAvailability = normalizeEquipment(req.body.equipmentAvailability || hospital.equipmentInventory || []);
        const doctorAvailability = req.body.doctorAvailability || {};
        const bedAvailability = req.body.bedAvailability || {};

        if (bedAvailability.icuTotal !== undefined) hospital.icuBedsTotal = Number(bedAvailability.icuTotal) || hospital.icuBedsTotal;
        if (bedAvailability.icuAvailable !== undefined) hospital.icuBedsAvailable = Number(bedAvailability.icuAvailable) || 0;
        if (bedAvailability.emergencyTotal !== undefined) hospital.emergencyBedsTotal = Number(bedAvailability.emergencyTotal) || hospital.emergencyBedsTotal;
        if (bedAvailability.emergencyAvailable !== undefined) hospital.emergencyBedsAvailable = Number(bedAvailability.emergencyAvailable) || 0;
        if (bedAvailability.generalTotal !== undefined) hospital.generalBedsTotal = Number(bedAvailability.generalTotal) || hospital.generalBedsTotal;
        if (bedAvailability.generalAvailable !== undefined) hospital.generalBedsAvailable = Number(bedAvailability.generalAvailable) || 0;

        hospital.equipmentInventory = equipmentAvailability;
        hospital.specialists = specialistAvailability.map((item) => item.specialization);
        hospital.operationalMetrics = {
            ...(hospital.operationalMetrics?.toObject ? hospital.operationalMetrics.toObject() : hospital.operationalMetrics || {}),
            specialistAvailability,
            dailyPatientCount: Number(req.body.dailyPatientCount) || 0,
            averageWaitingTimeMinutes: Number(req.body.averageWaitingTimeMinutes) || 0,
            appointmentsToday: Number(req.body.appointmentsToday) || 0,
            pendingPayments: Number(req.body.pendingPayments) || 0,
            emergencyCases: Number(req.body.emergencyCases) || 0,
            scheduledOperations: Number(req.body.scheduledOperations) || 0,
            pendingOperations: Number(req.body.pendingOperations) || 0,
            reportedTotalDoctors: Number(doctorAvailability.totalDoctors) || 0,
            reportedAvailableDoctors: Number(doctorAvailability.availableDoctors) || 0,
            lastReportAt: new Date()
        };
        await hospital.save();

        const report = await HospitalOperationalUpdate.create({
            hospital: hospital._id,
            reportedBy: req.user.id,
            shiftLabel: req.body.shiftLabel || 'Daily Report',
            doctorAvailability: {
                totalDoctors: Number(doctorAvailability.totalDoctors) || 0,
                availableDoctors: Number(doctorAvailability.availableDoctors) || 0
            },
            specialistAvailability,
            bedAvailability: {
                icuTotal: hospital.icuBedsTotal,
                icuAvailable: hospital.icuBedsAvailable,
                emergencyTotal: hospital.emergencyBedsTotal,
                emergencyAvailable: hospital.emergencyBedsAvailable,
                generalTotal: hospital.generalBedsTotal,
                generalAvailable: hospital.generalBedsAvailable
            },
            equipmentAvailability,
            dailyPatientCount: Number(req.body.dailyPatientCount) || 0,
            averageWaitingTimeMinutes: Number(req.body.averageWaitingTimeMinutes) || 0,
            appointmentsToday: Number(req.body.appointmentsToday) || 0,
            pendingPayments: Number(req.body.pendingPayments) || 0,
            emergencyCases: Number(req.body.emergencyCases) || 0,
            scheduledOperations: Number(req.body.scheduledOperations) || 0,
            pendingOperations: Number(req.body.pendingOperations) || 0,
            notes: req.body.notes || ''
        });

        await createNetworkNotification({
            io: req.app.get('io'),
            type: 'daily_report',
            severity: 'info',
            title: `${hospital.name} submitted a fresh operational update`,
            message: `Doctors ${doctorAvailability.availableDoctors || 0}/${doctorAvailability.totalDoctors || 0}, ICU ${hospital.icuBedsAvailable}/${hospital.icuBedsTotal}, wait ${req.body.averageWaitingTimeMinutes || 0} min.`,
            hospital: hospital._id,
            metadata: {
                reportId: report._id,
                shiftLabel: report.shiftLabel
            },
            recipients: [
                { audience: 'network_admin' },
                { audience: 'hospital_admin', hospital: hospital._id }
            ]
        });

        emitNetworkEvent(req.app.get('io'), 'network:dashboard-updated', { timestamp: new Date().toISOString() });
        res.json({
            message: 'Hospital operations updated successfully',
            hospital,
            report
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

router.post('/agent/run', protect, authorize('admin'), async (req, res) => {
    try {
        if (!isNetworkAdmin(req.user)) {
            return res.status(403).json({ message: 'Only the network admin can trigger the AI monitoring agent' });
        }

        const result = await runMonitoringCycle({
            io: req.app.get('io'),
            trigger: 'manual'
        });

        res.json({
            message: 'AI monitoring cycle completed',
            run: result.run,
            recommendationsCreated: result.createdTransfers.length,
            alertsCreated: result.alertsCreated
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

router.get('/transfers', protect, authorize('admin'), async (req, res) => {
    try {
        const filters = {};
        if (!isNetworkAdmin(req.user)) {
            filters.$or = [
                { fromHospital: req.user.assignedHospital },
                { toHospital: req.user.assignedHospital }
            ];
        }
        if (req.query.status) {
            filters.status = req.query.status;
        }

        const transfers = await TransferRequest.find(filters)
            .sort({ createdAt: -1 })
            .populate('fromHospital', 'name hospitalType')
            .populate('toHospital', 'name hospitalType')
            .populate('relatedDoctor', 'name specialization')
            .populate('relatedEmergency', 'patientName diagnosis status');

        res.json(transfers);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

router.patch('/transfers/:transferId/review', protect, authorize('admin'), async (req, res) => {
    try {
        if (!isNetworkAdmin(req.user)) {
            return res.status(403).json({ message: 'Only the main admin can approve or reject transfers' });
        }

        const transfer = await reviewTransferRequest({
            io: req.app.get('io'),
            transferId: req.params.transferId,
            reviewer: req.user,
            status: req.body.status,
            reviewNotes: req.body.reviewNotes,
            modifiedPlan: req.body.modifiedPlan
        });

        res.json(transfer);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

module.exports = router;

