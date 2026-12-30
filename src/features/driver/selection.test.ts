import { reconcileSelection, selectBus, defaultLeg } from './selection';

const buses = [
  { id: 'a', bus_no: '01' },
  { id: 'b', bus_no: '02' },
];
const routes = [
  { id: 'a1', bus_id: 'a', name: 'Market', direction: 'morning' },
  { id: 'b1', bus_id: 'b', name: 'Station', direction: 'morning' },
  { id: 'b2', bus_id: 'b', name: 'Park', direction: 'both' },
];
const picked = selectBus(buses, routes, 'b', 'b2', 'evening');
const live = { id: 't', bus_id: 'a', route_id: 'a1', trip_direction: 'morning', status: 'in_progress' };

it('keeps the second bus, route and chosen leg across reordered polls and refreshed names', () => {
  let next = picked;
  for (const list of [buses, [...buses].reverse(), buses]) {
    next = reconcileSelection(next, {
      buses: list,
      routes: routes.map((r) => ({ ...r, name: r.name + ' Road' })),
    });
    expect(next).toMatchObject({ bus: buses[1], route: { id: 'b2', name: 'Park Road' }, leg: 'evening' });
  }
});
it('never keeps a route moved to a different bus or the old leg of a fixed-direction route', () => {
  const moved = routes.map((r) => ({ ...r, bus_id: 'a' }));
  expect(reconcileSelection(picked, { buses, routes: moved }).route).toBeUndefined();
  expect(reconcileSelection(picked, { buses, routes: routes.slice(0, 2) })).toMatchObject({
    route: routes[1],
    leg: 'morning',
  });
  expect(
    reconcileSelection(picked, { buses, routes: routes.map((r) => ({ ...r, direction: 'morning' })) }).leg,
  ).toBe('morning');
});
it('handles legacy payloads and removed assignments', () => {
  expect(reconcileSelection(picked, { bus: buses[0], routes })).toMatchObject({ bus: buses[0], route: routes[0] });
  expect(reconcileSelection(picked, { buses: [], routes }).bus).toBeUndefined();
});
it('locks to a live trip, keeps the same trip on reorder, and never substitutes an unrelated bus', () => {
  const active = reconcileSelection(picked, { buses, routes, activeTrip: live });
  expect(active).toMatchObject({ bus: buses[0], trip: live, route: routes[0] });
  expect(
    reconcileSelection(active, { buses, routes, activeTrips: [{ ...live, id: 'x', bus_id: 'b' }, live] }).trip,
  ).toEqual(live);
  expect(reconcileSelection(active, { buses: [buses[1]], routes, activeTrips: [live] }).bus).toBeUndefined();
  expect(reconcileSelection(active, { buses, routes }).trip).toBeUndefined();
});
it('uses school time for a new two-way route', () => {
  expect(defaultLeg('both', new Date('2026-01-05T06:29:00Z'))).toBe('morning');
  expect(defaultLeg('both', new Date('2026-01-05T06:30:00Z'))).toBe('evening');
});
