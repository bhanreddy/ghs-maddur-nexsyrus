export type Leg = 'morning' | 'evening';
export type Bus = { id: string; bus_no: string; registration_no?: string | null };
export type Route = { id: string; name: string; name_te?: string | null; direction: string; bus_id: string };
export type Trip = {
  id: string;
  bus_id: string;
  route_id: string;
  trip_direction: string;
  status: string;
  started_at?: string;
  trip_date?: string;
};
export type Assignments = {
  buses?: Bus[];
  bus?: Bus | null;
  routes?: Route[];
  activeTrips?: Trip[];
  activeTrip?: Trip | null;
};
export type Selection = {
  buses: Bus[];
  routes: Route[];
  bus?: Bus;
  route?: Route;
  trip?: Trip;
  leg: Leg;
};

export function defaultLeg(direction: string, now = new Date()): Leg {
  if (direction === 'both') {
    const hour = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(now);
    return Number(hour) >= 12 ? 'evening' : 'morning';
  }
  return ['evening', 'afternoon', 'dropoff', 'drop-off'].includes(direction) ? 'evening' : 'morning';
}

export function selectBus(
  buses: Bus[],
  routes: Route[],
  busId?: string,
  routeId?: string,
  preferredLeg?: Leg,
): Selection {
  const bus = buses.find((b) => b.id === busId);
  const options = bus ? routes.filter((r) => r.bus_id === bus.id) : [];
  const route = options.find((r) => r.id === routeId) ?? options[0];
  const leg =
    route?.id === routeId && route?.direction === 'both' && preferredLeg
      ? preferredLeg
      : defaultLeg(route?.direction ?? 'morning');
  return { buses, routes, bus, route, leg };
}

// A poll refreshes records, never the driver's intent. Only a server-confirmed
// live trip can override a still-valid choice. Never pair it with another bus.
export function reconcileSelection(previous: Selection | null, data: Assignments): Selection {
  const buses = data.buses ?? (data.bus ? [data.bus] : []);
  const routes = data.routes ?? [];
  const live = data.activeTrips?.length ? data.activeTrips : data.activeTrip ? [data.activeTrip] : [];
  const trip =
    live.find((t) => t.id === previous?.trip?.id) ?? live.find((t) => t.bus_id === previous?.bus?.id) ?? live[0];
  if (trip) {
    return {
      buses,
      routes,
      trip,
      leg: defaultLeg(trip.trip_direction),
      bus: buses.find((b) => b.id === trip.bus_id),
      route: routes.find((r) => r.id === trip.route_id && r.bus_id === trip.bus_id),
    };
  }
  const busId = previous?.bus?.id ?? buses[0]?.id;
  const bus = buses.find((b) => b.id === busId) ?? buses[0];
  return selectBus(buses, routes, bus?.id, previous?.route?.id, previous?.leg);
}
