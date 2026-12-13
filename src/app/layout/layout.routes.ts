import { Routes } from '@angular/router';
import { Layout } from './layout';
import { paymentHoldGuard } from '../core/guards/payment-hold.guard';
import { resultsAccessGuard } from '../core/guards/results-access.guard';

export const routes: Routes = [
  {
    path: '',
    component: Layout,
    // A missed payment deadline keeps the student to paying it (2026-11-11).
    canActivateChild: [paymentHoldGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: '/dashboard',
      },
      {
        path: 'dashboard',
        data: {
          title: 'Dashboard',
        },
        loadComponent: () => import('../features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'results',
        // Results wait on school fees the way registration does (2026-12-10).
        canActivate: [resultsAccessGuard],
        data: {
          title: 'My Result',
        },
        loadComponent: () => import('../features/results/results').then((m) => m.Results),
      },
      {
        // The old "results held" page (2026-12-10). A held student now goes
        // straight to School Fees (the user, 2026-12-12); old links follow.
        path: 'results-held',
        redirectTo: '/school-fees?held=results',
      },
      {
        path: 'registration',
        data: {
          title: 'Course Registration',
        },
        loadComponent: () =>
          import('../features/registration/registration').then((m) => m.Registration),
      },
      {
        /**
         * Extra year. A sibling of `registration` rather than a tab inside
         * it: the two are different acts with different rules, and an
         * ordinary student should never meet this screen.
         */
        path: 'registration/extra-year',
        data: {
          title: 'Extra Year',
        },
        loadComponent: () =>
          import('../features/registration/extra-year/extra-year').then((m) => m.ExtraYear),
      },
      {
        // A payment made at the bank, on Remita or by a parent (2026-11-10).
        path: 'school-fees/receipt',
        data: {
          title: 'Upload a Receipt',
        },
        loadComponent: () =>
          import('../features/school-fees/receipt-upload/receipt-upload').then(
            (m) => m.ReceiptUpload
          ),
      },
      {
        path: 'school-fees',
        data: {
          title: 'School Fees',
        },
        loadComponent: () =>
          import('../features/school-fees/school-fees').then((m) => m.SchoolFees),
      },
      {
        path: 'dues',
        data: {
          title: 'Departmental Dues',
        },
        loadComponent: () => import('../features/dues/dues').then((m) => m.Dues),
      },
      {
        /**
         * Paystack's `callback_url` lands here. It used to land nowhere —
         * the path fell through the `**` wildcard to the dashboard, so a
         * student paid real money and the app said nothing about it.
         */
        path: 'dues/complete',
        data: {
          title: 'Payment',
        },
        loadComponent: () =>
          import('../features/dues/payment-complete/payment-complete').then(
            (m) => m.PaymentComplete
          ),
      },
      {
        path: 'payment-history',
        data: {
          title: 'Payment History',
        },
        loadComponent: () =>
          import('../features/payment-history/payment-history').then((m) => m.PaymentHistory),
      },
      // `/faq` is not routed: the page is an unbuilt stub ("faq works!") and is
      // not in the menu. A deep link now falls through to the dashboard.
      {
        path: 'messages',
        data: {
          title: 'Messages',
          // A chat owns its viewport and scrolls internally — see `Layout`.
          fullBleed: true,
        },
        loadComponent: () => import('../features/messages/messages').then((m) => m.Messages),
      },
      {
        path: 'support',
        data: {
          title: 'Support & Help',
          fullBleed: true,
        },
        loadComponent: () => import('../features/support/support').then((m) => m.Support),
      },
      {
        path: 'settings',
        loadChildren: () => import('../features/settings/settings.routes').then((m) => m.routes),
      },
    ],
  },
];
