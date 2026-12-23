import { IMenu } from '../models/menu.model';

export const MENU: IMenu[] = [
  {
    label: 'Dashboard',
    active_icon: 'icons/menu/dashboard-active.svg',
    inactive_icon: 'icons/menu/dashboard-inactive.svg',
    route: 'dashboard',
    isActive: true,
  },
  {
    label: 'My Result',
    active_icon: 'icons/menu/result-chart-active.svg',
    inactive_icon: 'icons/menu/result-chart-inactive.svg',
    route: 'results',
    isActive: true,
  },
  {
    label: 'Registration',
    active_icon: 'icons/menu/courses-active.svg',
    inactive_icon: 'icons/menu/courses-inactive.svg',
    route: 'registration',
    isActive: true,
    feature: 'registration',
  },
  {
    label: 'Messages',
    active_icon: 'icons/menu/messages-active.svg',
    inactive_icon: 'icons/menu/messages-inactive.svg',
    route: 'messages',
    isActive: true,
    feature: 'messaging',
  },
  {
    label: 'School Fees',
    active_icon: 'icons/menu/payment-history-active.svg',
    inactive_icon: 'icons/menu/payment-history-inactive.svg',
    route: 'school-fees',
    isActive: true,
    feature: 'school-fees',
  },
  {
    label: 'Departmental Dues',
    active_icon: 'icons/menu/dues-management-active.svg',
    inactive_icon: 'icons/menu/dues-management-inactive.svg',
    route: 'dues',
    isActive: true,
    feature: 'dues',
  },
  {
    // A partner's university charges it once a session (white-label §8).
    label: 'Service Charge',
    active_icon: 'icons/menu/service-charge-active.svg',
    inactive_icon: 'icons/menu/service-charge-inactive.svg',
    route: 'service-charge',
    isActive: true,
    serviceCharge: true,
  },
  {
    label: 'Payment History',
    active_icon: 'icons/menu/history-active.svg',
    inactive_icon: 'icons/menu/history-inactive.svg',
    route: 'payment-history',
    isActive: true,
  },
  // {
  //   label: 'FAQ',
  //   active_icon: 'icons/menu/faq-inactive.svg',
  //   inactive_icon: 'icons/menu/faq-inactive.svg',
  //   route: 'faq',
  //   isActive: true,
  // },
  {
    label: 'Support',
    // One glyph in the catalogue; the active state is the highlighted pill.
    active_icon: 'icons/menu/support-inactive.svg',
    inactive_icon: 'icons/menu/support-inactive.svg',
    route: 'support',
    isActive: true,
  },
  {
    label: 'User Settings',
    active_icon: 'icons/menu/settings-active.svg',
    inactive_icon: 'icons/menu/settings-inactive.svg',
    route: 'settings',
    isActive: true,
  },
];
