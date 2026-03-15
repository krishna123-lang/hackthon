function toRadians(value) {
    return (value * Math.PI) / 180;
}

function getDistanceKm(pointA = {}, pointB = {}) {
    const lat1 = Number(pointA.lat || pointA.latitude || 0);
    const lng1 = Number(pointA.lng || pointA.longitude || 0);
    const lat2 = Number(pointB.lat || pointB.latitude || 0);
    const lng2 = Number(pointB.lng || pointB.longitude || 0);

    const earthRadiusKm = 6371;
    const dLat = toRadians(lat2 - lat1);
    const dLng = toRadians(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return earthRadiusKm * c;
}

function estimateTravelMinutes(distanceKm, speedKmPerHour = 40, minimumMinutes = 5) {
    if (!Number.isFinite(distanceKm) || distanceKm < 0) {
        return minimumMinutes;
    }

    const eta = Math.round((distanceKm / Math.max(speedKmPerHour, 1)) * 60);
    return Math.max(minimumMinutes, eta);
}

module.exports = {
    estimateTravelMinutes,
    getDistanceKm
};
