export interface WorkLocation {
  id: string;
  name: string;
  type: string;
  acceptsEntry: boolean;
  allowsSale: boolean;
  allowsConsumption: boolean;
  allowsTransferOrigin: boolean;
  allowsTransferDestination: boolean;
}

type LocationCapability = 'acceptsEntry' | 'allowsSale' | 'allowsConsumption' | 'allowsTransferOrigin' | 'allowsTransferDestination';

export function preferredWorkLocation(location?: WorkLocation | null, capability?: LocationCapability) {
  if (!location || (capability && !location[capability])) return '';
  return location.id;
}
