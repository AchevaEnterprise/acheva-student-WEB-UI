import { FeatureKey } from '../features/feature-catalogue';

export interface IMenu {
  label: string;
  description?: string;
  active_icon: string;
  inactive_icon: string;
  route: string;
  isActive: boolean;
  /** The university switch it belongs to (white-label §7); none = always shown. */
  feature?: FeatureKey;
  /** Shown only where the university charges a service charge (white-label §8). */
  serviceCharge?: boolean;
}
