export const sanitizeRoutePoints = (arr) =>
  Array.isArray(arr)
    ? arr
        .map((p) => ({
          location: String(p?.location || '').trim(),
          address: String(p?.address || '').trim(),
          notes: String(p?.notes || '').trim(),
        }))
        .filter((p) => p.location.length > 0)
    : [];

/**
 * Normalize the 4-stage Empty Location / Loaded Drop movement fields + dynamic extra stops,
 * keeping parent Booking -> LR inheritance and legacy fields synchronized.
 */
export const normalizeMovementFields = (input = {}, parentBooking = null) => {
  const b = parentBooking || {};

  const inputPickups = sanitizeRoutePoints(input.pickup_locations);
  const bookingPickups = sanitizeRoutePoints(b.pickup_locations);
  const inputDrops = sanitizeRoutePoints(input.drop_locations);
  const bookingDrops = sanitizeRoutePoints(b.drop_locations);

  const emptyStart = String(
    input.empty_start_location ??
      inputPickups[0]?.location ??
      b.empty_start_location ??
      bookingPickups[0]?.location ??
      input.from_location ??
      b.pickup_location ??
      ''
  ).trim();

  const emptyPickup = String(
    input.empty_container_pickup_location ??
      inputPickups[1]?.location ??
      b.empty_container_pickup_location ??
      bookingPickups[1]?.location ??
      input.pickup_location ??
      b.pickup_location ??
      ''
  ).trim();

  const loadedPickup = String(
    input.loaded_pickup_location ??
      inputDrops[0]?.location ??
      b.loaded_pickup_location ??
      bookingDrops[0]?.location ??
      input.loading_location ??
      b.loading_location ??
      ''
  ).trim();

  const loadedDrop = String(
    input.loaded_container_drop_location ??
      inputDrops[inputDrops.length - 1]?.location ??
      b.loaded_container_drop_location ??
      bookingDrops[bookingDrops.length - 1]?.location ??
      input.to_location ??
      input.destination ??
      b.destination ??
      ''
  ).trim();

  let pickupLocations = inputPickups.length > 0 ? inputPickups : bookingPickups;
  if (pickupLocations.length === 0) {
    const emptyStops = [];
    if (emptyStart) emptyStops.push({ location: emptyStart, address: '', notes: 'Empty Start' });
    if (emptyPickup) emptyStops.push({ location: emptyPickup, address: '', notes: 'Empty Container Pickup' });
    if (emptyStops.length > 0) {
      pickupLocations = emptyStops;
    }
  }

  let dropLocations = inputDrops.length > 0 ? inputDrops : bookingDrops;
  if (dropLocations.length === 0) {
    const loadedStops = [];
    if (loadedPickup) loadedStops.push({ location: loadedPickup, address: '', notes: 'Loaded Pickup' });
    if (loadedDrop) loadedStops.push({ location: loadedDrop, address: '', notes: 'Loaded Container Drop' });
    if (loadedStops.length > 0) {
      dropLocations = loadedStops;
    }
  }

  const opType = String(input.operation_type ?? b.operation_type ?? 'Export').trim();
  const isImportOp = opType.toLowerCase() === 'import';

  const resolvedFrom = isImportOp
    ? (loadedPickup ||
        loadedDrop ||
        emptyStart ||
        pickupLocations[0]?.location ||
        String(input.from_location || b.pickup_location || 'Origin Port CFS').trim())
    : (emptyStart ||
        emptyPickup ||
        pickupLocations[0]?.location ||
        String(input.from_location || b.pickup_location || 'Origin Port CFS').trim());

  const resolvedTo = isImportOp
    ? (emptyPickup ||
        emptyStart ||
        dropLocations[dropLocations.length - 1]?.location ||
        loadedDrop ||
        String(input.to_location || input.destination || b.destination || 'Empty Yard').trim())
    : (loadedDrop ||
        dropLocations[dropLocations.length - 1]?.location ||
        loadedPickup ||
        String(input.to_location || input.destination || b.destination || 'Mundra Terminal 2').trim());

  return {
    empty_start_location: emptyStart || pickupLocations[0]?.location || resolvedFrom,
    empty_container_pickup_location:
      emptyPickup || pickupLocations[1]?.location || pickupLocations[0]?.location || resolvedFrom,
    loaded_pickup_location: loadedPickup || dropLocations[0]?.location || resolvedFrom,
    loaded_container_drop_location:
      loadedDrop || dropLocations[dropLocations.length - 1]?.location || resolvedTo,
    pickup_locations: pickupLocations.length > 0 ? pickupLocations : [{ location: resolvedFrom, address: '', notes: '' }],
    drop_locations: dropLocations.length > 0 ? dropLocations : [{ location: resolvedTo, address: '', notes: '' }],
    pickup_location: emptyPickup || emptyStart || pickupLocations[0]?.location || resolvedFrom,
    loading_location: loadedPickup || dropLocations[0]?.location || resolvedFrom,
    destination: loadedDrop || resolvedTo,
    from_location: resolvedFrom,
    to_location: resolvedTo,
  };
};

export default { sanitizeRoutePoints, normalizeMovementFields };

