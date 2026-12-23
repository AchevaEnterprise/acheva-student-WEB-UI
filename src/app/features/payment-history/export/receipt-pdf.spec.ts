import { setBrandNow } from '../../../core/brand/brand-now';
import { ACHEVA_BRAND, IPublicBrand } from '../../../core/brand/brand-rules';
import { IPaymentReceipt } from '../models/payment.model';
import { buildReceiptPdf, receiptFileName } from './receipt-pdf';

/**
 * The receipt's verification block (2026-11-11): a QR to verify.acheva.app,
 * the serial beside it, and what to compare — or nothing at all when the
 * payment has no serial, never a code that resolves to nothing.
 */
const receipt: IPaymentReceipt = {
  reference: 'TXNPK0BX335GV13S',
  issuedAt: '2026-10-21T07:54:00Z',
  paidAt: '2026-10-21T07:54:00Z',
  description: 'Transcript Fee',
  purpose: 'DUES',
  amount: 200000,
  currency: 'NGN',
  status: 'COMPLETED',
  paymentMethod: 'PAYSTACK',
  payer: { name: 'Abigail Baker', registrationNumber: '20234671566', email: 'a@b.com' },
  department: { name: 'Mathematics Department', code: 'MTH' },
  item: { name: 'Transcript Fee', session: null },
  standing: null,
} as unknown as IPaymentReceipt;

const text = (doc: unknown) => JSON.stringify(doc);

describe('buildReceiptPdf — verification', () => {
  it('prints the QR, the serial and where to check it', () => {
    const doc = buildReceiptPdf(receipt, 'FUTO', {
      serial: 'ACV-7F3A-91BD-4KX2',
      verifyUrl: 'https://verify.acheva.app/ACV-7F3A-91BD-4KX2',
      qrDataUrl: 'data:image/png;base64,AAA',
    });
    const all = text(doc);
    expect(all).toContain('data:image/png;base64,AAA');
    expect(all).toContain('ACV-7F3A-91BD-4KX2');
    expect(all).toContain('VERIFY THIS RECEIPT');
    expect(all).toContain('enter the serial at verify.acheva.app');
  });

  it('prints no verification block when there is no serial', () => {
    const all = text(buildReceiptPdf(receipt, 'FUTO'));
    expect(all).not.toContain('VERIFY THIS RECEIPT');
    expect(all).not.toContain('data:image');
  });
});

/** A partner's brand, as `BrandService` keeps it on that partner's address. */
const REDLINE: IPublicBrand = {
  ...ACHEVA_BRAND,
  default: false,
  name: 'Redline',
  shortName: 'Redline',
  colors: {
    ...ACHEVA_BRAND.colors,
    '--brand-primary': '#C62828',
    '--brand-primary-rgb': '198, 40, 40',
    '--brand-secondary': '#EF9A9A',
    '--brand-secondary-rgb': '239, 154, 154',
  },
  showPoweredBy: true,
};

describe("buildReceiptPdf on a partner's address (white-label §3)", () => {
  afterEach(() => setBrandNow(ACHEVA_BRAND));

  it("names only the partner, in the partner's colour, and files it under the partner's name", () => {
    setBrandNow(REDLINE);
    const all = text(buildReceiptPdf(receipt, 'FUTO'));
    expect(all).toContain('#C62828');
    expect(all.toUpperCase()).not.toContain('#2793FF');
    expect(all).toContain(' · Powered by Acheva.');
    expect(all.replace(/Powered by Acheva/g, '')).not.toContain('Acheva');
    expect(receiptFileName(receipt)).toBe('Redline_Receipt_TXNPK0BX335GV13S_Transcript-Fee');
  });

  // The masthead's wordmark was the literal 'ACHEVA' (2026-12-23), which the
  // case-sensitive checks above could not see.
  it("prints the partner's name as the wordmark, never ACHEVA", () => {
    setBrandNow(REDLINE);
    const all = text(buildReceiptPdf(receipt, 'FUTO'));
    expect(all).toContain('"REDLINE"');
    expect(all).not.toContain('ACHEVA');
  });

  it("keeps Acheva's wordmark on Acheva's own addresses", () => {
    expect(text(buildReceiptPdf(receipt, 'FUTO'))).toContain('"ACHEVA"');
  });
});

/** A service charge (white-label §8): the portal's own charge per session. */
const serviceCharge: IPaymentReceipt = {
  ...receipt,
  reference: 'SVC-2026-0001',
  description: 'Service charge 2026/2027',
  purpose: 'SERVICE_CHARGE',
  amount: 150000,
  processingFeeKobo: 2250,
  item: { name: 'Service charge', session: '2026/2027' },
} as unknown as IPaymentReceipt;

describe('buildReceiptPdf — the service charge', () => {
  afterEach(() => setBrandNow(ACHEVA_BRAND));

  it('says it was paid through the portal, for no department', () => {
    setBrandNow({ ...REDLINE, showPoweredBy: false });
    const all = text(buildReceiptPdf(serviceCharge, 'FUTO'));
    expect(all).toContain('The service charge at FUTO, paid through Redline.');
    expect(all).not.toContain('on behalf of');
    expect(all).not.toContain('Acheva');
    expect(all).not.toContain('ACHEVA');
  });

  it("shows Paystack's charge on top and the total charged", () => {
    const all = text(buildReceiptPdf(serviceCharge, 'FUTO'));
    expect(all).toContain('Paystack charge');
    expect(all).toContain('₦1,522.50 charged');
  });

  it('says nothing of Acheva when Acheva has not switched "Powered by" on', () => {
    setBrandNow({ ...REDLINE, showPoweredBy: false });
    expect(text(buildReceiptPdf(receipt, 'FUTO'))).not.toContain('Acheva');
  });
});
