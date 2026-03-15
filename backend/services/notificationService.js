const NetworkNotification = require('../models/NetworkNotification');

async function createNetworkNotification({
    io,
    type,
    severity = 'info',
    title,
    message,
    hospital,
    transferRequest,
    emergency,
    metadata,
    recipients = []
}) {
    const notification = await NetworkNotification.create({
        type,
        severity,
        title,
        message,
        hospital,
        transferRequest,
        emergency,
        metadata,
        recipients
    });

    const payload = {
        _id: notification._id,
        type,
        severity,
        title,
        message,
        hospital,
        transferRequest,
        emergency,
        metadata,
        timestamp: notification.createdAt || new Date().toISOString()
    };

    if (io) {
        io.emit('network:notification', payload);
    }

    return notification;
}

function emitNetworkEvent(io, event, payload) {
    if (io) {
        io.emit(event, payload);
    }
}

module.exports = {
    createNetworkNotification,
    emitNetworkEvent
};

