import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRouteSnapshot,
  buildGoogleMapsRouteUrl,
  computePlannedVsActual,
} from '../src/lib/transport/logbook-engine.ts';

test('buildRouteSnapshot captures ordered stops, active student count & immutable metadata', () => {
  const snapshot = buildRouteSnapshot({
    route: {
      id: 'route-1',
      routeName: 'Morning North Loop',
      routeVersion: 3,
      source: 'School Gate',
      destination: 'Town Hall',
      distanceKm: 20,
      stops: [
        { name: 'Stop B', sequence: 2, latitude: 30.37, longitude: 76.15 },
        { name: 'Stop A', sequence: 1, latitude: 30.36, longitude: 76.14 },
        { name: 'Stop C', sequence: 3, address: 'Main Market' },
      ],
      morningDeparture: '07:15',
      morningArrival: '08:30',
    },
    vehicle: { id: 'veh-1', registrationNumber: 'PB-11-AB-1234', driverName: 'Gurpreet Singh' },
    students: [
      { id: 's1', transportRouteId: 'route-1', transportEnrolled: true },
      { id: 's2', transportRouteId: 'route-1', transportEnrolled: true },
      { id: 's3', transportRouteId: 'route-1', transportEnrolled: false },
      { id: 's4', transportRouteId: 'route-2', transportEnrolled: true },
    ],
  });

  assert.ok(snapshot);
  assert.equal(snapshot.routeVersion, 3);
  assert.equal(snapshot.passengerCount, 2);
  assert.equal(snapshot.stops[0].name, 'Stop A');
  assert.equal(snapshot.stops[2].name, 'Stop C');

  const url = buildGoogleMapsRouteUrl(snapshot);
  assert.ok(url && url.startsWith('https://www.google.com/maps/dir/'));
  assert.ok(url.includes('waypoints='));
  assert.ok(url.includes('origin=30.36%2C76.14'));
});

test('computePlannedVsActual flags abnormal route deviations over threshold', () => {
  const ok = computePlannedVsActual(20, 21.5, 15);
  assert.equal(ok.flagged, false);
  assert.equal(ok.varianceKm, 1.5);
  assert.equal(ok.deviationPercent, 7.5);

  const flagged = computePlannedVsActual(20, 25, 15);
  assert.equal(flagged.flagged, true);
  assert.equal(flagged.varianceKm, 5);
  assert.equal(flagged.deviationPercent, 25);

  const unknown = computePlannedVsActual(null, 12);
  assert.equal(unknown.flagged, false);
  assert.equal(unknown.plannedDistanceKm, null);
});
