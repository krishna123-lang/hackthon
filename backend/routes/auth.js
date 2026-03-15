const express = require('express');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const Hospital = require('../models/Hospital');
const { generateToken, protect } = require('../middleware/auth');
const router = express.Router();

const PASSWORD_RULES = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{9,}$/;
const DEFAULT_NETWORK = 'Rural Care Alliance';
const DEFAULT_LOCATION = { lat: 17.3850, lng: 78.4867 };

function escapeRegex(value = '') {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeLocation(location = {}) {
    const lat = Number(location.lat ?? location.latitude);
    const lng = Number(location.lng ?? location.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return { lat, lng };
    }
    return DEFAULT_LOCATION;
}

function buildHospitalCode(name = '') {
    const trimmed = String(name).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HOSP';
    return `RHN-${trimmed}-${String(Date.now()).slice(-4)}`;
}

async function resolveHospital({ assignedHospitalId, hospitalName, newHospital, networkName, adminName }) {
    if (assignedHospitalId) {
        const hospital = await Hospital.findById(assignedHospitalId);
        if (hospital) return hospital;
    }

    if (newHospital?.name) {
        const normalizedName = String(newHospital.name).trim();
        if (!normalizedName) return null;

        const existing = await Hospital.findOne({
            name: new RegExp(`^${escapeRegex(normalizedName)}$`, 'i'),
            networkName: networkName || DEFAULT_NETWORK
        });
        if (existing) return existing;

        const location = normalizeLocation(newHospital.location || newHospital);
        const parentHospital = newHospital.parentHospitalId
            ? await Hospital.findById(newHospital.parentHospitalId)
            : await Hospital.findOne({ hospitalType: 'main', networkName: networkName || DEFAULT_NETWORK });

        const created = await Hospital.create({
            name: normalizedName,
            code: newHospital.code || buildHospitalCode(normalizedName),
            networkName: networkName || DEFAULT_NETWORK,
            hospitalType: 'sub',
            parentHospital: parentHospital?._id,
            address: newHospital.address || '',
            phone: newHospital.phone || '',
            adminContactName: newHospital.adminContactName || adminName || '',
            location
        });
        return created;
    }

    if (hospitalName) {
        const hospital = await Hospital.findOne({ name: hospitalName });
        if (hospital) return hospital;
    }

    return null;
}

function buildAuthPayload(user) {
    const token = generateToken(user);
    return {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        patientId: user.patientId,
        adminType: user.adminType,
        assignedHospital: user.assignedHospital,
        assignedHospitalName: user.assignedHospitalName,
        networkName: user.networkName,
        phone: user.phone,
        location: user.location,
        token
    };
}

async function ensurePatientIdForUser(user) {
    if (!user || user.role !== 'patient' || user.patientId) return user;
    try {
        await user.save();
        const refreshed = await User.findById(user._id).select('-password');
        return refreshed || user;
    } catch {
        return user;
    }
}

router.post('/register', async (req, res) => {
    try {
        const {
            name,
            email,
            password,
            confirmPassword,
            role,
            phone,
            location,
            specialization,
            consultationFee,
            hospitalName,
            assignedHospitalId,
            adminType,
            networkName,
            newHospital
        } = req.body;

        if (!PASSWORD_RULES.test(password || '')) {
            return res.status(400).json({
                message: 'Password must be at least 9 characters and include uppercase, lowercase, number, and special character.'
            });
        }
        if (password !== confirmPassword) {
            return res.status(400).json({ message: 'Passwords do not match' });
        }

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ message: 'User already exists' });
        }

        const nextRole = role || 'patient';
        const nextAdminType = nextRole === 'admin' ? (adminType || 'network_admin') : undefined;
        const assignedHospital = await resolveHospital({
            assignedHospitalId,
            hospitalName,
            newHospital: nextRole === 'admin' && nextAdminType === 'hospital_admin' ? newHospital : null,
            networkName,
            adminName: name
        });
        if (nextRole === 'admin' && nextAdminType === 'hospital_admin' && !assignedHospital) {
            return res.status(400).json({ message: 'Select or register a sub hospital for branch admin access.' });
        }
        const user = await User.create({
            name,
            email,
            password,
            role: nextRole,
            adminType: nextAdminType,
            assignedHospital: assignedHospital?._id,
            assignedHospitalName: assignedHospital?.name,
            networkName: networkName || DEFAULT_NETWORK,
            phone,
            location
        });

        if (user.role === 'doctor') {
            await Doctor.create({
                user: user._id,
                name,
                hospital: assignedHospital?._id,
                hospitalName: assignedHospital?.name || hospitalName || 'Independent Online Practice',
                baseHospital: assignedHospital?._id,
                baseHospitalName: assignedHospital?.name || hospitalName || 'Independent Online Practice',
                specialization: specialization || 'General Medicine',
                phone,
                consultationFee: consultationFee || 500,
                available: true,
                onCall: true,
                consultationEnabled: true
            });
        }

        const finalizedUser = await ensurePatientIdForUser(user);
        res.status(201).json(buildAuthPayload(finalizedUser));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });
        if (!user || !(await user.matchPassword(password))) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }
        const finalizedUser = await ensurePatientIdForUser(user);
        res.json(buildAuthPayload(finalizedUser));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

router.get('/me', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select('-password');
        if (!user) return res.status(404).json({ message: 'User not found' });
        const finalizedUser = await ensurePatientIdForUser(user);
        res.json(finalizedUser);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

router.put('/me', protect, async (req, res) => {
    try {
        const updates = {};
        if (typeof req.body.name === 'string' && req.body.name.trim()) {
            updates.name = req.body.name.trim();
        }
        if (typeof req.body.phone === 'string') {
            updates.phone = req.body.phone.trim();
        }
        if (req.body.location && typeof req.body.location === 'object') {
            const { lat, lng } = req.body.location;
            if (typeof lat === 'number' && typeof lng === 'number') {
                updates.location = { lat, lng };
            }
        }

        const user = await User.findByIdAndUpdate(req.user.id, updates, {
            new: true,
            runValidators: true
        }).select('-password');

        if (!user) return res.status(404).json({ message: 'User not found' });
        res.json(buildAuthPayload(user));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;

