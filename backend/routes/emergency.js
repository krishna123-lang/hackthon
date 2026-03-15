const express = require('express');
const Emergency = require('../models/Emergency');
const { protect } = require('../middleware/auth');
const { triggerNetworkEmergency } = require('../services/emergencyCoordinationService');

const router = express.Router();

router.post('/trigger', protect, async (req, res) => {
    try {
        const result = await triggerNetworkEmergency({
            diagnosis: req.body.diagnosis || {},
            patientLocation: req.body.patientLocation,
            patient: {
                _id: req.user.id,
                id: req.user.id,
                name: req.user.name,
                location: req.user.location
            },
            io: req.app.get('io'),
            ambulanceTracker: req.app.get('ambulanceTracker')
        });

        try {
            const smsService = require('../services/smsService');
            await smsService.sendEmergencyAlerts({
                patientName: req.user.name,
                hospitalName: result.hospital.name,
                doctorName: result.doctor?.name || 'Pending',
                ambulanceVehicle: result.ambulance?.vehicleNumber,
                estimatedArrival: result.estimatedArrival,
                diagnosis: req.body.diagnosis,
                bedType: result.bedType,
                patientLat: result.emergency.patientLocation?.lat,
                patientLng: result.emergency.patientLocation?.lng
            });
        } catch (smsErr) {
            console.error('SMS alert error (non-fatal):', smsErr.message);
        }

        res.status(201).json(result);
    } catch (error) {
        console.error('Emergency trigger error:', error);
        res.status(500).json({ message: error.message });
    }
});

router.get('/active', protect, async (req, res) => {
    try {
        const emergencies = await Emergency.find({ status: { $in: ['active', 'in-progress'] } })
            .sort({ createdAt: -1 });
        res.json(emergencies);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

router.get('/:id', protect, async (req, res) => {
    try {
        const emergency = await Emergency.findById(req.params.id);
        if (!emergency) return res.status(404).json({ message: 'Emergency not found' });
        res.json(emergency);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

router.put('/:id/status', protect, async (req, res) => {
    try {
        const { status, ambulanceStatus, notes } = req.body;
        const update = {};
        if (status) update.status = status;
        if (ambulanceStatus) update.ambulanceStatus = ambulanceStatus;
        if (notes) update.notes = notes;

        const emergency = await Emergency.findByIdAndUpdate(req.params.id, update, { new: true });
        if (!emergency) return res.status(404).json({ message: 'Emergency not found' });

        if (req.app.get('io')) {
            req.app.get('io').emit('emergency:update', emergency);
        }

        res.json(emergency);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;

