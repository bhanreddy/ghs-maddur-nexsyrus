import React from 'react';
import TripBoard from '../../src/features/driver/TripBoard';

// Keep existing trip notification links and guided tours on the same controls.
export default function DriverTripScreen() {
  return <TripBoard target="screen.driver-trip" />;
}
